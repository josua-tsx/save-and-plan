// Gate B: checks that a Gemini key works for one embedding and one image description.
// Run: GEMINI_API_KEY=... node scripts/gate-b.mjs
// The key is read from the environment only, sent only in the x-goog-api-key header, and never printed.
// Override the picked models with EMBED_MODEL=... or IMAGE_MODEL=...
/* eslint-disable @typescript-eslint/explicit-function-return-type -- plain JavaScript */
import { readFileSync } from 'node:fs'

const key = process.env.GEMINI_API_KEY
if (!key) {
  console.error('Set GEMINI_API_KEY first.')
  process.exit(1)
}

const BASE = 'https://generativelanguage.googleapis.com/v1beta'
const IMAGE = 'docs/design-references/things3-quick-entry.jpg'

async function call(path, body) {
  const started = performance.now()
  const response = await fetch(`${BASE}/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  })
  const ms = Math.round(performance.now() - started)
  const json = await response.json()
  if (!response.ok) {
    console.error(`${path} failed with HTTP ${response.status}: ${json.error?.message ?? ''}`)
    process.exit(1)
  }
  return { json, ms }
}

const { json: list } = await call('models?pageSize=1000')
const models = list.models ?? []
const withMethod = (method) =>
  models.filter((m) => m.supportedGenerationMethods?.includes(method)).map((m) => m.name)

const embedders = withMethod('embedContent')
const generators = withMethod('generateContent')
console.log('Embedding models:', embedders.join(', ') || 'none')
console.log('Generate models:', generators.join(', ') || 'none')

const embedModel =
  process.env.EMBED_MODEL ??
  embedders.find((name) => name.includes('gemini-embedding')) ??
  embedders[0]
const imageModel =
  process.env.IMAGE_MODEL ??
  generators.find((name) => /flash/.test(name) && !/lite|preview|exp|image|tts|live/.test(name)) ??
  generators[0]

const embed = await call(`${embedModel}:embedContent`, {
  content: { parts: [{ text: 'captions that follow the speaker' }] }
})
console.log(
  `\n${embedModel}: vector of ${embed.json.embedding?.values?.length} numbers in ${embed.ms} ms`
)

const describe = await call(`${imageModel}:generateContent`, {
  contents: [
    {
      parts: [
        {
          text: 'Describe this saved image in two sentences for a personal search index: what it shows and what it is about. Name any products, tools, dishes, places, or people that are clearly identifiable.'
        },
        { inline_data: { mime_type: 'image/jpeg', data: readFileSync(IMAGE).toString('base64') } }
      ]
    }
  ]
})
const text = describe.json.candidates?.[0]?.content?.parts
  ?.map((p) => p.text ?? '')
  .join('')
  .trim()
console.log(`\n${imageModel} in ${describe.ms} ms:\n${text || '(no text)'}`)
console.log('\nGate B: pass')
