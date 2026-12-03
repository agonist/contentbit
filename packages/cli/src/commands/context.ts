import { resolve } from 'node:path'

import type { ContentProjectFinding, SeoBrief, SeoFinding } from '@contentbit/core'
import {
  findContextPage,
  pageContext,
  plannedPageContext,
  seoConfigFindings,
  siteContext,
  type ContextInput,
  type ContextTarget,
  type LinkOutTarget,
  type PageContext,
  type PlannedPageContext,
  type SiteContext,
  type SiteFinding,
} from '@contentbit/built-site'
import { buildCommand } from '@contentbit/project'

import { displayPath, projectRootNote, reportJson } from '../cli-format.js'
import { loadSite, ORIGIN_SOURCES } from '../load-site.js'
import { CliError, type Io } from '../run.js'

export interface ContextCommandInput {
  target?: string
  build?: string
  origin?: string
  seoConfig?: string
  noSeo?: boolean
  json?: boolean
}

const MAX_EXAMPLES = 3

export async function contextCommand(input: ContextCommandInput, io: Io): Promise<number> {
  const startDir = process.cwd()
  const loaded = await loadSite(
    'context',
    {
      build: input.build === undefined ? undefined : resolve(input.build),
      origin: input.origin,
      seoConfig: input.seoConfig,
      noSeo: input.noSeo,
    },
    startDir,
  )
  const { root } = loaded
  const note = projectRootNote('context', root)
  if (note) io.stderr(note)
  if (!loaded.site) {
    const folders = loaded.searched.map((folder) => displayPath(folder, root))
    throw new CliError(
      2,
      `context: no build folder in ${folders.slice(0, -1).join(', ')} or ${folders.at(-1)}. Build the site first with ${buildCommand(root)}, or pass its folder: contentbit context --build <folder>`,
    )
  }
  const context: ContextInput = loaded
  const { site, sources, markdown } = loaded
  if (sources.stale.size > 0) {
    io.stderr(
      `context: ${plural(sources.stale.size, 'Markdown file')} changed after the build in ${displayPath(site.root, root)}, so its pages may not show them yet. Rebuild the site with ${buildCommand(root)}.`,
    )
  }

  if (input.target === undefined) {
    const result = siteContext(context)
    io.stdout(
      input.json
        ? reportJson(result, root, site.root)
        : formatSiteContext(result, markdown?.files.length ?? 0, root),
    )
    return 0
  }
  const found = targetPage(context, input.target, startDir, root)
  if (found.kind === 'planned') {
    const result = plannedPageContext(found.seo, found.page)
    io.stdout(input.json ? reportJson(result, root, site.root) : formatPlannedPageContext(result))
    return 0
  }
  const result = pageContext(context, found.page)
  io.stdout(input.json ? reportJson(result, root, site.root) : formatPageContext(result, root))
  return 0
}

function targetPage(
  context: ContextInput,
  target: string,
  cwd: string,
  root: string,
): Extract<ContextTarget, { kind: 'page' | 'planned' }> {
  const found = findContextPage(context, target, cwd)
  switch (found.kind) {
    case 'page':
    case 'planned':
      return found
    case 'ambiguous':
      throw new CliError(
        2,
        `context: ${target} names ${found.pages.length} built pages: ${found.pages.join(', ')}. Pass the path of one of them.`,
      )
    case 'ambiguous-file':
      throw new CliError(
        2,
        `context: ${target} names ${found.files.length} Markdown files: ${found.files.map((file) => displayPath(file, root)).join(', ')}. Pass the path of one of them.`,
      )
    case 'unbuilt': {
      const { file, route } = found.document
      const reason = context.sources.unpublished.has(found.document)
        ? 'It is a draft or dated after today, so the site does not publish it yet.'
        : route === undefined
          ? 'links.routes gives it no route. Add its folder to links.routes in the contentbit config.'
          : `links.routes gives it the route ${route}, which the build does not have. Build the site, or fix links.routes if the site serves the file at another URL.`
      throw new CliError(2, `context: ${displayPath(file, root)} has no built page. ${reason}`)
    }
    case 'missing': {
      const invalid = seoConfigFindings(context).seoConfigFindings
      throw new CliError(
        2,
        `context: no built page, Markdown file, key or slug matches ${target}.${
          found.suggestion === undefined ? '' : ` Did you mean "${found.suggestion}"?`
        }${
          invalid
            ? ` The SEO config is invalid, so context cannot see the pages it plans. ${invalid.map((finding) => seoConfigProblem(finding, root)).join('; ')}.`
            : ''
        }`,
      )
    }
  }
}

