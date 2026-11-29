import { expect, test } from 'vitest'

import { contentPageUrlResolver } from './page-routes.js'

test('routes fill page facts, and a page without the fact or outside every route has no URL', () => {
  const pageUrl = contentPageUrlResolver({
    defaultLocale: 'en',
    routes: { '/content/guides': '/{locale}/guides/{slug}', '/content': '/{path}' },
  })

  expect(pageUrl?.('/content/guides/a.md', { locale: 'fr', slug: 'bonjour' })).toBe(
    '/fr/guides/bonjour',
  )
  expect(pageUrl?.('/content/guides/b.md', { slug: 'hello' })).toBe('/en/guides/hello')
  expect(pageUrl?.('/content/guides/c.md', {})).toBeUndefined()
  expect(pageUrl?.('/content/docs/index.mdx', {})).toBe('/docs')
  expect(pageUrl?.('/elsewhere/d.md', {})).toBeUndefined()
})

test('with prefixDefaultLocale false, the default locale has no locale segment', () => {
  const pageUrl = contentPageUrlResolver({
    defaultLocale: 'en',
    prefixDefaultLocale: false,
    routes: {
      '/content/blog': '/{locale}/blog/{slug}/',
      '/content/home': '/{locale}',
      '/content/legacy': '/blog-{locale}/{slug}/',
    },
  })

  expect(pageUrl?.('/content/blog/salt/en.md', { locale: 'en', slug: 'salt' })).toBe('/blog/salt/')
  expect(pageUrl?.('/content/blog/salt/fr.md', { locale: 'fr', slug: 'salt' })).toBe(
    '/fr/blog/salt/',
  )
  expect(pageUrl?.('/content/blog/pepper.md', { slug: 'pepper' })).toBe('/blog/pepper/')
  expect(pageUrl?.('/content/home/en.md', { locale: 'en' })).toBe('/')
  expect(pageUrl?.('/content/home/es.md', { locale: 'es' })).toBe('/es')
  expect(pageUrl?.('/content/legacy/a.md', { locale: 'en', slug: 'a' })).toBe('/blog-en/a/')
})

test('routes reject unknown placeholders', () => {
  expect(() => contentPageUrlResolver({ routes: { '/content': '/{slg}' } })).toThrow('{slg}')
})

test('without routes there is no lookup', () => {
  expect(contentPageUrlResolver({})).toBeUndefined()
})
