import { expect, test } from 'vitest'

import { relativeTo } from './studio'

test('relativeTo shortens a file inside the root, with POSIX or Windows separators', () => {
  expect(relativeTo('/p', '/p/content/a.md')).toBe('content/a.md')
  expect(relativeTo('C:\\p', 'C:\\p\\content\\a.md')).toBe('content\\a.md')
  expect(relativeTo('/p', '/pp/content/a.md')).toBe('/pp/content/a.md')
  expect(relativeTo('C:\\p', 'C:\\pp\\content\\a.md')).toBe('C:\\pp\\content\\a.md')
})
