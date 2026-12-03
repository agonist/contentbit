import { lstat, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { expect, test } from 'vitest'

import { run } from '../run'
import { fakeIo } from '../run.test'
import { tempDir } from '../../../../test/temp-dir.js'

/** What 1.x guidance taught and 2.0 guidance must not: removed commands, frontmatter links, the 1.x release. */
const ONE_X = /contentbit (links|stats|snapshot|brief|validate|instructions)\b|linksTo|@latest/

async function project(files: Record<string, string> = {}): Promise<string> {
  const dir = await tempDir('cb-agents-')
  for (const [name, content] of Object.entries(files)) {
    await mkdir(dirname(join(dir, name)), { recursive: true })
    await writeFile(join(dir, name), content, 'utf8')
  }
  return dir
}

const scripts = JSON.stringify({
  scripts: {
    build: 'astro build',
    'content:check': 'contentbit check',
    'content:context': 'contentbit context',
  },
})

async function guidance(files: Record<string, string>) {
  const dir = await project({ '.claude/settings.json': '{}', ...files })
  const io = fakeIo()
  expect(await run(['agents', '--cwd', dir], io)).toBe(0)
  const read = (path: string) => readFile(join(dir, path), 'utf8')
  return {
    dir,
    out: io.out.join('\n'),
    agentsMd: await read('AGENTS.md'),
    author: await read('.claude/skills/contentbit-author/SKILL.md'),
    audit: await read('.claude/skills/contentbit-audit/SKILL.md'),
  }
}

test("the guidance teaches the check loop with the project's scripts and package manager", async () => {
  const { agentsMd, author, audit, out } = await guidance({
    'package.json': scripts,
    'pnpm-lock.yaml': '',
  })
  expect(agentsMd).toMatch(/^<!-- contentbit:start -->\n[\s\S]*\n<!-- contentbit:end -->\n$/)
  for (const text of [agentsMd, author]) {
    expect(text).toContain('Run `pnpm run content:check`.')
    expect(text).toContain('`pnpm run content:context <page>`')
    expect(text).toContain('rebuild with `pnpm run build`')
    expect(text).toContain('`nav a on 6 pages`')
    expect(text).toContain('Write links as ordinary Markdown links')
  }
  expect(audit).toContain('Run `pnpm run content:context` for the site.')
  for (const text of [agentsMd, author, audit]) {
    expect(text).not.toMatch(ONE_X)
    expect(text).not.toMatch(/blocks|:::|contentbit-guide/)
    expect(text).not.toContain('{{')
  }
  expect(author).toMatch(/^version: 10$/m)
  expect(audit).toMatch(/^version: 10$/m)
  expect(out).toContain('https://contentbit.dev/docs/guides/agents')
})

test('a project that defines blocks gets one line that sends the agent to its block guide', async () => {
  const { agentsMd, author, audit } = await guidance({
    'package.json': scripts,
    'contentbit.config.mjs':
      "export default { content: 'content/**/*.md', registry: './blocks/registry.ts' }",
    'contentbit-guide.md': '# Content block authoring rules\n',
  })
  const line =
    'This project defines typed blocks (`:::name{props}`). Read `contentbit-guide.md` before you write or change one.'
  expect(agentsMd).toContain(`${line}\n\n<!-- contentbit:end -->`)
  expect(author.endsWith(`${line}\n`)).toBe(true)
  expect(audit).not.toContain('contentbit-guide')
})

test('a project that uses the generic blocks without a registry gets the line, which names the command that prints the guide when no guide is saved', async () => {
  const { agentsMd, author } = await guidance({
    'package.json': scripts,
    'pnpm-lock.yaml': '',
    'contentbit.config.mjs': "export default { content: 'content/**/*.md', genericBlocks: true }",
  })
  const line =
    'This project defines typed blocks (`:::name{props}`). Run `pnpm exec contentbit instructions` and read the guide it prints before you write or change one.'
  expect(agentsMd).toContain(`${line}\n\n<!-- contentbit:end -->`)
  expect(author.endsWith(`${line}\n`)).toBe(true)
})

test('a config that neither names a registry nor sets genericBlocks: true gets no line about blocks, as check reports no block finding there', async () => {
  const { agentsMd, author } = await guidance({
    'package.json': scripts,
    'contentbit.config.mjs': "export default { content: 'content/**/*.md' }",
  })
  for (const text of [agentsMd, author]) expect(text).not.toMatch(/blocks|:::|contentbit-guide/)
})

test('a second run changes no file and says so', async () => {
  const { dir, agentsMd } = await guidance({ 'package.json': scripts })

  const io = fakeIo()
  expect(await run(['agents', '--cwd', dir], io)).toBe(0)

  expect(io.out.join('\n')).toContain('unchanged: AGENTS.md (contentbit block)')
  expect(await readFile(join(dir, 'AGENTS.md'), 'utf8')).toBe(agentsMd)
})

test('without the scripts, the guidance runs the installed CLI through the package manager', async () => {
  const { agentsMd } = await guidance({ 'package.json': '{}', 'package-lock.json': '{}' })
  expect(agentsMd).toContain('Run `npx contentbit check`.')
  expect(agentsMd).toContain('`npx contentbit context <page>`')
  expect(agentsMd).toContain("rebuild with the site's build command")
})

test('a config that does not load leaves blocks out and says so', async () => {
  const { agentsMd, out } = await guidance({
    'package.json': scripts,
    'contentbit.config.mjs':
      "import 'not-installed'\nexport default { registry: './blocks/registry.ts' }",
  })
  expect(agentsMd).not.toContain('contentbit-guide.md')
  expect(out).toMatch(
    /note: the contentbit config did not load \(.*not-installed.*\), so the guidance leaves blocks out\. Run contentbit agents again once it loads\./,
  )
})

test('creates AGENTS.md with a fenced contentbit block', async () => {
  const dir = await project()
  const io = fakeIo()
  expect(await run(['agents', '--cwd', dir], io)).toBe(0)
  const agentsMd = await readFile(join(dir, 'AGENTS.md'), 'utf8')
  expect(agentsMd).toContain('<!-- contentbit:start -->')
  expect(agentsMd).toContain('<!-- contentbit:end -->')
  expect(io.out.join('\n')).toContain('created: AGENTS.md (contentbit block)')
})

test('preserves user content around the block and is idempotent', async () => {
  const dir = await project()
  await writeFile(join(dir, 'AGENTS.md'), '# My project\n\nUser notes.\n', 'utf8')
  await run(['agents', '--cwd', dir], fakeIo())
  await run(['agents', '--cwd', dir], fakeIo())
  const agentsMd = await readFile(join(dir, 'AGENTS.md'), 'utf8')
  expect(agentsMd).toContain('# My project')
  expect(agentsMd).toContain('User notes.')
  expect(agentsMd.match(/<!-- contentbit:start -->/g)).toHaveLength(1)
})

test('replaces a stale block between markers', async () => {
  const dir = await project()
  await writeFile(
    join(dir, 'AGENTS.md'),
    'before\n\n<!-- contentbit:start -->\nold stale content\n<!-- contentbit:end -->\n\nafter\n',
    'utf8',
  )
  await run(['agents', '--cwd', dir], fakeIo())
  const agentsMd = await readFile(join(dir, 'AGENTS.md'), 'utf8')
  expect(agentsMd).not.toContain('old stale content')
  expect(agentsMd).toContain('before')
  expect(agentsMd).toContain('after')
  expect(agentsMd).toContain('contentbit check')
})

test('installs Claude Code skills when .claude/ exists', async () => {
  const dir = await project()
  await mkdir(join(dir, '.claude'))
  const io = fakeIo()
  expect(await run(['agents', '--cwd', dir], io)).toBe(0)
  const author = await readFile(join(dir, '.claude/skills/contentbit-author/SKILL.md'), 'utf8')
  expect(author).toContain('name: contentbit-author')
  const audit = await readFile(join(dir, '.claude/skills/contentbit-audit/SKILL.md'), 'utf8')
  expect(audit).toContain('name: contentbit-audit')
  expect(io.out.join('\n')).toContain('installed: .claude/skills/contentbit-author/SKILL.md')
})

test('skips Claude Code skills when .claude/ is absent', async () => {
  const dir = await project()
  const io = fakeIo()
  await run(['agents', '--cwd', dir], io)
  await expect(
    readFile(join(dir, '.claude/skills/contentbit-author/SKILL.md'), 'utf8'),
  ).rejects.toThrow()
  expect(io.out.join('\n')).toContain(
    'skipped: .claude/skills (no .claude directory — pass --claude to create it)',
  )
})

test('--claude forces skill install without a .claude/ directory', async () => {
  const dir = await project()
  const io = fakeIo()
  await run(['agents', '--claude', '--cwd', dir], io)
  await expect(
    readFile(join(dir, '.claude/skills/contentbit-author/SKILL.md'), 'utf8'),
  ).resolves.toContain('contentbit-author')
  expect(io.out.join('\n')).toContain('restart your Claude Code session so skills are picked up.')
})

test('--claude writes a CLAUDE.md that imports AGENTS.md, since Claude Code reads only CLAUDE.md', async () => {
  const dir = await project()
  const io = fakeIo()
  await run(['agents', '--claude', '--cwd', dir], io)
  await expect(readFile(join(dir, 'CLAUDE.md'), 'utf8')).resolves.toBe('@AGENTS.md\n')
  expect(io.out.join('\n')).toContain('created: CLAUDE.md (@AGENTS.md import)')
})

test("--claude adds the import to the end of a person's CLAUDE.md once, and keeps their text", async () => {
  const mine = '# Bakery\n\nUse British spelling in posts.'
  const dir = await project({ 'CLAUDE.md': mine })
  const io = fakeIo()
  await run(['agents', '--claude', '--cwd', dir], io)
  await run(['agents', '--claude', '--cwd', dir], io)
  await expect(readFile(join(dir, 'CLAUDE.md'), 'utf8')).resolves.toBe(`${mine}\n\n@AGENTS.md\n`)
  expect(io.out.filter((line) => line.includes('CLAUDE.md'))).toEqual([
    'updated: CLAUDE.md (@AGENTS.md import)',
  ])
})

test.each([
  ['imports AGENTS.md already', 'Read the rules.\nSee @./AGENTS.md for the site.\n'],
  ['holds the contentbit block', '<!-- contentbit:start -->\nold\n<!-- contentbit:end -->\n'],
])('--claude leaves a CLAUDE.md that %s as it is', async (_, text) => {
  const dir = await project({ 'CLAUDE.md': text })
  await run(['agents', '--claude', '--cwd', dir], fakeIo())
  await expect(readFile(join(dir, 'CLAUDE.md'), 'utf8')).resolves.toBe(text)
})

test('without the AGENTS.md block, --claude writes no CLAUDE.md', async () => {
  const dir = await project()
  await run(['agents', '--claude', '--no-agents-md', '--cwd', dir], fakeIo())
  await expect(readFile(join(dir, 'CLAUDE.md'), 'utf8')).rejects.toThrow()
})

test('init --claude writes the CLAUDE.md import with the AGENTS.md block', async () => {
  const dir = await project({ 'package.json': scripts })
  const io = fakeIo()
  expect(await run(['init', '-y', '--no-install', '--claude', '--cwd', dir], io)).toBe(0)
  await expect(readFile(join(dir, 'CLAUDE.md'), 'utf8')).resolves.toBe('@AGENTS.md\n')
  await expect(readFile(join(dir, 'AGENTS.md'), 'utf8')).resolves.toContain('contentbit:start')
})

test('--no-agents-md leaves AGENTS.md alone', async () => {
  const dir = await project()
  await run(['agents', '--claude', '--no-agents-md', '--cwd', dir], fakeIo())
  await expect(readFile(join(dir, 'AGENTS.md'), 'utf8')).rejects.toThrow()
})

test('re-running refreshes skill files in place', async () => {
  const dir = await project()
  await mkdir(join(dir, '.claude'))
  await run(['agents', '--cwd', dir], fakeIo())
  const skillPath = join(dir, '.claude/skills/contentbit-author/SKILL.md')
  await writeFile(skillPath, 'stale\n', 'utf8')
  await run(['agents', '--cwd', dir], fakeIo())
  await expect(readFile(skillPath, 'utf8')).resolves.toContain('contentbit-author')
})

test('agents --help describes agent-specific flags', async () => {
  const io = fakeIo()
  expect(await run(['agents', '--help'], io)).toBe(0)
  const out = io.out.join('\n')
  expect(out).toContain('install Claude Code skills and CLAUDE.md')
  expect(out).toContain('show agent integration status without writing files')
  expect(out).toContain('alias for --check')
  expect(out).toContain('skip writing the AGENTS.md contentbit block')
  expect(out).toContain('install guidance in another directory')
})

test('agents --check reports planned writes without changing files', async () => {
  const dir = await project()
  const io = fakeIo()
  expect(await run(['agents', '--check', '--claude', '--cwd', dir], io)).toBe(0)
  const out = io.out.join('\n')
  expect(out).toContain('would create: AGENTS.md (contentbit block)')
  expect(out).toContain('would install: .claude/skills/contentbit-author/SKILL.md')
  expect(out).toContain('would create: .claude/')
  expect(out).toContain('would create: CLAUDE.md (@AGENTS.md import)')
  await expect(readFile(join(dir, 'AGENTS.md'), 'utf8')).rejects.toThrow()
  await expect(readFile(join(dir, 'CLAUDE.md'), 'utf8')).rejects.toThrow()
  await expect(
    readFile(join(dir, '.claude/skills/contentbit-author/SKILL.md'), 'utf8'),
  ).rejects.toThrow()
})

test('agents --check reports stale installed skills with versions', async () => {
  const dir = await project()
  await mkdir(join(dir, '.claude/skills/contentbit-author'), { recursive: true })
  await writeFile(
    join(dir, '.claude/skills/contentbit-author/SKILL.md'),
    '---\nname: contentbit-author\nversion: 1\n---\n',
    'utf8',
  )
  const io = fakeIo()
  expect(await run(['agents', '--check', '--cwd', dir], io)).toBe(0)
  const out = io.out.join('\n')
  expect(out).toContain('stale: .claude/skills/contentbit-author/SKILL.md')
  expect(out).toContain('installed 1, package 10')
  expect(out).toContain('would install: .claude/skills/contentbit-audit/SKILL.md')
})

test('writes a root pointer when run from a monorepo package', async () => {
  const root = await project()
  await writeFile(
    join(root, 'package.json'),
    `${JSON.stringify({ private: true, workspaces: ['apps/*'] }, null, 2)}\n`,
    'utf8',
  )
  await writeFile(join(root, 'pnpm-workspace.yaml'), 'packages:\n  - apps/*\n', 'utf8')
  const app = join(root, 'apps/web')
  await mkdir(app, { recursive: true })
  await writeFile(join(app, 'package.json'), '{"name":"web"}\n', 'utf8')

  expect(await run(['agents', '--cwd', app], fakeIo())).toBe(0)
  await expect(readFile(join(root, 'AGENTS.md'), 'utf8')).resolves.toContain(
    'The site in `apps/web` uses contentbit. Before you change its pages, read `apps/web/AGENTS.md` and run its commands from `apps/web`.',
  )
})

async function monorepo(rootFiles: Record<string, string> = {}): Promise<string> {
  const root = await project({
    'package.json': '{ "private": true, "workspaces": ["apps/*"] }\n',
    'apps/web/package.json': '{ "name": "web" }\n',
    ...rootFiles,
  })
  return root
}

test("--claude in a monorepo package also imports AGENTS.md from the root's CLAUDE.md, once, and keeps its text", async () => {
  const root = await monorepo({ 'CLAUDE.md': '# Monorepo\n\nRun pnpm from the root.\n' })
  const app = join(root, 'apps/web')
  const io = fakeIo()
  await run(['agents', '--claude', '--cwd', app], io)
  await run(['agents', '--claude', '--cwd', app], io)

  await expect(readFile(join(root, 'CLAUDE.md'), 'utf8')).resolves.toBe(
    '# Monorepo\n\nRun pnpm from the root.\n\n@AGENTS.md\n',
  )
  await expect(readFile(join(root, 'AGENTS.md'), 'utf8')).resolves.toContain(
    'read `apps/web/AGENTS.md`',
  )
  await expect(readFile(join(app, 'CLAUDE.md'), 'utf8')).resolves.toBe('@AGENTS.md\n')
  expect(io.out.filter((line) => line.includes('CLAUDE.md'))).toEqual([
    'created: CLAUDE.md (@AGENTS.md import)',
    'updated: ../../CLAUDE.md (@AGENTS.md import)',
  ])
})

test('in a monorepo package, the root gets a CLAUDE.md with the Claude Code integration only', async () => {
  const root = await monorepo()
  const app = join(root, 'apps/web')
  await run(['agents', '--cwd', app], fakeIo())
  await expect(readFile(join(root, 'CLAUDE.md'), 'utf8')).rejects.toThrow()

  const check = fakeIo()
  await run(['agents', '--check', '--claude', '--cwd', app], check)
  expect(check.out).toContain('would create: ../../CLAUDE.md (@AGENTS.md import)')
  await run(['agents', '--claude', '--cwd', app], fakeIo())
  await expect(readFile(join(root, 'CLAUDE.md'), 'utf8')).resolves.toBe('@AGENTS.md\n')
  const again = fakeIo()
  await run(['agents', '--check', '--claude', '--cwd', app], again)
  expect(again.out).toContain('up-to-date: ../../CLAUDE.md (@AGENTS.md import)')
})

test("a root AGENTS.md that links to the root's CLAUDE.md stays a link, and CLAUDE.md gets the pointer", async () => {
  const root = await monorepo({ 'CLAUDE.md': '# Monorepo\n' })
  await symlink('CLAUDE.md', join(root, 'AGENTS.md'))
  await run(['agents', '--claude', '--cwd', join(root, 'apps/web')], fakeIo())

  expect((await lstat(join(root, 'AGENTS.md'))).isSymbolicLink()).toBe(true)
  const claudeMd = await readFile(join(root, 'CLAUDE.md'), 'utf8')
  expect(claudeMd).toMatch(
    /^# Monorepo\n\n<!-- contentbit:start -->\n[^]*apps\/web\/AGENTS\.md[^]*<!-- contentbit:end -->\n$/,
  )
})

test('agents --check reports guidance written for another package manager as stale', async () => {
  const dir = await project({ 'package.json': scripts, 'package-lock.json': '{}' })
  await run(['agents', '--claude', '--cwd', dir], fakeIo())
  const current = fakeIo()
  await run(['agents', '--check', '--cwd', dir], current)
  expect(current.out.join('\n')).toContain('up-to-date: AGENTS.md (contentbit block)')

  await rm(join(dir, 'package-lock.json'))
  await writeFile(join(dir, 'pnpm-lock.yaml'), '', 'utf8')
  const changed = fakeIo()
  await run(['agents', '--check', '--cwd', dir], changed)
  expect(changed.out.join('\n')).toContain('stale: AGENTS.md (contentbit block)')
  expect(changed.out.join('\n')).toContain(
    'stale: .claude/skills/contentbit-author/SKILL.md (installed 10, package 10)',
  )
})
