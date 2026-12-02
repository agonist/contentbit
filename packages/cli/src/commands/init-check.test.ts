import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from 'vitest'

import { run } from '../run'
import { fakeIo } from '../run.test'

async function project(pkg: object, files: Record<string, string> = {}): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'cb-init-check-'))
  await writeFile(join(dir, 'package.json'), JSON.stringify({ name: 'site', ...pkg }), 'utf8')
  await writeFiles(dir, files)
  return dir
}

async function writeFiles(dir: string, files: Record<string, string>): Promise<void> {
  for (const [name, content] of Object.entries(files)) {
    await mkdir(dirname(join(dir, name)), { recursive: true })
    await writeFile(join(dir, name), content, 'utf8')
  }
}

async function init(dir: string, args: string[] = []) {
  const io = fakeIo()
  const code = await run(['init', '-y', '--no-install', '--no-agents', '--cwd', dir, ...args], io)
  const config = await readFile(join(dir, 'contentbit.config.ts'), 'utf8').catch(() => '')
  return { code, out: io.out.join('\n'), err: io.err.join('\n'), config }
}

function page(title: string, lang = 'en'): string {
  return `<!doctype html><html lang="${lang}"><head><title>${title}</title></head><body><main><h1>${title}</h1></main></body></html>`
}

function post(facts: Record<string, string>): string {
  const lines = Object.entries(facts).map(([field, value]) => `${field}: ${value}`)
  return `---\n${lines.join('\n')}\n---\n\n# ${facts.title ?? 'Post'}\n`
}

test('by default init sets up the check alone: no block registry, example, page, guide or Studio', async () => {
  const dir = await project(
    { dependencies: { astro: '^6.0.0', react: '^19.0.0' } },
    { 'content/post.md': post({ title: 'Post' }) },
  )

  const { code, out, config } = await init(dir)

  expect(code).toBe(0)
  expect(out).toContain('skipped install: contentbit@')
  expect(out).not.toMatch(/@contentbit\/|zod|react-markdown/)
  for (const file of [
    'blocks/registry.ts',
    'content/example.md',
    'src/pages/example.astro',
    'components/content-blocks.tsx',
    'contentbit-guide.md',
  ]) {
    expect(existsSync(join(dir, file)), file).toBe(false)
  }
  expect(config).not.toMatch(/registry|genericBlocks/)
  const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
  expect(pkg.scripts).toEqual({
    'content:check': 'contentbit check',
    'content:context': 'contentbit context',
  })
  expect(out).not.toMatch(/studio|example|shadcn/)
})

test('the config init writes imports nothing at run time, so check loads it with only contentbit installed', async () => {
  const dir = await project(
    { dependencies: { astro: '^6.0.0' } },
    { 'content/post.md': post({ title: 'Post' }), 'dist/index.html': page('Home') },
  )

  const { config } = await init(dir)

  expect(config).toBe(`import type { ContentbitConfigInput } from 'contentbit'

export default {
  content: 'content/**/*.{md,mdx}',
  site: {
    build: 'dist',
  },
} satisfies ContentbitConfigInput
`)
  const io = fakeIo()
  const cwd = process.cwd()
  process.chdir(dir)
  try {
    expect(await run(['check', '--json'], io)).toBe(0)
  } finally {
    process.chdir(cwd)
  }
  expect(JSON.parse(io.out.join('\n'))).toMatchObject({
    input: { kind: 'folder', path: 'dist' },
    summary: { pages: 1 },
    content: { files: 1 },
  })
})

test.each([
  ['--target', ['--target', 'astro']],
  ['--md', ['--md', 'none']],
  ['--no-page', ['--no-page']],
  ['--no-styled', ['--no-styled']],
])('%s sets up typed blocks, so init asks for --blocks with it', async (flag, args) => {
  const dir = await project({})

  const { code, err } = await init(dir, args)

  expect(code).toBe(2)
  expect(err).toBe(`init: ${flag} sets up typed blocks, so it needs --blocks.`)
  expect(existsSync(join(dir, 'contentbit.config.ts'))).toBe(false)
})

interface FrameworkCase {
  framework: string
  deps: Record<string, string>
  files: Record<string, string>
  build: string
}

