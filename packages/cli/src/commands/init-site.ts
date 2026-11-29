import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'

import { extractFrontmatter, readContentPageFacts } from '@contentbit/core'
import { detectBuildFolder, detectionWouldFind, readBuild } from '@contentbit/project'

import { withCliErrors } from '../content-project.js'
import { proposePageRoutes, type PageRouteProposal, type RouteFile } from './adopt-routes.js'
import { frameworkBuildFolder } from './init-targets.js'

export interface SiteSetup {
  siteBuild?: string
  foundBuild?: { path: string; pages: number }
  proposal?: PageRouteProposal
}

export async function setUpSite(
  root: string,
  deps: Record<string, string>,
  markdown: string[],
): Promise<SiteSetup> {
  const folder = buildFolder(root, deps)
  if (folder === undefined) return {}
  const siteBuild = detectionWouldFind(root, folder) ? undefined : fromRoot(root, folder)
  if (!isBuilt(folder)) return { siteBuild }

  const site = await withCliErrors(() => readBuild('init', folder))
  const files = await routeFiles(markdown)
  return {
    siteBuild,
    foundBuild: { path: fromRoot(root, folder), pages: site.pages.length },
    proposal: files.length === 0 ? undefined : proposePageRoutes(site, files, { root }),
  }
}

function buildFolder(root: string, deps: Record<string, string>): string | undefined {
  const framework = frameworkBuildFolder(deps)
  const expected = framework === undefined ? undefined : join(root, framework)
  if (expected !== undefined && isBuilt(expected)) return expected
  const detected = detectBuildFolder(root)
  if (detected !== undefined) return detected
  return expected
}

function isBuilt(folder: string): boolean {
  return existsSync(join(folder, 'index.html'))
}

function routeFiles(files: string[]): Promise<RouteFile[]> {
  return Promise.all(
    files.map(async (file) => ({
      file,
      facts: readContentPageFacts(extractFrontmatter(await readFile(file, 'utf8'))?.data ?? {}),
    })),
  )
}

function fromRoot(root: string, path: string): string {
  return relative(root, path).split(sep).join('/') || '.'
}
