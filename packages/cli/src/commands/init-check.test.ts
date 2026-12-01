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
  const config = await readFile(join(dir, 'contentbit.config.ts'), 'utf8')
  return { code, out: io.out.join('\n'), config }
}

function page(title: string, lang = 'en'): string {
  return `<!doctype html><html lang="${lang}"><head><title>${title}</title></head><body><main><h1>${title}</h1></main></body></html>`
}

function post(facts: Record<string, string>): string {
  const lines = Object.entries(facts).map(([field, value]) => `${field}: ${value}`)
  return `---\n${lines.join('\n')}\n---\n\n# ${facts.title ?? 'Post'}\n`
}

interface FrameworkCase {
  framework: string
  deps: Record<string, string>
  files: Record<string, string>
  build?: string
  siteBuild?: string
}

test.each<FrameworkCase>([
  {
    framework: 'Astro before its first build',
    deps: { astro: '^6.0.0' },
    files: {},
  },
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
    framework: 'Next.js',
    deps: { react: '^19.0.0', next: '^16.0.0' },
    files: { 'app/page.tsx': '', 'out/index.html': page('Home') },
    build: 'out',
  },
  {
    framework: 'TanStack Start',
    deps: { react: '^19.0.0', '@tanstack/react-start': '^1.0.0' },
    files: { 'src/routes/index.tsx': '', 'dist/client/index.html': page('Home') },
    build: 'dist/client',
  },
  {
    framework: 'Eleventy before its first build',
    deps: { '@11ty/eleventy': '^3.0.0' },
    files: {},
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
  {
    framework: 'no framework',
    deps: {},
    files: {},
  },
])(
  'init finds the build of $framework and sets site.build only where check would not look',
  async ({ deps, files, build, siteBuild }) => {
    const dir = await project({ dependencies: deps }, files)
    const { code, out, config } = await init(dir)

    expect(code).toBe(0)
    if (build) expect(out).toContain(`found build: ${build}, 1 page\n`)
    else expect(out).not.toContain('found build')
    if (siteBuild) {
      expect(config).toContain(`  site: {\n    build: '${siteBuild}',\n  },`)
      expect(out).toContain(`site.build: ${siteBuild}, a folder check does not look in by itself`)
      // check, context and studio stop on a site.build folder that does not exist yet.
      if (!build) {
        expect(out).toContain(
          `     check, context and studio read the built pages from ${siteBuild}, so run them after the build.`,
        )
      }
    } else {
      expect(config).not.toContain('site:')
    }
  },
)

test('init writes the page routes that attach the Markdown already in content/ to its build', async () => {
  const dir = await project(
    { dependencies: { astro: '^6.0.0' }, scripts: { build: 'astro build' } },
    {
      'package-lock.json': '',
      'content/salt.md': post({ slug: 'salt', title: 'Salt' }),
      'content/pepper.md': post({ slug: 'pepper', title: 'Pepper' }),
      'dist/index.html': page('Home'),
      'dist/blog/index.html': page('Blog'),
      'dist/blog/salt/index.html': page('Salt'),
      'dist/blog/pepper/index.html': page('Pepper'),
    },
  )

  const { code, out, config } = await init(dir)

  expect(code).toBe(0)
  expect(config).toContain(`  links: {
    routes: {
      'content': '/blog/{slug}',
    },
  },`)
  expect(out).toContain('links.routes: 2 of 2 Markdown files attach to built pages')
  expect(out).toContain('  content  /blog/{slug}')
  // The examples would join the routed folder as pages the build does not have.
  expect(out).toContain('content/ already holds 2 Markdown files, so init adds no example')
  expect(existsSync(join(dir, 'content/example.md'))).toBe(false)
  expect(existsSync(join(dir, 'src/pages/example.astro'))).toBe(false)
  // The site renders its Markdown already, so the steps start at the build.
  expect(out).toContain('Next steps:\n  1. Build the site: npm run build\n  2. Check')
  expect(out).not.toContain('contentbit adopt')
})

test('init reads MDX in content/ as Markdown of the site, and routes it', async () => {
  const dir = await project(
    { dependencies: { astro: '^6.0.0' } },
    {
      'content/blog/hello.mdx': post({ slug: 'hello', title: 'Hello' }),
      'dist/index.html': page('Home'),
      'dist/blog/hello/index.html': page('Hello'),
    },
  )

  const { config, out } = await init(dir)

  expect(existsSync(join(dir, 'content/example.md'))).toBe(false)
  expect(existsSync(join(dir, 'content/related.md'))).toBe(false)
  expect(existsSync(join(dir, 'src/pages/example.astro'))).toBe(false)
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
    { 'package-lock.json': '' },
  )

  const { code, out, config } = await init(dir)

  expect(code).toBe(0)
  expect(config).not.toContain('links')
  expect(existsSync(join(dir, 'content/example.md'))).toBe(true)
  expect(out).toContain(
    '  2. Build the site: npm run build\n     Then run contentbit adopt: it proposes the links.routes that attach content/ to the built pages.',
  )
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

test('init adds a content:check script and names check, then context, after the build', async () => {
  const dir = await project({ scripts: { build: 'vite build' } }, { 'pnpm-lock.yaml': '' })

  const { out } = await init(dir)

  const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
  expect(pkg.scripts['content:check']).toBe('contentbit check')
  expect(pkg.scripts.build).toBe('vite build')
  const steps = out.slice(out.indexOf('Next steps'))
  expect(steps).toContain(`  3. Check the built pages and the Markdown: pnpm run content:check
     In CI, run it after the site's build. contentbit init --ci github writes a GitHub Actions workflow for it.
  4. Give an agent the built pages and their links: pnpm run content:context`)
  expect(steps.indexOf('pnpm run build')).toBeLessThan(steps.indexOf('content:check'))
  expect(existsSync(join(dir, '.github'))).toBe(false)
})

test('init keeps a content:check script the project already has', async () => {
  const dir = await project({ scripts: { 'content:check': 'contentbit check --strict' } })

  await init(dir)

  const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
  expect(pkg.scripts['content:check']).toBe('contentbit check --strict')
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
