import type { IncomingMessage, ServerResponse } from 'node:http'
import { pathsFromRoot } from '@contentbit/project'

import { scanDocument, scanProject } from './scan.js'
import { scanPage, scanSite } from './site.js'
import type { StudioOptions } from './types.js'

export async function handleStudioApiRequest(
  options: StudioOptions,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<boolean> {
  if (!req.url) return false
  const url = new URL(req.url, 'http://contentbit.local')
  if (!url.pathname.startsWith('/api/')) return false
  const root = options.cwd ?? process.cwd()

  try {
    if (req.method !== 'GET') {
      sendJson(res, root, 405, { error: 'Studio API is read-only.' })
      return true
    }

    if (url.pathname === '/api/project') {
      sendJson(res, root, 200, await scanProject(options))
      return true
    }

    if (url.pathname === '/api/site') {
      sendJson(res, root, 200, await scanSite(options))
      return true
    }

    if (url.pathname === '/api/page') {
      const path = url.searchParams.get('path')
      if (!path) {
        sendJson(res, root, 400, { error: 'Missing ?path=' })
        return true
      }
      const page = await scanPage(options, path)
      if (!page) {
        sendJson(res, root, 404, { error: `The build has no page ${path}.` })
        return true
      }
      sendJson(res, root, 200, page)
      return true
    }

    if (url.pathname === '/api/document') {
      const path = url.searchParams.get('path')
      if (!path) {
        sendJson(res, root, 400, { error: 'Missing ?path=' })
        return true
      }
      const document = await scanDocument(options, path)
      if (!document) {
        sendJson(res, root, 404, { error: 'Document is not in the configured content set.' })
        return true
      }
      sendJson(res, root, 200, document)
      return true
    }

    sendJson(res, root, 404, { error: 'Unknown Studio API route.' })
    return true
  } catch (err) {
    sendJson(res, root, 500, { error: err instanceof Error ? err.message : String(err) })
    return true
  }
}

/** The UI shows and copies the paths a response holds, so each is from the project root. */
function sendJson(res: ServerResponse, root: string, status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body, pathsFromRoot(root), 2))
}
