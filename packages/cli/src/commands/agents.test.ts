import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'

import { run } from '../run'
import { fakeIo } from '../run.test'

/** The commands 2.0 removed, which the guidance must never send an agent to. */
const REMOVED_COMMAND = /contentbit (links|stats|snapshot|brief)\b/

async function project(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'cb-agents-'))
}

test('creates AGENTS.md with a fenced contentbit block', async () => {
  const dir = await project()
  const io = fakeIo()
  expect(await run(['agents', '--cwd', dir], io)).toBe(0)
  const agentsMd = await readFile(join(dir, 'AGENTS.md'), 'utf8')
  expect(agentsMd).toContain('<!-- contentbit:start -->')
  expect(agentsMd).toContain('<!-- contentbit:end -->')
  // The block teaches the live-CLI loop, not baked-in schemas.
  expect(agentsMd).toContain('contentbit instructions --audience llm')
  expect(agentsMd).toContain('contentbit validate')
  expect(agentsMd).toContain('contentbit check')
  expect(agentsMd).toContain('contentbit context <page>')
  expect(agentsMd).not.toMatch(REMOVED_COMMAND)
  expect(agentsMd).toContain('keywords.primary')
  expect(io.out.join('\n')).toContain('AGENTS.md')
  expect(io.out.join('\n')).toContain('https://contentbit.dev/docs/guides/agents')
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
  expect(agentsMd).toContain('contentbit validate')
})

test('installs Claude Code skills when .claude/ exists', async () => {
  const dir = await project()
  await mkdir(join(dir, '.claude'))
  const io = fakeIo()
  expect(await run(['agents', '--cwd', dir], io)).toBe(0)
  const author = await readFile(join(dir, '.claude/skills/contentbit-author/SKILL.md'), 'utf8')
  expect(author).toContain('name: contentbit-author')
  expect(author).toContain('contentbit instructions --audience llm')
  expect(author).toContain('contentbit validate')
  expect(author).toContain('contentbit context <page>')
  expect(author).toContain('keywords.primary')
  const audit = await readFile(join(dir, '.claude/skills/contentbit-audit/SKILL.md'), 'utf8')
  expect(audit).toContain('name: contentbit-audit')
  expect(audit).toContain('contentbit check')
  expect(audit).toContain('contentbit context <page>')
  expect(`${author}${audit}`).not.toMatch(REMOVED_COMMAND)
  expect(io.out.join('\n')).toContain('contentbit-author')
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
  expect(out).toContain('create .claude/ if needed and install Claude Code skills')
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
  await expect(readFile(join(dir, 'AGENTS.md'), 'utf8')).rejects.toThrow()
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
  expect(out).toContain('installed 1, package 9')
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
    'content lives in apps/web; run contentbit commands from there',
  )
})
