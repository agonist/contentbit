import { join } from 'node:path'
import { expect, test } from 'vitest'

import { displayPath } from './site.js'

test('displayPath shortens a path inside the current folder, even under a folder whose name starts with ..', () => {
  const cwd = process.cwd()

  expect(displayPath(join(cwd, 'dist/index.html'))).toBe(join('dist', 'index.html'))
  expect(displayPath(join(cwd, '..build/index.html'))).toBe(join('..build', 'index.html'))
  expect(displayPath(join(cwd, '../index.html'))).toBe(join(cwd, '../index.html'))
  expect(displayPath(cwd)).toBe(cwd)
})