test.each<FrameworkCase>([
  {
    framework: 'Astro',
    deps: { astro: '^6.0.0' },
    files: { 'dist/index.html': page('Home') },
    build: 'dist',
  },
  {
    framework: 'Astro with a server adapter',
    deps: { astro: '^6.0.0' },
    files: { 'dist/client/index.html': page('Home') },
    build: 'dist/client',
  },
  {
    framework: 'a Next.js static export',
    deps: { react: '^19.0.0', next: '^16.0.0' },
    files: {
      'next.config.ts': "export default { output: 'export' }",
      'out/index.html': page('Home'),
    },
    build: 'out',
  },
  {
    framework: 'TanStack Start, prerendered',
    deps: { react: '^19.0.0', '@tanstack/react-start': '^1.0.0' },
    files: {
      'vite.config.ts': 'tanstackStart({ prerender: { enabled: true } })',
      'dist/client/index.html': page('Home'),
    },
    build: 'dist/client',
  },
  {
    framework: 'Eleventy',
    deps: { '@11ty/eleventy': '^3.0.0' },
    files: { '_site/index.html': page('Home') },
    build: '_site',
  },
  {
    framework: 'Astro with a build folder of its own name',
    deps: { astro: '^6.0.0' },
    files: { 'build/index.html': page('Home') },
    build: 'build',
  },
])('init sets site.build to the folder $framework builds to', async ({ deps, files, build }) => {
  const dir = await project({ dependencies: deps }, files)
  const { code, out, config } = await init(dir)

  expect(code).toBe(0)
  expect(out).toContain(`found build: ${build}, 1 page\n`)
  expect(config).toContain(`  site: {\n    build: '${build}',\n  },`)
  expect(out).not.toContain('renders this site on a server')
})

test.each([
  { framework: 'Astro', deps: { astro: '^6.0.0' }, build: 'dist' },
  { framework: 'Eleventy', deps: { '@11ty/eleventy': '^3.0.0' }, build: '_site' },
])(
  'before its first build, init sets site.build to the folder $framework builds to',
  async ({ deps, build }) => {
    const dir = await project({ dependencies: deps })
    const { code, out, config } = await init(dir)

    expect(code).toBe(0)
    expect(out).not.toContain('found build')
    expect(config).toContain(`  site: {\n    build: '${build}',\n  },`)
    expect(out).toMatch(
      new RegExp(`no build yet in ${build}, the folder (Astro|Eleventy) builds to`),
    )
    expect(out).toContain(
      `     check reads the built pages from ${build}, and fails until the build writes them.`,
    )
    expect(out).not.toContain('renders this site on a server')
  },
)

test('with no framework and no build, init sets no site.build', async () => {
  const dir = await project({ dependencies: {} })
  const { code, out, config } = await init(dir)

  expect(code).toBe(0)
  expect(out).not.toContain('found build')
  expect(config).not.toContain('site:')
  expect(out).not.toContain('renders this site on a server')
})

test('on a Next.js app with no static export, init says the build writes no HTML and names the fix', async () => {
  const dir = await project(
    { dependencies: { react: '^19.0.0', next: '^16.0.0' }, scripts: { build: 'next build' } },
    { 'next.config.mjs': 'export default { reactStrictMode: true }', '.next/BUILD_ID': 'x' },
  )

  const { code, out, config } = await init(dir)

  expect(code).toBe(0)
  expect(out).toContain(
    "Next.js renders this site on a server, so next build writes no static HTML. Set output: 'export' in next.config, and next build writes every page to out.",
  )
  // check then fails until the build writes out, in CI too.
  expect(config).toContain(`  site: {\n    build: 'out',\n  },`)
})

const astroServer = {
  'astro.config.mjs': "export default defineConfig({ output: 'server', adapter: node() })",
  'src/pages/index.astro': '<h1>Home</h1>',
}

test('on an Astro app that renders every page on a server, init says the build writes no HTML and names the fix', async () => {
  const dir = await project({ dependencies: { astro: '^5.0.0' } }, astroServer)

  const { code, out } = await init(dir)

  expect(code).toBe(0)
  expect(out).toContain(
    "Astro renders this site on a server, so astro build writes no static HTML. Set output: 'static' in astro.config, or export const prerender = true from the pages that can be static, and astro build writes them as HTML.",
  )
})

