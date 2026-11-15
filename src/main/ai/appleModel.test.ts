import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createAppleModel, ModelRefusedError, type ChatRequest, type Launch } from './appleModel'

interface Reply {
  status: number
  body: unknown
}

let socketPath: string
let health: () => Reply
let chat: (body: Record<string, unknown>) => Reply
let servers: Server[]
let model: ReturnType<typeof createAppleModel> | null

const REQUEST: ChatRequest = {
  messages: [{ role: 'user', content: 'hi' }],
  schema: { type: 'object' }
}
const answer = (content: string): Reply => ({
  status: 200,
  body: { choices: [{ message: { role: 'assistant', content } }] }
})

/** Starts a stand-in for `fm serve` on the socket, answering from `health` and `chat`. */
const fakeFm: Launch = (path) => {
  const server = createServer((req, res) => {
    let text = ''
    req.on('data', (chunk) => (text += chunk))
    req.on('end', () => {
      const reply = req.url === '/health' ? health() : chat(JSON.parse(text))
      res.writeHead(reply.status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(reply.body))
    })
  })
  servers.push(server)
  const exited = new Promise<void>((resolve) => server.on('close', () => resolve()))
  server.listen(path)
  return { pid: 777, exited, kill: () => void server.close() }
}

beforeEach(() => {
  socketPath = join(mkdtempSync(join(tmpdir(), 'sap-fm-')), 'fm.sock')
  health = () => ({ status: 200, body: { models: [{ name: 'system', available: true }] } })
  chat = () => answer('{"summary":"ok","tags":[]}')
  servers = []
  model = null
})
afterEach(() => {
  model?.stop()
  for (const server of servers) server.close()
})

test('starts the server once and reuses it', async () => {
  const launch = vi.fn(fakeFm)
  const bodies: Record<string, unknown>[] = []
  chat = (body) => {
    bodies.push(body)
    return answer('{"summary":"ok","tags":[]}')
  }
  model = createAppleModel({ socketPath, launch })
  expect(await model.chat(REQUEST)).toBe('{"summary":"ok","tags":[]}')
  expect(await model.chat(REQUEST)).toBe('{"summary":"ok","tags":[]}')
  expect(launch).toHaveBeenCalledOnce()
  expect(bodies[0]).toMatchObject({
    model: 'system',
    stream: false,
    messages: REQUEST.messages,
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'result', strict: true, schema: REQUEST.schema }
    }
  })
})

test('starts again after the server exits', async () => {
  const launch = vi.fn(fakeFm)
  model = createAppleModel({ socketPath, launch })
  await model.chat(REQUEST)
  servers[0].close()
  await new Promise((resolve) => servers[0].on('close', resolve))
  expect(await model.chat(REQUEST)).toBe('{"summary":"ok","tags":[]}')
  expect(launch).toHaveBeenCalledTimes(2)
})

test('removes a stale socket file before starting', async () => {
  writeFileSync(socketPath, 'left over from a crash')
  model = createAppleModel({ socketPath, launch: fakeFm })
  expect(await model.chat(REQUEST)).toBe('{"summary":"ok","tags":[]}')
})

test('a guardrail answer throws ModelRefusedError', async () => {
  chat = () => ({
    status: 500,
    body: { error: { code: '500', message: "The model's safety guardrails were triggered." } }
  })
  model = createAppleModel({ socketPath, launch: fakeFm })
  await expect(model.chat(REQUEST)).rejects.toBeInstanceOf(ModelRefusedError)
})

test('an unavailable model throws', async () => {
  health = () => ({ status: 200, body: { models: [{ name: 'system', available: false }] } })
  model = createAppleModel({ socketPath, launch: fakeFm })
  await expect(model.chat(REQUEST)).rejects.toThrow('Apple model unavailable')
})

test('a server that never answers throws after the start timeout', async () => {
  const kill = vi.fn()
  const launch: Launch = () => ({ exited: new Promise(() => {}), kill })
  model = createAppleModel({ socketPath, launch, startTimeoutMs: 300 })
  await expect(model.chat(REQUEST)).rejects.toThrow('Apple model did not start')
  expect(kill).toHaveBeenCalled()
})

test('another failure throws with its status', async () => {
  chat = () => ({ status: 503, body: {} })
  model = createAppleModel({ socketPath, launch: fakeFm })
  await expect(model.chat(REQUEST)).rejects.toThrow('Apple model HTTP 503')
})

test('stops a server left running by a crash', async () => {
  writeFileSync(`${socketPath}.pid`, '4242')
  const processes = { isOurServer: vi.fn(() => true), kill: vi.fn() }
  model = createAppleModel({ socketPath, launch: fakeFm, processes })
  await model.chat(REQUEST)
  expect(processes.isOurServer).toHaveBeenCalledWith(4242)
  expect(processes.kill).toHaveBeenCalledWith(4242)
  expect(readFileSync(`${socketPath}.pid`, 'utf8')).toBe('777')
})

test('a recorded pid that is not our server is left alone', async () => {
  writeFileSync(`${socketPath}.pid`, '4242')
  const processes = { isOurServer: vi.fn(() => false), kill: vi.fn() }
  model = createAppleModel({ socketPath, launch: fakeFm, processes })
  await model.chat(REQUEST)
  expect(processes.kill).not.toHaveBeenCalled()
})

test('a chat after stop throws and starts nothing', async () => {
  const launch = vi.fn(fakeFm)
  model = createAppleModel({ socketPath, launch })
  await model.chat(REQUEST)
  model.stop()
  await expect(model.chat(REQUEST)).rejects.toThrow('Apple model stopped')
  expect(launch).toHaveBeenCalledOnce()
})
