import { getLLMText, source } from '@/lib/source'
import { notFound } from 'next/navigation'

export const revalidate = false

export async function GET() {
  const page = source.getPage(['guides', 'agent-setup'])
  if (!page) notFound()
  return new Response(await getLLMText(page), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  })
}