test('on an Astro server app that prerenders a page, init says nothing about server rendering', async () => {
  const dir = await project(
    { dependencies: { astro: '^5.0.0' } },
    {
      ...astroServer,
      'src/pages/about.astro': '---\nexport const prerender = true\n---\n<h1>About</h1>',
    },
  )

  const { code, out } = await init(dir)

  expect(code).toBe(0)
  expect(out).not.toContain('renders this site on a server')
})

test.each([
  ['no adapter', '', 'dist'],
  [
    'the Node adapter',
    "import node from '@astrojs/node'\nexport default { adapter: node() }",
    'dist/client',
  ],
  [
    'the Cloudflare adapter',
    "import cloudflare from '@astrojs/cloudflare'\nexport default { adapter: cloudflare() }",
    'dist/client',
  ],
  [
    'the Netlify adapter',
    "import netlify from '@astrojs/netlify'\nexport default { output: 'server', adapter: netlify() }",
    'dist',
  ],
  [
    'the Vercel adapter',
    "import vercel from '@astrojs/vercel'\nexport default { adapter: vercel() }",
    'dist',
  ],
  [
    'the Vercel adapter and server output',
    "import vercel from '@astrojs/vercel'\nexport default { output: 'server', adapter: vercel() }",
    'dist/client',
  ],
])(
  'before the first build, init sets site.build to where Astro with %s writes the pages',
  async (_, config, build) => {
    const dir = await project(
      { dependencies: { astro: '^7.0.0' } },
      {
        'astro.config.mjs': config,
        'src/pages/index.astro': '---\nexport const prerender = true\n---\n<h1>Home</h1>',
      },
    )

    const result = await init(dir)

    expect(result.out).toContain(`no build yet in ${build}, the folder Astro builds to`)
    expect(result.config).toContain(`  site: {\n    build: '${build}',\n  },`)
  },
)

test('init finds the Markdown wherever it lives, outside node_modules, the build and repository files', async () => {
  const dir = await project(
    { dependencies: { astro: '^6.0.0' }, scripts: { build: 'astro build' } },
    {
      'package-lock.json': '',
      'README.md': '# The repository\n',
      'node_modules/some-package/README.md': '# Some package\n',
      'src/content/blog/salt.md': post({ title: 'Salt' }),
      'src/content/blog/pepper.md': post({ title: 'Pepper' }),
      'dist/index.html': page('Home'),
      'dist/notes.md': '# Copied by the build\n',
      'dist/blog/salt/index.html': page('Salt'),
      'dist/blog/pepper/index.html': page('Pepper'),
    },
  )

  const { code, out, config } = await init(dir)

  expect(code).toBe(0)
  expect(out).toContain('found Markdown: 2 files in src/content/**/*.{md,mdx}')
  expect(config).toContain(`  content: 'src/content/**/*.{md,mdx}',`)
  expect(config).toContain(`  links: {
    routes: {
      'src/content/blog': '/blog/{path}',
    },
  },`)
  expect(out).toContain('links.routes: 2 of 2 Markdown files attach to built pages')
  expect(out).toContain('Next steps:\n  1. Build the site: npm run build\n  2. Check')
  expect(out).not.toContain('contentbit adopt')
})

test('init names Markdown at the root one file at a time, so the repository README stays out', async () => {
  const dir = await project(
    { devDependencies: { '@11ty/eleventy': '^3.0.0' } },
    {
      'README.md': '# The repository\n',
      'index.md': post({ title: 'Home' }),
      'posts/hello.md': post({ title: 'Hello' }),
      '_site/index.html': page('Home'),
      '_site/posts/hello/index.html': page('Hello'),
    },
  )

  const { config } = await init(dir)

  expect(config).toContain(`  content: ['posts/**/*.{md,mdx}', 'index.md'],`)
  expect(config).toContain(`      '.': '/{path}',`)
})

