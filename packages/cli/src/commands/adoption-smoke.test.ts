import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

import { run } from '../run'
import { fakeIo } from '../run.test'

const root = fileURLToPath(new URL('../../../..', import.meta.url))
const fixtures = join(root, 'fixtures/real-projects')

async function checkFixture(name: string, args: string[]) {
  const io = fakeIo()
  const previous = process.cwd()
  process.chdir(join(fixtures, name))
  try {
    return { code: await run(['check', ...args], io), out: io.out.join('\n') }
  } finally {
    process.chdir(previous)
  }
}

test('check passes the Cookwise-style multilingual SEO fixture', async () => {
  const { code, out } = await checkFixture('cookwise-lite', [
    '--strict-seo',
    '--min-section-words',
    '0',
    '--json',
  ])
  expect(code).toBe(0)

  const report = JSON.parse(out) as {
    content: { files: number; findings: Array<{ source: string; code: string }> }
  }
  expect(report.content.files).toBe(6)
  expect(report.content.findings.filter((finding) => finding.source === 'seo')).toEqual([])
})

test('check passes the contentbit-site-shaped fixture', async () => {
  const { code } = await checkFixture('contentbit-site-lite', [
    '--strict-seo',
    '--min-section-words',
    '0',
  ])
  expect(code).toBe(0)
})
