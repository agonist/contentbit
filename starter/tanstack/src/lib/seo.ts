// Your site's public origin. Each page builds its canonical URL from it.
export const SITE_ORIGIN = 'https://example.com'

export function pageHead(path: string, title: string, description: string) {
  return {
    meta: [{ title }, { name: 'description', content: description }],
    links: [{ rel: 'canonical', href: new URL(path, SITE_ORIGIN).href }],
  }
}