test('a site with no Markdown gets a config that names its build alone', async () => {
  const dir = await project(
    { devDependencies: { vite: '^7.0.0' } },
    { 'dist/index.html': page('Home'), 'README.md': '# Site\n' },
  )

  const { out, config } = await init(dir)

  expect(out).toContain('found Markdown: none, so check reads the built pages alone')
  expect(config).not.toContain('  content:')
  expect(config).toContain(`  site: {\n    build: 'dist',\n  },`)
  expect(out).toContain('Check the built pages: ')
})

test('init reads MDX as Markdown of the site, and routes it', async () => {
  const dir = await project(
    { dependencies: { astro: '^6.0.0' } },
    {
      'content/blog/hello.mdx': post({ slug: 'hello', title: 'Hello' }),
      'dist/index.html': page('Home'),
      'dist/blog/hello/index.html': page('Hello'),
    },
  )

  const { config, out } = await init(dir)

  expect(out).toContain('links.routes: 1 of 1 Markdown files attach to built pages')
  expect(config).toContain(`'content/blog': '/blog/{slug}',`)
  expect(config).toContain(`  content: 'content/**/*.{md,mdx}',`)
})

test('init writes the default locale a build serves without a prefix', async () => {
  const dir = await project(
    { dependencies: { astro: '^6.0.0' } },
    {
      'content/blog/salt/en.md': post({ locale: 'en', slug: 'salt', title: 'Salt' }),
      'content/blog/salt/fr.md': post({ locale: 'fr', slug: 'sel', title: 'Sel' }),
      'content/blog/pepper/en.md': post({ locale: 'en', slug: 'pepper', title: 'Pepper' }),
      'content/blog/pepper/fr.md': post({ locale: 'fr', slug: 'poivre', title: 'Poivre' }),
      'dist/index.html': page('Home'),
      'dist/blog/salt/index.html': page('Salt'),
      'dist/blog/pepper/index.html': page('Pepper'),
      'dist/fr/index.html': page('Accueil', 'fr'),
      'dist/fr/blog/sel/index.html': page('Sel', 'fr'),
      'dist/fr/blog/poivre/index.html': page('Poivre', 'fr'),
    },
  )

  const { config, out } = await init(dir)

  expect(config).toContain(`  links: {
    defaultLocale: 'en',
    prefixDefaultLocale: false,
    routes: {
      'content/blog': '/{locale}/blog/{slug}',
    },
  },`)
  expect(out).toContain('links.defaultLocale: en, served without a locale prefix')
})

test('init writes no routes before the first build, and says to build and run adopt', async () => {
  const dir = await project(
    { dependencies: { astro: '^6.0.0' }, scripts: { build: 'astro build' } },
    { 'package-lock.json': '', 'content/post.md': post({ title: 'Post' }) },
  )

  const { code, out, config } = await init(dir)

  expect(code).toBe(0)
  expect(config).not.toContain('links')
  expect(out).toContain(`  1. Build the site: npm run build
     check reads the built pages from dist, and fails until the build writes them.
     Then run contentbit adopt: it proposes the links.routes that attach the Markdown to the built pages.`)
})

test('init writes no routes when no Markdown file matches a built page, and says to run adopt', async () => {
  const dir = await project(
    { dependencies: { astro: '^6.0.0' } },
    {
      'content/draft-idea.md': post({ slug: 'draft-idea', title: 'Idea' }),
      'dist/index.html': page('Home'),
    },
  )

  const { config, out } = await init(dir)

  expect(config).not.toContain('links')
  expect(out).toContain(
    'links.routes: none, no route gives a Markdown file the URL of a built page',
  )
  expect(out).toContain('Then run contentbit adopt')
})

test('init adds the content:check and content:context scripts and names them after the build', async () => {
  const dir = await project({ scripts: { build: 'vite build' } }, { 'pnpm-lock.yaml': '' })

  const { out } = await init(dir)

  const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
  expect(pkg.scripts).toEqual({
    build: 'vite build',
    'content:check': 'contentbit check',
    'content:context': 'contentbit context',
  })
  expect(out.slice(out.indexOf('Next steps'))).toBe(`Next steps:
  1. Build the site: pnpm run build
  2. Check the built pages: pnpm run content:check
     In CI, run it after the site's build. contentbit init --ci github writes a GitHub Actions workflow for it.
  3. Give an agent a page's context, or the whole site's: pnpm run content:context
  Docs: https://contentbit.dev/docs`)
  expect(existsSync(join(dir, '.github'))).toBe(false)
})

