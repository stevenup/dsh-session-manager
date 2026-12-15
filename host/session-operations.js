/**
 * Session inventory and permanent deletion over the running Host services.
 *
 * DSH's persistence seams intentionally expose no delete API, so deletion is
 * an explicit maintenance operation: remove the session-owned directory under
 * the JSONL persistence root, drop the projection-cache record, clear workspace
 * membership/pin/archive entries, and tell clients the row disappeared.
 */

import { rm } from 'node:fs/promises'
import { basename, dirname } from 'node:path'

/** Physical log filename the JSONL persistence backend uses for a session-owned directory. */
const LOG_FILE_RE = /^session(?:\.v\d+)?\.jsonl(?:\.zstd)?$/

/** Encode a session id to its one safe path segment, matching the JSONL backend. */
function encodeSegment(raw) {
  if (raw.length === 0) throw new Error('cannot encode an empty path segment')
  if (raw === '.') return '~002E'
  if (raw === '..') return '~002E~002E'
  let out = ''
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i)
    const ch = String.fromCharCode(code)
    if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) out += ch
    else out += '~' + code.toString(16).toUpperCase().padStart(4, '0')
  }
  return out
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

function failure(sessionId, code, message) {
  return { sessionId, ok: false, code, message }
}

/**
 * Create the operations bound to one Host context.
 * @param ctx - Host context carrying session, persistence, workspace, and event services.
 * @returns list and delete operations shared by the UI routes.
 */