function formatPageContext(context: PageContext, root: string): string {
  const { served, declared, source } = context
  const lines = [
    `# Page context: ${context.page}`,
    '',
    ...seoConfigNotice(context.seoConfigFindings, root),
  ]
  if (context.url) lines.push(`- URL: ${context.url}`)
  lines.push(
    `- Source: ${source ? `${displayPath(source.file, root)}, route ${source.route}` : 'none'}`,
    '',
    '## Served',
    '',
    `- Title: ${served.title ?? 'none'}`,
    `- Description: ${served.description ?? 'none'}`,
    `- Canonical: ${served.canonical ?? 'none'}`,
    `- Lang: ${served.lang ?? 'none'}`,
    `- Robots: ${served.robots.noindex ? 'noindex' : 'index'}, ${served.robots.nofollow ? 'nofollow' : 'follow'}`,
    `- Hreflang: ${list(served.alternates.map(({ hreflang, href }) => `${hreflang} ${href}`))}`,
    `- Structured data: ${list(served.structuredData)}`,
  )
  if (declared) lines.push(...formatDeclared(declared))

  lines.push('', `## Outline, ${plural(context.words, 'word')}`, '')
  if (context.intro) lines.push(`Intro: ${context.intro}`, '')
  for (const { level, text, id, words, body } of context.outline) {
    const indent = '  '.repeat(level - 1)
    const anchor = id === undefined ? '' : ` #${id}`
    lines.push(`${indent}- h${level} ${text}${anchor}, ${plural(words, 'word')}`)
    if (body) lines.push(`${indent}  ${body}`)
  }
  if (context.outline.length === 0) lines.push('No headings.')

  const linksIn = byPlacement(context.linksIn)
  lines.push(
    '',
    '## Links in',
    '',
    `${plural(linksIn.content.length, 'link')} from content on other pages, ${linksIn.layout.length} from the layout.`,
  )
  if (linksIn.content.length > 0) {
    lines.push('', 'From content:')
    for (const { from, text, anchor } of linksIn.content) {
      lines.push(`- ${from} "${text}"${anchor === undefined ? '' : ` to #${anchor}`}`)
    }
  }
  if (linksIn.layout.length > 0) {
    lines.push('', 'From the layout:')
    const byText = new Map<string, Set<string>>()
    for (const { from, text } of linksIn.layout) {
      byText.set(text, (byText.get(text) ?? new Set()).add(from))
    }
    for (const [text, pages] of byText) {
      lines.push(`- "${text}" on ${plural(pages.size, 'page')}: ${examples([...pages])}`)
    }
  }

  const linksOut = byPlacement(context.linksOut)
  const toOwnSections = linksOut.content.filter(
    ({ target }) => target.kind === 'page' && target.page === context.page,
  )
  lines.push(
    '',
    '## Links out',
    '',
    `${plural(linksOut.content.length, 'link')} in content, ${toOwnSections.length} of them to this page's own sections, and ${linksOut.layout.length} in the layout. contentbit context --json lists every link.`,
  )
  const toElsewhere = linksOut.content.filter((link) => !toOwnSections.includes(link))
  if (toElsewhere.length > 0) {
    lines.push('')
    for (const { href, text, target } of toElsewhere) {
      lines.push(
        target.kind === 'page'
          ? `- "${text}" to ${target.page}${target.anchor === undefined ? '' : `#${target.anchor}`}`
          : `- "${text}" to ${href}, ${targetLabel(target)}`,
      )
    }
  }

  lines.push('', '## Findings', '', ...formatSiteFindings(context.findings, root))
  if (source) {
    lines.push(
      '',
      '## Markdown findings',
      '',
      ...formatContentFindings(context.contentFindings, root),
    )
  }
  if (context.contract) lines.push(...formatContract(context.contract))
  return lines.join('\n')
}

function formatPlannedPageContext(context: PlannedPageContext): string {
  const { key, slug, locale } = context.planned
  return [
    `# Planned page: ${key ?? slug}`,
    '',
    `The SEO config plans this page${locale ? ` in ${locale}` : ''}, and no Markdown file has its ${key === undefined ? 'slug' : 'key'} yet. Write it to this contract, then build the site and run contentbit check.`,
    ...formatDeclared(context.declared),
    ...formatContract(context.contract),
  ].join('\n')
}

function formatDeclared({
  title,
  description,
  type,
  intent,
  keywords,
}: NonNullable<PageContext['declared']>): string[] {
  return [
    '',
    '## Declared',
    '',
    `- Title: ${title ?? 'none'}`,
    `- Description: ${description ?? 'none'}`,
    `- Type: ${type ?? 'none'}`,
    `- Intent: ${intent ?? 'none'}`,
    `- Primary keyword: ${keywords?.primary ?? 'none'}`,
    ...(keywords?.secondary ? [`- Secondary keywords: ${list(keywords.secondary)}`] : []),
    ...(keywords?.lsi ? [`- LSI keywords: ${list(keywords.lsi)}`] : []),
  ]
}

function formatContract(contract: SeoBrief): string[] {
  const lines = ['', '## Contract', '']
  lines.push(
    contract.target.type === undefined
      ? 'No page type. Acceptance checks:'
      : `Page type: ${contract.target.type}. Acceptance checks:`,
    '',
  )
  for (const check of contract.acceptanceChecks) lines.push(`- ${check}`)
  if (contract.acceptanceChecks.length === 0) lines.push('- None.')
  if (contract.recommendedBlocks.length > 0) {
    lines.push('', `Recommended blocks: ${list(contract.recommendedBlocks)}.`)
  }
  if (contract.relatedPages.length > 0) {
    const related = contract.relatedPages.map(
      ({ id, title, source }) => `${title ?? id}${source === 'planned' ? ' (planned)' : ''}`,
    )
    lines.push('', `Related pages: ${list(related)}.`)
  }
  return lines
}

function formatSiteContext(context: SiteContext, markdownFiles: number, root: string): string {
  const { origin, pages, keywords, unlinked } = context
  const attached = pages.filter(({ source }) => source !== undefined).length
  const lines = [
    '# Site context',
    '',
    ...seoConfigNotice(context.seoConfigFindings, root),
    `- Build: ${displayPath(context.build, root)}, ${plural(pages.length, 'page')}`,
    `- Origin: ${origin ? `${origin.url} (${ORIGIN_SOURCES[origin.source]})` : 'unknown'}`,
    `- Markdown: ${markdownFiles === 0 ? 'none' : `${plural(markdownFiles, 'file')}, ${attached} with a built page`}`,
    '',
    '## Pages',
    '',
    '| Page | Title | Source | Type | Primary keyword | Words | Content links in | Layout links in |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ]
  for (const page of pages) {
    const cells = [
      page.path,
      page.title ?? '',
      page.source === undefined ? '' : displayPath(page.source, root),
      page.type ?? '',
      page.primaryKeyword ?? '',
      page.words,
      page.linksIn.content,
      page.linksIn.layout,
    ]
    lines.push(`| ${cells.map((cell) => String(cell).replaceAll('|', '\\|')).join(' | ')} |`)
  }

  const competing = keywords.filter((keyword) => keyword.pages.length > 1)
  lines.push('', '## Primary keywords', '')
  if (keywords.length === 0) lines.push('No page declares a primary keyword.')
  else if (competing.length === 0) {
    lines.push(`${plural(keywords.length, 'primary keyword')}, each declared by one page.`)
  } else {
    lines.push(
      `${plural(keywords.length, 'primary keyword')}, ${competing.length} declared by more than one page:`,
      '',
    )
    for (const { keyword, locale, pages: declaredBy } of competing) {
      lines.push(
        `- ${keyword}${locale === undefined ? '' : ` (${locale})`}: ${declaredBy.join(', ')}`,
      )
    }
  }

  lines.push('', '## Unlinked pages', '')
  if (unlinked.length === 0) {
    lines.push('Every indexable page but the home page has a content link from another page.')
  } else {
    lines.push(
      `${plural(unlinked.length, 'indexable page')} other than the home page ${unlinked.length === 1 ? 'has' : 'have'} no content link from another page:`,
      '',
      ...unlinked.map((path) => `- ${path}`),
    )
  }

  lines.push('', '## Template findings', '', ...formatSiteFindings(context.templateFindings, root))
  return lines.join('\n')
}

function seoConfigNotice(findings: SeoFinding[] | undefined, root: string): string[] {
  if (!findings) return []
  return [
    'The SEO config is invalid, so this context leaves out its page types, planned pages and contracts. Fix it, then run context again:',
    '',
    ...findings.map((finding) => `- ${seoConfigProblem(finding, root)}`),
    '',
  ]
}

function seoConfigProblem({ file, message }: SeoFinding, root: string): string {
  return `${displayPath(file, root)}: ${message}`
}

function formatSiteFindings(findings: SiteFinding[], root: string): string[] {
  if (findings.length === 0) return ['None.']
  return findings.flatMap(({ severity, code, origin, message, hint }) => {
    const place =
      origin.kind === 'template'
        ? `, a template finding on ${plural(origin.pages.length, 'page')}`
        : origin.kind === 'source'
          ? ` at ${displayPath(origin.file, root)}:${origin.line}${origin.column === undefined ? '' : `:${origin.column}`}`
          : ''
    return [`- ${severity} ${code}${place}`, `  ${message}`, ...(hint ? [`  Hint: ${hint}`] : [])]
  })
}

function formatContentFindings(findings: ContentProjectFinding[], root: string): string[] {
  if (findings.length === 0) return ['None.']
  return findings.flatMap(({ severity, source, code, file, line, column, message, hint }) => {
    const place = line === undefined ? '' : `:${line}${column === undefined ? '' : `:${column}`}`
    return [
      `- ${severity} ${source} ${code} at ${displayPath(file, root)}${place}`,
      `  ${message}`,
      ...(hint ? [`  Hint: ${hint}`] : []),
    ]
  })
}

function byPlacement<T extends { placement: 'content' | 'layout' }>(
  links: T[],
): Record<'content' | 'layout', T[]> {
  return {
    content: links.filter(({ placement }) => placement === 'content'),
    layout: links.filter(({ placement }) => placement === 'layout'),
  }
}

function targetLabel(target: Exclude<LinkOutTarget, { kind: 'page' }>): string {
  switch (target.kind) {
    case 'file':
      return target.exists ? 'a file in the build' : 'a file missing from the build'
    case 'missing':
      return 'no built page'
    case 'host-route':
      return 'a host route'
    case 'redirect':
      return 'a redirect'
    case 'external':
      return 'external'
  }
}

function examples(pages: string[]): string {
  const shown = pages.slice(0, MAX_EXAMPLES)
  return pages.length > MAX_EXAMPLES
    ? `${shown.join(', ')} and ${pages.length - MAX_EXAMPLES} more`
    : shown.join(', ')
}

function list(items: string[]): string {
  return items.length === 0 ? 'none' : items.join(', ')
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}