test('init keeps a content:check script the project already has, and says when it does not run check', async () => {
  const checks = await project({ scripts: { 'content:check': 'contentbit check --strict' } })
  const validates = await project({ scripts: { 'content:check': 'contentbit validate' } })

  expect((await init(checks)).out).not.toContain('kept script')
  const { out } = await init(validates)

  for (const dir of [checks, validates]) {
    const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
    expect(pkg.scripts['content:check']).toMatch(/^contentbit (check --strict|validate)$/)
  }
  expect(out).toContain(
    'kept script: content:check, which runs "contentbit validate". Change it to "contentbit check" to check the built pages.',
  )
})

test('init keeps the scripts a 1.x init wrote and names each one that runs a removed command', async () => {
  const scripts = {
    'content:check': 'contentbit validate',
    'content:links': 'contentbit links',
    'content:doctor': 'contentbit doctor',
    'seo:ci': 'pnpm build && contentbit doctor --strict-warnings',
    studio: 'contentbit studio',
  }
  const dir = await project({ scripts })

  const { code, out } = await init(dir)

  expect(code).toBe(0)
  const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
  expect(pkg.scripts).toEqual({ ...scripts, 'content:context': 'contentbit context' })
  expect(out.split('\n').filter((line) => line.startsWith('kept script'))).toEqual([
    'kept script: content:check, which runs "contentbit validate". Change it to "contentbit check" to check the built pages.',
    'kept script: content:links, which runs "contentbit links", a command 2.0 removed. Remove it: contentbit check and contentbit context replace the removed commands.',
    'kept script: content:doctor, which runs "contentbit doctor", a command 2.0 removed. Remove it: contentbit check and contentbit context replace the removed commands.',
    'kept script: seo:ci, which runs "contentbit doctor", a command 2.0 removed. Remove it: contentbit check and contentbit context replace the removed commands.',
  ])
})

test('re-running init on a config of its own prints what check needs instead of skipping it', async () => {
  const dir = await project(
    { dependencies: { astro: '^6.0.0' } },
    {
      'contentbit.config.mjs': `export default { content: 'content/**/*.md', links: { resolve: 'global-slug' } }`,
      'content/blog/salt.md': post({ title: 'Salt' }),
      'dist/index.html': page('Home'),
      'dist/blog/salt/index.html': page('Salt'),
    },
  )

  const { code, out } = await init(dir)

  expect(code).toBe(0)
  expect(existsSync(join(dir, 'contentbit.config.ts'))).toBe(false)
  expect(out)
    .toContain(`kept: contentbit.config.mjs. Add what check needs to it, merged with the fields it has:
  site: {
    build: 'dist',
  },
  links: {
    routes: {
      'content/blog': '/blog/{path}',
    },
  },`)

  await writeFile(
    join(dir, 'contentbit.config.mjs'),
    `export default { content: 'content/**/*.md', links: { routes: { 'content/blog': '/blog/{path}' } }, site: { build: 'dist' } }`,
  )
  expect((await init(dir)).out).toContain('kept: contentbit.config.mjs\n')
})

test('--claude installs the Claude Code skills that init otherwise skips without .claude/', async () => {
  const dir = await project({})
  const io = fakeIo()

  expect(await run(['init', '-y', '--no-install', '--cwd', dir], io)).toBe(0)
  expect(io.out.join('\n')).toContain('pass --claude to create it')
  expect(await run(['init', '-y', '--no-install', '--claude', '--cwd', dir], fakeIo())).toBe(0)
  expect(existsSync(join(dir, '.claude/skills/contentbit-author/SKILL.md'))).toBe(true)
})

