import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'

import { run, type Io } from './run'

export function fakeIo(): Io & { out: string[]; err: string[] } {
  const out: string[] = []
  const err: string[] = []
  return {
    out,
    err,
    stdout: (s) => out.push(s),
    stderr: (s) => err.push(s),
    writeFile: async () => {},
  }
}

test('no command prints usage and exits 2', async () => {
  const io = fakeIo()
  expect(await run([], io)).toBe(2)
  expect(io.err.join('\n')).toContain('Usage:')
  expect(io.err.join('\n')).toContain('context       print what a built page or the site serves')
})

test('doctor exits 2 and names check, whatever flags it gets', async () => {
  for (const argv of [['doctor'], ['doctor', 'content/**/*.md', '--json', '--strict-seo']]) {
    const io = fakeIo()
    expect(await run(argv, io)).toBe(2)
    expect(io.out).toEqual([])
    expect(io.err).toEqual([
      'contentbit doctor is now contentbit check, and contentbit check --json replaces contentbit doctor --json.',
    ])
  }
})

test.each([
  [
    'links',
    "contentbit links was removed in 2.0. contentbit context lists every page's links in and out.",
  ],
  [
    'stats',
    "contentbit stats was removed in 2.0. contentbit context gives each page's outline and words.",
  ],
  ['snapshot', 'contentbit snapshot was removed in 2.0. Use contentbit context --json.'],
  [
    'brief',
    'contentbit brief was removed in 2.0. contentbit context <page> carries the brief as its contract.',
  ],
])(
  '%s exits 2 and names what in context replaced it, whatever flags it gets',
  async (name, message) => {
    for (const argv of [[name], [name, 'content/**/*.md', '--json', '--fix']]) {
      const io = fakeIo()
      expect(await run(argv, io)).toBe(2)
      expect(io.out).toEqual([])
      expect(io.err).toEqual([message])
    }
  },
)

test('unknown command prints usage and exits 2', async () => {
  for (const name of ['frobnicate', 'toString', 'constructor']) {
    const io = fakeIo()
    expect(await run([name], io)).toBe(2)
    expect(io.err.join('\n')).not.toContain('function')
  }
})

test('render on a missing file exits 1 with a clean error, no stack trace', async () => {
  const io = fakeIo()
  expect(await run(['render', '/nonexistent/nope.md'], io)).toBe(1)
  expect(io.err.join('\n')).toContain('contentbit render')
  expect(io.err.join('\n')).toContain('error ENOENT')
  expect(io.err.join('\n')).not.toContain('    at ') // no stack frames
})

test('validate with a bad --registry path exits 2 naming the missing module', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'cb-'))
  await writeFile(join(dir, 'a.md'), ':::callout{type="tip"}\nWeigh your flour.\n:::\n', 'utf8')
  const io = fakeIo()
  expect(
    await run(['validate', join(dir, '*.md'), '--registry', '/nonexistent/registry.mjs'], io),
  ).toBe(2)
  expect(io.err.join('\n')).toContain('/nonexistent/registry.mjs')
  expect(io.err.join('\n')).not.toContain('Cannot find module')
})

test('help prints usage and exits 0', async () => {
  const io = fakeIo()
  expect(await run(['help'], io)).toBe(0)
  expect(io.out.join('\n')).toContain('Usage: contentbit')
  expect(io.err).toEqual([])

  const command = fakeIo()
  expect(await run(['help', 'validate'], command)).toBe(0)
  expect(command.out.join('\n')).toContain('--registry <module>')
  expect(command.err).toEqual([])
})

test('usage and --help describe every command alike', async () => {
  const usage = fakeIo()
  await run([], usage)
  const help = fakeIo()
  await run(['--help'], help)
  const helpText = help.out.join('\n').replace(/\s+/g, ' ')
  const commands = usage.err.join('\n').split('Commands:\n')[1].split('\n\n')[0].split('\n')
  expect(commands.length).toBeGreaterThan(5)
  for (const line of commands) {
    const [, name, description] = line.match(/^ {2}(\S+) +(.+)$/) ?? []
    const words = description.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    expect(helpText).toMatch(new RegExp(` ${name}(?: \\[[^\\]]+\\])* ${words}`))
  }
})

test.each(['--version', '-V'])('%s prints the package version and exits 0', async (flag) => {
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  const io = fakeIo()
  expect(await run([flag], io)).toBe(0)
  expect(io.out).toEqual([pkg.version])
  expect(io.err).toEqual([])
})

test('an unrecognized flag is a usage error, so it exits 2 with a clean error', async () => {
  const io = fakeIo()
  expect(await run(['instructions', '--bogus-flag'], io)).toBe(2)
  expect(io.err.join('\n')).toContain('contentbit instructions')
  expect(io.err.join('\n')).toContain("error Unknown option '--bogus-flag'")
})

test('subcommand help explains options without requiring the website', async () => {
  const io = fakeIo()
  expect(await run(['check', '--help'], io)).toBe(0)
  const help = io.out.join('\n')
  expect(help).toContain('--seo-config <module>')
  expect(help).toContain('Load SEO contracts from this module')
  expect(help).toContain('--strict-seo')
  expect(help).toContain('Exit 1 when SEO warnings are present')
  expect(help).toContain('--watch')
  expect(help).toContain('Re-run when a content or build file changes')
})

test('enumerated options reject unknown values', async () => {
  const io = fakeIo()
  expect(await run(['instructions', '--audience', 'robot'], io)).toBe(2)
  expect(io.err.join('\n')).toContain('Allowed choices are llm, human')
})
