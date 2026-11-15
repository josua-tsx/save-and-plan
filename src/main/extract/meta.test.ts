import { describe, expect, test } from 'vitest'
import { decodeEntities, parseMeta, readTextCapped } from './meta'

describe('parseMeta', () => {
  test('reads og tags in either attribute order', () => {
    const { tags } = parseMeta(`
      <meta property="og:title" content="First">
      <meta content='Second' name='Description' />`)
    expect(tags.get('og:title')).toBe('First')
    expect(tags.get('description')).toBe('Second')
  })

  test('first tag wins', () => {
    const { tags } = parseMeta(
      '<meta property="og:image" content="a.png"><meta property="og:image" content="b.png">'
    )
    expect(tags.get('og:image')).toBe('a.png')
  })

  test('decodes content', () => {
    const { tags } = parseMeta('<meta property="og:title" content="Tom &amp; Jerry">')
    expect(tags.get('og:title')).toBe('Tom & Jerry')
  })

  test('reads the title tag', () => {
    expect(parseMeta('<head><title lang="en">\n Resources · Mar Wie Ang </title>').title).toBe(
      'Resources · Mar Wie Ang'
    )
    expect(parseMeta('<p>no head</p>').title).toBeNull()
  })

  test('reads a quoted ">" inside an attribute', () => {
    const { tags } = parseMeta('<meta property="og:title" content="a > b">')
    expect(tags.get('og:title')).toBe('a > b')
  })

  test('crafted pages parse in linear time', () => {
    for (const page of [
      '<meta a="'.repeat(30_000),
      '<title>'.repeat(40_000),
      '<meta '.repeat(50_000)
    ]) {
      const started = performance.now()
      parseMeta(page)
      expect(performance.now() - started).toBeLessThan(200)
    }
  })
})

test('decodes entities', () => {
  expect(
    decodeEntities('Tom &amp; Jerry &#8217;s &#x2014; &lt;b&gt; &quot;q&quot; &#39;&apos;')
  ).toBe('Tom & Jerry ’s — <b> "q" \'\'')
  expect(decodeEntities('a&nbsp;b &unknown;')).toBe('a\u00a0b &unknown;')
})

test('stops reading at the cap', async () => {
  let pulled = 0
  let cancelled = false
  const chunk = new Uint8Array(64 * 1024).fill(97)
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulled += chunk.length
      if (pulled > 5 * 1024 * 1024) controller.close()
      else controller.enqueue(chunk)
    },
    cancel() {
      cancelled = true
    }
  })
  const text = await readTextCapped(new Response(body), 1024 * 1024)
  expect(text.length).toBeLessThanOrEqual(1024 * 1024)
  expect(text.length).toBeGreaterThan(900 * 1024)
  expect(cancelled).toBe(true)
  expect(pulled).toBeLessThan(2 * 1024 * 1024)
})
