import { relative, sep } from 'node:path'

import {
  contentPageUrlResolver,
  normalizeRoute,
  type ContentPageFacts,
  type LinkResolveMode,
  type LinkResolverOptions,
} from '@contentbit/core'
import { siteSources, type BuiltSite, type PagePath } from '@contentbit/built-site'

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
  /** The highest directories none of whose files attaches to a built page, and each directory
   * none of whose own files attaches while files in its subdirectories do. */
  unmatched: Array<{ dir: string; files: number }>
  files: number
  attached: number
}

type LocaleOptions = Pick<LinkResolverOptions, 'defaultLocale' | 'prefixDefaultLocale'>

/** In order of preference when two patterns attach as many files: routers build URLs from slugs
 * and paths, while a key names a page across locales. */
const PLACEHOLDERS = ['{slug}', '{path}', '{key}']
const EXAMPLES = 3

interface ContentDir {
  path: string
  allFiles: RouteFile[]
  directFiles: RouteFile[]
  children: ContentDir[]
}

interface Plan {
  routes: Record<string, string>
  attached: number
}

interface Inference {
  site: BuiltSite
  options: LocaleOptions
  routesByLastSegment: Map<string, string[]>
  lang: Map<PagePath, string | undefined>
  now: Date
}

/**
 * Candidates are scored through contentPageUrlResolver and siteSources so a proposal attaches
 * files the way `check` will. Unlike check, a file on a page whose `<html lang>` is another
 * language does not count.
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

  // On a tie, fewer routes: one route under {locale} reads better than a route per locale.
  const size = (plan: Plan) => Object.keys(plan.routes).length
  const best = localeOptions(files, routes, defaultLocale)
    .map((options) => {
      const inference = { site, options, routesByLastSegment, lang, now }
      return { inference, plan: planRoutes(tree, inference) }
    })
    .reduce((leader, candidate) =>
      candidate.plan.attached > leader.plan.attached ||
      (candidate.plan.attached === leader.plan.attached && size(candidate.plan) < size(leader.plan))
        ? candidate
        : leader,
    )
  return coverage(tree, best, root)
}

/** The configured default locale with its prefix, then each file locale that could be the default
 * served without one: no built route has it as a segment, and it is the configured default when
 * one is set. */
function localeOptions(
  files: RouteFile[],
  routes: string[],
  defaultLocale: string | undefined,
): LocaleOptions[] {
  const segments = new Set(routes.flatMap((route) => route.split('/')))
  const unprefixed = [...new Set(files.map(({ facts }) => facts.locale))]
    .filter((locale): locale is string => locale !== undefined && !segments.has(locale))
    .filter((locale) => defaultLocale === undefined || locale === defaultLocale)
    .toSorted()
  return [
    { defaultLocale },
    ...unprefixed.map((locale) => ({ defaultLocale: locale, prefixDefaultLocale: false })),
  ]
}

export function linksConfig({
  resolve,
  defaultLocale,
  prefixDefaultLocale,
  routes,
}: { resolve?: LinkResolveMode } & Pick<
  PageRouteProposal,
  'defaultLocale' | 'prefixDefaultLocale' | 'routes'
>): string[] {
  const fields: string[] = []
  if (resolve !== undefined) fields.push(`    resolve: ${singleQuoted(resolve)},`)
  if (prefixDefaultLocale === false && defaultLocale !== undefined) {
    fields.push(
      `    defaultLocale: ${singleQuoted(defaultLocale)},`,
      '    prefixDefaultLocale: false,',
    )
  }
  if (routes.length > 0) {
    fields.push(
      '    routes: {',
      ...routes.map(({ dir, pattern }) => `      ${singleQuoted(dir)}: ${singleQuoted(pattern)},`),
      '    },',
    )
  }
  return fields.length === 0 ? [] : ['  links: {', ...fields, '  },']
}

export function siteBuildConfig(build: string): string[] {
  return ['  site: {', `    build: ${singleQuoted(build)},`, '  },']
}

export function contentConfig(globs: string[]): string[] {
  if (globs.length === 0) return []
  const value =
    globs.length === 1 ? singleQuoted(globs[0]) : `[${globs.map(singleQuoted).join(', ')}]`
  return [`  content: ${value},`]
}

/** A contentbit.config.ts that needs no package at run time: its one import is a type. */
export function configFile(fields: string[]): string {
  return `import type { ContentbitConfigInput } from 'contentbit'

export default {
${fields.join('\n')}
} satisfies ContentbitConfigInput
`
}

export function singleQuoted(value: string): string {
  return `'${value.replaceAll("'", "\\'")}'`
}

