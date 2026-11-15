import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { Save } from '@shared/types'
import { openDatabase } from '../db/database'
import { createSavesRepo, type SavesRepo, type SaveFields } from '../db/saves'
import { ModelRefusedError, type Chat } from './appleModel'
import { buildRequest, createUnderstandStep, parseAnswer } from './understand'

let saves: SavesRepo
beforeEach(() => {
  saves = createSavesRepo(openDatabase(':memory:'))
})

function saveWith(
  note: string,
  fields: SaveFields = {},
  url = 'https://www.youtube.com/watch?v=a'
): Save {
  const r = saves.createLink({ url, note })
  if (!r.ok) throw new Error('could not save')
  saves.applyExtraction(r.save.id, fields)
  return saves.get(r.save.id)!
}

describe('buildRequest', () => {
  test("builds the request from the save's fields", () => {
    const request = buildRequest(
      saveWith('try this pasta', {
        title: '15 Minute Garlic Pasta',
        caption: 'Easy weeknight dinner'
      })
    )!
    expect(request.messages[0].role).toBe('system')
    expect(request.messages[0].content).toMatch(/^You describe one item a person saved/)
    expect(request.messages[1]).toEqual({
      role: 'user',
      content:
        'Platform: YouTube\nNote: try this pasta\nTitle: 15 Minute Garlic Pasta\nCaption: Easy weeknight dinner'
    })
    expect(request.schema).toMatchObject({
      type: 'object',
      required: ['summary', 'tags'],
      additionalProperties: false
    })
  })

  test('caps every field', () => {
    const huge = 'word '.repeat(10_000)
    const request = buildRequest(
      saveWith(huge, {
        title: huge,
        author: huge,
        caption: huge,
        extractedText: huge,
        imageDescription: huge
      })
    )!
    expect(request.messages[1].content.length).toBeLessThan(5600)
  })

  test('no text gives no request', () => {
    expect(buildRequest(saveWith('  '))).toBeNull()
  })
})

describe('parseAnswer', () => {
  test("cleans the model's answer", () => {
    expect(
      parseAnswer(
        '{"summary":"  A  quick pasta. ","tags":["#Pasta","pasta","Weeknight Dinner","","a","b","c","d","e"]}'
      )
    ).toEqual({
      summary: 'A quick pasta.',
      tags: ['pasta', 'weeknight dinner', 'a', 'b', 'c', 'd']
    })
  })

  test('a blank summary is null', () => {
    expect(parseAnswer('{"summary":"  ","tags":[]}')).toEqual({ summary: null, tags: [] })
  })

  test('invalid json throws', () => {
    expect(() => parseAnswer('Sure! Here is a summary')).toThrow()
    expect(() => parseAnswer('{"summary":3,"tags":"x"}')).toThrow()
  })
})

describe('the understand step', () => {
  test('stores summary and tags', async () => {
    const chat = vi.fn<Chat>(async () => '{"summary":"A quick pasta.","tags":["pasta"]}')
    const save = saveWith('try this pasta')
    expect(await createUnderstandStep({ chat, saves })(save)).toBe('done')
    expect(saves.get(save.id)).toMatchObject({ summary: 'A quick pasta.', tags: ['pasta'] })
  })

  test('a save with no text is done and asks nothing', async () => {
    const chat = vi.fn<Chat>()
    expect(await createUnderstandStep({ chat, saves })(saveWith(''))).toBe('done')
    expect(chat).not.toHaveBeenCalled()
  })

  test('a refusal is done, since asking again gives the same answer', async () => {
    const chat: Chat = async () => {
      throw new ModelRefusedError('guardrails')
    }
    expect(await createUnderstandStep({ chat, saves })(saveWith('note'))).toBe('done')
  })

  test('an empty answer is done', async () => {
    const chat: Chat = async () => '{"summary":"","tags":[]}'
    expect(await createUnderstandStep({ chat, saves })(saveWith('note'))).toBe('done')
  })

  test('a chat failure propagates', async () => {
    const chat: Chat = async () => {
      throw new Error('Apple model unavailable')
    }
    await expect(createUnderstandStep({ chat, saves })(saveWith('note'))).rejects.toThrow(
      'Apple model unavailable'
    )
  })
})
