import { mkdir, realpath, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from 'vitest'

import { run } from '../run'
import { fakeIo } from '../run.test'
import { tempDir } from '../../../../test/temp-dir.js'

async function fixture(files: Record<string, string>): Promise<string> {
  const dir = await tempDir('cb-')
  for (const [name, content] of Object.entries(files)) {
    await mkdir(dirname(join(dir, name)), { recursive: true })
    await writeFile(join(dir, name), content, 'utf8')
  }
  return dir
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

test('valid files exit 0 with a summary', async () => {
  const dir = await fixture({ 'good.md': ':::callout{type="tip"}\nWeigh your flour.\n:::\n' })
  const io = fakeIo()
  expect(await run(['validate', join(dir, '*.md')], io)).toBe(0)
  expect(io.out.join('\n')).toContain('Validation')
  expect(io.out.join('\n')).toContain('Files     1')
  expect(io.out.join('\n')).toContain('Errors    0')
})

test('invalid files exit 1 and print formatted line-level diagnostics', async () => {
  const dir = await fixture({ 'bad.md': ':::comparison\n- only | two\n:::\n' })
  const io = fakeIo()
  expect(await run(['validate', join(dir, '*.md')], io)).toBe(1)
  const all = io.err.join('\n')
  expect(all).toContain('bad.md:1:1 error CB_PROPS_INVALID')
})

test('block syntax inside YAML frontmatter is not validated as content', async () => {
  const dir = await fixture({
    'fm.md': '---\ntitle: x\nsnippet: |\n  :::note\n---\n\nProse only.\n',
  })
  const io = fakeIo()
  expect(await run(['validate', join(dir, '*.md')], io)).toBe(0)
  expect(io.out.join('\n')).toContain('Errors    0')
})

test('--strict-warnings turns warnings into failures', async () => {
  const dir = await fixture({ 'warn.md': 'hello\n:::\nworld\n' }) // stray close => warning
  const io = fakeIo()
  expect(await run(['validate', join(dir, '*.md')], io)).toBe(0)
  expect(await run(['validate', join(dir, '*.md'), '--strict-warnings'], fakeIo())).toBe(1)
})

test('a custom --registry module adds blocks', async () => {
  // Bare specifier "@contentbit/core" can't resolve from /tmp; use a file URL
  // of the built core package dist instead (requires `pnpm --filter @contentbit/core build`).
  const coreUrl = pathToFileURL(
    join(new URL('../../..', import.meta.url).pathname, 'core/dist/index.js'),
  ).href
  const dir = await fixture({
    'custom.md': ':::shout\nHEY\n:::\n',
    'registry.mjs': `
import { defineBlock, markdownBody } from "${coreUrl}";
export default [
  defineBlock({
    name: "shout",
    description: "Shouts.",
    content: markdownBody(),
    authoring: { useWhen: [], avoidWhen: [], example: "" },
  }),
];
`,
  })
  const io = fakeIo()
  expect(
    await run(['validate', join(dir, 'custom.md'), '--registry', join(dir, 'registry.mjs')], io),
  ).toBe(0)
})

test('--no-generic-blocks lets a registry own generic block names', async () => {
  const coreUrl = pathToFileURL(
    join(new URL('../../..', import.meta.url).pathname, 'core/dist/index.js'),
  ).href
  const dir = await fixture({
    'custom.md': ':::quick-ref\nProject-owned quick reference content.\n:::\n',
    'registry.mjs': `
import { defineBlock, markdownBody } from "${coreUrl}";
export default [
  defineBlock({
    name: "quick-ref",
    description: "Project quick reference.",
    content: markdownBody(),
    authoring: { useWhen: [], avoidWhen: [], example: "" },
  }),
];
`,
  })

  const duplicate = fakeIo()
  expect(
    await run(
      ['validate', join(dir, 'custom.md'), '--registry', join(dir, 'registry.mjs')],
      duplicate,
    ),
  ).toBe(1)
  expect(duplicate.err.join('\n')).toContain('Duplicate block "quick-ref"')

  const owned = fakeIo()
  expect(
    await run(
      [
        'validate',
        join(dir, 'custom.md'),
        '--registry',
        join(dir, 'registry.mjs'),
        '--no-generic-blocks',
      ],
      owned,
    ),
  ).toBe(0)
  expect(owned.out.join('\n')).toContain('Errors    0')
})

test('no matching files exits 2', async () => {
  const dir = await fixture({})
  expect(await run(['validate', join(dir, '*.md')], fakeIo())).toBe(2)
})

test('validate fails on a dangling internal link', async () => {
  const dir = await fixture({
    'a.md': '---\nslug: a\nlinksTo:\n  - missing\n---\n\nProse.\n',
  })
  const io = fakeIo()
  expect(await run(['validate', join(dir, '*.md')], io)).toBe(1)
  expect(io.err.join('\n')).toContain('CB_LINK_UNRESOLVED')
})

test('validate ignores link checks when no file declares a slug', async () => {
  const dir = await fixture({ 'a.md': '---\ntitle: just prose\n---\n\nProse.\n' })
  const io = fakeIo()
  expect(await run(['validate', join(dir, '*.md')], io)).toBe(0)
  expect(io.err.join('\n')).not.toContain('CB_LINK')
})

test('validate keeps the integrity warnings of check out of the syntax gate', async () => {
  const dir = await fixture({
    'a.md': '---\nslug: a\n---\n\n# A\n\n### Skipped a level\n',
  })
  const io = fakeIo()
  expect(await run(['validate', join(dir, '*.md')], io)).toBe(0)
  expect(io.err.join('\n')).not.toContain('CB_HEADING_LEVEL_SKIPPED')
})

test('validate with no globs reuses the nearest package content:check script', async () => {
  const dir = await fixture({
    'package.json': JSON.stringify({
      scripts: { 'content:check': 'contentbit validate "content/**/*.md"' },
    }),
    'content/post.md': ':::callout{type="tip"}\nWeigh your flour.\n:::\n',
  })
  const nested = join(dir, 'apps/web')
  await mkdir(nested, { recursive: true })

  const io = fakeIo()
  await withCwd(nested, async () => {
    expect(await run(['validate'], io)).toBe(0)
  })
  expect(io.out.join('\n')).toContain('Files     1')
})

test('validate with no globs uses the nearest contentbit config', async () => {
  const dir = await fixture({
    'contentbit.config.mjs': `export default { content: ["articles/**/*.md"] }`,
    'articles/post.md': ':::callout{type="tip"}\nWeigh your flour.\n:::\n',
  })
  const nested = join(dir, 'apps/web')
  await mkdir(nested, { recursive: true })

  const io = fakeIo()
  await withCwd(nested, async () => {
    expect(await run(['validate'], io)).toBe(0)
  })
  expect(io.out.join('\n')).toContain('Files     1')
})

test('a relative --registry resolves against the current directory, with or without globs', async () => {
  const coreUrl = pathToFileURL(
    join(new URL('../../..', import.meta.url).pathname, 'core/dist/index.js'),
  ).href
  const dir = await fixture({
    'contentbit.config.mjs': `export default { content: ["content/**/*.md"] }`,
    'content/a.md': ':::shout\nHEY\n:::\n',
    'blocks/registry.mjs': `
import { defineBlock, markdownBody } from "${coreUrl}";
export default [
  defineBlock({
    name: "shout",
    description: "Shouts.",
    content: markdownBody(),
    authoring: { useWhen: [], avoidWhen: [], example: "" },
  }),
];
`,
  })

  await withCwd(join(dir, 'content'), async () => {
    expect(await run(['validate', '--registry', '../blocks/registry.mjs'], fakeIo())).toBe(0)
    expect(await run(['validate', 'a.md', '--registry', '../blocks/registry.mjs'], fakeIo())).toBe(
      0,
    )
  })
})

test('a missing registry module is an input error, not a crash', async () => {
  const dir = await realpath(
    await fixture({
      'contentbit.config.mjs': `export default { content: ["content/**/*.md"], registry: "./gone.mjs" }`,
      'content/a.md': 'Prose.\n',
    }),
  )

  const flag = fakeIo()
  await withCwd(join(dir, 'content'), async () => {
    expect(await run(['validate', 'a.md', '--registry', './missing.mjs'], flag)).toBe(2)
  })
  expect(flag.err.join('\n')).toContain(join(dir, 'content/missing.mjs'))
  expect(flag.err.join('\n')).not.toContain('Cannot find module')

  const configured = fakeIo()
  await withCwd(dir, async () => {
    expect(await run(['validate'], configured)).toBe(2)
  })
  expect(configured.err.join('\n')).toContain(join(dir, 'gone.mjs'))
})

async function validate(files: Record<string, string>, args: string[] = []) {
  const dir = await fixture(files)
  const io = fakeIo()
  const code = await run(['validate', join(dir, '*.md'), ...args], io)
  return { code, err: io.err.join('\n') }
}

test('a block body shorter than its content model allows is a warning', async () => {
  const result = await validate({ 'short.md': ':::callout\nToo short\n:::\n' })
  expect(result.code).toBe(0)
  expect(result.err).toContain('short.md:1:1 warning CB_BODY_LENGTH')
})

test('a list line without the marker its block expects is a warning, and the block skips it', async () => {
  const result = await validate({ 'steps.md': ':::steps\n1. Mix\n2. Rest\n- Bake\n:::\n' })
  expect(result.code).toBe(0)
  expect(result.err).toContain('steps.md:4:1 warning CB_ITEM_SYNTAX')
})

test('loose text between the children of a container block is a warning', async () => {
  const result = await validate({
    'tabs.md': ':::tabs\nLoose text.\n::tab{title="A"}\nOne\n::tab{title="B"}\nTwo\n:::\n',
  })
  expect(result.code).toBe(0)
  expect(result.err).toContain('tabs.md:2:1 warning CB_UNEXPECTED_CONTENT')
})

test('a container block without a child block its definition requires fails', async () => {
  const coreUrl = pathToFileURL(
    join(new URL('../../..', import.meta.url).pathname, 'core/dist/index.js'),
  ).href
  const dir = await fixture({
    'recipe.md': ':::recipe\n::ingredient\nFlour\n:::\n',
    'registry.mjs': `
import { childBlocks, defineBlock, markdownBody } from "${coreUrl}";
const authoring = { useWhen: [], avoidWhen: [], example: "" };
export default [
  defineBlock({ name: "recipe", description: "A recipe.", content: childBlocks({ allowed: ["ingredient", "method"], required: ["method"] }), authoring }),
  defineBlock({ name: "ingredient", description: "An ingredient.", childOnly: true, content: markdownBody(), authoring }),
  defineBlock({ name: "method", description: "The method.", childOnly: true, content: markdownBody(), authoring }),
];
`,
  })
  const io = fakeIo()
  expect(
    await run(['validate', join(dir, '*.md'), '--registry', join(dir, 'registry.mjs')], io),
  ).toBe(1)
  expect(io.err.join('\n')).toContain('recipe.md:1:1 error CB_CHILD_MISSING')
})

test('an alias that another file declares, or that is the slug of a page, fails', async () => {
  const result = await validate({
    'bread.md': '---\nslug: bread\naliases:\n  - loaf\n---\n\nBread.\n',
    'rye.md': '---\nslug: rye\naliases:\n  - loaf\n  - bread\n---\n\nRye.\n',
  })
  expect(result.code).toBe(1)
  expect(result.err).toContain(
    'rye.md:1:1 error CB_ALIAS_CONFLICT\n  alias "loaf" already declared by',
  )
  expect(result.err).toContain(
    'rye.md:1:1 error CB_ALIAS_CONFLICT\n  alias "bread" collides with an existing page identity',
  )
})

test('with links resolved by key, a file with a slug and no key fails', async () => {
  const result = await validate(
    {
      'bread.md': '---\nslug: bread\nkey: bread\n---\n\nBread.\n',
      'rye.md': '---\nslug: rye\n---\n\nRye.\n',
    },
    ['--link-resolve', 'same-locale-key'],
  )
  expect(result.code).toBe(1)
  expect(result.err).toContain('rye.md:1:1 error CB_KEY_MISSING')
  expect(result.err).not.toContain('bread.md:1:1 error CB_KEY_MISSING')
})
