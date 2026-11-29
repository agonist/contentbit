import { existsSync } from 'node:fs'
import { join } from 'node:path'

export type Target = 'react' | 'markdown' | 'astro'
export type Md = 'react-markdown' | 'none'

export const TARGETS: Target[] = ['react', 'markdown', 'astro']

type ScaffoldFile = [path: string, content: string]

export interface InitTargetPlan {
  files: ScaffoldFile[]
  /** The first next step: how to see the example rendered. A line break continues it. */
  render: string
  /** The optional next steps that follow the content workflow. */
  extras: string[]
}

interface InitTargetContext {
  cwd: string
  deps: Record<string, string>
  md: Md
  /** Whether init writes content/example.md, which a project with Markdown of its own goes without. */
  examples: boolean
  /** No example page: --no-page, or no example to render. */
  noPage: boolean
  noStyled: boolean
  installStyledPack: (pack: string) => Promise<boolean>
}

interface InitTargetAdapter {
  markdownChoices: Md[]
  runtimeDependencies(md: Md): string[]
  createPlan(ctx: InitTargetContext): Promise<InitTargetPlan>
}

const RUNTIME_BASE = ['@contentbit/core', '@contentbit/blocks', 'zod']

/** blocks/components.tsx — React components for custom blocks, next to their definitions. */
function blockComponentsTemplate(styled: boolean): string {
  const body = styled
    ? `  return (
    <figure className="my-6 border-s-2 ps-4">
      <blockquote className="text-lg italic">{ctx.renderMarkdown(data.markdown)}</blockquote>
      <figcaption className="text-muted-foreground mt-2 text-sm">
        — {String(node.props.author)}
        {node.props.role ? \`, \${String(node.props.role)}\` : null}
      </figcaption>
    </figure>
  )`
    : `  return (
    <figure style={{ margin: '1.5rem 0', borderLeft: '2px solid #d4d4d4', paddingLeft: '1rem' }}>
      <blockquote style={{ fontStyle: 'italic' }}>{ctx.renderMarkdown(data.markdown)}</blockquote>
      <figcaption style={{ marginTop: '0.5rem', fontSize: '0.875rem', opacity: 0.7 }}>
        — {String(node.props.author)}
        {node.props.role ? \`, \${String(node.props.role)}\` : null}
      </figcaption>
    </figure>
  )`
  return `import { defineBlockComponent, defineBlockComponents } from '@contentbit/react'

import { quote } from './registry'

// One React component per custom block, keyed by block name. Definitions
// live in ./registry.ts — add a block there, add its component here, and
// the rest of the app never changes.
const QuoteBlock = defineBlockComponent(quote, ({ node, ctx }) => {
  const data = node.data
${body}
})

export const blockComponents = defineBlockComponents([quote], {
  quote: QuoteBlock,
})
`
}

/** The wrapper component: styled pack or headless, with or without a Markdown lib. */
function reactComponent(styled: boolean, mdWired: boolean, blocksImport: string): string {
  const mdImport = mdWired ? "import ReactMarkdown from 'react-markdown'\n" : ''
  const mdProp = mdWired
    ? '\n      renderMarkdown={(md) => <ReactMarkdown>{md}</ReactMarkdown>}'
    : `\n      // TODO: plug your Markdown library in here, e.g. react-markdown.
      // One function renders all prose: https://contentbit.dev/docs/guides/markdown
      // renderMarkdown={(md) => <Markdown source={md} />}`
  const rendererImport = styled
    ? `\n// The styled pack installed by shadcn. Yours to edit.
import { ContentRenderer } from '@/components/content-blocks/content-renderer'`
    : ''
  const renderer = styled ? 'ContentRenderer' : 'ContentBlocks'
  const reactImport = styled ? '' : "import { ContentBlocks } from '@contentbit/react'\n"
  return `'use client'

import { genericBlocks } from '@contentbit/blocks'
import { assertValidDocument, compileDocument, createBlockRegistry } from '@contentbit/core'
${reactImport}${mdImport}${rendererImport}
// Everything block-related lives in the blocks/ folder: definitions in
// registry.ts (shared with the validate CLI), components in components.tsx.
import customBlocks from '${blocksImport}/registry'
import { blockComponents } from '${blocksImport}/components'

const registry = createBlockRegistry().use(genericBlocks()).use(customBlocks)

export function Content({ source }: { source: string }) {
  const document = assertValidDocument(compileDocument(source, registry))
  return (
    <${renderer}
      document={document}
      components={blockComponents}${mdProp}
    />
  )
}
`
}

