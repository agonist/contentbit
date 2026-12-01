import { mkdir, mkdtemp, realpath, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { assert, expect, test, vi } from 'vitest'

import { run } from '../run'
import { fakeIo } from '../run.test'

const studioMock = vi.hoisted(() => ({
  startStudio: vi.fn(),
}))

vi.mock('@contentbit/studio', () => ({
  startStudio: studioMock.startStudio,
}))

vi.mock('import-meta-resolve', () => ({
  resolve: () => {
    throw Object.assign(new Error("Cannot find package '@contentbit/studio'"), {
      code: 'ERR_MODULE_NOT_FOUND',
    })
  },
}))

async function writeFixture(dir: string, files: Record<string, string>): Promise<void> {
  for (const [name, content] of Object.entries(files)) {
    await mkdir(dirname(join(dir, name)), { recursive: true })
    await writeFile(join(dir, name), content, 'utf8')
  }
}

async function withCwd<T>(cwd: string, fn: () => Promise<T>): Promise<T> {
  const previous = process.cwd()
  process.chdir(cwd)
  try {
    return await fn()
  } finally {
    process.chdir(previous)
  }
}

test('studio exits 2 with neither Markdown nor a build to show', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'cb-studio-cli-'))
  const io = fakeIo()
  const starts = studioMock.startStudio.mock.calls.length
  expect(await withCwd(dir, () => run(['studio', '--no-open'], io))).toBe(2)
  expect(io.err.join('\n')).toBe(
    'studio: nothing to show. No build folder in dist/client, dist, out, build, _site or public, and no Markdown files from a contentbit config. Build the site first or pass its folder: contentbit studio --build <folder>',
  )
  expect(studioMock.startStudio.mock.calls.length).toBe(starts)
})

test('studio starts on a build with no Markdown, and forwards --build and --origin', async () => {
  studioMock.startStudio.mockResolvedValue({
    url: 'http://127.0.0.1:3030',
    close: async () => {},
    closed: Promise.resolve(),
  })
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'cb-studio-cli-')))
  await writeFixture(dir, { 'dist/index.html': '<title>Home</title>', 'site/index.html': '' })

  await withCwd(dir, async () => {
    expect(await run(['studio', '--no-open'], fakeIo())).toBe(0)
    expect(studioMock.startStudio).toHaveBeenLastCalledWith(
      expect.objectContaining({ globs: [], build: undefined, origin: undefined }),
    )

    const flags = ['--build', 'site', '--origin', 'https://bakery.example/blog/']
    expect(await run(['studio', ...flags, '--no-open'], fakeIo())).toBe(0)
    expect(studioMock.startStudio).toHaveBeenLastCalledWith(
      expect.objectContaining({ build: join(dir, 'site'), origin: 'https://bakery.example' }),
    )

    const io = fakeIo()
    expect(await run(['studio', '--origin', 'bakery.example', '--no-open'], io)).toBe(2)
    expect(io.err.join('\n')).toBe(
      'studio: --origin must be an absolute http or https URL, not "bakery.example".',
    )
  })
})

test('studio forwards the site section of the contentbit config', async () => {
  studioMock.startStudio.mockResolvedValue({
    url: 'http://127.0.0.1:3030',
    close: async () => {},
    closed: Promise.resolve(),
  })
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'cb-studio-cli-')))
  await writeFixture(dir, {
    'contentbit.config.mjs':
      "export default { content: 'content/*.md', site: { build: 'site', draftField: 'hidden' } };\n",
    'site/index.html': '<title>Home</title>',
  })

  await withCwd(dir, async () => {
    expect(await run(['studio', '--no-open'], fakeIo())).toBe(0)
  })
  expect(studioMock.startStudio).toHaveBeenLastCalledWith(
    expect.objectContaining({
      cwd: dir,
      globs: ['content/*.md'],
      site: { buildPath: join(dir, 'site'), draftField: 'hidden' },
    }),
  )
})

test('studio exits 2 when no files match', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'cb-studio-cli-'))
  const io = fakeIo()
  expect(await run(['studio', join(dir, '*.md'), '--no-open'], io)).toBe(2)
  expect(io.err.join('\n')).toContain('no files matched')
})

test('studio validates port input before starting the server', async () => {
  const io = fakeIo()
  expect(await run(['studio', 'content/**/*.md', '--port', 'nope'], io)).toBe(2)
  expect(io.err.join('\n')).toContain('--port must be an integer')
})

