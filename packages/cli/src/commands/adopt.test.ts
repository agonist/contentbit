import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from 'vitest'

import { run } from '../run'
import { fakeIo } from '../run.test'

async function fixture(files: Record<string, string>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'cb-adopt-'))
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

test('adopt is read-only and proposes config from an existing localized library', async () => {
  const dir = await fixture({
    'content/guides/en.md': `---
key: guides/getting-started
slug: getting-started
locale: en
title: Getting started
type: guide
---

# Getting started
`,
    'content/guides/fr.md': `---
key: guides/getting-started
slug: getting-started
locale: fr
title: Bien démarrer
type: guide
---

# Bien démarrer
`,
  })
  const io = fakeIo()

  expect(await withCwd(dir, () => run(['adopt', 'content/**/*.md', '--json'], io))).toBe(0)
  const report = JSON.parse(io.out.join('\n'))

  expect(report).toMatchObject({
    schemaVersion: 'contentbit.adoption.v2',
    files: 2,
    inferred: {
      content: ['content/**/*.md'],
      links: { resolve: 'prefer-same-locale-key-fallback-slug' },
    },
  })
  expect(report).not.toHaveProperty('dryRun')
  expect(report.localeCoverage).toEqual([{ key: 'guides/getting-started', locales: ['en', 'fr'] }])
  expect(
    report.findings.some((finding: { code: string }) => finding.code === 'CB_SLUG_DUPLICATE'),
  ).toBe(false)
  expect(report.proposals.contentbitConfig).toContain("content: 'content/**/*.md'")
  expect(report.proposals.contentbitConfig).toContain(
    "resolve: 'prefer-same-locale-key-fallback-slug'",
  )
  expect(report.inferred.contracts).toEqual([
    { type: 'guide', files: 2, requiredFrontmatter: ['type'], requiredSections: [] },
  ])
  expect(report.inferred.families).toEqual([{ id: 'guide', files: 2 }])
  expect(report.inferred.locales).toEqual([
    { id: 'en', files: 1 },
    { id: 'fr', files: 1 },
  ])
  expect(report.proposals.seoConfig).toContain('"guide": { requiredFrontmatter: ["type"] }')
})

test('adopt text output makes the no-write boundary explicit', async () => {
  const dir = await fixture({ 'content/post.md': '# Existing post\n' })
  const io = fakeIo()

  expect(await withCwd(dir, () => run(['adopt', 'content/**/*.md'], io))).toBe(0)
  const out = io.out.join('\n')
  expect(out).toContain('Read-only adoption report — no files were changed.')
  expect(out).toContain('Suggested contentbit.config.ts')
})

test('adopt proposes a missing title, never a slug, without rewriting the source file', async () => {
  const source = '# Hello from an existing library\n'
  const dir = await fixture({ 'content/hello-world.md': source })
  const io = fakeIo()

  expect(await withCwd(dir, () => run(['adopt', 'content/**/*.md', '--json'], io))).toBe(0)
  const report = JSON.parse(io.out.join('\n'))

  expect(report.proposals.frontmatter).toEqual([
    { path: 'content/hello-world.md', add: { title: 'Hello from an existing library' } },
  ])
  expect(report.pages).toEqual([
    {
      path: expect.stringMatching(/content\/hello-world\.md$/),
      facts: {
        identity: {
          value: 'content/hello-world.md',
          source: 'path',
          confidence: 'exact',
        },
        slug: { value: 'hello-world', source: 'path', confidence: 'guess' },
        title: {
          value: 'Hello from an existing library',
          source: 'document',
          confidence: 'likely',
        },
      },
    },
  ])
  expect(await readFile(join(dir, 'content/hello-world.md'), 'utf8')).toBe(source)
})

function page(title: string, lang = 'en'): string {
  return `<!doctype html><html lang="${lang}"><head><title>${title}</title></head><body><main><h1>${title}</h1><p>A few words about ${title}.</p></main></body></html>`
}

function post(facts: Record<string, string>): string {
  const lines = Object.entries(facts).map(([field, value]) => `${field}: ${value}`)
  return `---\n${lines.join('\n')}\n---\n\n# ${facts.title ?? 'Post'}\n`
}

async function adoptJson(dir: string, args: string[] = []) {
  const io = fakeIo()
  expect(await withCwd(dir, () => run(['adopt', ...args, '--json'], io))).toBe(0)
  return JSON.parse(io.out.join('\n'))
}

