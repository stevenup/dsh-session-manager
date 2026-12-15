/**
 * Session manager Host plugin: owner-only HTTP routes the browser panel calls
 * to list visible sessions and permanently delete inactive stored sessions.
 */

import { createSessionOperations } from './host/session-operations.js'

export const name = 'session-manager'
export const inject = [
  'webServer',
  'sessionPersistence',
  'sessionQuery',
  'sessionProjections',
  'workspaceRegistry',
  'sessions',
  'agents',
]

const LIST_PATH = '/session-manager/list'
const DELETE_PATH = '/session-manager/delete'
const MAX_BODY_BYTES = 64 * 1024
const MAX_BATCH = 200

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

function sendMethodNotAllowed(res, allow) {
  res.statusCode = 405
  res.setHeader('allow', allow)
  res.end()
}

async function readBoundedBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.byteLength
    if (size > MAX_BODY_BYTES) {
      req.resume()
      return null
    }
    chunks.push(buffer)
  }
  return Buffer.concat(chunks, size).toString('utf8')
}

function parseDeleteBody(text) {
  let body
  try {
    body = JSON.parse(text)
  } catch {
    return null
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return null
  const ids = body.sessionIds
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_BATCH) return null
  for (const id of ids) {
    if (typeof id !== 'string' || id.length === 0 || id.length > 512) return null
  }
  return ids
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

export function apply(ctx) {
  const operations = createSessionOperations(ctx)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: LIST_PATH,
    handler: async (req, res, peer) => {
      if (peer?.principal.kind !== 'owner') {
        sendJson(res, 403, { code: 'forbidden', message: 'owner access required' })
        return
      }
      if (req.method !== 'GET') {
        sendMethodNotAllowed(res, 'GET')
        return
      }
      try {
        const sessions = await operations.listSessions()
        sendJson(res, 200, { sessions })
      } catch (error) {
        ctx.logger?.warn?.(`[session-manager] list failed: ${messageOf(error)}`)
        sendJson(res, 500, { code: 'internal', message: 'Failed to list sessions' })
      }
    },
  }), `session-manager: GET ${LIST_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: DELETE_PATH,
    handler: async (req, res, peer) => {
      if (peer?.principal.kind !== 'owner') {
        sendJson(res, 403, { code: 'forbidden', message: 'owner access required' })
        return
      }
      if (req.method !== 'POST') {
        sendMethodNotAllowed(res, 'POST')
        return
      }
      const essence = String(req.headers['content-type']).split(';', 1)[0]?.trim().toLowerCase()
      if (essence !== 'application/json') {
        sendJson(res, 415, { code: 'unsupported-media-type', message: 'content-type must be application/json' })
        return
      }
      let text
      try {
        text = await readBoundedBody(req)
      } catch {
        sendJson(res, 400, { code: 'bad-request', message: 'request body unreadable' })
        return
      }
      if (text === null) {
        sendJson(res, 413, { code: 'payload-too-large', message: 'request body is too large' })
        return
      }
      const ids = parseDeleteBody(text)
      if (ids === null) {
        sendJson(res, 400, { code: 'bad-request', message: 'request body must be JSON with a non-empty "sessionIds" string array' })
        return
      }
      try {
        const result = await operations.deleteSessions(ids)
        sendJson(res, 200, result)
      } catch (error) {
        ctx.logger?.warn?.(`[session-manager] delete failed: ${messageOf(error)}`)
        sendJson(res, 500, { code: 'internal', message: 'Failed to delete the requested sessions' })
      }
    },
  }), `session-manager: POST ${DELETE_PATH}`)
}
