import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'

import { extractFrontmatter, readContentPageFacts } from '@contentbit/core'
import { buildFolders, detectBuildFolder, readBuild } from '@contentbit/project'

import { withCliErrors } from '../content-project.js'
import { proposePageRoutes, type PageRouteProposal, type RouteFile } from './adopt-routes.js'
import { frameworkBuildFolder } from './init-targets.js'

/** What init writes into a new config so `check` reads the site's build and attaches its Markdown. */
export interface SiteSetup {
  /** `site.build`, relative to the root, when check's detection would not find the folder. */
  siteBuild?: string
  /** The build that exists now, relative to the root. */
  build?: { path: string; pages: number }
  /** adopt's routes for the project's Markdown, when it has some. */
  proposal?: PageRouteProposal
}

export async function setUpSite(
  root: string,
  deps: Record<string, string>,
  markdown: string[],
): Promise<SiteSetup> {
  const framework = frameworkBuildFolder(deps)
  const expected = framework === undefined ? undefined : join(root, framework)
  const detected = detectBuildFolder(root)
  // A build the framework wrote comes first, then one detection finds, which may be the
  // framework's under a configured name.
  const folder = expected !== undefined && isBuilt(expected) ? expected : (detected ?? expected)
  if (folder === undefined) return {}
  const built = isBuilt(folder)
  // Detection takes the first of its folders with an index.html, so before the first build it
  // will find this folder exactly when it is one of them.
  const found = built ? folder === detected : buildFolders(root).includes(folder)
  const siteBuild = found ? undefined : fromRoot(root, folder)
  if (!built) return { siteBuild }

  const site = await withCliErrors(() => readBuild('init', folder))
  const files = await routeFiles(markdown)
  return {
    siteBuild,
    build: { path: fromRoot(root, folder), pages: site.pages.length },
    proposal: files.length === 0 ? undefined : proposePageRoutes(site, files, { root }),
  }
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