test('adopt proposes a {path} route for a docs site', async () => {
  const dir = await fixture({
    'content/docs/index.md': post({ title: 'Docs' }),
    'content/docs/guides/setup.md': post({ title: 'Setup' }),
    'content/docs/reference/cli.md': post({ title: 'CLI' }),
    'dist/index.html': page('Home'),
    'dist/docs/index.html': page('Docs'),
    'dist/docs/guides/setup/index.html': page('Setup'),
    'dist/docs/reference/cli/index.html': page('CLI'),
  })

  const report = await adoptJson(dir)

  expect(report.pageRoutes).toEqual({
    build: { path: 'dist', pages: 4 },
    routes: [
      { dir: 'content/docs', pattern: '/docs/{path}', attached: 3, unattached: 0, examples: [] },
    ],
    unmatched: [],
    files: 3,
    attached: 3,
  })
  expect(report.proposals.contentbitConfig)
    .toBe(`import type { ContentbitConfigInput } from 'contentbit'

export default {
  content: 'content/**/*.{md,mdx}',
  links: {
    resolve: 'global-slug',
    routes: {
      'content/docs': '/docs/{path}',
    },
  },
  site: {
    build: 'dist',
  },
} satisfies ContentbitConfigInput
`)
})

test('adopt finds the Markdown wherever it lives, never in node_modules or the build', async () => {
  const dir = await fixture({
    'package.json': JSON.stringify({ devDependencies: { '@11ty/eleventy': '^3.0.0' } }),
    'README.md': '# The repository\n',
    'index.md': post({ title: 'Home' }),
    'posts/hello.md': post({ title: 'Hello' }),
    'node_modules/some-package/README.md': '# Some package\n',
    '_site/index.html': page('Home'),
    '_site/posts/hello/index.html': page('Hello'),
    '_site/notes.md': '# Copied\n',
  })

  const report = await adoptJson(dir)

  expect(report.inferred.content).toEqual(['posts/**/*.{md,mdx}', 'index.md'])
  expect(report.pageRoutes).toMatchObject({
    build: { path: '_site', pages: 2 },
    routes: [{ dir: '.', pattern: '/{path}', attached: 2, unattached: 0 }],
    files: 2,
    attached: 2,
  })
})

test('adopt lists the Markdown findings it counts', async () => {
  const dir = await fixture({
    'content/a.md': post({ title: 'Same' }),
    'content/b.md': post({ title: 'Same' }),
  })
  const io = fakeIo()

  expect(await withCwd(dir, () => run(['adopt'], io))).toBe(0)
  const out = io.out.join('\n')
  const count = Number(/Findings\s+(\d+)/.exec(out)?.[1])
  expect(count).toBeGreaterThan(0)
  expect(out).toContain('Markdown Findings')
  expect(out.match(/^\s+\d+\. /gm)).toHaveLength(count)
})

test('adopt lists the Markdown findings check reports, with their paths relative to the project', async () => {
  const dir = await fixture({
    'contentbit.config.mjs': "export default { content: 'content/*.md' }",
    'content/aside.md':
      '---\nslug: aside\ntitle: Aside\nlinksTo: [orphan]\n---\n\n# Aside\n\n:::note\nA Starlight aside.\n:::\n',
    'content/orphan.md': '---\nslug: orphan\ntitle: Orphan\n---\n\n# Orphan\n\n#### Deep\n',
    'content/draft.md':
      '---\nslug: draft\ntitle: Draft\ndraft: true\n---\n\n# Draft\n\n#### Deep\n',
  })
  const findings = async (command: string) => {
    const io = fakeIo()
    await withCwd(dir, () => run([command, '--json'], io))
    const report = JSON.parse(io.out.join('\n'))
    return (report.content?.findings ?? report.findings).map(
      ({ file, code }: { file: string; code: string }) => [file, code],
    )
  }

  expect(await findings('adopt')).toEqual([['content/orphan.md', 'CB_HEADING_LEVEL_SKIPPED']])
  expect(await findings('check')).toEqual(await findings('adopt'))
})

test('adopt applies check.severity and check.ignore to its findings as check does', async () => {
  const skip = (slug: string) =>
    `---\nslug: ${slug}\ntitle: ${slug}\n---\n\n# ${slug}\n\n#### Deep\n`
  const dir = await fixture({
    'contentbit.config.mjs': `export default {
      content: 'content/*.md',
      links: { routes: { content: '/{slug}/' } },
      site: { build: 'dist' },
      check: {
        severity: { CB_HEADING_LEVEL_SKIPPED: 'info' },
        ignore: [
          { code: 'CB_HEADING_LEVEL_SKIPPED', files: 'content/a.md' },
          { code: 'CB_HEADING_LEVEL_SKIPPED', pages: '/b/' },
        ],
      },
    }`,
    'content/a.md': skip('a'),
    'content/b.md': skip('b'),
    'content/c.md': skip('c'),
    'dist/index.html': page('Home'),
    'dist/b/index.html': page('b'),
  })
  const findings = async (command: string) => {
    const io = fakeIo()
    await withCwd(dir, () => run([command, '--json'], io))
    const report = JSON.parse(io.out.join('\n'))
    return (report.content?.findings ?? report.findings).map(
      ({ file, code, severity }: { file: string; code: string; severity: string }) => [
        file,
        code,
        severity,
      ],
    )
  }

  expect(await findings('adopt')).toEqual([['content/c.md', 'CB_HEADING_LEVEL_SKIPPED', 'info']])
  expect(await findings('check')).toEqual(await findings('adopt'))
})

