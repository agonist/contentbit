import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export interface Framework {
  name: string
  /** The package.json dependency that names the framework. */
  dependency: string
  /** The folder its build writes static HTML to, relative to the project root. */
  build: (root: string) => string
  command: string
  /** Set when the framework can render every page on a server, so that its build writes no static HTML. */
  server?: {
    /** Whether the project's config, or its pages, make the build write static HTML. */
    writesHtml: (root: string) => boolean
    fix: string
  }
}

const ASTRO_CONFIGS = ['astro.config.mjs', 'astro.config.ts', 'astro.config.js', 'astro.config.mts']
const NEXT_CONFIGS = ['next.config.js', 'next.config.mjs', 'next.config.cjs', 'next.config.ts']
const VITE_CONFIGS = ['vite.config.ts', 'vite.config.js', 'vite.config.mts', 'vite.config.mjs']

const FRAMEWORKS: Framework[] = [
  {
    name: 'Astro',
    dependency: 'astro',
    // Measured with Astro 7.4: an adapter keeps the static pages in dist/client, except Netlify's,
    // and Vercel's on a site with no server output.
    build: (root) => {
      const config = configText(root, ASTRO_CONFIGS)
      const server = /\boutput\s*:\s*['"`]server['"`]/.test(config)
      if (!/\badapter\s*:/.test(config) || /@astrojs\/netlify\b/.test(config)) return 'dist'
      return /@astrojs\/vercel\b/.test(config) && !server ? 'dist' : 'dist/client'
    },
    command: 'astro build',
    server: {
      writesHtml: (root) =>
        !configMatches(root, ASTRO_CONFIGS, /\boutput\s*:\s*['"`]server['"`]/) ||
        astroPages(root).some((text) => /\bprerender\s*=\s*true\b/.test(text)),
      fix: "Set output: 'static' in astro.config, or export const prerender = true from the pages that can be static, and astro build writes them as HTML.",
    },
  },
  {
    name: 'Next.js',
    dependency: 'next',
    build: () => 'out',
    command: 'next build',
    server: {
      writesHtml: (root) => configMatches(root, NEXT_CONFIGS, /\boutput\s*:\s*['"`]export['"`]/),
      fix: "Set output: 'export' in next.config, and next build writes every page to out.",
    },
  },
  {
    name: 'TanStack Start',
    dependency: '@tanstack/react-start',
    build: () => 'dist/client',
    command: 'vite build',
    server: {
      writesHtml: (root) => configMatches(root, VITE_CONFIGS, /\bprerender\b/),
      fix: 'Turn on prerendering in vite.config, tanstackStart({ prerender: { enabled: true } }), and vite build writes every page to dist/client.',
    },
  },
  { name: 'Eleventy', dependency: '@11ty/eleventy', build: () => '_site', command: 'eleventy' },
]

/** The framework the project's package.json depends on, if it is one contentbit knows. */
export function detectFramework(root: string): Framework | undefined {
  const dependencies = readDependencies(root)
  return FRAMEWORKS.find(({ dependency }) => dependency in dependencies)
}

/** Why the framework's build writes no static HTML, and how to change that, or undefined when it does. */
export function serverRendered(root: string, framework: Framework): string | undefined {
  const { server } = framework
  if (!server || server.writesHtml(root)) return undefined
  return `${framework.name} renders this site on a server, so ${framework.command} writes no static HTML. ${server.fix}`
}

function configMatches(root: string, names: string[], pattern: RegExp): boolean {
  return pattern.test(configText(root, names))
}

/** The text of the first of the config files that exists, '' when none does. */
function configText(root: string, names: string[]): string {
  const path = names.map((name) => join(root, name)).find((candidate) => existsSync(candidate))
  return path === undefined ? '' : readFileSync(path, 'utf8')
}

/** The text of each page under src/pages that renders HTML, endpoints left out. */
function astroPages(root: string): string[] {
  const pages = join(root, 'src/pages')
  if (!existsSync(pages)) return []
  return readdirSync(pages, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.(astro|md|mdx|html)$/.test(file))
    .map((file) => readFileSync(join(pages, file), 'utf8'))
}

function readDependencies(root: string): Record<string, string> {
  try {
    const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }
    return { ...manifest.dependencies, ...manifest.devDependencies }
  } catch {
    return {}
  }
}
