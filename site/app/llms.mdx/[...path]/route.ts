import { getLLMText, getPageMarkdownUrl, source } from '@/lib/source'
import { notFound } from 'next/navigation'

export const revalidate = false

interface RouteParams {
  params: Promise<{ path: string[] }>
}

export async function GET(_req: Request, { params }: RouteParams) {
  const url = `/llms.mdx/${(await params).path.join('/')}`
  const page = source.getPages().find((candidate) => getPageMarkdownUrl(candidate) === url)
  if (!page) notFound()
  return new Response(await getLLMText(page), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  })
}

export function generateStaticParams() {
  return source.getPages().map((page) => ({ path: getPageMarkdownUrl(page).split('/').slice(2) }))
}
