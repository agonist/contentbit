import type { Metadata } from 'next'

import { getMDXComponents } from '@/components/mdx'
import { GITHUB_URL } from '@/lib/site'
import { getPageMarkdownUrl, source } from '@/lib/source'
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  MarkdownCopyButton,
  ViewOptionsPopover,
} from 'fumadocs-ui/layouts/docs/page'
import { createRelativeLink } from 'fumadocs-ui/mdx'
import { notFound } from 'next/navigation'

interface PageParams {
  params: Promise<{ slug?: string[] }>
}

export default async function Page(props: PageParams) {
  const params = await props.params
  const page = source.getPage(params.slug)
  if (!page) notFound()

  const MDX = page.data.body
  const markdownUrl = getPageMarkdownUrl(page)

  // fumadocs renders the page as an article with no landmarks in it. The roles make it the main
  // landmark and put the breadcrumb, the page actions and the previous and next links in nav
  // landmarks, so that contentbit context counts only the page's own text.
  return (
    <DocsPage
      toc={page.data.toc}
      full={page.data.full}
      role="main"
      breadcrumb={{ role: 'navigation', 'aria-label': 'Breadcrumb' }}
      footer={{ role: 'navigation', 'aria-label': 'Previous and next page' }}
    >
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription className="mb-0">{page.data.description}</DocsDescription>
      <nav aria-label="Page actions" className="flex flex-row items-center gap-2 border-b pb-6">
        <MarkdownCopyButton markdownUrl={markdownUrl} />
        <ViewOptionsPopover
          markdownUrl={markdownUrl}
          githubUrl={`${GITHUB_URL}/blob/main/site/content/docs/${page.path}`}
        />
      </nav>
      <DocsBody>
        <MDX
          components={getMDXComponents({
            a: createRelativeLink(source, page),
          })}
        />
      </DocsBody>
    </DocsPage>
  )
}

export function generateStaticParams() {
  return source.generateParams()
}

export async function generateMetadata(props: PageParams): Promise<Metadata> {
  const params = await props.params
  const page = source.getPage(params.slug)
  if (!page) notFound()

  return {
    title: page.data.title,
    description: page.data.description,
    alternates: { canonical: page.url, types: { 'text/markdown': getPageMarkdownUrl(page) } },
  }
}
