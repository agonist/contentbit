import { docs } from 'collections/server'
import { loader } from 'fumadocs-core/source'

import { mdxToMarkdown, parseFrontmatter } from './llm-markdown.mjs'

export const source = loader({
  baseUrl: '/docs',
  source: docs.toFumadocsSource(),
})

type DocsPage = (typeof source)['$inferPage']

/** A static export has no rewrites, so each page's Markdown lives under /llms.mdx. */
export function getPageMarkdownUrl(page: DocsPage): string {
  return `/llms.mdx${page.url}.md`
}

/** The page as Markdown for an agent, converted the way llms-full.txt is. */
export async function getLLMText(page: DocsPage): Promise<string> {
  const { body } = parseFrontmatter(await page.data.getText('raw'))
  return `# ${page.data.title}\n\n> ${page.data.description}\n\n${mdxToMarkdown(body)}\n`
}
