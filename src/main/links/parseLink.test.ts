import { describe, expect, test } from 'vitest'
import { parseLink } from './parseLink'

const key = (s: string): string | undefined => parseLink(s)?.normalizedUrl

describe('parseLink', () => {
  test('removes tracking parameters', () => {
    expect(key('https://www.youtube.com/watch?v=abc123&utm_source=share&si=XYZ')).toBe(
      'https://youtube.com/watch?v=abc123'
    )
    expect(
      key('https://m.facebook.com/story.php?story_fbid=1&id=2&fbclid=AAA&mibextid=q')
    ).toBe('https://facebook.com/story.php?id=2&story_fbid=1')
  })
  test('treats link shapes of one post as the same', () => {
    expect(key('https://youtu.be/abc123?si=XYZ')).toBe('https://youtube.com/watch?v=abc123')
    expect(key('http://Example.com/Path/?b=2&a=1#section')).toBe(
      'https://example.com/Path?a=1&b=2'
    )
    expect(key('https://example.com/')).toBe('https://example.com/')
    expect(key('https://example.com:443/a')).toBe('https://example.com/a')
  })
  test('keeps the link as entered in url', () => {
    expect(parseLink('https://www.youtube.com/watch?v=abc123&utm_source=share')?.url).toBe(
      'https://www.youtube.com/watch?v=abc123&utm_source=share'
    )
  })
  test('accepts a link without a scheme and with surrounding spaces', () => {
    expect(parseLink('  youtube.com/watch?v=abc123 ')).toEqual({
      url: 'https://youtube.com/watch?v=abc123',
      normalizedUrl: 'https://youtube.com/watch?v=abc123'
    })
  })
  test.each([
    '',
    '   ',
    'hello world',
    'localhost',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'ftp://example.com/a',
    'mailto:a@b.com',
    'a@b.com'
  ])('rejects %j', (input) => expect(parseLink(input)).toBeNull())
})
