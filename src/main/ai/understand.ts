import { PLATFORM_LABELS } from '@shared/platforms'
import type { Save } from '@shared/types'
import type { SavesRepo } from '../db/saves'
import type { Step } from '../jobs/queue'
import { ModelRefusedError, type Chat, type ChatRequest } from './appleModel'

const SYSTEM =
  'You describe one item a person saved to their personal library. Write a one-sentence summary ' +
  'of what the item is about, under 25 words, and up to six short lowercase tags for its topic, ' +
  'type, and key subjects. Use only the information given. If it is too thin to tell what the ' +
  'item is about, return an empty summary and no tags.'

// Probe, 2026-11-15: a 5,000-word input made the model answer nonsense instead of failing.
const FIELDS: { label: string; key: keyof Save; max: number }[] = [
  { label: 'Note', key: 'note', max: 800 },
  { label: 'Title', key: 'title', max: 300 },
  { label: 'Author', key: 'author', max: 100 },
  { label: 'Caption', key: 'caption', max: 1500 },
  { label: 'Text in the image', key: 'extractedText', max: 2000 },
  { label: 'Image description', key: 'imageDescription', max: 800 }
]

const SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    tags: { type: 'array', items: { type: 'string' }, maxItems: 6 }
  },
  required: ['summary', 'tags'],
  additionalProperties: false
}

const MAX_SUMMARY = 300
const MAX_TAG = 30
const MAX_TAGS = 6

/** The model request for a save, or null when it has no text to go on. */
export function buildRequest(save: Save): ChatRequest | null {
  const lines: string[] = []
  for (const { label, key, max } of FIELDS) {
    const value = save[key]
    const text = typeof value === 'string' ? value.trim() : ''
    if (text) lines.push(`${label}: ${text.slice(0, max)}`)
  }
  if (lines.length === 0) return null
  return {
    messages: [
      { role: 'system', content: SYSTEM },
      {
        role: 'user',
        content: [`Platform: ${PLATFORM_LABELS[save.platform]}`, ...lines].join('\n')
      }
    ],
    schema: SCHEMA
  }
}

/** Throws when the answer isn't the JSON the schema asks for. */
export function parseAnswer(content: string): { summary: string | null; tags: string[] } {
  const answer = JSON.parse(content) as { summary?: unknown; tags?: unknown }
  if (typeof answer.summary !== 'string' || !Array.isArray(answer.tags)) {
    throw new Error('Apple model answered in the wrong shape')
  }
  const summary = answer.summary.replace(/\s+/g, ' ').trim().slice(0, MAX_SUMMARY) || null
  const tags: string[] = []
  for (const tag of answer.tags) {
    if (typeof tag !== 'string') continue
    const clean = tag.trim().replace(/^#/, '').toLowerCase().slice(0, MAX_TAG).trim()
    if (clean && !tags.includes(clean)) tags.push(clean)
  }
  return { summary, tags: tags.slice(0, MAX_TAGS) }
}

/** Nothing to summarize, a refusal, and a blank answer are `done`: Retry would get the same. */
export function createUnderstandStep({ chat, saves }: { chat: Chat; saves: SavesRepo }): Step {
  return async (save) => {
    const request = buildRequest(save)
    if (!request) return 'done'
    let content: string
    try {
      content = await chat(request)
    } catch (error) {
      if (error instanceof ModelRefusedError) return 'done'
      throw error
    }
    const { summary, tags } = parseAnswer(content)
    if (!summary && tags.length === 0) return 'done'
    saves.applyExtraction(save.id, {
      ...(summary && { summary }),
      ...(tags.length > 0 && { tags })
    })
    return 'done'
  }
}