export function createSessionOperations(ctx) {
  const lookup = (name) => (typeof ctx.get === 'function' ? ctx.get(name) : undefined)

  function projectionValues(header, liveSession) {
    const projections = ctx.sessionProjections ?? lookup('sessionProjections')
    if (projections === undefined || projections === null) return {}
    const values = {}
    const merge = (snapshot) => {
      if (snapshot !== null && typeof snapshot === 'object' && 'values' in snapshot) {
        const block = snapshot.values
        if (block !== null && typeof block === 'object') Object.assign(values, block)
      }
    }
    try {
      if (liveSession !== undefined && typeof projections.getProjections === 'function') {
        merge(projections.getProjections(liveSession, ['title', 'sessionListMetadata']))
      }
    } catch {
      // A failed projection read falls back to the cached block below.
    }
    try {
      if (typeof projections.getProjectionsFromCache === 'function') {
        merge(projections.getProjectionsFromCache(header, ['title', 'sessionListMetadata']))
        if (typeof values.title !== 'string') {
          merge(projections.getProjectionsFromCache(header, ['title'], { acceptLowerFormatVersion: true }))
        }
      }
    } catch {
      // A stale cache is optional display data, never a list failure.
    }
    return values
  }

  function presentation(header, liveSession) {
    const values = projectionValues(header, liveSession)
    const metadata = values.sessionListMetadata
    const lastPromptAt = metadata !== null && typeof metadata === 'object'
      && typeof metadata.lastPromptAt === 'number' && Number.isFinite(metadata.lastPromptAt)
      ? metadata.lastPromptAt
      : 0
    const createdAt = typeof header.createdAt === 'number' && Number.isFinite(header.createdAt)
      ? header.createdAt
      : 0
    return {
      title: typeof values.title === 'string' && values.title.length > 0 ? values.title : null,
      updatedAt: Math.max(createdAt, lastPromptAt),
      createdAt,
    }
  }

  /**
   * List visible stored sessions with workspace, archive, pin, and liveness facts.
   * @param signal - optional cancellation for the underlying reads.
   * @returns rows ordered by most recent activity.
   */
  async function listSessions(signal) {
    const records = await ctx.sessionQuery.listSessions(signal)
    let persisted = []
    try {
      persisted = await ctx.sessionPersistence.list(signal === undefined ? undefined : { signal })
    } catch {
      // Sizes are display-only; a failed scan must not hide the session list.
    }
    const sizeById = new Map()
    for (const snapshot of persisted) sizeById.set(String(snapshot.header.id), snapshot.sizeBytes ?? null)

    const workspaceBySession = new Map()
    for (const workspace of ctx.workspaceRegistry.list()) {
      for (const id of workspace.sessionIds) {
        workspaceBySession.set(String(id), { id: String(workspace.id), title: workspace.title })
      }
    }
    const archived = new Set((ctx.workspaceRegistry.archivedSessionIds ?? []).map(String))
    const pinned = new Set((ctx.workspaceRegistry.pinnedSessionIds ?? []).map(String))

    const items = []
    for (const record of records) {
      const header = record.header
      if (header.origin === 'subagent' || header.origin === 'side') continue
      const id = String(header.id)
      const agent = (ctx.agents ?? lookup('agents'))?.get?.(header.id)
      const liveSession = (ctx.sessions ?? lookup('sessions'))?.get?.(header.id)
      const live = Boolean(record.live || agent !== undefined || liveSession !== undefined)
      const { title, updatedAt, createdAt } = presentation(header, liveSession)
      const workspace = workspaceBySession.get(id)
      items.push({
        sessionId: id,
        title,
        cwd: typeof header.cwd === 'string' ? header.cwd : null,
        workspaceId: workspace?.id ?? null,
        workspaceTitle: workspace?.title ?? null,
        createdAt,
        updatedAt,
        sizeBytes: sizeById.get(id) ?? null,
        live,
        running: agent?.status === 'running',
        archived: archived.has(id),
        pinned: pinned.has(id),
        canDelete: !live,
      })
    }
    items.sort((left, right) => right.updatedAt - left.updatedAt || left.sessionId.localeCompare(right.sessionId))
    return items
  }

  async function deleteOne(rawId) {
    if (typeof rawId !== 'string' || rawId.length === 0 || rawId.length > 512) {
      return failure(typeof rawId === 'string' ? rawId : String(rawId), 'invalid', 'Invalid session id')
    }
    const id = rawId
    if (id.includes('/') || id.includes('\\') || id.includes('\0') || id === '.' || id === '..') {
      return failure(id, 'invalid', 'Invalid session id')
    }

    const agents = ctx.agents ?? lookup('agents')
    const sessions = ctx.sessions ?? lookup('sessions')
    if (agents?.get?.(id) !== undefined || sessions?.get?.(id) !== undefined) {
      return failure(id, 'live', 'Session is loaded in the running app; restart DSH and try again')
    }

    let activity = []
    try {
      if (typeof ctx.waterfall === 'function') {
        activity = await ctx.waterfall('workspace/session-activity', { sessionId: id }, () => Promise.resolve([]))
      }
    } catch (error) {
      return failure(id, 'activity-check', `Could not verify whether the session is idle: ${messageOf(error)}`)
    }
    if (Array.isArray(activity) && activity.length > 0) {
      return failure(id, 'active', 'Session still has running work or active reminders; stop them first')
    }

    let snapshot
    try {
      snapshot = await ctx.sessionPersistence.stat(id)
    } catch (error) {
      return failure(id, 'storage', `Could not inspect the session log: ${messageOf(error)}`)
    }
    if (snapshot === undefined) return failure(id, 'not-found', 'Session not found')
    const location = snapshot.location
    if (location === undefined || location === null) {
      return failure(id, 'unsupported', 'Session has no stored log to delete')
    }
    if (location.kind !== 'jsonl' || typeof location.path !== 'string') {
      return failure(id, 'unsupported', 'Only the JSONL session store is supported')
    }
    const filePath = location.path
    if (!LOG_FILE_RE.test(basename(filePath))) {
      return failure(id, 'unsafe', 'Unexpected session log path')
    }
    const directory = dirname(filePath)
    if (directory === dirname(directory) || basename(directory) !== encodeSegment(id)) {
      return failure(id, 'unsafe', 'Unexpected session directory path')
    }

    // Re-check liveness immediately before the destructive step.
    if (agents?.get?.(id) !== undefined || sessions?.get?.(id) !== undefined) {
      return failure(id, 'live', 'Session is loaded in the running app; restart DSH and try again')
    }

    try {
      await rm(directory, { recursive: true, force: true })
    } catch (error) {
      return failure(id, 'storage', `Could not delete the session log: ${messageOf(error)}`)
    }

    const warnings = []
    try {
      const cache = ctx.sessionProjectionCache ?? lookup('sessionProjectionCache')
      const table = cache?.table
      if (table !== undefined && typeof table.delete === 'function') await table.delete(id)
    } catch (error) {
      warnings.push(`projection cache: ${messageOf(error)}`)
    }
    try {
      for (const workspace of ctx.workspaceRegistry.list()) {
        if (workspace.sessionIds.includes(id)) await workspace.detachSession(id)
      }
      if ((ctx.workspaceRegistry.archivedSessionIds ?? []).includes(id)) {
        await ctx.workspaceRegistry.unarchiveSession(id)
      }
      if ((ctx.workspaceRegistry.pinnedSessionIds ?? []).includes(id)) {
        await ctx.workspaceRegistry.unpinSession(id)
      }
    } catch (error) {
      warnings.push(`workspace membership: ${messageOf(error)}`)
    }
    try {
      ctx.emit('api-session/removed', id)
    } catch (error) {
      warnings.push(`client notification: ${messageOf(error)}`)
    }
    return warnings.length > 0
      ? { sessionId: id, ok: true, warnings }
      : { sessionId: id, ok: true }
  }

  /**
   * Permanently delete the named stored sessions, one at a time.
   * @param sessionIds - session ids requested by the caller.
   * @returns one result per distinct requested id.
   */
  async function deleteSessions(sessionIds) {
    const unique = []
    const seen = new Set()
    for (const raw of sessionIds) {
      const key = typeof raw === 'string' ? raw : String(raw)
      if (seen.has(key)) continue
      seen.add(key)
      unique.push(raw)
    }
    const results = []
    for (const id of unique) results.push(await deleteOne(id))
    const deleted = results.filter(result => result.ok).length
    return { results, deleted, failed: results.length - deleted }
  }

  return { listSessions, deleteSessions }
}