test('adopt proposes a {slug} route under a prefix, and the build folder it was given', async () => {
  const dir = await fixture({
    'content/posts/2024-01-salt.md': post({ slug: 'salt', title: 'Salt' }),
    'content/posts/2024-02-pepper.md': post({ slug: 'pepper', title: 'Pepper' }),
    'www/index.html': page('Journal'),
    'www/journal/salt/index.html': page('Salt'),
    'www/journal/pepper/index.html': page('Pepper'),
  })

  const report = await adoptJson(dir, ['--build', 'www'])

  expect(report.pageRoutes.routes).toEqual([
    { dir: 'content/posts', pattern: '/journal/{slug}', attached: 2, unattached: 0, examples: [] },
  ])
  expect(report.proposals.contentbitConfig).toContain(`  site: {
    build: 'www',
  },`)

  const io = fakeIo()
  expect(await withCwd(dir, () => run(['adopt', '--build', 'www'], io))).toBe(0)
  const out = io.out.join('\n')
  expect(out).toContain('Page Routes')
  expect(out).toContain('content/posts  /journal/{slug}  2 of 2 files')
})

test('adopt serves the default locale unprefixed when the build does, matching each file to a page in its language', async () => {
  const dir = await fixture({
    'content/blog/salt/en.md': post({ locale: 'en', slug: 'salt', title: 'Salt' }),
    'content/blog/salt/fr.md': post({ locale: 'fr', slug: 'sel', title: 'Sel' }),
    // No German page is built, and the German files take the English slugs.
    'content/blog/salt/de.md': post({ locale: 'de', slug: 'salt', title: 'Salz' }),
    'content/blog/pepper/en.md': post({ locale: 'en', slug: 'pepper', title: 'Pepper' }),
    'content/blog/pepper/fr.md': post({ locale: 'fr', slug: 'poivre', title: 'Poivre' }),
    'content/blog/pepper/de.md': post({ locale: 'de', slug: 'pepper', title: 'Pfeffer' }),
    'dist/index.html': page('Home'),
    'dist/blog/salt/index.html': page('Salt'),
    'dist/blog/pepper/index.html': page('Pepper'),
    'dist/fr/index.html': page('Accueil', 'fr'),
    'dist/fr/blog/sel/index.html': page('Sel', 'fr'),
    'dist/fr/blog/poivre/index.html': page('Poivre', 'fr'),
  })

  const report = await adoptJson(dir)

  expect(report.pageRoutes).toMatchObject({
    defaultLocale: 'en',
    prefixDefaultLocale: false,
    routes: [
      {
        dir: 'content/blog',
        pattern: '/{locale}/blog/{slug}',
        attached: 4,
        unattached: 2,
        examples: ['content/blog/pepper/de.md', 'content/blog/salt/de.md'],
      },
    ],
    files: 6,
    attached: 4,
  })
  expect(report.proposals.contentbitConfig).toContain(`    defaultLocale: 'en',
    prefixDefaultLocale: false,
    routes: {
      'content/blog': '/{locale}/blog/{slug}',
    },`)
})

test('adopt reports a directory no built page matches and gives its files no route', async () => {
  const dir = await fixture({
    'content/blog/salt.md': post({ slug: 'salt', title: 'Salt' }),
    'content/blog/pepper.md': post({ slug: 'pepper', title: 'Pepper' }),
    'content/notes/idea.md': post({ slug: 'idea', title: 'Idea' }),
    'content/notes/todo.md': post({ slug: 'todo', title: 'To do' }),
    'dist/index.html': page('Home'),
    'dist/blog/salt/index.html': page('Salt'),
    'dist/blog/pepper/index.html': page('Pepper'),
  })

  const report = await adoptJson(dir)

  expect(report.pageRoutes).toMatchObject({
    routes: [
      { dir: 'content/blog', pattern: '/blog/{slug}', attached: 2, unattached: 0, examples: [] },
    ],
    unmatched: [{ dir: 'content/notes', files: 2 }],
    files: 4,
    attached: 2,
  })

  const io = fakeIo()
  expect(await withCwd(dir, () => run(['adopt'], io))).toBe(0)
  expect(io.out.join('\n')).toContain('content/notes  no built page matches its 2 files')
})

