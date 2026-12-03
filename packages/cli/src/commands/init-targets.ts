import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export type Target = 'react' | 'markdown' | 'astro'

/** Astro's own Markdown processor, by package: Sätteri from Astro 7, remark before it. */
const ASTRO_MARKDOWN = {
  '@astrojs/markdown-satteri': 'createSatteriMarkdownProcessor',
  '@astrojs/markdown-remark': 'createMarkdownProcessor',
} as const
type AstroMd = keyof typeof ASTRO_MARKDOWN
const isAstroMd = (md: Md): md is AstroMd => md in ASTRO_MARKDOWN

export type Md = 'react-markdown' | AstroMd | 'none'

export const TARGETS: Target[] = ['react', 'markdown', 'astro']

type ScaffoldFile = [path: string, content: string]

export interface InitTargetPlan {
  files: ScaffoldFile[]
  render: string[]
  extras: string[]
}

interface InitTargetContext {
  cwd: string
  deps: Record<string, string>
  md: Md
  examples: boolean
  noPage: boolean
  noStyled: boolean
  /** The project's package runner, such as `pnpm dlx` or `npx`. */
  dlx: string
  installStyledPack: (pack: string) => Promise<boolean>
}

interface InitTargetAdapter {
  /** The prose adapters the target can wire, the default first. */
  markdownChoices(cwd: string, deps: Record<string, string>): Md[]
  /** The packages the target renders with, on top of the ones every typed-block project needs. */
  runtimeDependencies(md: Md, cwd: string): string[]
  createPlan(ctx: InitTargetContext): Promise<InitTargetPlan>
}

interface Manifest {
  version: string
  dependencies?: Record<string, string>
}

/** The manifest of a package as the project resolves it from cwd, if it is installed. */
export function installedManifest(cwd: string, name: string): Manifest | undefined {
  for (let dir = cwd; ; dir = dirname(dir)) {
    const path = join(dir, 'node_modules', name, 'package.json')
    if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8')) as Manifest
    if (dirname(dir) === dir) return undefined
  }
}

/** The Markdown processor package the project's Astro renders with. */
function astroMarkdown(cwd: string, deps: Record<string, string>): AstroMd {
  const version = installedManifest(cwd, 'astro')?.version ?? deps.astro ?? ''
  const major = Number(/\d+/.exec(version)?.[0] ?? 7)
  return major < 7 ? '@astrojs/markdown-remark' : '@astrojs/markdown-satteri'
}

/** The processor at the version the installed Astro asks for, so the two share one copy. */
function astroMarkdownDependency(md: AstroMd, cwd: string): string {
  const range = installedManifest(cwd, 'astro')?.dependencies?.[md]
  return range ? `${md}@${range}` : md
}

/** blocks/markdown.ts — Astro's own Markdown processor as the renderMarkdown of ContentBlocks. */
function astroMarkdownTemplate(md: AstroMd): string {
  return `// Astro's own Markdown processor renders the prose between blocks and inside
// them. Pass it to ContentBlocks as renderMarkdown.
import { ${ASTRO_MARKDOWN[md]} } from '${md}'

const processor = ${ASTRO_MARKDOWN[md]}()

export async function renderMarkdown(markdown: string): Promise<string> {
  return (await (await processor).render(markdown)).code
}
`
}

/** Components for the generic blocks that the example uses, for a project without the styled
 * pack, which renders every generic block. */
const REACT_GENERIC_COMPONENTS = `// callout and steps are generic blocks from @contentbit/blocks.
const CalloutBlock = defineBlockComponent(calloutBlock, ({ node, ctx }) => (
  <aside
    data-type={node.props.type}
    style={{ margin: '1.5rem 0', border: '1px solid #d4d4d4', borderRadius: '0.5rem', padding: '0 1rem' }}
  >
    {node.props.title ? (
      <p>
        <strong>{node.props.title}</strong>
      </p>
    ) : null}
    {ctx.renderMarkdown(node.data.markdown)}
  </aside>
))

const StepsBlock = defineBlockComponent(stepsBlock, ({ node, ctx }) => (
  <ol style={{ margin: '1.5rem 0', paddingLeft: '1.5rem' }}>
    {node.data.items.map((item, index) => (
      <li key={index}>{ctx.renderMarkdown(item.text)}</li>
    ))}
  </ol>
))

`

/** blocks/components.tsx — React components for custom blocks, next to their definitions, and
 * for the generic blocks of the example when no styled pack renders them. */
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
  const genericImport = styled
    ? ''
    : "import { calloutBlock, stepsBlock } from '@contentbit/blocks'\n"
  return `${genericImport}import { defineBlockComponent, defineBlockComponents } from '@contentbit/react'

import { quote } from './registry'

${styled ? '' : REACT_GENERIC_COMPONENTS}// One React component per custom block, keyed by block name. Definitions
// live in ./registry.ts — add a block there, add its component here, and
// the rest of the app never changes.
const QuoteBlock = defineBlockComponent(quote, ({ node, ctx }) => {
  const data = node.data
${body}
})

export const blockComponents = defineBlockComponents(${styled ? '[quote]' : '[calloutBlock, stepsBlock, quote]'}, {
${styled ? '' : '  callout: CalloutBlock,\n  steps: StepsBlock,\n'}  quote: QuoteBlock,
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

export const metadata = {
  title: 'Hello, Content Blocks',
  description: 'An example page that renders validated Markdown blocks.',
}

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

const ASTRO_CALLOUT_BLOCK = `---
// The Astro component for the generic \`callout\` block.
// Block props arrive as component props; its Markdown arrives via <slot />.
interface Props {
  type?: 'note' | 'tip' | 'warning' | 'important' | 'tldr'
  title?: string
}

