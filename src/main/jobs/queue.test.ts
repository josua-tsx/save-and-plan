import type Database from 'better-sqlite3'
import { afterEach, beforeEach, expect, test } from 'vitest'
import type { Save } from '@shared/types'
import { openDatabase } from '../db/database'
import { createSavesRepo, type SavesRepo } from '../db/saves'
import { createJobQueue, type JobQueue, type Step } from './queue'

let db: Database.Database
let saves: SavesRepo
let clock: number
let changed: string[]
let step: Step
let calls: number
let order: string[]
let queue: JobQueue

const now = (): Date => new Date(clock)
const advance = (ms: number): void => void (clock += ms)
const drain = async (): Promise<void> => {
  while (await queue.runDue());
}

function newSave(): Save {
  const r = saves.createLink({ url: `https://example.com/${Math.random()}`, note: '' })
  if (!r.ok) throw new Error('expected ok')
  return r.save
}

function jobs(saveId: string): { status: string; attempts: number; last_error: string | null }[] {
  return db
    .prepare('SELECT status, attempts, last_error FROM jobs WHERE save_id = ?')
    .all(saveId) as never
}

beforeEach(() => {
  clock = Date.parse('2026-11-15T09:00:00.000Z')
  db = openDatabase(':memory:')
  saves = createSavesRepo(db, now)
  changed = []
  calls = 0
  order = []
  step = async () => 'done'
  queue = createJobQueue({
    db,
    saves,
    steps: {
      extract: (save) => {
        calls++
        order.push('extract')
        return step(save)
      },
      read_text: async () => {
        order.push('read_text')
        return 'done'
      },
      describe: async () => {
        order.push('describe')
        return 'done'
      },
      understand: async () => {
        order.push('understand')
        return 'done'
      },
      embed: async () => {
        order.push('embed')
        return 'done'
      }
    },
    now,
    onSaveChanged: (id) => changed.push(id)
  })
})

afterEach(() => queue.stop())

test('runs every step in order', async () => {
  const save = newSave()
  queue.enqueue(save.id)
  expect(await queue.runDue()).toBe(true)
  expect(saves.get(save.id)?.status).toBe('processing')
  expect(await queue.runDue()).toBe(true)
  expect(await queue.runDue()).toBe(true)
  expect(await queue.runDue()).toBe(true)
  expect(await queue.runDue()).toBe(true)
  expect(order).toEqual(['extract', 'read_text', 'describe', 'understand', 'embed'])
  expect(saves.get(save.id)?.status).toBe('ready')
  expect(changed).toContain(save.id)
  expect(await queue.runDue()).toBe(false)
})

test('an empty result makes the save partial without retrying', async () => {
  step = async () => 'empty'
  const save = newSave()
  queue.enqueue(save.id)
  await drain()
  advance(60 * 60 * 1000)
  expect(await queue.runDue()).toBe(false)
  expect(calls).toBe(1)
  expect(saves.get(save.id)?.status).toBe('partial')
})

test('retries a throwing step after 30 s, 2 min, and 10 min', async () => {
  step = async () => {
    throw new Error('offline')
  }
  const save = newSave()
  queue.enqueue(save.id)
  expect(await queue.runDue()).toBe(true)
  for (const wait of [30_000, 120_000, 600_000]) {
    advance(wait - 1)
    expect(await queue.runDue()).toBe(false)
    advance(1)
    expect(await queue.runDue()).toBe(true)
  }
  expect(calls).toBe(4)
})

test('the save stays processing between retries', async () => {
  step = async () => {
    throw new Error('offline')
  }
  const save = newSave()
  queue.enqueue(save.id)
  await queue.runDue()
  expect(saves.get(save.id)?.status).toBe('processing')
})

