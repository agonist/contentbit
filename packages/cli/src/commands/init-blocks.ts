import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import type { Io } from '../run.js'

import { loadRegistry } from '../content-project.js'
import { writeFileAtomic } from '../write-file.js'
import type { PackageManager } from './init-ci.js'
import { runInstall } from './package-manager.js'
import {
  detectTarget,
  installedManifest,
  TARGET_ADAPTERS,
  TARGETS,
  type Md,
  type Target,
} from './init-targets.js'

export interface BlocksFlags {
  target?: string
  md?: string
  yes?: boolean
}

const REGISTRY_TEMPLATE = `// Custom block definitions for this project. The CLI and your app share
// this module — Node 22.18+ imports TypeScript directly:
//
//   contentbit validate
//
// Definitions stay framework-free (the CLI and every render target use
// them); render components live next door in blocks/components.tsx or
// framework-specific component files copied from the shadcn registry.
// Docs: https://contentbit.dev/docs/guides/custom-blocks
import { defineBlock, markdownBody, type BlockDefinition } from '@contentbit/core'
import { z } from 'zod'

export const quote = defineBlock({
  name: 'quote',
  description: 'A pull quote with an author.',
  props: z.object({
    author: z.string().min(1),
    role: z.string().optional(),
  }),
  content: markdownBody({ minLength: 3 }),
  authoring: {
    useWhen: ['Quoting a person to support a point'],
    avoidWhen: ['Highlighting your own remark, use callout instead'],
    example: ':::quote{author="Ada Lovelace"}\\nThe Analytical Engine weaves algebraic patterns.\\n:::',
  },
})

export default [quote] satisfies BlockDefinition<unknown>[]
`

export const EXAMPLE_CONTENT_GLOB = 'content/**/*.{md,mdx}'

const EXAMPLE_CONTENT = `---
slug: hello-content-blocks
type: article
intent: learn the contentbit authoring workflow
linksTo:
  - related-contentbit-workflows
aliases:
  - getting-started-contentbit
keywords:
  primary: validated Markdown blocks
  secondary: [content workflow, agent writing]
---

# Hello, Content Blocks

Regular Markdown works everywhere. Blocks add validated structure:

:::callout{type="tip" title="Try breaking this file"}
Run the validate script and you will get file:line:col diagnostics.
:::

:::steps
1. Edit this file and add or break a block.
2. Run \`contentbit validate\`.
3. Render it with the target you picked at init.
:::

This one is a **custom block**, defined in \`blocks/registry.ts\` and rendered
by the \`QuoteBlock\` component, in about twenty lines:

:::quote{author="Ada Lovelace" role="Notes on the Analytical Engine, 1843"}
The Analytical Engine weaves algebraic patterns just as the Jacquard loom
weaves flowers and leaves.
:::
`

const RELATED_CONTENT = `---
slug: related-contentbit-workflows
type: article
intent: learn the contentbit validation workflow
linksTo:
  - hello-content-blocks
keywords:
  primary: contentbit workflow
  secondary: [validation loop, internal links]
---

# Related contentbit workflows

This supporting page exists to show internal links in frontmatter. The link
graph is authored once with \`slug\` and \`linksTo\`, and \`contentbit validate\`
reports any target that no page has.

:::callout{type="note"}
After you build the site, \`contentbit context\` lists every page's links in
and out, as the built pages render them.
:::
`

export const GUIDE_PATH = 'contentbit-guide.md'

/** blocks/package.json in a package that declares CommonJS, so that Node reads the registry and
 * every module it imports from blocks/ as an ES module, as bundlers already do. */
const BLOCKS_PACKAGE_JSON = `${JSON.stringify({ type: 'module' }, null, 2)}\n`

export const BLOCKS_CONFIG = ["  registry: './blocks/registry.ts',", '  genericBlocks: true,']

export interface Blocks {
  target: Target
  md: Md
  runtime: string[]
  dev: string[]
}

/** Pick the render target and Markdown library, and the packages typed blocks need. Returns an
 * exit code when it cannot go on. */
export async function prepareBlocks(
  input: BlocksFlags,
  cwd: string,
  deps: Record<string, string>,
  io: Io,
): Promise<Blocks | number> {
  const interactive = !input.yes && process.stdin.isTTY && process.stdout.isTTY
  let target: Target
  if (input.target) {
    if (!TARGETS.includes(input.target as Target)) {
      io.stderr(`Unknown target "${input.target}". Use one of: ${TARGETS.join(', ')}`)
      return 2
    }
    target = input.target as Target
  } else if (interactive) {
    const { isCancel, select } = await import('@clack/prompts')
    const answer = await select({
      message: 'Render target?',
      initialValue: detectTarget(deps),
      options: [
        { value: 'react', label: 'React', hint: 'ContentBlocks component' },
        { value: 'astro', label: 'Astro', hint: 'standalone .astro example' },
        { value: 'markdown', label: 'Plain Markdown', hint: 'fallback rendering only' },
      ],
    })
    if (isCancel(answer)) return 1
    target = answer
  } else {
    target = detectTarget(deps)
  }

  const choices = TARGET_ADAPTERS[target].markdownChoices(cwd, deps)
  let md: Md
  if (input.md) {
    if (!choices.includes(input.md as Md)) {
      io.stderr(`Unknown markdown library "${input.md}". Use one of: ${choices.join(', ')}`)
      return 2
    }
    md = input.md as Md
  } else if (choices.length > 1 && interactive) {
    const { isCancel, select } = await import('@clack/prompts')
    const answer = await select({
      message: 'Markdown library for prose rendering?',
      initialValue: choices[0],
      options: choices.map((c) => ({
        value: c,
        label: c,
        hint: c === 'none' ? 'wire one yourself later' : 'installed and wired for you',
      })),
    })
    if (isCancel(answer)) return 1
    md = answer
  } else {
    md = choices[0]
  }

  // Block schemas are zod 4 schemas, and installing zod over a project's zod 3 would upgrade it.
  const zod = zodMajor(cwd, deps)
  if (zod !== undefined && zod < 4) {
    io.stderr(
      `init: typed blocks define their props with zod 4, and this project has zod ${zod}. Upgrade zod to 4, then run contentbit init --blocks again.`,
    )
    return 1
  }
  return {
    target,
    md,
    runtime: [
      '@contentbit/core',
      '@contentbit/blocks',
      ...(zod === undefined ? ['zod@^4'] : []),
      ...TARGET_ADAPTERS[target].runtimeDependencies(md, cwd),
    ],
    dev: ['@contentbit/studio'],
  }
}

