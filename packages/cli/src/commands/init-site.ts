import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'

import { extractFrontmatter, readContentPageFacts } from '@contentbit/core'
import {
  detectBuildFolder,
  detectFramework,
  readBuild,
  serverRendered,
  type Framework,
} from '@contentbit/project'

import { withCliErrors } from '../content-project.js'
import { proposePageRoutes, type PageRouteProposal, type RouteFile } from './adopt-routes.js'

export interface SiteSetup {
  framework?: Framework
  /** Why the framework's build writes no static HTML, and the fix. */
  serverRendered?: string
  /** The build folder, from the root, when init knows where the build writes. */
  siteBuild?: string
  foundBuild?: { path: string; pages: number }
  proposal?: PageRouteProposal
}

export async function setUpSite(root: string, markdown: string[]): Promise<SiteSetup> {
  const framework = detectFramework(root)
  const server = framework && serverRendered(root, framework)
  const facts: SiteSetup = {
    ...(framework && { framework }),
    ...(server && { serverRendered: server }),
  }
  const folder = detectBuildFolder(root) ?? (framework && join(root, framework.build(root)))
  if (folder === undefined) return facts
  const siteBuild = fromRoot(root, folder)
  if (!existsSync(join(folder, 'index.html'))) return { ...facts, siteBuild }

  const site = await withCliErrors(() => readBuild('init', folder, root))
  const files = await routeFiles(markdown)
  return {
    ...facts,
    siteBuild,
    foundBuild: { path: siteBuild, pages: site.pages.length },
    proposal: files.length === 0 ? undefined : proposePageRoutes(site, files, { root }),
  }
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
