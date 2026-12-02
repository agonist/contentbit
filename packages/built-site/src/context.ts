import { basename, relative, resolve } from 'node:path'

import {
  closest,
  createSeoBrief,
  type ContentPageFacts,
  type ContentProjectFinding,
  type SeoBrief,
  type SeoFinding,
  type SeoPage,
  type SeoProjectEvaluation,
} from '@contentbit/core'

import {
  createSiteIndex,
  forEachLinkBetweenPages,
  isIndexable,
  type LinkTarget,
  type SiteIndex,
} from './checks/site-index.js'
import { templateReach } from './finding-origins.js'
import { findingPages, type SiteFinding } from './findings.js'
import {
  linkPlacement,
  type BuiltPage,
  type BuiltSite,
  type HreflangAlternate,
  type LinkPlacement,
  type PagePath,
  type RenderedHeading,
} from './model.js'
import type { SiteOrigin } from './site-check.js'
import type { SiteSources, SourceDocument } from './sources.js'

export const PAGE_CONTEXT_SCHEMA_VERSION = 'contentbit.page-context.v1' as const
export const SITE_CONTEXT_SCHEMA_VERSION = 'contentbit.site-context.v1' as const

export interface ContextInput {
  site: BuiltSite
  origin?: SiteOrigin
  hostRoutes?: string[]
  /** Every Markdown source document read, whether or not it has a built page. */
  documents: SourceDocument[]
  sources: SiteSources
  /** The built-page findings, attributed to sources and grouped into template findings. */
  findings: SiteFinding[]
  contentFindings: ContentProjectFinding[]
  seo?: SeoProjectEvaluation
}

export interface LinkIn {
  from: PagePath
  text: string
  anchor?: string
  placement: LinkPlacement
}

export type LinkOutTarget =
  | { kind: 'page'; page: PagePath; anchor?: string }
  | Exclude<LinkTarget, { kind: 'page' }>

export interface LinkOut {
  href: string
  text: string
  placement: LinkPlacement
  target: LinkOutTarget
}

export interface PageContext {
  schemaVersion: typeof PAGE_CONTEXT_SCHEMA_VERSION
  /** The SEO config's problems when it is invalid. The context then has no page types, planned pages or contracts from it. */
  seoConfigFindings?: SeoFinding[]
  page: PagePath
  /** Absent when the origin is unknown. */
  url?: string
  /** route: the path the build serves the file at, which can differ from its page route in slashes. */
  source?: { file: string; route: PagePath }
  served: {
    title?: string
    description?: string
    canonical?: string
    lang?: string
    robots: { noindex: boolean; nofollow: boolean }
    alternates: HreflangAlternate[]
    /** Every @type in the page's valid JSON-LD blocks, first occurrence first. */
    structuredData: string[]
  }
  /** The source document's page facts. With an SEO config, a fact the frontmatter leaves out comes from the config's page entry, then its page defaults; a missing title comes from the page entry, then the first Markdown heading. */
  declared?: DeclaredFacts
  words: number
  intro: string
  outline: RenderedHeading[]
  linksIn: LinkIn[]
  linksOut: LinkOut[]
  /** The page and source findings of this page, and the template findings that include it, each
   * with this page's targets in place of another page's example. */
  findings: SiteFinding[]
  /** The Markdown findings of the source document. */
  contentFindings: ContentProjectFinding[]
  /** The SEO brief of the source document, when the SEO config gives its page a type. */
  contract?: SeoBrief
}

export interface SiteContextPage {
  path: PagePath
  source?: string
  title?: string
  type?: string
  primaryKeyword?: string
  words: number
  linksIn: Record<LinkPlacement, number>
}

export interface SiteContext {
  schemaVersion: typeof SITE_CONTEXT_SCHEMA_VERSION
  /** As in the page context. */
  seoConfigFindings?: SeoFinding[]
  build: string
  origin?: SiteOrigin
  pages: SiteContextPage[]
  /** Each primary keyword, matched without case or extra whitespace and spelled as its first page declares it, with the pages of one locale that declare it, the most pages first. Pages in different locales answer different searches, so they never compete. */
  keywords: Array<{ keyword: string; locale?: string; pages: PagePath[] }>
  /** Indexable pages other than the home page that no content link on another page points to. */
  unlinked: PagePath[]
  templateFindings: SiteFinding[]
}

type DeclaredFacts = Pick<
  ContentPageFacts,
  'title' | 'description' | 'type' | 'intent' | 'keywords'
>

/** A page the SEO config plans, with no Markdown file yet: what it should be before it is written. */
export interface PlannedPageContext {
  schemaVersion: typeof PAGE_CONTEXT_SCHEMA_VERSION
  planned: { key?: string; slug?: string; locale?: string }
  declared: DeclaredFacts
  contract: SeoBrief
}

export type ContextTarget =
  | { kind: 'page'; page: BuiltPage }
  | { kind: 'planned'; page: SeoPage; seo: SeoProjectEvaluation }
  | { kind: 'ambiguous'; pages: PagePath[] }
  | { kind: 'ambiguous-file'; files: string[] }
  | { kind: 'unbuilt'; document: SourceDocument }
  | { kind: 'missing'; suggestion?: string }

