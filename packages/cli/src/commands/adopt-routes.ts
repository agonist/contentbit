import { relative, sep } from 'node:path'

import {
  contentPageUrlResolver,
  normalizeRoute,
  type ContentPageFacts,
  type LinkResolverOptions,
} from '@contentbit/core'
import {
  siteSources,
  type BuiltSite,
  type PagePath,
  type RoutedDocument,
} from '@contentbit/built-site'

/** A Markdown file with the page facts a route pattern can use. */
export interface RouteFile {
  /** Absolute path. */
  file: string
  facts: ContentPageFacts
}

export interface ProposedRoute {
  /** The directory as `links.routes` writes it, relative to the root. */
  dir: string
  pattern: string
  attached: number
  unattached: number
  /** Up to three of the files it does not attach, relative to the root. */
  examples: string[]
}

export interface PageRouteProposal {
  defaultLocale?: string
  prefixDefaultLocale?: false
  routes: ProposedRoute[]
  /** Content directories none of whose files attach to a built page. */
  unmatched: Array<{ dir: string; files: number }>
  files: number
  attached: number
}

type LocaleOptions = Pick<LinkResolverOptions, 'defaultLocale' | 'prefixDefaultLocale'>

/** In order of preference when two patterns attach the same files: routers build URLs from slugs
 * and paths, while a key names a page across locales. */
const PLACEHOLDERS = ['{slug}', '{path}', '{key}']
const EXAMPLES = 3

interface ContentDir {
  path: string
  /** Every file below it. */
  files: RouteFile[]
  /** The files directly in it. */
  direct: RouteFile[]
  children: ContentDir[]
}

interface Plan {
  routes: Record<string, string>
  attached: number
}

interface Inference {
  site: BuiltSite
  options: LocaleOptions
  /** Each built page's route, as normalizeRoute gives it, by its last segment. */
  routesByLastSegment: Map<string, string[]>
  lang: Map<PagePath, string | undefined>
  now: Date
}

/**
 * Propose the `links.routes` under which the most files get the URL of a built page. Each
 * candidate comes from a file whose slug, path or key ends a built page's route, and is scored by
 * attaching the files as `check` does, through contentPageUrlResolver and siteSources. A
 * directory takes one route unless routing its subdirectories apart attaches more.
 */
export function proposePageRoutes(
  site: BuiltSite,
  files: RouteFile[],
  { root, defaultLocale }: { root: string; defaultLocale?: string },
): PageRouteProposal {
  const routes = site.pages.map(({ path }) => normalizeRoute(path))
  const routesByLastSegment = groupBy(routes, lastSegment)
  const lang = new Map(site.pages.map(({ path, facts }) => [path, facts.lang]))
  const tree = contentDir(commonDir(files), files)
  const now = new Date()

  let best: { inference: Inference; plan: Plan } | undefined
  for (const options of localeOptions(files, routes, defaultLocale)) {
    const inference = { site, options, routesByLastSegment, lang, now }
    const plan = planRoutes(tree, inference, true)
    if (!best || plan.attached > best.plan.attached) best = { inference, plan }
  }
  return coverage(tree, best!, root)
}

/** The configured default locale with its prefix. Then, for each locale that no built route has
 * as a segment, that locale as the default served without a prefix. */
function localeOptions(
  files: RouteFile[],
  routes: string[],
  defaultLocale: string | undefined,
): LocaleOptions[] {
  const segments = new Set(routes.flatMap((route) => route.split('/')))
  const unprefixed = [...new Set(files.map(({ facts }) => facts.locale))]
    .filter((locale): locale is string => locale !== undefined && !segments.has(locale))
    .filter((locale) => defaultLocale === undefined || locale === defaultLocale)
    .sort()
  return [
    { defaultLocale },
    ...unprefixed.map((locale) => ({ defaultLocale: locale, prefixDefaultLocale: false })),
  ]
}

function planRoutes(dir: ContentDir, inference: Inference, isRoot = false): Plan {
  const single = bestRoute(dir.path, dir.files, inference)
  if (dir.children.length === 0 || single.attached === dir.files.length) return single
  const parts = [
    bestRoute(dir.path, dir.direct, inference),
    ...dir.children.map((child) => planRoutes(child, inference)),
  ]
  const split = {
    routes: Object.fromEntries(parts.flatMap(({ routes }) => Object.entries(routes))),
    attached: parts.reduce((sum, { attached }) => sum + attached, 0),
  }
  // One route over the whole content would also give its URLs to a directory the site does not
  // build, and check would report each of its files as a page missing from the build.
  const coversUnbuiltDir =
    isRoot &&
    single.attached > 0 &&
    dir.children.some((child) => attachedCount(single.routes, child.files, inference) === 0)
  return split.attached > single.attached ||
    (split.attached === single.attached && coversUnbuiltDir)
    ? split
    : single
}

function bestRoute(dir: string, files: RouteFile[], inference: Inference): Plan {
  let best: Plan = { routes: {}, attached: 0 }
  for (const pattern of candidatePatterns(dir, files, inference)) {
    const attached = attachedCount({ [dir]: pattern }, files, inference)
    if (attached > best.attached) best = { routes: { [dir]: pattern }, attached }
  }
  return best
}

/** The patterns under which a file's slug, path or key ends a built page's route, most preferred
 * first. The route's segment that equals the file's locale becomes `{locale}`. */
