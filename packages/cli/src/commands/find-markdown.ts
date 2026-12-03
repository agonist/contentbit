import { basename, extname, join, relative, sep } from 'node:path'

import { buildFolders } from '@contentbit/project'
import { glob } from 'tinyglobby'

/** Markdown a repository keeps about itself rather than as pages of the site. */
const NOT_PAGES = new Set([
  'readme',
  'changelog',
  'license',
  'licence',
  'contributing',
  'code_of_conduct',
  'security',
  'agents',
  'claude',
  'contentbit-guide',
])

export interface FoundMarkdown {
  /** Content globs for contentbit.config.ts, relative to the root. */
  globs: string[]
  /** Absolute paths. */
  files: string[]
}

/**
 * The site's Markdown wherever it lives, outside dependencies, build folders and dot folders.
 * Each top-level folder gets one glob, one level deeper under src/, and a file at the root is
 * named on its own.
 */
export async function findMarkdown(root: string): Promise<FoundMarkdown> {
  const builds = buildFolders(root).map(
    (folder) => `${relative(root, folder).split(sep).join('/')}/**`,
  )
  const found = await glob('**/*.{md,mdx}', {
    cwd: root,
    ignore: ['**/node_modules/**', 'coverage/**', ...builds],
  })
  const pages = found
    .filter((file) => !NOT_PAGES.has(basename(file, extname(file)).toLowerCase()))
    .toSorted()
  const dirs = new Set<string>()
  const rootFiles: string[] = []
  for (const file of pages) {
    const parts = file.split('/')
    if (parts.length === 1) rootFiles.push(file)
    else dirs.add(parts.slice(0, parts[0] === 'src' && parts.length > 2 ? 2 : 1).join('/'))
  }
  return {
    globs: [...[...dirs].map((dir) => `${dir}/**/*.{md,mdx}`), ...rootFiles],
    files: pages.map((file) => join(root, file)),
  }
}