export interface BlocksFiles {
  files: Array<[path: string, content: string]>
  render: string[]
  extras: string[]
}

/** The registry, the render target's files, and example content when the site has no Markdown
 * of its own. */
export async function blocksFiles(
  blocks: Blocks,
  {
    cwd,
    deps,
    examples,
    commonjs,
    noPage,
    noStyled,
    noInstall,
    pm,
  }: {
    cwd: string
    deps: Record<string, string>
    examples: boolean
    commonjs: boolean
    noPage: boolean
    noStyled: boolean
    noInstall: boolean
    pm: PackageManager
  },
  io: Io,
): Promise<BlocksFiles> {
  const plan = await TARGET_ADAPTERS[blocks.target].createPlan({
    cwd,
    deps,
    md: blocks.md,
    examples,
    noPage: noPage || !examples,
    noStyled,
    dlx: pm === 'npm' ? 'npx' : dlxCommand(pm).flat().join(' '),
    installStyledPack: (pack) => installStyledPack(cwd, pack, noInstall, pm, io),
  })
  return {
    files: [
      ['blocks/registry.ts', REGISTRY_TEMPLATE],
      ...(commonjs
        ? ([['blocks/package.json', BLOCKS_PACKAGE_JSON]] as Array<[string, string]>)
        : []),
      ...(examples
        ? ([
            ['content/example.md', EXAMPLE_CONTENT],
            ['content/related.md', RELATED_CONTENT],
          ] as Array<[string, string]>)
        : []),
      ...plan.files,
    ],
    render: plan.render,
    extras: plan.extras,
  }
}

/** Generate the block guide from the registry, unless the project has one. */
export async function writeBlockGuide(cwd: string, io: Io): Promise<void> {
  if (existsSync(join(cwd, GUIDE_PATH))) {
    io.stdout(`skipped: ${GUIDE_PATH}, which contentbit instructions --out ${GUIDE_PATH} refreshes`)
    return
  }
  let registry
  try {
    registry = await loadRegistry(join(cwd, 'blocks/registry.ts'))
  } catch {
    registry = await loadRegistry() // packages not installed yet (--no-install)
  }
  const guide = registry.toAuthoringGuide({ audience: 'llm', includeExamples: true })
  await writeFileAtomic(join(cwd, GUIDE_PATH), guide)
  io.stdout(`created: ${GUIDE_PATH} (LLM authoring instructions)`)
}

/** The major version of the zod the project resolves, or names in package.json. */
function zodMajor(cwd: string, deps: Record<string, string>): number | undefined {
  const version = installedManifest(cwd, 'zod')?.version ?? deps.zod
  const major = version === undefined ? undefined : /(\d+)/.exec(version)?.[1]
  return major === undefined ? undefined : Number(major)
}

function dlxCommand(pm: PackageManager): [string, string[]] {
  if (pm === 'pnpm') return ['pnpm', ['dlx']]
  if (pm === 'yarn') return ['yarn', ['dlx']]
  if (pm === 'bun') return ['bunx', []]
  return ['npx', ['--yes']]
}

/** Wire the @contentbit shadcn registry and install a styled pack. Returns true on success. */
async function installStyledPack(
  cwd: string,
  pack: string,
  noInstall: boolean,
  pm: PackageManager,
  io: Io,
): Promise<boolean> {
  const componentsJsonPath = join(cwd, 'components.json')
  const componentsJson = JSON.parse(await readFile(componentsJsonPath, 'utf8')) as {
    registries?: Record<string, string>
  }
  componentsJson.registries ??= {}
  if (!componentsJson.registries['@contentbit']) {
    componentsJson.registries['@contentbit'] = 'https://contentbit.dev/r/{name}.json'
    await writeFileAtomic(componentsJsonPath, `${JSON.stringify(componentsJson, null, 2)}\n`)
    io.stdout('added @contentbit registry to components.json')
  }
  if (noInstall) {
    io.stdout(`skipped: shadcn add ${pack}`)
    return true
  }
  const [bin, prefix] = dlxCommand(pm)
  io.stdout(`installing the styled pack: shadcn add ${pack}`)
  const code = await runInstall(bin, [...prefix, 'shadcn@latest', 'add', pack, '--yes'], cwd)
  if (code !== 0) io.stderr('styled pack install failed; falling back to the headless renderer')
  return code === 0
}
