import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export interface Framework {
  name: string
  /** The package.json dependency that names the framework. */
  dependency: string
  /** The folder its build writes static HTML to, relative to the project root. */
  build: string
  command: string
  /** Set when the framework renders on a server unless its config opts into static HTML. */
  staticOutput?: {
    configs: string[]
    /** Matches a config that writes static HTML. */
    pattern: RegExp
    fix: string
  }
}

const FRAMEWORKS: Framework[] = [
  { name: 'Astro', dependency: 'astro', build: 'dist', command: 'astro build' },
  {
    name: 'Next.js',
    dependency: 'next',
    build: 'out',
    command: 'next build',
    staticOutput: {
      configs: ['next.config.js', 'next.config.mjs', 'next.config.cjs', 'next.config.ts'],
      pattern: /\boutput\s*:\s*['"`]export['"`]/,
      fix: "Set output: 'export' in next.config, and next build writes every page to out.",
    },
  },
  {
    name: 'TanStack Start',
    dependency: '@tanstack/react-start',
    build: 'dist/client',
    command: 'vite build',
    staticOutput: {
      configs: ['vite.config.ts', 'vite.config.js', 'vite.config.mts', 'vite.config.mjs'],
      pattern: /\bprerender\b/,
      fix: 'Turn on prerendering in vite.config, tanstackStart({ prerender: { enabled: true } }), and vite build writes every page to dist/client.',
    },
  },
  { name: 'Eleventy', dependency: '@11ty/eleventy', build: '_site', command: 'eleventy' },
]

/** The framework the project's package.json depends on, if it is one contentbit knows. */
export function detectFramework(root: string): Framework | undefined {
  const dependencies = readDependencies(root)
  return FRAMEWORKS.find(({ dependency }) => dependency in dependencies)
}

/** Why the framework's build writes no static HTML, and how to change that, or undefined when it does. */
export function serverRendered(root: string, framework: Framework): string | undefined {
  const { staticOutput } = framework
  if (!staticOutput) return undefined
  const writesHtml = staticOutput.configs.some((name) => {
    const path = join(root, name)
    return existsSync(path) && staticOutput.pattern.test(readFileSync(path, 'utf8'))
  })
  if (writesHtml) return undefined
  return `${framework.name} renders this site on a server, so ${framework.command} writes no static HTML. ${staticOutput.fix}`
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