test('--ci github writes a workflow that installs, builds the site and runs check', async () => {
  const dir = await project(
    { packageManager: 'pnpm@11.5.0', scripts: { build: 'astro build' } },
    { 'pnpm-lock.yaml': '' },
  )

  const { code, out } = await init(dir, ['--ci', 'github'])

  expect(code).toBe(0)
  expect(out).toContain('created: .github/workflows/contentbit.yml')
  expect(out).toContain(
    '.github/workflows/contentbit.yml runs it in CI after the build, on pushes to main and on pull requests.',
  )
  await expect(readFile(join(dir, '.github/workflows/contentbit.yml'), 'utf8')).resolves
    .toBe(`name: contentbit

on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: pnpm/action-setup@v6
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - name: Build the site
        run: pnpm run build
      - name: Check the built pages
        run: pnpm run content:check
`)
})

test.each([
  {
    pm: 'npm',
    lockfile: 'package-lock.json',
    lines: ['cache: npm', 'run: npm ci', 'run: npm run build', 'run: npm run content:check'],
  },
  {
    pm: 'yarn',
    lockfile: 'yarn.lock',
    lines: ['cache: yarn', 'run: yarn install --frozen-lockfile', 'run: yarn run content:check'],
  },
  {
    pm: 'bun',
    lockfile: 'bun.lock',
    lines: [
      'uses: oven-sh/setup-bun@v2',
      'run: bun install --frozen-lockfile',
      'run: bun run build',
    ],
  },
])('--ci github installs and runs scripts with $pm', async ({ lockfile, lines }) => {
  const dir = await project({ scripts: { build: 'astro build' } }, { [lockfile]: '' })

  await init(dir, ['--ci', 'github'])

  const workflow = await readFile(join(dir, '.github/workflows/contentbit.yml'), 'utf8')
  for (const line of lines) expect(workflow).toContain(line)
  expect(workflow).not.toContain('pnpm')
  expect(workflow).not.toContain('corepack')
})

test('--ci github enables corepack for Yarn 2 and later, and installs with --immutable', async () => {
  const dir = await project(
    { packageManager: 'yarn@4.9.1', scripts: { build: 'astro build' } },
    { 'yarn.lock': '__metadata:\n' },
  )

  await init(dir, ['--ci', 'github'])

  const workflow = await readFile(join(dir, '.github/workflows/contentbit.yml'), 'utf8')
  expect(workflow).toContain(`      - uses: actions/checkout@v7
      - run: corepack enable
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: yarn
      - run: yarn install --immutable`)
})

test('--ci github without a lockfile installs without one and turns the cache off', async () => {
  const dir = await project({ packageManager: 'npm@11.0.0', scripts: { build: 'astro build' } })

  await init(dir, ['--ci', 'github'])

  const workflow = await readFile(join(dir, '.github/workflows/contentbit.yml'), 'utf8')
  expect(workflow).toContain(`      - uses: actions/setup-node@v7
        with:
          node-version: 24
          package-manager-cache: false
      - run: npm install`)
})

test('--ci github pins the local pnpm major when package.json names no packageManager', async () => {
  const dir = await project({ scripts: { build: 'astro build' } }, { 'pnpm-lock.yaml': '' })

  await init(dir, ['--ci', 'github'])

  const workflow = await readFile(join(dir, '.github/workflows/contentbit.yml'), 'utf8')
  expect(workflow).toMatch(/- uses: pnpm\/action-setup@v6\n {8}with:\n {10}version: \d+\n/)
})

test('--ci github leaves the pnpm version to devEngines.packageManager', async () => {
  const dir = await project(
    {
      devEngines: { packageManager: { name: 'pnpm', version: '^11.0.0' } },
      scripts: { build: 'astro build' },
    },
    { 'pnpm-lock.yaml': '' },
  )

  await init(dir, ['--ci', 'github'])

  const workflow = await readFile(join(dir, '.github/workflows/contentbit.yml'), 'utf8')
  expect(workflow).toContain(
    '      - uses: pnpm/action-setup@v6\n      - uses: actions/setup-node@v7',
  )
})

test('--ci github without a build script checks the Markdown alone and says so', async () => {
  const dir = await project({}, { 'package-lock.json': '' })

  const { out } = await init(dir, ['--ci', 'github'])

  const workflow = await readFile(join(dir, '.github/workflows/contentbit.yml'), 'utf8')
  expect(workflow).not.toContain('Build the site')
  expect(workflow).toContain('run: npm run content:check')
  expect(out).toContain(
    'package.json has no build script, so the workflow checks the Markdown alone',
  )
})

