import type { BuiltSite } from './model.js'

declare const httpOriginBrand: unique symbol

export type HttpOrigin = string & { readonly [httpOriginBrand]: true }

export function httpOrigin(value: string): HttpOrigin | undefined {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return undefined
  }
  return url.protocol === 'http:' || url.protocol === 'https:'
    ? (url.origin as HttpOrigin)
    : undefined
}

export function inferOrigin(site: BuiltSite): string | undefined {
  const counts = new Map<string, number>()
  for (const { facts } of site.pages) {
    const origin = facts.canonical === undefined ? undefined : httpOrigin(facts.canonical)
    if (origin) counts.set(origin, (counts.get(origin) ?? 0) + 1)
  }
  let best: string | undefined
  let bestCount = 0
  for (const [origin, count] of counts) {
    if (count > bestCount) [best, bestCount] = [origin, count]
  }
  return best
}