const ABSOLUTE_URL = /^https?:\/\//i
const MARKDOWN_FILE = /\.mdx?$/i

/**
 * Finds the built page a target names, trying in turn a page path or URL, a Markdown file
 * relative to cwd or by its name or the end of its path, a source document key, then a source
 * document slug. A key or slug comes from the document's page facts or its SEO page.
 */
export function findContextPage(input: ContextInput, target: string, cwd: string): ContextTarget {
  const index = siteIndex(input)
  const pageOf = new Map<SourceDocument, BuiltPage>()
  for (const page of input.site.pages) {
    const document = input.sources.pages.get(page.path)
    if (document) pageOf.set(document, page)
  }
  const attached = (documents: SourceDocument[]): ContextTarget => {
    const pages = documents.flatMap((document) => pageOf.get(document) ?? [])
    if (pages.length > 1) return { kind: 'ambiguous', pages: pages.map(({ path }) => path) }
    return pages.length === 1
      ? { kind: 'page', page: pages[0] }
      : { kind: 'unbuilt', document: documents[0] }
  }

  if (ABSOLUTE_URL.test(target) || target.startsWith('/')) {
    const found = index.resolveSiteUrl(sitePath(target, input.origin))
    if (found.kind === 'page') return { kind: 'page', page: found.page }
  }
  if (MARKDOWN_FILE.test(target)) {
    const file = resolve(cwd, target)
    const document = input.documents.find((candidate) => candidate.file === file)
    if (document) return attached([document])
    const end = `/${target.replaceAll('\\', '/')}`
    const named = input.documents.filter((candidate) =>
      candidate.file.replaceAll('\\', '/').endsWith(end),
    )
    if (named.length > 1) {
      return { kind: 'ambiguous-file', files: named.map((candidate) => candidate.file) }
    }
    if (named.length === 1) return attached(named)
  }
  const seoPages = new Map(input.seo?.pages.map((page) => [page.path, page]))
  const names = ({ file, facts }: SourceDocument, field: 'key' | 'slug') =>
    [facts[field], seoPages.get(file)?.[field]].flatMap((name) => name ?? [])
  const byKey = input.documents.filter((document) => names(document, 'key').includes(target))
  const named =
    byKey.length > 0
      ? byKey
      : input.documents.filter((document) => names(document, 'slug').includes(target))
  if (named.length > 0) return attached(named)
  const planned = input.seo?.pages.filter(({ source }) => source === 'planned') ?? []
  const plannedPage =
    planned.find(({ key }) => key === target) ?? planned.find(({ slug }) => slug === target)
  if (input.seo && plannedPage) return { kind: 'planned', page: plannedPage, seo: input.seo }

  const candidates = [
    ...input.site.pages.map(({ path }) => path),
    ...input.documents.flatMap(({ file }) => [relative(cwd, file), basename(file)]),
    ...input.documents.flatMap((document) => [
      ...names(document, 'key'),
      ...names(document, 'slug'),
    ]),
    ...planned.flatMap(({ key, slug }) => [key, slug].flatMap((name) => name ?? [])),
  ]
  const suggestion = closest(target, candidates)
  return suggestion === undefined ? { kind: 'missing' } : { kind: 'missing', suggestion }
}

export function pageContext(input: ContextInput, page: BuiltPage): PageContext {
  const index = siteIndex(input)
  const { facts } = page
  const document = input.sources.pages.get(page.path)
  const seoPage = document && seoPageOf(input, document)
  const linksIn: LinkIn[] = []
  forEachLinkBetweenPages(index, (from, link, to, anchor) => {
    if (to !== page) return
    linksIn.push({
      from: from.path,
      text: link.text,
      ...(anchor !== undefined && { anchor }),
      placement: linkPlacement(link),
    })
  })
  return {
    schemaVersion: PAGE_CONTEXT_SCHEMA_VERSION,
    ...seoConfigFindings(input),
    page: page.path,
    ...(input.origin && { url: pageUrl(page.path, input.origin.url) }),
    ...(document && { source: { file: document.file, route: page.path } }),
    served: {
      title: facts.title,
      description: facts.description,
      canonical: facts.canonical,
      lang: facts.lang,
      robots: facts.robots,
      alternates: facts.alternates,
      structuredData: [
        ...new Set(facts.structuredData.flatMap((block) => (block.valid ? block.types : []))),
      ],
    },
    ...(document && { declared: declaredFacts(seoPage ?? document.facts) }),
    words: facts.words,
    intro: facts.intro,
    outline: facts.outline,
    linksIn,
    linksOut: facts.links.map((link) => ({
      href: link.href,
      text: link.text,
      placement: linkPlacement(link),
      target: linkOutTarget(index.resolveLink(link.href, page)),
    })),
    findings: input.findings
      .filter((finding) => findingPages(finding).includes(page.path))
      .map((finding) => onPage(finding, page.path)),
    contentFindings: document
      ? input.contentFindings.filter(({ file }) => file === document.file)
      : [],
    ...(input.seo && seoPage?.type && { contract: createSeoBrief(input.seo, seoPage) }),
  }
}