test('a step that keeps throwing ends failed and the save partial', async () => {
  step = async () => {
    throw new Error('offline')
  }
  const save = newSave()
  queue.enqueue(save.id)
  for (let i = 0; i < 4; i++) {
    advance(60 * 60 * 1000)
    await queue.runDue()
  }
  expect(jobs(save.id)[0]).toEqual({ status: 'failed', attempts: 4, last_error: 'offline' })
  await drain()
  expect(saves.get(save.id)?.status).toBe('partial')
  advance(60 * 60 * 1000)
  expect(await queue.runDue()).toBe(false)
  expect(calls).toBe(4)
})

test('a failed step still queues the next step', async () => {
  step = async () => {
    throw new Error('offline')
  }
  const save = newSave()
  queue.enqueue(save.id)
  for (let i = 0; i < 4; i++) {
    advance(60 * 60 * 1000)
    await queue.runDue()
  }
  await drain()
  expect(order).toEqual([
    'extract',
    'extract',
    'extract',
    'extract',
    'read_text',
    'describe',
    'understand',
    'embed'
  ])
  expect(saves.get(save.id)?.status).toBe('partial')
})

test('start resets running jobs', async () => {
  const save = newSave()
  queue.enqueue(save.id)
  db.prepare("UPDATE jobs SET status = 'running'").run()
  queue.start()
  queue.stop()
  expect(jobs(save.id)[0].status).toBe('pending')
  expect(await queue.runDue()).toBe(true)
  await drain()
  expect(saves.get(save.id)?.status).toBe('ready')
})

test('enqueueFrom runs only that step and the ones after it', async () => {
  const save = newSave()
  queue.enqueue(save.id)
  await drain()
  order = []
  queue.enqueueFrom(save.id, 'understand')
  expect(saves.get(save.id)?.status).toBe('processing')
  await drain()
  expect(order).toEqual(['understand', 'embed'])
  expect(jobs(save.id)).toHaveLength(5)
  expect(saves.get(save.id)?.status).toBe('ready')
})

test('enqueueFrom leaves a save that is still processing alone', async () => {
  const save = newSave()
  queue.enqueue(save.id)
  queue.enqueueFrom(save.id, 'embed')
  await drain()
  expect(order).toEqual(['extract', 'read_text', 'describe', 'understand', 'embed'])
})

test('start queues processing saves that have no job', () => {
  const save = newSave()
  queue.start()
  queue.stop()
  expect(jobs(save.id)).toEqual([{ status: 'pending', attempts: 0, last_error: null }])
})

test('enqueue replaces earlier jobs', async () => {
  step = async () => 'empty'
  const save = newSave()
  queue.enqueue(save.id)
  await queue.runDue()
  queue.enqueue(save.id)
  expect(jobs(save.id)).toEqual([{ status: 'pending', attempts: 0, last_error: null }])
  expect(saves.get(save.id)?.status).toBe('processing')
})

test('a job whose save is gone is deleted', async () => {
  const save = newSave()
  queue.enqueue(save.id)
  db.pragma('foreign_keys = OFF')
  db.prepare('DELETE FROM saves').run()
  expect(await queue.runDue()).toBe(true)
  expect(jobs(save.id)).toEqual([])
  expect(calls).toBe(0)
})

test('a result for a job replaced while it ran is dropped', async () => {
  const save = newSave()
  queue.enqueue(save.id)
  step = async () => {
    queue.enqueue(save.id)
    return 'empty'
  }
  await queue.runDue()
  expect(jobs(save.id)).toEqual([{ status: 'pending', attempts: 0, last_error: null }])
  expect(saves.get(save.id)?.status).toBe('processing')
})

test('a step that never finishes times out and is retried', async () => {
  queue = createJobQueue({
    db,
    saves,
    steps: {
      extract: () => new Promise(() => {}),
      read_text: async () => 'done',
      describe: async () => 'done',
      understand: async () => 'done',
      embed: async () => 'done'
    },
    now,
    onSaveChanged: () => {},
    stepTimeoutMs: 20
  })
  const save = newSave()
  queue.enqueue(save.id)
  expect(await queue.runDue()).toBe(true)
  expect(jobs(save.id)).toEqual([
    { status: 'pending', attempts: 1, last_error: 'Timed out after 20 ms' }
  ])
})
