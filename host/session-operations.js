/**
 * Session inventory and permanent deletion over the running Host services.
 *
 * DSH 0.4 added the official WorkspaceRegistry.deleteSession() path, which
 * delegates to SessionPersistence.delete via a reservation, includes
 * subagent and side-conversation descendants, and clears registry references.
 * For an already-loaded Web session, the plugin first releases the live
 * Agent's lifecycle (closing its write handle and detaching its session) and
 * then lets the official path delete the stored history. Running sessions are
 * refused. Older 0.3 builds have no official delete API, so deletion falls
 * back to removing the session-owned JSONL directory directly.
 * In both paths the plugin clears the projection cache and notifies clients.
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
 * Release one live idle Agent through its agent-loop lifecycle effect.
 * DSH 0.4's Web session controller keeps agents resident without exposing an
 * AgentHandle; the loop still registers a labeled teardown effect on the
 * owning context. Calling that effect runs the loop's own teardown (stops the
 * machine, closes the write handle, detaches the Agent and Session).
 * @returns true when a lifecycle disposer was found and awaited.
 */
async function releaseLiveAgent(id, agent) {
  if (agent === undefined || agent === null) return false
  if (typeof agent.dispose === 'function') {
    await agent.dispose()
    return true
  }
  const labels = new Set([`agentLoop.scope(${id})`, `agentLoop.lifecycle(${id})`])
  let fiber = agent.ctx?.fiber
  while (fiber !== undefined && fiber !== null) {
    const disposables = fiber._disposables
    if (disposables !== undefined && disposables !== null) {
      for (const candidate of disposables) {
        if (typeof candidate !== 'function') continue
        for (const key of Reflect.ownKeys(candidate)) {
          if (typeof key !== 'symbol') continue
          const meta = candidate[key]
          if (meta !== null && typeof meta === 'object' && labels.has(meta.label)) {
            await candidate()
            return true
          }
        }
      }
    }
    fiber = fiber.parent?.fiber
  }
  return false
}

/** Map WorkspaceRegistry.deleteSession() failures to stable plugin result codes. */
function deletionFailure(sessionId, error) {
  const name = error !== null && typeof error === 'object' ? error.name : undefined
  const detail = messageOf(error)
  switch (name) {
    case 'WorkspaceUnknownSessionError':
      return failure(sessionId, 'not-found', 'Session not found')
    case 'WorkspaceSessionDeleteOriginError':
      return failure(sessionId, 'subagent', 'Subagent sessions are deleted only with their creator session')
    case 'WorkspaceSessionDeleteUnsupportedError':
      return failure(sessionId, 'unsupported', 'The session persistence backend does not support deletion')
    case 'WorkspaceSessionReleaseTimeoutError':
    case 'SessionAlreadyOwnedError':
      return failure(sessionId, 'busy', 'The session could not be released in time; try again when it is idle')
    case 'WorkspaceActiveSessionError':
      return failure(sessionId, 'active', 'Session still has running work; stop it first')
    case 'WorkspaceSessionDeleteFailedError':
      return failure(sessionId, 'storage', `Deleting the session failed: ${detail}`)
    default:
      return failure(sessionId, 'storage', `Could not delete the session: ${detail}`)
  }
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

  async function clearProjectionCache(id, warnings) {
    try {
      const cache = ctx.sessionProjectionCache ?? lookup('sessionProjectionCache')
      const table = cache?.table
      if (table !== undefined && typeof table.delete === 'function') await table.delete(id)
    } catch (error) {
      warnings.push(`projection cache: ${messageOf(error)}`)
    }
  }

  function notifyRemoved(id, warnings) {
    try {
      ctx.emit('api-session/removed', id)
    } catch (error) {
      warnings.push(`client notification: ${messageOf(error)}`)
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
    const supportsLiveRelease = typeof ctx.workspaceRegistry.deleteSession === 'function'

    const items = []
    for (const record of records) {
      const header = record.header
      if (header.origin === 'subagent' || header.origin === 'side') continue
      const id = String(header.id)
      const agent = (ctx.agents ?? lookup('agents'))?.get?.(header.id)
      const liveSession = (ctx.sessions ?? lookup('sessions'))?.get?.(header.id)
      const live = Boolean(record.live || agent !== undefined || liveSession !== undefined)
      const running = agent?.status === 'running'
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
        running,
        archived: archived.has(id),
        pinned: pinned.has(id),
        canDelete: !running && (!live || supportsLiveRelease),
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
    const agent = agents?.get?.(id)
    const liveSession = sessions?.get?.(id)
    if (agent?.status === 'running') {
      return failure(id, 'running', 'Session is running; stop its current turn before deleting')
    }

    // DSH 0.4+: use the official deletion path, which includes hidden
    // subagent/side descendants and releases the persistence write locks.
    if (typeof ctx.workspaceRegistry.deleteSession === 'function') {
      if (agent !== undefined || liveSession !== undefined) {
        const origin = agent?.session?.header?.origin
        if (origin === undefined || origin === 'rewind') {
          let released = false
          try {
            released = await releaseLiveAgent(id, agent)
          } catch (error) {
            return failure(id, 'busy', `Could not release the session: ${messageOf(error)}`)
          }
          if (released && (agents?.get?.(id) !== undefined || sessions?.get?.(id) !== undefined)) {
            return failure(id, 'busy', 'Session is still loaded after release; try again')
          }
        }
      }
      let deletedIds
      try {
        deletedIds = await ctx.workspaceRegistry.deleteSession(id)
      } catch (error) {
        return deletionFailure(id, error)
      }
      const ids = Array.isArray(deletedIds) && deletedIds.length > 0 ? deletedIds.map(String) : [id]
      const warnings = []
      for (const deletedId of ids) {
        await clearProjectionCache(deletedId, warnings)
        notifyRemoved(deletedId, warnings)
      }
      const result = { sessionId: id, ok: true, deletedSessionIds: ids }
      return warnings.length > 0 ? { ...result, warnings } : result
    }

    if (agent !== undefined || liveSession !== undefined) {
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
    await clearProjectionCache(id, warnings)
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
    notifyRemoved(id, warnings)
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