export function plannedPageContext(seo: SeoProjectEvaluation, page: SeoPage): PlannedPageContext {
  const { key, slug, locale } = page
  return {
    schemaVersion: PAGE_CONTEXT_SCHEMA_VERSION,
    planned: {
      ...(key !== undefined && { key }),
      ...(slug !== undefined && { slug }),
      ...(locale !== undefined && { locale }),
    },
    declared: declaredFacts(page),
    contract: createSeoBrief(seo, page),
  }
}

export function siteContext(input: ContextInput): SiteContext {
  const index = siteIndex(input)
  const linksIn = new Map<BuiltPage, SiteContextPage['linksIn']>()
  const linksInto = (page: BuiltPage): SiteContextPage['linksIn'] => {
    const counted = linksIn.get(page)
    if (counted) return counted
    const counts = { content: 0, layout: 0 }
    linksIn.set(page, counts)
    return counts
  }
  forEachLinkBetweenPages(index, (_from, link, to) => {
    linksInto(to)[linkPlacement(link)]++
  })

  const pages = input.site.pages.map((page): SiteContextPage => {
    const document = input.sources.pages.get(page.path)
    const declared = document && (seoPageOf(input, document) ?? document.facts)
    return {
      path: page.path,
      ...(document && { source: document.file }),
      title: page.facts.title,
      type: declared?.type,
      primaryKeyword: declared?.keywords?.primary,
      words: page.facts.words,
      linksIn: linksInto(page),
    }
  })
  return {
    schemaVersion: SITE_CONTEXT_SCHEMA_VERSION,
    ...seoConfigFindings(input),
    build: input.site.root,
    ...(input.origin && { origin: input.origin }),
    pages,
    keywords: declaredKeywords(input),
    unlinked: input.site.pages
      .filter((page) => page.path !== '/' && isIndexable(page) && !linksInto(page).content)
      .map(({ path }) => path),
    templateFindings: input.findings.filter(({ origin }) => origin.kind === 'template'),
  }
}

function onPage(finding: SiteFinding, page: PagePath): SiteFinding {
  const { origin, occurrences = [] } = finding
  if (origin.kind !== 'template') return finding
  const targets = occurrences.flatMap((occurrence) =>
    occurrence.page === page && occurrence.target !== undefined ? [occurrence.target] : [],
  )
  const reach = templateReach(origin.element, origin.pages.length)
  return {
    ...finding,
    message: targets.length === 0 ? reach : `${reach} On this page: ${targets.join(', ')}.`,
  }
}

function siteIndex({ site, origin, hostRoutes, sources }: ContextInput): SiteIndex {
  return createSiteIndex(site, { origin: origin?.url, hostRoutes, sources })
}

function sitePath(target: string, origin: SiteOrigin | undefined): string {
  return origin === undefined && ABSOLUTE_URL.test(target) && URL.canParse(target)
    ? new URL(target).pathname
    : target
}

function linkOutTarget(target: LinkTarget): LinkOutTarget {
  if (target.kind !== 'page') return target
  const { page, anchor } = target
  return anchor === undefined
    ? { kind: 'page', page: page.path }
    : { kind: 'page', page: page.path, anchor }
}

function pageUrl(path: PagePath, origin: string): string {
  return new URL(path.split('/').map(encodeURIComponent).join('/'), origin).href
}

/** The CB_SEO_CONFIG_INVALID findings of an SEO config that failed to parse. */
export function seoConfigFindings({ seo }: Pick<ContextInput, 'seo'>): {
  seoConfigFindings?: SeoFinding[]
} {
  const findings = seo?.findings.filter(({ code }) => code === 'CB_SEO_CONFIG_INVALID') ?? []
  return findings.length > 0 ? { seoConfigFindings: findings } : {}
}

function seoPageOf({ seo }: ContextInput, { file }: SourceDocument): SeoPage | undefined {
  return seo?.pages.find(({ path }) => path === file)
}

function declaredFacts({
  title,
  description,
  type,
  intent,
  keywords,
}: DeclaredFacts): DeclaredFacts {
  return { title, description, type, intent, keywords }
}

function declaredKeywords(input: ContextInput): SiteContext['keywords'] {
  const byKeyword = new Map<string, SiteContext['keywords'][number]>()
  for (const { path } of input.site.pages) {
    const document = input.sources.pages.get(path)
    const facts = document && (seoPageOf(input, document) ?? document.facts)
    const primary = facts?.keywords?.primary
    if (!facts || primary === undefined) continue
    const keyword = primary.trim().replace(/\s+/g, ' ')
    const key = JSON.stringify([facts.locale, keyword.toLowerCase()])
    const entry = byKeyword.get(key)
    if (entry) entry.pages.push(path)
    else {
      byKeyword.set(key, {
        keyword,
        ...(facts.locale !== undefined && { locale: facts.locale }),
        pages: [path],
      })
    }
  }
  return [...byKeyword.values()].toSorted(
    (a, b) =>
      b.pages.length - a.pages.length ||
      compare(a.keyword, b.keyword) ||
      compare(a.locale ?? '', b.locale ?? ''),
  )
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}