test('studio warns when it listens beyond the loopback interface', async () => {
  studioMock.startStudio.mockResolvedValue({
    url: 'http://0.0.0.0:3030/',
    close: async () => {},
    closed: Promise.resolve(),
  })
  const dir = await mkdtemp(join(tmpdir(), 'cb-studio-cli-'))
  await writeFile(join(dir, 'a.md'), 'Prose.\n', 'utf8')
  // Run in the folder: an absolute glob from elsewhere lists the system temp folder, which holds
  // the folders of every test run, and took about 130 ms a run on a machine that runs the tests.
  const start = async (host?: string) => {
    const io = fakeIo()
    const args = ['studio', '*.md', '--no-open', ...(host ? ['--host', host] : [])]
    expect(await withCwd(dir, () => run(args, io))).toBe(0)
    return io.err.join('\n')
  }

  expect(await start('0.0.0.0')).toContain('Studio is reachable from your network')
  expect(await start('192.168.1.20')).toContain('Studio is reachable from your network')
  for (const host of [undefined, '127.0.0.1', '127.0.0.2', 'localhost', '::1', '[::1]']) {
    expect(await start(host)).toBe('')
  }
})

test('studio forwards page field and generic block flags, and has no --link-resolve, as check', async () => {
  studioMock.startStudio.mockResolvedValueOnce({
    url: 'http://127.0.0.1:3030',
    close: async () => {},
    closed: Promise.resolve(),
  })
  const dir = await mkdtemp(join(tmpdir(), 'cb-studio-cli-'))
  await writeFile(join(dir, 'a.md'), '---\nslug: a\n---\n\nProse.\n', 'utf8')

  const io = fakeIo()
  expect(
    await run(
      ['studio', join(dir, '*.md'), '--no-open', '--no-generic-blocks', '--key-field', 'id'],
      io,
    ),
  ).toBe(0)

  expect(studioMock.startStudio).toHaveBeenCalledWith(
    expect.objectContaining({
      includeGenericBlocks: false,
      open: false,
      linkOptions: { keyField: 'id' },
    }),
  )

  const unknown = fakeIo()
  expect(
    await run(['studio', join(dir, '*.md'), '--link-resolve', 'same-locale-key'], unknown),
  ).toBe(2)
  expect(unknown.err.join('\n')).toContain("Unknown option '--link-resolve'")
})

test('studio with no globs reuses package script defaults from nested cwd', async () => {
  studioMock.startStudio.mockResolvedValueOnce({
    url: 'http://127.0.0.1:3030',
    close: async () => {},
    closed: Promise.resolve(),
  })
  const dir = await mkdtemp(join(tmpdir(), 'cb-studio-cli-'))
  await writeFixture(dir, {
    'package.json': JSON.stringify({
      scripts: {
        'content:check':
          'contentbit validate "content/**/*.md" --registry ./blocks/registry.mjs --no-generic-blocks',
      },
    }),
    'content/a.md': 'Prose.\n',
    'blocks/registry.mjs': 'export default [];\n',
  })
  const nested = join(dir, 'src')
  await mkdir(nested, { recursive: true })

  await withCwd(nested, async () => {
    expect(await run(['studio', '--no-open'], fakeIo())).toBe(0)
  })

  const resolvedDir = await realpath(dir)
  expect(studioMock.startStudio).toHaveBeenCalledWith(
    expect.objectContaining({
      cwd: resolvedDir,
      globs: ['content/**/*.md'],
      registryPath: './blocks/registry.mjs',
      includeGenericBlocks: false,
    }),
  )
})

test('studio forwards an explicit SEO config when project defaults disable SEO', async () => {
  studioMock.startStudio.mockResolvedValue({
    url: 'http://127.0.0.1:3030',
    close: async () => {},
    closed: Promise.resolve(),
  })
  const dir = await mkdtemp(join(tmpdir(), 'cb-studio-cli-'))
  await writeFixture(dir, {
    'contentbit.config.mjs': 'export default { content: ["content/*.md"], seo: false };\n',
    'explicit-seo.mjs': 'export default { pageTypes: {} };\n',
    'content/a.md': 'Prose.\n',
  })

  const seoConfig = () => {
    const call = studioMock.startStudio.mock.lastCall
    assert(call, 'contentbit studio did not start Studio')
    return call[0].loadSeo()
  }

  await withCwd(dir, async () => {
    expect(await run(['studio', '--seo-config', './explicit-seo.mjs', '--no-open'], fakeIo())).toBe(
      0,
    )
    expect(await seoConfig()).toMatchObject({ config: { pageTypes: {} } })

    expect(
      await run(
        ['studio', '--seo-config', './explicit-seo.mjs', '--no-seo', '--no-open'],
        fakeIo(),
      ),
    ).toBe(0)
    expect(await seoConfig()).toEqual({})
  })
})
