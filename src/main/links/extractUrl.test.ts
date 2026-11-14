import { expect, test } from 'vitest'
import { extractUrl } from './extractUrl'

test('returns a lone http(s) link, trimmed', () => {
  expect(extractUrl(' https://youtu.be/abc123\n')).toBe('https://youtu.be/abc123')
})
test.each([
  '',
  'watch this https://youtu.be/abc123',
  'https://a.com\nhttps://b.com',
  '/Users/me/file.png',
  'youtube.com/watch?v=abc123',
  'javascript:alert(1)'
])('returns null for %j', (text) => expect(extractUrl(text)).toBeNull())
