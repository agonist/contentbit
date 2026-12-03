import { readFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { VERSION } from '@contentbit/core'

import { REMOVED_COMMANDS, type Io } from '../run.js'

import { resolveContentFiles } from '../content-project.js'
import { addCommand, packageManagerSetup, runInstall } from './package-manager.js'
import { loadContentbitConfig, type LoadedContentbitConfig } from '../project-config.js'
import { writeFileAtomic } from '../write-file.js'
import { configFile, contentConfig, linksConfig, siteBuildConfig } from './adopt-routes.js'
import { installAgentIntegration } from './agents.js'
import { findMarkdown, type FoundMarkdown } from './find-markdown.js'
import {
  BLOCKS_CONFIG,
  blocksFiles,
  EXAMPLE_CONTENT_GLOB,
  prepareBlocks,
  writeBlockGuide,
  type BlocksFlags,
} from './init-blocks.js'
import { writeGithubWorkflow } from './init-ci.js'
import { setUpSite, type SiteSetup } from './init-site.js'

const SEO_CONFIG_TEMPLATE = `import type { SeoConfigInput } from 'contentbit'

export default {
  pageTypes: {
    article: {
      requiredFrontmatter: ['type', 'intent', 'keywords.primary'],
      minOutgoingLinks: 1,
    },
    alternative: {
      requiredFrontmatter: ['type', 'intent', 'keywords.primary'],
      requiredSections: [
        { id: 'overview', headings: ['Overview', 'Summary'] },
        { id: 'alternatives', headings: ['Best alternatives', 'Top alternatives'] },
        { id: 'comparison', headings: ['Comparison', 'Feature comparison'] },
        { id: 'faq', headings: ['FAQ', 'Frequently asked questions'] },
      ],
      requiredBlocks: ['comparison'],
      recommendedBlocks: ['faq', 'key-metrics'],
      minOutgoingLinks: 2,
    },
    comparison: {
      requiredFrontmatter: ['type', 'intent', 'keywords.primary'],
      requiredSections: [
        { id: 'overview', headings: ['Overview', 'Summary'] },
        { id: 'comparison', headings: ['Comparison', 'Feature comparison'] },
        { id: 'recommendation', headings: ['Recommendation', 'Which should you choose?'] },
      ],
      requiredBlocks: ['comparison'],
      recommendedBlocks: ['faq'],
      minOutgoingLinks: 2,
    },
    integration: {
      requiredFrontmatter: ['type', 'intent', 'keywords.primary'],
      requiredSections: [
        { id: 'overview', headings: ['Overview', 'Summary'] },
        { id: 'setup', headings: ['Setup', 'How to connect'] },
        { id: 'use-cases', headings: ['Use cases', 'Common workflows'] },
      ],
      recommendedBlocks: ['steps', 'faq'],
      minOutgoingLinks: 2,
    },
    'use-case': {
      requiredFrontmatter: ['type', 'intent', 'keywords.primary'],
      requiredSections: [
        { id: 'overview', headings: ['Overview', 'Summary'] },
        { id: 'workflow', headings: ['Workflow', 'How it works'] },
        { id: 'outcomes', headings: ['Outcomes', 'Results'] },
      ],
      recommendedBlocks: ['steps', 'key-metrics'],
      minOutgoingLinks: 2,
    },
  },
  pages: {},
} satisfies SeoConfigInput
`

const SCRIPTS = {
  'content:check': 'contentbit check',
  'content:context': 'contentbit context',
}
const REMOVED_COMMAND = new RegExp(`\\bcontentbit (?:${[...REMOVED_COMMANDS.keys()].join('|')})\\b`)

/** Write a file unless it already exists; returns what happened for the summary. */
async function scaffold(path: string, content: string): Promise<'created' | 'skipped'> {
  try {
    await readFile(path, 'utf8')
    return 'skipped'
  } catch {
    await writeFileAtomic(path, content)
    return 'created'
  }
}

export interface InitCommandInput extends BlocksFlags {
  blocks?: boolean
  cwd?: string
  noInstall?: boolean
  noPage?: boolean
  noStyled?: boolean
  noAgents?: boolean
  claude?: boolean
  seo?: boolean
  ci?: 'github'
}

interface PackageJson {
  type?: string
  scripts?: Record<string, string>
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
}

export async function initCommand(input: InitCommandInput, io: Io): Promise<number> {
  const cwd = resolve(input.cwd ?? process.cwd())
  const pkgPath = join(cwd, 'package.json')
  let pkg: PackageJson
  try {
    pkg = JSON.parse(await readFile(pkgPath, 'utf8'))
  } catch {
    io.stderr('No package.json found. Run this inside a project (npm init first).')
    return 1
  }

  if (!input.blocks) {
    const flags = [
      input.target !== undefined && '--target',
      input.md !== undefined && '--md',
      input.noPage && '--no-page',
      input.noStyled && '--no-styled',
    ].filter((flag) => typeof flag === 'string')
    if (flags.length > 0) {
      io.stderr(
        `init: ${flags.join(' and ')} ${flags.length === 1 ? 'sets up typed blocks, so it needs' : 'set up typed blocks, so they need'} --blocks.`,
      )
      return 2
    }
  }

  const deps: Record<string, string> = { ...pkg.dependencies, ...pkg.devDependencies }
  const pm = packageManagerSetup(cwd)
  const blocks = input.blocks ? await prepareBlocks(input, cwd, deps, io) : undefined
  if (typeof blocks === 'number') return blocks

  const atCliVersion = (name: string) =>
    name === 'contentbit' || name.startsWith('@contentbit/') ? `${name}@${VERSION}` : name
  const runtime = (blocks?.runtime ?? []).map(atCliVersion)
  const dev = ['contentbit', ...(blocks?.dev ?? [])].map(atCliVersion)
  if (input.noInstall) {
    io.stdout(
      `skipped install: ${runtime.length > 0 ? `${runtime.join(' ')} + ` : ''}${dev.join(' ')} (dev)`,
    )
  } else {
    for (const [packages, asDev] of [
      [runtime, false],
      [dev, true],
    ] as const) {
      if (packages.length === 0) continue
      io.stdout(`installing with ${pm.name}: ${packages.join(' ')}${asDev ? ' (dev)' : ''}`)
      if ((await runInstall(pm.name, addCommand(pm.name, packages, asDev), cwd)) !== 0) {
        io.stderr('install failed')
        return 1
      }
    }
  }

  const markdown = await findMarkdown(cwd)
  // The configs and the modules in blocks/ are written with import and export. Node reads a .ts
  // file as CommonJS in a package that declares it, which is what npm init writes, so there the
  // configs are .mts files and blocks/ gets a package.json that declares ES modules.
  const commonjs = pkg.type === 'commonjs'
  const extension = commonjs ? 'mts' : 'ts'
  const seoConfigName = `contentbit.seo.config.${extension}`
  const existing = await existingConfig(cwd, io)
  const configured = existing?.config.content
  const contentFiles = configured
    ? await resolveContentFiles(configured, 'init', { cwd: existing.cwd, allowEmpty: true })
    : markdown.files
  const site = await setUpSite(cwd, contentFiles)
  const examples = blocks !== undefined && contentFiles.length === 0
  for (const line of siteSummary(site, configured ? undefined : markdown, examples)) {
    io.stdout(line)
  }

  if (existing) {
    const missing = [
      ...(configured ? [] : contentConfig(markdown.globs)),
      ...(existing.config.site?.build || !site.siteBuild ? [] : siteBuildConfig(site.siteBuild)),
      ...(existing.config.links?.routes || !site.proposal ? [] : linksConfig(site.proposal)),
    ]
    const name = basename(existing.path)
    if (missing.length === 0) io.stdout(`kept: ${name}`)
    else {
      io.stdout(`kept: ${name}. Add what check needs to it, merged with the fields it has:`)
      for (const line of missing) io.stdout(line)
    }
  } else {
    const fields = [
      ...contentConfig(examples ? [EXAMPLE_CONTENT_GLOB] : markdown.globs),
      ...(blocks ? BLOCKS_CONFIG : []),
      ...(input.seo ? [`  seo: './${seoConfigName}',`] : []),
      ...(site.proposal ? linksConfig(site.proposal) : []),
      ...(site.siteBuild ? siteBuildConfig(site.siteBuild) : []),
    ]
    const configName = `contentbit.config.${extension}`
    const result = await scaffold(join(cwd, configName), configFile(fields))
    io.stdout(`${result}: ${configName}`)
  }
  if (input.seo) {
    const result = await scaffold(join(cwd, seoConfigName), SEO_CONFIG_TEMPLATE)
    io.stdout(`${result}: ${seoConfigName}`)
  }

  const blockSteps = blocks
    ? await blocksFiles(
        blocks,
        {
          cwd,
          deps,
          examples,
          commonjs,
          noPage: Boolean(input.noPage),
          noStyled: Boolean(input.noStyled),
          noInstall: Boolean(input.noInstall),
          pm: pm.name,
        },
        io,
      )
    : undefined
  if (blockSteps) {
    if (!examples) {
      io.stdout(
        `the site has ${contentFiles.length} Markdown ${contentFiles.length === 1 ? 'file' : 'files'}, so init adds no example content or page`,
      )
    }
    for (const [rel, content] of blockSteps.files) {
      io.stdout(`${await scaffold(join(cwd, rel), content)}: ${rel}`)
    }
    await writeBlockGuide(cwd, io)
  }

  // Re-read: the install may have changed package.json.
  const fresh = JSON.parse(await readFile(pkgPath, 'utf8')) as PackageJson
  const scripts: Record<string, string> = { ...fresh.scripts }
  const wanted: Record<string, string> = {
    ...SCRIPTS,
    ...(blocks && { studio: 'contentbit studio' }),
  }
  for (const [name, command] of Object.entries(wanted)) {
    const current = scripts[name]
    if (current === undefined) {
      scripts[name] = command
      io.stdout(`added script: ${name}`)
    } else if (name === 'content:check' && !/\bcontentbit check\b/.test(current)) {
      io.stdout(
        `kept script: content:check, which runs "${current}". Change it to "${command}" to check the built pages.`,
      )
    }
  }
  for (const [name, command] of Object.entries(scripts)) {
    const removed = name === 'content:check' ? undefined : REMOVED_COMMAND.exec(command)?.[0]
    if (removed) {
      io.stdout(
        `kept script: ${name}, which runs "${removed}", a command 2.0 removed. Remove it: contentbit check and contentbit context replace the removed commands.`,
      )
    }
  }
  if (Object.keys(scripts).length !== Object.keys(fresh.scripts ?? {}).length) {
    await writeFileAtomic(pkgPath, `${JSON.stringify({ ...fresh, scripts }, null, 2)}\n`)
  }

  if (!input.noAgents) await installAgentIntegration(cwd, { claude: input.claude || undefined }, io)

  const hasBuildScript = Boolean(scripts.build)
  const workflow =
    input.ci === 'github' ? await writeGithubWorkflow(cwd, { pm, hasBuildScript }, io) : undefined

  const hasMarkdown = contentFiles.length > 0
  const routed = Boolean(existing?.config.links?.routes) || (site.proposal?.routes.length ?? 0) > 0
  const steps: string[][] = [
    ...(blockSteps && !site.proposal?.attached ? [blockSteps.render] : []),
    [
      hasBuildScript
        ? `Build the site: ${pm.name} run build`
        : 'Build the site with its build command.',
      ...(site.siteBuild && !site.foundBuild
        ? [
            `check reads the built pages from ${site.siteBuild}, and fails until the build writes them.`,
          ]
        : []),
      ...(hasMarkdown && !routed
        ? [
            'Then run contentbit adopt: it proposes the links.routes that attach the Markdown to the built pages.',
          ]
        : []),
    ],
    [
      `Check the built pages${hasMarkdown || examples ? ' and the Markdown' : ''}: ${pm.name} run content:check`,
      workflow
        ? `${workflow.path} runs it in CI after the build, on pushes to ${workflow.branch} and on pull requests.`
        : input.ci
          ? "In CI, run it after the site's build, as the steps above do."
          : "In CI, run it after the site's build. contentbit init --ci github writes a GitHub Actions workflow for it.",
    ],
    [`Give an agent a page's context, or the whole site's: ${pm.name} run content:context`],
    ...(blocks ? [[`Browse the built pages and the Markdown: ${pm.name} run studio`]] : []),
    ...(blockSteps?.extras.map((extra) => [extra]) ?? []),
  ].filter((step) => step.length > 0)
  io.stdout('')
  io.stdout('Done. Next steps:')
  steps.forEach(([first, ...rest], index) => {
    io.stdout(`  ${index + 1}. ${first}`)
    for (const line of rest) io.stdout(`     ${line}`)
  })
  io.stdout('  Docs: https://contentbit.dev/docs')
  return 0
}

/** The project's config, or undefined when it has none. A config that does not load is kept as
 * it is, and init compares nothing with it. */
async function existingConfig(cwd: string, io: Io): Promise<LoadedContentbitConfig | undefined> {
  try {
    return await loadContentbitConfig(cwd)
  } catch (error) {
    io.stderr(
      `init: the project's contentbit config did not load, so init leaves it as it is: ${error instanceof Error ? error.message : String(error)}`,
    )
    return undefined
  }
}

function siteSummary(
  { framework, serverRendered, siteBuild, foundBuild, proposal }: SiteSetup,
  markdown: FoundMarkdown | undefined,
  examples: boolean,
): string[] {
  const lines: string[] = []
  if (foundBuild) {
    const { path, pages } = foundBuild
    lines.push(`found build: ${path}, ${pages} ${pages === 1 ? 'page' : 'pages'}`)
  } else if (siteBuild && framework) {
    lines.push(`no build yet in ${siteBuild}, the folder ${framework.name} builds to`)
  }
  if (serverRendered) lines.push(serverRendered)
  if (markdown) {
    const count = markdown.files.length
    lines.push(
      count > 0
        ? `found Markdown: ${count} ${count === 1 ? 'file' : 'files'} in ${markdown.globs.join(', ')}`
        : examples
          ? 'found Markdown: none, so init adds example content to content/'
          : 'found Markdown: none, so check reads the built pages alone',
    )
  }
  if (proposal && proposal.routes.length > 0) {
    if (proposal.prefixDefaultLocale === false) {
      lines.push(`links.defaultLocale: ${proposal.defaultLocale}, served without a locale prefix`)
    }
    lines.push(
      `links.routes: ${proposal.attached} of ${proposal.files} Markdown files attach to built pages`,
      ...proposal.routes.map(({ dir, pattern }) => `  ${dir}  ${pattern}`),
    )
  } else if (proposal) {
    lines.push(`links.routes: none, no route gives a Markdown file the URL of a built page`)
  }
  return lines
}
