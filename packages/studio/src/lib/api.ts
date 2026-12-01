import { useEffect, useState } from 'react'

import type { StudioPage, StudioSite } from '../server/site'
import type { StudioDocument, StudioProject } from '../server/types'

export interface ApiState<T> {
  data: T | null
  error: string | null
  refreshing: boolean
  refresh: () => void
}

export function useSite(): ApiState<StudioSite> {
  return useApi<StudioSite>('/api/site')
}

export function usePage(path: string): ApiState<StudioPage> {
  return useApi<StudioPage>(path ? `/api/page?path=${encodeURIComponent(path)}` : undefined)
}

export function useProject(): ApiState<StudioProject> {
  return useApi<StudioProject>('/api/project')
}

export function useDocument(path: string): ApiState<StudioDocument> {
  return useApi<StudioDocument>(path ? `/api/document?path=${encodeURIComponent(path)}` : undefined)
}

interface Settled {
  url: string
  request: number
  error: string | null
}

/**
 * Fetches url, and again when url changes or refresh is called. The last data stays while the
 * next request runs, and only the latest request settles: an earlier one that answers late is
 * dropped.
 */
export function useApi<T>(url: string | undefined): ApiState<T> {
  const [request, setRequest] = useState(0)
  const [data, setData] = useState<T | null>(null)
  const [settled, setSettled] = useState<Settled | null>(null)

  useEffect(() => {
    if (url === undefined) return undefined
    let latest = true
    const load = async () => {
      try {
        const value = await json<T>(url)
        if (!latest) return
        setData(value)
        setSettled({ url, request, error: null })
      } catch (err) {
        if (latest) {
          setSettled({ url, request, error: err instanceof Error ? err.message : String(err) })
        }
      }
    }
    void load()
    return () => {
      latest = false
    }
  }, [url, request])

  const current =
    settled !== null && settled.url === url && settled.request === request ? settled : null
  return {
    data,
    error: current?.error ?? null,
    refreshing: url !== undefined && current === null,
    refresh: () => setRequest((count) => count + 1),
  }
}

async function json<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new Error(body?.error ?? `Request failed: ${res.status}`)
  }
  return (await res.json()) as T
}
