import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { expect, test } from 'vitest'

import {
  loadContentProject,
  loadRegistry,
  ProjectLoadError,
  resolveContentFiles,
} from './content.js'
import { tempDir } from '../../../test/temp-dir.js'

async function fixture(files: Record<string, string>): Promise<string> {
  const dir = await tempDir('cb-project-')
  for (const [name, content] of Object.entries(files)) {
    const path = join(dir, name)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, content, 'utf8')
  }
  return dir
}

test('resolveContentFiles reports empty inputs as project load errors', async () => {
  await expect(resolveContentFiles([], 'check')).rejects.toMatchObject({
    exitCode: 2,
    message: 'check: provide at least one file or glob.',
  })
  await expect(resolveContentFiles([], 'check')).rejects.toBeInstanceOf(ProjectLoadError)
})

test('resolveContentFiles never reads Markdown inside node_modules', async () => {
  const dir = await fixture({
    'index.md': '# Home\n',
    'node_modules/some-package/README.md': '# Some package\n',
  })

  await expect(resolveContentFiles(['**/*.md'], 'check', { cwd: dir })).resolves.toEqual([
    join(dir, 'index.md'),
  ])
})

test('loadContentProject resolves cwd-relative globs into a content project scan', async () => {
  const dir = await fixture({
    'content/a.md': `---
slug: alpha
---

# Alpha

Useful body.
`,
  })

  const project = await loadContentProject({
    cmd: 'check',
    positionals: ['content/*.md'],
    cwd: dir,
    includeGenericBlocks: true,
  })

  expect(project.files).toEqual([join(dir, 'content/a.md')])
  expect(project.sources[0]?.source).toContain('# Alpha')
  expect(project.scan.files).toHaveLength(1)
  expect(project.scan.linkGraph).toMatchObject({ pages: 1, links: 0, orphans: 1 })
})

test('loadContentProject can intentionally scan an empty planned project', async () => {
  const project = await loadContentProject({
    cmd: 'brief',
    positionals: [],
    includeGenericBlocks: true,
    allowEmpty: true,
  })

  expect(project.files).toEqual([])
  expect(project.scan.files).toEqual([])
})

test('loadRegistry reads an edited registry module on the next load', async () => {
  const dir = await fixture({ 'blocks/registry.mjs': "export default [{ name: 'first' }]\n" })
  const load = async () =>
    (await loadRegistry('blocks/registry.mjs', { cwd: dir, includeGenericBlocks: false }))
      .all()
      .map((block) => block.name)

  expect(await load()).toEqual(['first'])
  await writeFile(join(dir, 'blocks/registry.mjs'), "export default [{ name: 'second' }]\n")
  expect(await load()).toEqual(['second'])
})

test('loadRegistry evaluates an unchanged registry module once', async () => {
  const dir = await fixture({
    'blocks/registry.mjs': `globalThis.cbRegistryEvaluations = (globalThis.cbRegistryEvaluations ?? 0) + 1
export default []
`,
  })
  const globals = globalThis as { cbRegistryEvaluations?: number }
  delete globals.cbRegistryEvaluations

  for (let load = 0; load < 3; load++) await loadRegistry('blocks/registry.mjs', { cwd: dir })
  expect(globals.cbRegistryEvaluations).toBe(1)
})

test('a registry module that does not default-export a list of blocks is an input error', async () => {
  const dir = await fixture({
    'one-block.mjs': "export default { name: 'quote' }\n",
    'named.mjs': "export const blocks = [{ name: 'quote' }]\n",
  })

  for (const file of ['one-block.mjs', 'named.mjs']) {
    const loading = loadRegistry(file, { cwd: dir })
    await expect(loading).rejects.toBeInstanceOf(ProjectLoadError)
    await expect(loading).rejects.toMatchObject({ exitCode: 2 })
  }
})
