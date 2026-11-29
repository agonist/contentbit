import { siteFinding, type SiteFinding } from '../findings.js'
import { linkPlacement, type BuiltPage } from '../model.js'
import type { RoutedDocument } from '../sources.js'
import { forEachLinkBetweenPages, isIndexable, type SiteIndex } from './site-index.js'

const LAYOUT_LINKS = 'Links in the header, nav, aside or footer do not count.'

interface NamedPage {
  page: BuiltPage
  locale?: string
}

/**
 * The link minimums of each page's SEO page type, counted on the built pages: content links
 * between distinct built pages. Core counts frontmatter linksTo for a document with no built page.
 */
export function checkLinkContracts(index: SiteIndex): SiteFinding[] {
  const { sources, seo } = index
  if (!sources || !seo) return []
  const seoPages = new Map(seo.pages.map((page) => [page.path, page]))
  const linksOut = new Map<BuiltPage, Set<BuiltPage>>()
  const linksIn = new Map<BuiltPage, Set<BuiltPage>>()
  forEachLinkBetweenPages(index, (from, link, to) => {
    if (linkPlacement(link) === 'layout') return
    linksOut.set(from, (linksOut.get(from) ?? new Set()).add(to))
    linksIn.set(to, (linksIn.get(to) ?? new Set()).add(from))
  })

  const byKey = new Map<string, NamedPage[]>()
  const bySlug = new Map<string, NamedPage[]>()
  for (const page of index.pages) {
    const document = sources.pages.get(page.path)
    if (!document) continue
    const seoPage = seoPages.get(document.file)
    const named = { page, locale: document.facts.locale }
    for (const key of new Set([document.facts.key, seoPage?.key])) add(byKey, key, named)
    for (const slug of new Set([document.facts.slug, seoPage?.slug])) add(bySlug, slug, named)
  }
  const pagesNamed = (name: string, from: RoutedDocument): BuiltPage[] => {
    const named = byKey.get(name) ?? bySlug.get(name) ?? []
    const local = named.filter(({ locale }) => locale === from.facts.locale)
    return (local.length > 0 ? local : named).map(({ page }) => page)
  }

  return index.pages.flatMap((page) => {
    const document = sources.pages.get(page.path)
    if (!document || sources.unpublished.has(document) || !isIndexable(page)) return []
    const type = seoPages.get(document.file)?.type
    const contract = type === undefined ? undefined : seo.config.pageTypes[type]
    if (!contract) return []

    const origin = { kind: 'page', page: page.path } as const
    const out = linksOut.get(page) ?? new Set()
    const findings: SiteFinding[] = []
    for (const name of contract.requiredLinksTo ?? []) {
      const targets = pagesNamed(name, document)
      if (targets.some((target) => out.has(target))) continue
      const [target] = targets
      findings.push(
        target
          ? siteFinding(
              'CB_PAGE_LINK_REQUIRED',
              origin,
              `Page type "${type}" requires a link to "${name}" (${target.path}), and this page's content has none.`,
              `Link to ${target.path} from this page's content. ${LAYOUT_LINKS}`,
            )
          : siteFinding(
              'CB_PAGE_LINK_REQUIRED',
              origin,
              `Page type "${type}" requires a link to "${name}", and no built page has that key or slug.`,
              `Build the page "${name}" names, or fix requiredLinksTo in the SEO config.`,
            ),
      )
    }
    const outgoing = out.size
    if (contract.minOutgoingLinks !== undefined && outgoing < contract.minOutgoingLinks) {
      findings.push(
        siteFinding(
          'CB_PAGE_OUTGOING_LINKS_MIN',
          origin,
          `This page's content links to ${otherPages(outgoing)}, and page type "${type}" asks for at least ${contract.minOutgoingLinks}.`,
          `Link to related pages from this page's content. ${LAYOUT_LINKS}`,
        ),
      )
    }
    const incoming = linksIn.get(page)?.size ?? 0
    if (contract.minIncomingLinks !== undefined && incoming < contract.minIncomingLinks) {
      findings.push(
        siteFinding(
          'CB_PAGE_INCOMING_LINKS_MIN',
          origin,
          `The content of ${otherPages(incoming)} links to this page, and page type "${type}" asks for at least ${contract.minIncomingLinks}.`,
          `Link to this page from the content of related pages. ${LAYOUT_LINKS}`,
        ),
      )
    }
    return findings
  })
}

function add(map: Map<string, NamedPage[]>, name: string | undefined, page: NamedPage): void {
  if (name === undefined) return
  const pages = map.get(name)
  if (pages) pages.push(page)
  else map.set(name, [page])
}

function otherPages(count: number): string {
  return `${count} other page${count === 1 ? '' : 's'}`
}