const { type = 'note', title } = Astro.props
---

<aside
  data-type={type}
  style="margin: 1.5rem 0; border: 1px solid #d4d4d4; border-radius: 0.5rem; padding: 0 1rem;"
>
  {title ? <p><strong>{title}</strong></p> : null}
  <slot />
</aside>
`

const ASTRO_STEPS_BLOCK = `---
// The Astro component for the generic \`steps\` block. Each step is Markdown,
// rendered through ctx.renderMarkdown.
import type { AstroBlockContext } from '@contentbit/astro'
import type { StepsData } from '@contentbit/blocks'
import type { ValidatedBlockNode } from '@contentbit/core'

interface Props {
  node: ValidatedBlockNode<StepsData>
  ctx: AstroBlockContext
}

const { node, ctx } = Astro.props
const steps = await Promise.all(node.data.items.map((item) => ctx.renderMarkdown(item.text)))
---

<ol style="margin: 1.5rem 0; padding-left: 1.5rem;">
  {steps.map((html) => <li set:html={html} />)}
</ol>
`

/** The example page: styled pack renderer or the headless ContentBlocks with the components of
 * the blocks the example uses. */
function astroPage(styled: boolean, md: Md): string {
  const importLine = styled
    ? "import ContentRenderer from '../components/content-blocks/content-renderer.astro'"
    : "import { ContentBlocks } from '@contentbit/astro/components'"
  const renderer = styled ? 'ContentRenderer' : 'ContentBlocks'
  const components = styled
    ? '{ quote: QuoteBlock }'
    : '{ callout: CalloutBlock, steps: StepsBlock, quote: QuoteBlock }'
  const headlessImports = styled
    ? ''
    : `import CalloutBlock from '../../blocks/CalloutBlock.astro'
import StepsBlock from '../../blocks/StepsBlock.astro'
`
  const prose = isAstroMd(md) ? '\n        renderMarkdown={renderMarkdown}' : ''
  const proseImport = isAstroMd(md)
    ? "import { renderMarkdown } from '../../blocks/markdown'\n"
    : ''
  return `---
import { genericBlocks } from '@contentbit/blocks'
import { assertValidDocument, compileDocument, createBlockRegistry } from '@contentbit/core'
// Vite's ?raw import keeps this example independent from the host project's
// content collections.
import source from '../../content/example.md?raw'

${importLine}

// Definitions in blocks/registry.ts are shared with the validate CLI.
import customBlocks from '../../blocks/registry'
${proseImport}${headlessImports}import QuoteBlock from '../../blocks/QuoteBlock.astro'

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
      <${renderer}
        document={document}
        components={${components}}${prose}
      />
    </main>
  </body>
</html>
`
}

function reactRuntime(md: Md): string[] {
  return ['@contentbit/react', ...(md === 'none' ? [] : [md])]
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
      ? ['Start the dev server and open /example to see the article rendered.']
      : [
          'Render it: import { Content } from "./components/content-blocks"',
          '<Content source={...a Markdown file as a string} />',
        ]

  return {
    files,
    render,
    extras: [`Styled components: ${ctx.dlx} shadcn@latest add @contentbit/generic-pack`],
  }
}

async function createAstroPlan(ctx: InitTargetContext): Promise<InitTargetPlan> {
  const files: ScaffoldFile[] = [['blocks/QuoteBlock.astro', ASTRO_QUOTE_BLOCK]]
  if (isAstroMd(ctx.md)) {
    files.push(['blocks/markdown.ts', astroMarkdownTemplate(ctx.md)])
  }
  const componentsJsonPath = join(ctx.cwd, 'components.json')
  const styled =
    !ctx.noStyled &&
    existsSync(componentsJsonPath) &&
    (await ctx.installStyledPack('@contentbit/astro-pack'))

  if (!ctx.noPage) {
    if (!styled) {
      files.push(['blocks/CalloutBlock.astro', ASTRO_CALLOUT_BLOCK])
      files.push(['blocks/StepsBlock.astro', ASTRO_STEPS_BLOCK])
    }
    files.push(['src/pages/example.astro', astroPage(styled, ctx.md)])
  }

  return {
    files,
    render: [
      ctx.noPage
        ? `Wire content/ into your Astro content collection and render it with @contentbit/astro${isAstroMd(ctx.md) ? ', passing renderMarkdown from blocks/markdown.ts' : ''}.`
        : 'Start the dev server and open /example to see the article rendered.',
    ],
    extras: [`Styled components: ${ctx.dlx} shadcn@latest add @contentbit/astro-pack`],
  }
}

export const TARGET_ADAPTERS: Record<Target, InitTargetAdapter> = {
  react: {
    markdownChoices: () => ['react-markdown', 'none'],
    runtimeDependencies: reactRuntime,
    createPlan: createReactPlan,
  },
  markdown: {
    markdownChoices: () => ['none'],
    runtimeDependencies: () => [],
    createPlan: ({ examples }) =>
      Promise.resolve({
        files: [],
        render: [],
        extras: [
          `Turn a file's typed blocks into plain Markdown: contentbit render content/${examples ? 'example' : '<file>'}.md`,
        ],
      }),
  },
  astro: {
    markdownChoices: (cwd, deps) => [astroMarkdown(cwd, deps), 'none'],
    runtimeDependencies: (md, cwd) => [
      '@contentbit/astro',
      ...(isAstroMd(md) ? [astroMarkdownDependency(md, cwd)] : []),
    ],
    createPlan: createAstroPlan,
  },
}

export function detectTarget(deps: Record<string, string>): Target {
  const hasReact = Boolean(deps.react)
  const hasAstro = Boolean(deps.astro)
  return hasAstro ? 'astro' : hasReact ? 'react' : 'markdown'
}