type Framework = 'tanstack' | 'next' | null

interface FrameworkLayout {
  framework: Framework
  componentPath: string
  pagePath: string | null
}

/** Where the component and example page belong for the detected framework. */
function detectFramework(cwd: string, deps: Record<string, string>): FrameworkLayout {
  if (
    (deps['@tanstack/react-start'] || deps['@tanstack/react-router']) &&
    existsSync(join(cwd, 'src/routes'))
  ) {
    return {
      framework: 'tanstack',
      componentPath: 'src/components/content-blocks.tsx',
      pagePath: 'src/routes/example.tsx',
    }
  }
  if (deps.next) {
    const appDir = existsSync(join(cwd, 'src/app')) ? 'src/app' : 'app'
    if (existsSync(join(cwd, appDir))) {
      return {
        framework: 'next',
        componentPath:
          appDir === 'src/app'
            ? 'src/components/content-blocks.tsx'
            : 'components/content-blocks.tsx',
        pagePath: `${appDir}/example/page.tsx`,
      }
    }
  }
  return { framework: null, componentPath: 'components/content-blocks.tsx', pagePath: null }
}

const TANSTACK_PAGE = `import { createFileRoute } from '@tanstack/react-router'

import { Content } from '../components/content-blocks'
// Vite's ?raw import inlines the Markdown as a string at build time.
import source from '../../content/example.md?raw'

export const Route = createFileRoute('/example')({ component: ExamplePage })

function ExamplePage() {
  return (
    <main style={{ maxWidth: '42rem', margin: '0 auto', padding: '3rem 1.5rem' }}>
      <Content source={source} />
    </main>
  )
}
`

const NEXT_PAGE = `import { readFile } from 'node:fs/promises'

import { Content } from '../../components/content-blocks'

export default async function ExamplePage() {
  const source = await readFile('content/example.md', 'utf8')
  return (
    <main style={{ maxWidth: '42rem', margin: '0 auto', padding: '3rem 1.5rem' }}>
      <Content source={source} />
    </main>
  )
}
`

const ASTRO_QUOTE_BLOCK = `---
// The Astro component for the custom \`quote\` block defined in blocks/registry.ts.
// Block props arrive as component props; nested content arrives via <slot />.
interface Props {
  author: string
  role?: string
}

const { author, role } = Astro.props
---

<figure style="margin: 1.5rem 0; border-left: 2px solid #d4d4d4; padding-left: 1rem;">
  <blockquote style="font-style: italic;"><slot /></blockquote>
  <figcaption style="margin-top: 0.5rem; font-size: 0.875rem; opacity: 0.7;">
    — {author}{role ? \`, \${role}\` : null}
  </figcaption>
</figure>
`

/** The example page: styled pack renderer or the headless ContentBlocks. */
function astroPage(styled: boolean): string {
  const importLine = styled
    ? "import ContentRenderer from '../components/content-blocks/content-renderer.astro'"
    : "import { ContentBlocks } from '@contentbit/astro/components'"
  const renderer = styled ? 'ContentRenderer' : 'ContentBlocks'
  return `---
import { genericBlocks } from '@contentbit/blocks'
import { assertValidDocument, compileDocument, createBlockRegistry } from '@contentbit/core'
// Vite's ?raw import keeps this example independent from the host project's
// content collections. See astro-speedrun-seo for a production collection.
import source from '../../content/example.md?raw'

${importLine}

// Definitions in blocks/registry.ts are shared with the validate CLI.
import customBlocks from '../../blocks/registry'
import QuoteBlock from '../../blocks/QuoteBlock.astro'

const registry = createBlockRegistry().use(genericBlocks()).use(customBlocks)
// Static pages render at build time, so invalid blocks fail the build here.
const document = assertValidDocument(compileDocument(source, registry), 'content/example.md')
---

<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width" />
    <title>Hello, Content Blocks</title>
    <meta name="description" content="An example page that renders validated Markdown blocks." />
  </head>
  <body>
    <main style="max-width: 42rem; margin: 0 auto; padding: 3rem 1.5rem;">
      <${renderer} document={document} components={{ quote: QuoteBlock }} />
    </main>
  </body>
</html>
`
}

