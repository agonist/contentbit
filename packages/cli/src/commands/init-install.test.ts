import type * as ChildProcess from 'node:child_process'
import { spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type * as Core from '@contentbit/core'
import { afterEach, expect, test, vi } from 'vitest'

import { initCommand } from './init'
import { tempDir } from '../../../../test/temp-dir.js'

vi.mock('@contentbit/core', async (importOriginal) => ({
  ...(await importOriginal<typeof Core>()),
  VERSION: '1.0.0-rc.0',
}))

vi.mock('node:child_process', async (importOriginal) => ({
  ...(await importOriginal<typeof ChildProcess>()),
  spawn: vi.fn(() => {
    const child = new EventEmitter()
    queueMicrotask(() => child.emit('close', 0))
    return child
  }),
}))

afterEach(() => vi.clearAllMocks())

const io = { stdout: () => {}, stderr: () => {}, writeFile }

async function withProject(
  pkg: object,
  files: Record<string, string>,
  body: (cwd: string) => Promise<void>,
): Promise<void> {
  const cwd = await tempDir('cb-init-install-')
  await writeFile(join(cwd, 'package.json'), JSON.stringify({ name: 'rc-consumer', ...pkg }))
  for (const [name, content] of Object.entries(files)) await writeFile(join(cwd, name), content)
  await body(cwd)
}

test('init installs contentbit alone, as a dev dependency at the CLI version', async () => {
  await withProject({}, { 'pnpm-lock.yaml': '' }, async (cwd) => {
    expect(await initCommand({ cwd, yes: true, noAgents: true }, io)).toBe(0)
    expect(spawn).toHaveBeenCalledTimes(1)
    expect(spawn).toHaveBeenCalledWith(
      'pnpm',
      ['add', '-D', 'contentbit@1.0.0-rc.0'],
      expect.objectContaining({ cwd }),
    )
  })
})

test('in a workspace folder, init installs with the package manager of the lockfile at the root', async () => {
  const root = await tempDir('cb-init-install-root-')
  await mkdir(join(root, '.git'))
  await writeFile(join(root, 'pnpm-lock.yaml'), '')
  const cwd = join(root, 'apps/web')
  await mkdir(cwd, { recursive: true })
  await writeFile(join(cwd, 'package.json'), JSON.stringify({ name: 'web' }))
  expect(await initCommand({ cwd, yes: true, noAgents: true }, io)).toBe(0)
  expect(spawn).toHaveBeenCalledWith(
    'pnpm',
    ['add', '-D', 'contentbit@1.0.0-rc.0'],
    expect.objectContaining({ cwd }),
  )
})

test.each(['react', 'astro', 'markdown'] as const)(
  'init --blocks installs matching RC packages for the %s target',
  async (target) => {
    await withProject({}, { 'pnpm-lock.yaml': '' }, async (cwd) => {
      const code = await initCommand(
        { cwd, blocks: true, target, yes: true, noAgents: true, noStyled: true },
        io,
      )
      expect(code).toBe(0)
      const renderer = target === 'markdown' ? [] : [`@contentbit/${target}@1.0.0-rc.0`]
      const prose = {
        react: ['react-markdown'],
        astro: ['@astrojs/markdown-satteri'],
        markdown: [],
      }[target]
      expect(spawn).toHaveBeenNthCalledWith(
        1,
        'pnpm',
        [
          'add',
          '@contentbit/core@1.0.0-rc.0',
          '@contentbit/blocks@1.0.0-rc.0',
          'zod@^4',
          ...renderer,
          ...prose,
        ],
        expect.objectContaining({ cwd }),
      )
      expect(spawn).toHaveBeenNthCalledWith(
        2,
        'pnpm',
        ['add', '-D', 'contentbit@1.0.0-rc.0', '@contentbit/studio@1.0.0-rc.0'],
        expect.objectContaining({ cwd }),
      )
      expect(spawn).toHaveBeenCalledTimes(2)
    })
  },
)

test.each([
  ['7.4.14', { '@astrojs/markdown-satteri': '^0.4.10' }, '@astrojs/markdown-satteri@^0.4.10'],
  ['6.3.0', { '@astrojs/markdown-remark': '7.2.0' }, '@astrojs/markdown-remark@7.2.0'],
])(
  'init --blocks on Astro %s installs the Markdown processor Astro renders with',
  async (version, dependencies, processor) => {
    await withProject(
      { dependencies: { astro: `^${version}` } },
      { 'pnpm-lock.yaml': '' },
      async (cwd) => {
        await mkdir(join(cwd, 'node_modules/astro'), { recursive: true })
        await writeFile(
          join(cwd, 'node_modules/astro/package.json'),
          JSON.stringify({ name: 'astro', version, dependencies }),
        )
        expect(
          await initCommand({ cwd, blocks: true, yes: true, noAgents: true, noStyled: true }, io),
        ).toBe(0)
        expect(spawn).toHaveBeenNthCalledWith(
          1,
          'pnpm',
          expect.arrayContaining(['@contentbit/astro@1.0.0-rc.0', processor]),
          expect.objectContaining({ cwd }),
        )
      },
    )
  },
)

test('init --blocks keeps the zod 4 a project has, and stops before installing over zod 3', async () => {
  await withProject({ dependencies: { zod: '^4.1.0' } }, {}, async (cwd) => {
    expect(
      await initCommand({ cwd, blocks: true, target: 'markdown', yes: true, noAgents: true }, io),
    ).toBe(0)
    expect(spawn).toHaveBeenNthCalledWith(
      1,
      expect.any(String),
      expect.not.arrayContaining([expect.stringMatching(/^zod/)]),
      expect.anything(),
    )
  })
  vi.clearAllMocks()

  const err: string[] = []
  await withProject({ dependencies: { zod: '^3.25.0' } }, {}, async (cwd) => {
    const code = await initCommand(
      { cwd, blocks: true, target: 'markdown', yes: true, noAgents: true },
      { ...io, stderr: (line) => err.push(line) },
    )
    expect(code).toBe(1)
    expect(spawn).not.toHaveBeenCalled()
    expect(existsSync(join(cwd, 'contentbit.config.ts'))).toBe(false)
  })
  expect(err).toEqual([
    'init: typed blocks define their props with zod 4, and this project has zod 3. Upgrade zod to 4, then run contentbit init --blocks again.',
  ])
})