function candidatePatterns(dir: string, files: RouteFile[], inference: Inference): string[] {
  const { options, routesByLastSegment } = inference
  const patterns = new Set<string>()
  for (const placeholder of PLACEHOLDERS) {
    const valueOf = contentPageUrlResolver({ ...options, routes: { [dir]: placeholder } })!
    for (const { file, facts } of files) {
      const raw = valueOf(file, facts)
      const value = raw === undefined ? '' : normalizeRoute(raw)
      if (value === '') continue
      const locale = facts.locale ?? options.defaultLocale
      const unprefixed = options.prefixDefaultLocale === false && locale === options.defaultLocale
      for (const route of routesByLastSegment.get(lastSegment(value)) ?? []) {
        if (route !== value && !route.endsWith(`/${value}`)) continue
        const prefix = route
          .slice(0, route.length - value.length)
          .split('/')
          .filter(Boolean)
          .map((segment) => (segment === locale ? '{locale}' : segment))
        patterns.add(['', ...prefix, placeholder].join('/'))
        // A default-locale file served without its prefix also suggests the pattern that puts
        // the other locales under one.
        if (unprefixed) patterns.add(['', '{locale}', ...prefix, placeholder].join('/'))
      }
    }
  }
  return [...patterns].sort(byPreference)
}

function byPreference(a: string, b: string): number {
  const placeholder = (pattern: string) => PLACEHOLDERS.findIndex((name) => pattern.endsWith(name))
  const segments = (pattern: string) => pattern.split('/').length
  return (
    placeholder(a) - placeholder(b) || segments(a) - segments(b) || (a < b ? -1 : a > b ? 1 : 0)
  )
}

/** Files attached to a built page, less those the page's language says are not its own. */
function attachedCount(
  routes: Record<string, string>,
  files: RouteFile[],
  inference: Inference,
): number {
  let count = 0
  for (const [path, { facts }] of attach(routes, files, inference)) {
    if (sameLanguage(facts.locale, inference.lang.get(path))) count++
  }
  return count
}

function attach(
  routes: Record<string, string>,
  files: RouteFile[],
  { site, options, now }: Inference,
): ReadonlyMap<PagePath, RoutedDocument> {
  const pageUrl = contentPageUrlResolver({ ...options, routes })!
  const documents = files.map(({ file, facts }) => {
    const route = pageUrl(file, facts)
    return {
      file,
      text: '',
      facts,
      outline: [],
      modifiedMs: 0,
      ...(route !== undefined && { route }),
    }
  })
  return siteSources(site, documents, { now }).pages
}

function sameLanguage(locale: string | undefined, lang: string | undefined): boolean {
  const language = (tag: string) => tag.toLowerCase().split(/[-_]/)[0]
  return locale === undefined || lang === undefined || language(locale) === language(lang)
}

function coverage(
  tree: ContentDir,
  { inference, plan }: { inference: Inference; plan: Plan },
  root: string,
): PageRouteProposal {
  const fromRoot = (path: string) => relative(root, path).split(sep).join('/') || '.'
  const attached = new Set(
    [...attach(plan.routes, tree.files, inference).values()].map(({ file }) => file),
  )
  const dirs = Object.keys(plan.routes).sort()
  const ownRoute = (file: string) =>
    dirs.filter((dir) => file.startsWith(`${dir}/`)).sort((a, b) => b.length - a.length)[0]
  const routes = dirs.map((dir): ProposedRoute => {
    const own = tree.files.filter(({ file }) => ownRoute(file) === dir)
    const missing = own.filter(({ file }) => !attached.has(file))
    return {
      dir: fromRoot(dir),
      pattern: plan.routes[dir],
      attached: own.length - missing.length,
      unattached: missing.length,
      examples: missing.slice(0, EXAMPLES).map(({ file }) => fromRoot(file)),
    }
  })
  const contentDirs =
    tree.children.length === 0
      ? [tree]
      : [
          ...(tree.direct.length > 0 ? [{ path: tree.path, files: tree.direct }] : []),
          ...tree.children,
        ]
  const { defaultLocale, prefixDefaultLocale } = inference.options
  return {
    ...(prefixDefaultLocale === false && { defaultLocale, prefixDefaultLocale }),
    routes,
    unmatched: contentDirs
      .filter(({ files }) => files.every(({ file }) => !attached.has(file)))
      .map(({ path, files }) => ({ dir: fromRoot(path), files: files.length })),
    files: tree.files.length,
    attached: attached.size,
  }
}

function contentDir(path: string, files: RouteFile[]): ContentDir {
  const childOf = ({ file }: RouteFile) => {
    const slash = file.indexOf('/', path.length + 1)
    return slash === -1 ? undefined : file.slice(0, slash)
  }
  const children = [...groupBy(files, (file) => childOf(file) ?? '')]
    .filter(([child]) => child !== '')
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([child, childFiles]) => contentDir(child, childFiles))
  return { path, files, direct: files.filter((file) => childOf(file) === undefined), children }
}

function groupBy<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return groups
}

/** The deepest directory that holds every file. */
function commonDir(files: RouteFile[]): string {
  let dir = files[0].file.slice(0, files[0].file.lastIndexOf('/'))
  while (dir !== '' && !files.every(({ file }) => file.startsWith(`${dir}/`))) {
    dir = dir.slice(0, dir.lastIndexOf('/'))
  }
  return dir
}

function lastSegment(route: string): string {
  return route.slice(route.lastIndexOf('/') + 1)
}