test('adopt proposes no routes for a library with no build, and says why', async () => {
  const dir = await fixture({ 'content/post.md': post({ slug: 'post', title: 'Post' }) })

  const report = await adoptJson(dir)

  expect(report.pageRoutes).toEqual({
    routes: [],
    unmatched: [],
    files: 1,
    attached: 0,
    reason: expect.stringContaining(
      'No build folder in dist/client, dist, out, build, _site or public',
    ),
  })
  expect(report.proposals.contentbitConfig).not.toContain('routes')
})

test('adopt reads a build with no Markdown and says there is nothing to attach', async () => {
  const dir = await fixture({ 'dist/index.html': page('Home') })

  const report = await adoptJson(dir)

  expect(report.files).toBe(0)
  expect(report.pageRoutes).toEqual({
    build: { path: 'dist', pages: 1 },
    routes: [],
    unmatched: [],
    files: 0,
    attached: 0,
    reason:
      'No Markdown files to attach to the built pages. Pass globs when the Markdown is outside the project or in a build folder: contentbit adopt "docs/**/*.md"',
  })
})

test('adopt proposes one route under {locale} over a route per locale that attaches as many files', async () => {
  const dir = await fixture({
    'content/blog/en/hello.md': post({ locale: 'en', slug: 'hello', title: 'Hello' }),
    'content/blog/fr/bonjour.md': post({ locale: 'fr', slug: 'bonjour', title: 'Bonjour' }),
    'dist/index.html': page('Home'),
    'dist/blog/hello/index.html': page('Hello'),
    'dist/fr/blog/bonjour/index.html': page('Bonjour', 'fr'),
  })

  const report = await adoptJson(dir)

  expect(report.pageRoutes).toMatchObject({
    defaultLocale: 'en',
    prefixDefaultLocale: false,
    routes: [{ dir: 'content/blog', pattern: '/{locale}/blog/{slug}', attached: 2 }],
    attached: 2,
  })
})

test('adopt counts a file on a page in another language as not attached', async () => {
  const dir = await fixture({
    'content/a.md': post({ slug: 'a', locale: 'en', title: 'A' }),
    'content/b.md': post({ slug: 'b', locale: 'fr', title: 'B' }),
    'dist/index.html': page('Home'),
    'dist/a/index.html': page('A'),
    'dist/b/index.html': page('B'),
  })

  const report = await adoptJson(dir)

  expect(report.pageRoutes).toEqual({
    build: { path: 'dist', pages: 3 },
    routes: [
      {
        dir: 'content',
        pattern: '/{slug}',
        attached: 1,
        unattached: 1,
        examples: ['content/b.md'],
      },
    ],
    unmatched: [],
    files: 2,
    attached: 1,
  })
})

test('adopt leaves a subdirectory the site does not build without a route, at any depth', async () => {
  const dir = await fixture({
    'content/blog/posts/a.md': post({ slug: 'a', title: 'A' }),
    'content/blog/drafts/z.md': post({ slug: 'z', title: 'Z' }),
    'content/docs/c.md': post({ slug: 'c', title: 'C' }),
    'dist/index.html': page('Home'),
    'dist/a/index.html': page('A'),
    'dist/c/index.html': page('C'),
  })

  const report = await adoptJson(dir)

  expect(report.pageRoutes).toEqual({
    build: { path: 'dist', pages: 3 },
    routes: [
      { dir: 'content/blog/posts', pattern: '/{slug}', attached: 1, unattached: 0, examples: [] },
      { dir: 'content/docs', pattern: '/{slug}', attached: 1, unattached: 0, examples: [] },
    ],
    unmatched: [{ dir: 'content/blog/drafts', files: 1 }],
    files: 3,
    attached: 2,
  })
})

test('adopt keeps one route over a folder per page when one page is not built', async () => {
  const dir = await fixture({
    'content/blog/salt/index.md': post({ slug: 'salt', title: 'Salt' }),
    'content/blog/pepper/index.md': post({ slug: 'pepper', title: 'Pepper' }),
    'content/blog/thyme/index.md': post({ slug: 'thyme', title: 'Thyme' }),
    'content/blog/draft/index.md': post({ slug: 'draft', title: 'Draft' }),
    'dist/index.html': page('Home'),
    'dist/blog/salt/index.html': page('Salt'),
    'dist/blog/pepper/index.html': page('Pepper'),
    'dist/blog/thyme/index.html': page('Thyme'),
  })

  const report = await adoptJson(dir)

  expect(report.pageRoutes).toEqual({
    build: { path: 'dist', pages: 4 },
    routes: [
      {
        dir: 'content/blog',
        pattern: '/blog/{slug}',
        attached: 3,
        unattached: 1,
        examples: ['content/blog/draft/index.md'],
      },
    ],
    unmatched: [{ dir: 'content/blog/draft', files: 1 }],
    files: 4,
    attached: 3,
  })
})
