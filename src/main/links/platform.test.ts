import { expect, test } from 'vitest'
import { detectPlatform } from './platform'

test.each([
  ['https://www.youtube.com/watch?v=abc123', 'youtube'],
  ['https://youtu.be/abc123', 'youtube'],
  ['https://m.facebook.com/story.php?id=2', 'facebook'],
  ['https://fb.watch/abc/', 'facebook'],
  ['https://www.instagram.com/reel/abc/', 'instagram'],
  ['https://vm.tiktok.com/abc/', 'tiktok'],
  ['https://x.com/user/status/1', 'x'],
  ['https://twitter.com/user/status/1', 'x'],
  ['https://old.reddit.com/r/a/comments/b/', 'reddit'],
  ['https://www.pinterest.ph/pin/1/', 'pinterest'],
  ['https://pin.it/abc', 'pinterest'],
  ['https://notyoutube.com/watch', 'other'],
  ['https://example.com/x.com', 'other'],
  ['not a link', 'other']
])('%s -> %s', (url, platform) => expect(detectPlatform(url)).toBe(platform))
