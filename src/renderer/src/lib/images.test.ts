import { expect, test } from 'vitest'
import { singleImage } from './images'

const file = (type: string): { type: string } => ({ type })

test('one image file is the image', () => {
  const png = file('image/png')
  expect(singleImage([png])).toBe(png)
})

test('anything else is no image', () => {
  expect(singleImage([])).toBeNull()
  expect(singleImage([file('text/plain')])).toBeNull()
  expect(singleImage([file('image/png'), file('image/jpeg')])).toBeNull()
})