function planRoutes(dir: ContentDir, inference: Inference): Plan {
  const single = bestRoute(dir.path, dir.allFiles, inference)
  if (dir.children.length === 0 || single.attached === dir.allFiles.length) return single
  const parts = [
    bestRoute(dir.path, dir.directFiles, inference),
    ...dir.children.map((child) => planRoutes(child, inference)),
  ]
  const split = {
    routes: Object.fromEntries(parts.flatMap(({ routes }) => Object.entries(routes))),
    attached: parts.reduce((sum, { attached }) => sum + attached, 0),
  }
  if (split.attached !== single.attached) return split.attached > single.attached ? split : single
  // One route over a directory would also give its URLs to a subdirectory the site does not
  // build, and check would report each of its files as a page missing from the build. Routing
  // the subdirectories apart is worth one more route for each file it keeps out of that report.
  const routed = Object.keys(split.routes)
  const attached = ownLanguageAttached(single.routes, dir.allFiles, inference)
  const filesLeftOut = unmatchedDirs(dir, attached)
    .filter(({ path }) => !routed.some((route) => path === route || path.startsWith(`${route}/`)))
    .reduce((sum, { files }) => sum + files, 0)
  return filesLeftOut > 0 && routed.length - 1 <= filesLeftOut ? split : single
}

function bestRoute(dir: string, files: RouteFile[], inference: Inference): Plan {
  let best: Plan = { routes: {}, attached: 0 }
  for (const pattern of candidatePatterns(dir, files, inference)) {
    const attached = ownLanguageAttached({ [dir]: pattern }, files, inference).size
    if (attached > best.attached) best = { routes: { [dir]: pattern }, attached }
  }
  return best
}

function candidatePatterns(dir: string, files: RouteFile[], inference: Inference): string[] {
  const { options, routesByLastSegment } = inference
  const patterns = new Set<string>()
  for (const placeholder of PLACEHOLDERS) {
    const valueOf = contentPageUrlResolver({ ...options, routes: { [dir]: placeholder } })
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
  return [...patterns].toSorted(byPreference)
}

function byPreference(a: string, b: string): number {
  const placeholder = (pattern: string) => PLACEHOLDERS.findIndex((name) => pattern.endsWith(name))
  const segments = (pattern: string) => pattern.split('/').length
  return (
    placeholder(a) - placeholder(b) || segments(a) - segments(b) || (a < b ? -1 : a > b ? 1 : 0)
  )
}

function ownLanguageAttached(
  routes: Record<string, string>,
  files: RouteFile[],
  { site, options, lang, now }: Inference,
): Set<string> {
  const pageUrl = contentPageUrlResolver({ ...options, routes })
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
  const attached = new Set<string>()
  for (const [path, { file, facts }] of siteSources(site, documents, { now }).pages) {
    if (sameLanguage(facts.locale, lang.get(path))) attached.add(file)
  }
  return attached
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
  const attached = ownLanguageAttached(plan.routes, tree.allFiles, inference)
  const dirs = Object.keys(plan.routes).toSorted()
  const ownRoute = (file: string) =>
    dirs.filter((dir) => file.startsWith(`${dir}/`)).toSorted((a, b) => b.length - a.length)[0]
  const routes = dirs.map((dir): ProposedRoute => {
    const own = tree.allFiles.filter(({ file }) => ownRoute(file) === dir)
    const missing = own.filter(({ file }) => !attached.has(file))
    return {
      dir: fromRoot(dir),
      pattern: plan.routes[dir],
      attached: own.length - missing.length,
      unattached: missing.length,
      examples: missing.slice(0, EXAMPLES).map(({ file }) => fromRoot(file)),
    }
  })
  const { defaultLocale, prefixDefaultLocale } = inference.options
  return {
    ...(prefixDefaultLocale === false && { defaultLocale, prefixDefaultLocale }),
    routes,
    unmatched: unmatchedDirs(tree, attached).map(({ path, files }) => ({
      dir: fromRoot(path),
      files,
    })),
    files: tree.allFiles.length,
    attached: attached.size,
  }
}

function unmatchedDirs(
  dir: ContentDir,
  attached: Set<string>,
): Array<{ path: string; files: number }> {
  const none = (files: RouteFile[]) =>
    files.length > 0 && files.every(({ file }) => !attached.has(file))
  if (none(dir.allFiles)) return [{ path: dir.path, files: dir.allFiles.length }]
  return [
    ...(none(dir.directFiles) ? [{ path: dir.path, files: dir.directFiles.length }] : []),
    ...dir.children.flatMap((child) => unmatchedDirs(child, attached)),
  ]
}

function contentDir(path: string, files: RouteFile[]): ContentDir {
  const childOf = ({ file }: RouteFile) => {
    const slash = file.indexOf('/', path.length + 1)
    return slash === -1 ? undefined : file.slice(0, slash)
  }
  const children = [...groupBy(files, (file) => childOf(file) ?? '')]
    .filter(([child]) => child !== '')
    .toSorted(([a], [b]) => (a < b ? -1 : 1))
    .map(([child, childFiles]) => contentDir(child, childFiles))
  return {
    path,
    allFiles: files,
    directFiles: files.filter((file) => childOf(file) === undefined),
    children,
  }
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
