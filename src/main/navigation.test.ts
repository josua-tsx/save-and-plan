import { expect, test } from 'vitest'
import { createNavigation } from './navigation'

test('a click asks for Today once', () => {
  const navigation = createNavigation()
  expect(navigation.take()).toBeNull()
  navigation.request('today')
  expect(navigation.take()).toBe('today')
  expect(navigation.take()).toBeNull()
})
