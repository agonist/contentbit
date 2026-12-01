import type { Severity } from './diagnostics.js'
import type { LinkResolverOptions } from './links.js'

/** A finding code's severity in `check`, or `off` to ignore every finding of the code. */
export type CheckSeverity = Severity | 'off'

/** Findings that `check` ignores. An entry with no `pages`, `files` or `targets` ignores the code everywhere. */
export interface CheckIgnoreEntry {
  /** One finding code, or several. */
  code: string | string[]
  /** Built page paths, as globs such as `/legal/**`. A trailing slash does not matter. */
  pages?: string | string[]
  /** Markdown files, as globs relative to this config file. */
  files?: string | string[]
  /** What the finding is about, as globs: a link's or an image's URL as the page writes it, or another finding's `target`. */
  targets?: string | string[]
  /** Why the findings are ignored. `check` repeats it when the entry matches no finding. */
  reason?: string
}

/** The findings that `check`, `context` and Studio ignore, and the severity of each code. */
export interface ContentbitCheckConfig {
  severity?: Record<string, CheckSeverity>
  ignore?: CheckIgnoreEntry[]
}

export interface ContentbitSiteConfig {
  /** The static build folder, relative to this config file. */
  build?: string
  origin?: string
  /** The frontmatter field that makes a document a draft when it is `true` or the string `true` in any case. Default `draft`. */
  draftField?: string
  /** The frontmatter field with a document's publication date. Default `date`. */
  dateField?: string
}

export interface ContentbitConfig {
  /** Content files, relative to this config file. */
  content?: string[]
  /** Custom block registry module, relative to this config file. */
  registry?: string
  /** Include the built-in generic block pack. Default true. */
  genericBlocks?: boolean
  /** Shared internal-link resolution fields and mode. */
  links?: LinkResolverOptions
  /** SEO config module, relative to this config file; false disables discovery. */
  seo?: string | false
  /** The built site that `contentbit check` reads. */
  site?: ContentbitSiteConfig
  /** Finding codes to ignore or give another severity. */
  check?: ContentbitCheckConfig
}

export type ContentbitConfigInput = Omit<ContentbitConfig, 'content'> & {
  content?: string | string[]
}

/** Type and normalize the project-wide contentbit command configuration. */
export function defineContentConfig(input: ContentbitConfigInput): ContentbitConfig {
  const { content } = input
  return { ...input, content: typeof content === 'string' ? [content] : content }
}
