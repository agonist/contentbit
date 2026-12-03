import { readdir, readFile, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'

import { Parser } from 'htmlparser2'

import {
  pagePath,
  pagePathFromFile,
  type BuiltPage,
  type BuiltSite,
  type Redirect,
} from './model.js'
import { readRenderedPageFacts } from './read-page.js'

const PAGELESS_FOLDERS = new Set(['_astro', '_next', '_not-found'])
const ERROR_PAGE = /(?:^|\/)(?:404|500)(?:\.html|\/index\.html)$/
// The file Google Search Console asks a site to serve at its root to prove ownership.
const GOOGLE_VERIFICATION = /^google[\da-f]+\.html$/
const READ_CONCURRENCY = 16

interface BuildFile {
  file: string
  page: boolean
}

export async function readBuildFolder(root: string): Promise<BuiltSite> {
  const buildRoot = resolve(root)
  const [found, robotsText, redirectsText] = await Promise.all([
    findFiles(buildRoot),
    readOptional(join(buildRoot, 'robots.txt')),
    readOptional(join(buildRoot, '_redirects')),
  ])
  const files = found.map(({ file }) => file).toSorted()
  const pageFiles = found.filter(({ page }) => page).map(({ file }) => file)
  const [pages, sitemap, builtAtMs] = await Promise.all([
    mapConcurrently(pageFiles, READ_CONCURRENCY, async (file): Promise<BuiltPage> => {
      const html = await readFile(join(buildRoot, file), 'utf8')
      return { path: pagePathFromFile(file), file, facts: readRenderedPageFacts(html) }
    }),
    readSitemap(buildRoot, robotsText === undefined ? [] : robotsSitemaps(robotsText)),
    buildTime(buildRoot, pageFiles),
  ])
  pages.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))

  return {
    root: buildRoot,
    pages,
    files,
    ...(sitemap && { sitemap }),
    redirects: redirectsText === undefined ? [] : readRedirects(redirectsText),
    ...(builtAtMs !== undefined && { builtAtMs }),
  }
}

async function buildTime(root: string, pageFiles: string[]): Promise<number | undefined> {
  const files = pageFiles.includes('index.html') ? ['index.html'] : pageFiles
  const times = await mapConcurrently(
    files,
    READ_CONCURRENCY,
    async (file) => (await stat(join(root, file))).mtimeMs,
  )
  return times.length === 0 ? undefined : Math.max(...times)
}

async function findFiles(root: string, dir = '', holdsPages = true): Promise<BuildFile[]> {
  const entries = await readdir(join(root, dir), { withFileTypes: true })
  const found = await Promise.all(
    entries.map(async (entry): Promise<BuildFile[]> => {
      const file = dir === '' ? entry.name : `${dir}/${entry.name}`
      if (entry.isDirectory()) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') return []
        return await findFiles(root, file, holdsPages && !PAGELESS_FOLDERS.has(entry.name))
      }
      if (!entry.isFile()) return []
      const page =
        holdsPages &&
        entry.name.endsWith('.html') &&
        !ERROR_PAGE.test(file) &&
        !GOOGLE_VERIFICATION.test(file)
      return [{ file, page }]
    }),
  )
  return found.flat()
}

async function readOptional(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

async function readSitemapFile(path: string): Promise<string | undefined> {
  let bytes: Buffer
  try {
    bytes = await readFile(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
  const gzipped = bytes[0] === 0x1f && bytes[1] === 0x8b
  return (gzipped ? gunzipSync(bytes) : bytes).toString('utf8')
}

async function mapConcurrently<T, R>(
  items: T[],
  limit: number,
  map: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = []
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await map(items[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

function robotsSitemaps(text: string): string[] {
  const sitemaps = new Set<string>()
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*sitemap\s*:\s*(.*?)\s*$/i.exec(line.replace(/#.*/, ''))
    if (match?.[1]) sitemaps.add(match[1])
  }
  return [...sitemaps]
}

async function readSitemap(root: string, named: string[]): Promise<string[] | undefined> {
  let found = false
  const urls: string[] = []
  const seen = new Set<string>()

  const visit = async (file: string | undefined) => {
    if (file === undefined || seen.has(file)) return
    seen.add(file)
    const xml = await readSitemapFile(join(root, file))
    if (xml === undefined) return
    found = true
    const entries = readSitemapXml(xml)
    urls.push(...entries.urls)
    for (const url of entries.sitemaps) await visit(sitemapFile(url))
  }

  if (named.length > 0) {
    for (const url of named) await visit(sitemapFile(url))
  } else {
    await visit('sitemap-index.xml')
    if (!found) await visit('sitemap.xml')
  }
  return found ? urls : undefined
}

function sitemapFile(url: string): string | undefined {
  let path: string
  try {
    path = pagePath(new URL(url, 'https://build.invalid').pathname)
  } catch {
    return undefined
  }
  return path.endsWith('/') ? undefined : path.slice(1)
}

function readSitemapXml(xml: string): { sitemaps: string[]; urls: string[] } {
  const sitemaps: string[] = []
  const urls: string[] = []
  const open: string[] = []
  let loc: string[] | undefined
  const parser = new Parser(
    {
      onopentag(name) {
        open.push(name)
        if (name === 'loc') loc = []
      },
      ontext(text) {
        loc?.push(text)
      },
      onclosetag(name) {
        open.pop()
        if (name !== 'loc' || loc === undefined) return
        const value = loc.join('').trim()
        loc = undefined
        if (value === '') return
        if (open.at(-1) === 'sitemap') sitemaps.push(value)
        if (open.at(-1) === 'url') urls.push(value)
      },
    },
    { xmlMode: true },
  )
  parser.write(xml)
  parser.end()
  return { sitemaps, urls }
}

function readRedirects(text: string): Redirect[] {
  const redirects: Redirect[] = []
  for (const line of text.split(/\r?\n/)) {
    const [from, to, status] = line.trim().split(/\s+/)
    if (!from || !to || from.startsWith('#')) continue
    const code = Number.parseInt(status ?? '', 10)
    redirects.push({ from, to, status: Number.isNaN(code) ? 301 : code })
  }
  return redirects
}
