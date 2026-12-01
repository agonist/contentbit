// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import { useApi } from './api'

interface Request {
  url: string
  respond: (status: number, body: unknown) => void
}

function serve(): Request[] {
  const requests: Request[] = []
  vi.stubGlobal(
    'fetch',
    (url: string) =>
      new Promise((resolve) => {
        requests.push({
          url,
          respond: (status, body) =>
            resolve({ ok: status < 400, status, json: () => Promise.resolve(body) }),
        })
      }),
  )
  return requests
}

function settle(): Promise<void> {
  return act(
    () =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, 0)
      }),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

test('loads the url, and keeps the data while a refresh runs and after it fails', async () => {
  const requests = serve()
  const { result } = renderHook(() => useApi<string>('/api/site'))

  expect(result.current).toMatchObject({ data: null, error: null, refreshing: true })
  requests[0].respond(200, 'first')
  await waitFor(() => expect(result.current.refreshing).toBe(false))
  expect(result.current).toMatchObject({ data: 'first', error: null })

  act(() => result.current.refresh())
  expect(result.current).toMatchObject({ data: 'first', error: null, refreshing: true })
  requests[1].respond(500, { error: 'The build is gone.' })
  await waitFor(() => expect(result.current.refreshing).toBe(false))
  expect(result.current).toMatchObject({ data: 'first', error: 'The build is gone.' })
  expect(requests.map(({ url }) => url)).toEqual(['/api/site', '/api/site'])
})

test('an answer for a url the view has left does not replace the newer one', async () => {
  const requests = serve()
  const { result, rerender } = renderHook(({ url }) => useApi<string>(url), {
    initialProps: { url: '/api/document?path=a' },
  })
  rerender({ url: '/api/document?path=b' })

  requests[1].respond(200, 'b')
  await waitFor(() => expect(result.current.refreshing).toBe(false))
  requests[0].respond(200, 'a')
  await settle()

  expect(result.current).toMatchObject({ data: 'b', error: null, refreshing: false })
})

test('with no url it fetches nothing and is not refreshing', async () => {
  const requests = serve()
  const { result } = renderHook(() => useApi<string>(undefined))
  await settle()

  expect(requests).toEqual([])
  expect(result.current).toMatchObject({ data: null, error: null, refreshing: false })
})
