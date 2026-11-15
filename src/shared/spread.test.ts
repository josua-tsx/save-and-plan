import { describe, expect, it } from 'vitest'
import { itemMinutes, spreadByCount, spreadByTime } from './spread'

function daySizes(days: number[]): number[] {
  const sizes: number[] = []
  for (const day of days) sizes[day] = (sizes[day] ?? 0) + 1
  return sizes.filter((size) => size !== undefined)
}

describe('spreadByCount', () => {
  it('seven over seven is one a day', () => {
    expect(spreadByCount(7, 7)).toEqual([0, 1, 2, 3, 4, 5, 6])
  })

  it('count spreading keeps order and stays even', () => {
    const days = spreadByCount(10, 7)
    expect(days).toHaveLength(10)
    expect(days).toEqual([...days].sort((a, b) => a - b))
    expect(new Set(days).size).toBe(7)
    const sizes = daySizes(days)
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1)
    expect(spreadByCount(3, 7)).toEqual([0, 2, 4])
    expect(spreadByCount(0, 7)).toEqual([])
  })
})

describe('spreadByTime', () => {
  it('time spreading never passes the budget', () => {
    expect(spreadByTime([20, 20, 30, 10, 40, 15], 7, 45)).toEqual([0, 0, 1, 1, 2, 3])
  })

  it('a long video gets its own day', () => {
    expect(spreadByTime([20, 90, 10], 7, 45)).toEqual([0, 1, 2])
    expect(spreadByTime([90, 10], 7, 45)).toEqual([0, 1])
  })

  it('time spreading runs past the end when needed', () => {
    expect(spreadByTime([40, 40, 40], 2, 45)).toEqual([0, 1, 2])
  })
})

describe('itemMinutes', () => {
  it('unknown length counts as 15', () => {
    expect(itemMinutes(null)).toEqual({ minutes: 15, guessed: true })
    expect(itemMinutes(61)).toEqual({ minutes: 1, guessed: false })
    expect(itemMinutes(127)).toEqual({ minutes: 2, guessed: false })
    expect(itemMinutes(20)).toEqual({ minutes: 1, guessed: false })
    expect(itemMinutes(0)).toEqual({ minutes: 15, guessed: true })
  })
})
