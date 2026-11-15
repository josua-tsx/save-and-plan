import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { waitUntilSettled } from './settle'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const navigate = (page: EventEmitter, inPlace: boolean, isMainFrame = true): void => {
  page.emit('did-start-navigation', {}, 'https://example.com/', inPlace, isMainFrame)
}

test('settles once the page has been still after loading', async () => {
  const page = new EventEmitter()
  const result = waitUntilSettled(page, 1_500, 15_000)
  page.emit('did-finish-load')
  await vi.advanceTimersByTimeAsync(1_500)
  expect(await result).toBe('settled')
})

test('an in-place url change after loading does not restart the wait', async () => {
  const page = new EventEmitter()
  const result = waitUntilSettled(page, 1_500, 15_000)
  page.emit('did-finish-load')
  navigate(page, true)
  await vi.advanceTimersByTimeAsync(1_500)
  expect(await result).toBe('settled')
})

test('a real navigation waits for the next load, as a bot check reloads', async () => {
  const page = new EventEmitter()
  const result = waitUntilSettled(page, 1_500, 15_000)
  page.emit('did-finish-load')
  await vi.advanceTimersByTimeAsync(1_000)
  navigate(page, false)
  await vi.advanceTimersByTimeAsync(1_000)
  navigate(page, false, false)
  page.emit('did-finish-load')
  await vi.advanceTimersByTimeAsync(1_500)
  expect(await result).toBe('settled')
})

test('gives up at the time limit', async () => {
  const page = new EventEmitter()
  const result = waitUntilSettled(page, 1_500, 15_000)
  page.emit('did-finish-load')
  navigate(page, false)
  await vi.advanceTimersByTimeAsync(15_000)
  expect(await result).toBe('timeout')
})