test('--ci github never overwrites a workflow, and prints its steps instead', async () => {
  const dir = await project(
    { scripts: { build: 'astro build' } },
    {
      'package-lock.json': '',
      '.github/workflows/contentbit.yml': 'name: mine\n',
    },
  )

  const { code, out } = await init(dir, ['--ci', 'github'])

  expect(code).toBe(0)
  await expect(readFile(join(dir, '.github/workflows/contentbit.yml'), 'utf8')).resolves.toBe(
    'name: mine\n',
  )
  expect(out)
    .toContain(`skipped: .github/workflows/contentbit.yml already exists. Add these steps to its job:
  - uses: actions/checkout@v7`)
  expect(out).toContain('  - name: Build the site\n    run: npm run build')
  expect(out).toContain("In CI, run it after the site's build, as the steps above do.")
})

test('--ci github runs on the branch origin/HEAD names', async () => {
  const dir = await project({ scripts: { build: 'astro build' } }, { 'package-lock.json': '' })
  execFileSync('git', ['init', '--quiet', '-b', 'work'], { cwd: dir })
  execFileSync('git', ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/trunk'], {
    cwd: dir,
  })

  const { out } = await init(dir, ['--ci', 'github'])

  const workflow = await readFile(join(dir, '.github/workflows/contentbit.yml'), 'utf8')
  expect(workflow).toContain('  push:\n    branches: [trunk]\n')
  expect(out).toContain('on pushes to trunk and on pull requests')
})

async function workspace(root: object, app: object, files: Record<string, string> = {}) {
  const repo = await mkdtemp(join(tmpdir(), 'cb-init-repo-'))
  await mkdir(join(repo, '.git'))
  await writeFile(join(repo, 'package.json'), JSON.stringify({ name: 'repo', ...root }), 'utf8')
  const dir = join(repo, 'apps/web')
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'package.json'), JSON.stringify({ name: 'web', ...app }), 'utf8')
  await writeFiles(repo, files)
  return { repo, dir }
}

test('in a workspace folder, init takes the package manager from the lockfile at the root', async () => {
  const { repo, dir } = await workspace(
    { packageManager: 'pnpm@9.15.0' },
    { scripts: { build: 'next build' } },
    { 'pnpm-lock.yaml': '', 'pnpm-workspace.yaml': 'packages:\n  - apps/*\n' },
  )

  const { out } = await init(dir, ['--ci', 'github'])

  expect(out).toContain('created: ../../.github/workflows/contentbit.yml, which runs in apps/web')
  expect(out).toContain('Build the site: pnpm run build')
  const workflow = await readFile(join(repo, '.github/workflows/contentbit.yml'), 'utf8')
  expect(workflow).toContain(`    defaults:
      run:
        working-directory: apps/web
    steps:
      - uses: actions/checkout@v7
      - uses: pnpm/action-setup@v6
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: pnpm
      - run: pnpm install --frozen-lockfile`)
  expect(existsSync(join(dir, '.github'))).toBe(false)
})

test('--ci github points setup-node at a lockfile and pnpm/action-setup at a pin below the repository root', async () => {
  const { repo, dir } = await workspace(
    {},
    { packageManager: 'pnpm@11.5.0' },
    {
      'apps/web/pnpm-lock.yaml': '',
    },
  )

  await init(dir, ['--ci', 'github'])

  const workflow = await readFile(join(repo, '.github/workflows/contentbit.yml'), 'utf8')
  expect(workflow).toContain(`      - uses: pnpm/action-setup@v6
        with:
          package_json_file: apps/web/package.json
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: pnpm
          cache-dependency-path: apps/web/pnpm-lock.yaml`)
})

test('init rejects an unknown CI provider', async () => {
  const dir = await project({})
  const io = fakeIo()
  expect(await run(['init', '-y', '--no-install', '--ci', 'gitlab', '--cwd', dir], io)).toBe(2)
  expect(io.err.join('\n')).toContain('Allowed choices are github')
})