function runtimeWith(...extra: string[]): string[] {
  return [...RUNTIME_BASE, ...extra]
}

function reactRuntime(md: Md): string[] {
  return runtimeWith('@contentbit/react', ...(md === 'none' ? [] : [md]))
}

async function createReactPlan(ctx: InitTargetContext): Promise<InitTargetPlan> {
  const files: ScaffoldFile[] = []
  const layout = detectFramework(ctx.cwd, ctx.deps)
  const componentsJsonPath = join(ctx.cwd, 'components.json')
  const styled =
    !ctx.noStyled &&
    existsSync(componentsJsonPath) &&
    (await ctx.installStyledPack('@contentbit/generic-pack'))

  const depth = layout.componentPath.split('/').length - 1
  const blocksImport = `${'../'.repeat(depth)}blocks`
  files.push(['blocks/components.tsx', blockComponentsTemplate(styled)])
  files.push([
    layout.componentPath,
    reactComponent(styled, ctx.md === 'react-markdown', blocksImport),
  ])
  if (!ctx.noPage && layout.pagePath) {
    files.push([layout.pagePath, layout.framework === 'tanstack' ? TANSTACK_PAGE : NEXT_PAGE])
  }

  const render =
    !ctx.noPage && layout.pagePath
      ? 'Start the dev server and open /example to see the article rendered.'
      : 'Render it: import { Content } from "./components/content-blocks"\n<Content source={...a Markdown file as a string} />'

  return {
    files,
    render,
    extras: ['Styled components: pnpm dlx shadcn@latest add @contentbit/generic-pack'],
  }
}

async function createAstroPlan(ctx: InitTargetContext): Promise<InitTargetPlan> {
  const files: ScaffoldFile[] = [['blocks/QuoteBlock.astro', ASTRO_QUOTE_BLOCK]]
  const componentsJsonPath = join(ctx.cwd, 'components.json')
  const styled =
    !ctx.noStyled &&
    existsSync(componentsJsonPath) &&
    (await ctx.installStyledPack('@contentbit/astro-pack'))

  if (!ctx.noPage) files.push(['src/pages/example.astro', astroPage(styled)])

  return {
    files,
    render: ctx.noPage
      ? 'Wire content/ into your Astro content collection and render it with @contentbit/astro.'
      : 'Start the dev server and open /example to see the article rendered.',
    extras: [
      'Production Astro reference: https://github.com/agonist/astro-speedrun-seo',
      'Styled components: pnpm dlx shadcn@latest add @contentbit/astro-pack',
    ],
  }
}

export const TARGET_ADAPTERS: Record<Target, InitTargetAdapter> = {
  react: {
    markdownChoices: ['react-markdown', 'none'],
    runtimeDependencies: reactRuntime,
    createPlan: createReactPlan,
  },
  markdown: {
    markdownChoices: ['none'],
    runtimeDependencies: () => runtimeWith(),
    createPlan: async ({ examples }) => ({
      files: [],
      render: `Render it: contentbit render content/${examples ? 'example' : '<file>'}.md`,
      extras: [],
    }),
  },
  astro: {
    // Astro projects usually reuse their host Markdown pipeline.
    markdownChoices: ['none'],
    runtimeDependencies: () => runtimeWith('@contentbit/astro'),
    createPlan: createAstroPlan,
  },
}

/** Where each framework contentbit names writes its build, by the dependency that names it. */
const FRAMEWORK_BUILDS: Array<[dependency: string, folder: string]> = [
  ['astro', 'dist'],
  ['next', 'out'],
  ['@tanstack/react-start', 'dist/client'],
  ['@11ty/eleventy', '_site'],
]

export function frameworkBuildFolder(deps: Record<string, string>): string | undefined {
  return FRAMEWORK_BUILDS.find(([dependency]) => dependency in deps)?.[1]
}

export function detectTarget(deps: Record<string, string>): Target {
  const hasReact = Boolean(deps.react)
  const hasAstro = Boolean(deps.astro)
  return hasAstro ? 'astro' : hasReact ? 'react' : 'markdown'
}
