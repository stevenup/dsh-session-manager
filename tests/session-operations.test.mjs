import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, stat, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSessionOperations } from '../host/session-operations.js'

function header(id, extra = {}) {
  return {
    version: 4,
    id,
    createdAt: 1000,
    cwd: '/workspace/demo',
    isSeeded: false,
    ...extra,
  }
}

async function sessionDir(root, encodedId) {
  const directory = join(root, '--workspace-demo--', encodedId)
  await mkdir(directory, { recursive: true })
  await writeFile(join(directory, 'session.v4.jsonl.zstd'), 'log')
  await writeFile(join(directory, 'session.lock'), '')
  return directory
}

function makeCtx(root, options = {}) {
  const headers = options.headers ?? []
  const liveAgents = new Map(options.liveAgents ?? [])
  const liveSessions = new Map(options.liveSessions ?? [])
  const archived = new Set(options.archived ?? [])
  const pinned = new Set(options.pinned ?? [])
  const projections = options.projections ?? new Map()
  const persistedList = options.persistedList ?? []
  const calls = { detached: [], unarchived: [], unpinned: [], cacheDeleted: [], emitted: [] }
  const workspaces = (options.workspaces ?? []).map(workspace => ({
    id: workspace.id,
    title: workspace.title,
    sessionIds: [...workspace.sessionIds],
    async detachSession(id) {
      calls.detached.push(id)
      this.sessionIds = this.sessionIds.filter(item => item !== id)
    },
  }))
  const cacheTable = {
    async delete(id) { calls.cacheDeleted.push(id) },
  }
  return {
    calls,
    agents: { get: id => liveAgents.get(id) },
    sessions: { get: id => liveSessions.get(id) },
    sessionQuery: {
      async listSessions() {
        return headers.map(item => ({
          header: item,
          live: liveSessions.has(item.id),
          persisted: true,
        }))
      },
    },
    sessionPersistence: {
      async list() { return persistedList },
      async stat(id) {
        if (options.stat !== undefined) return options.stat(id)
        const found = headers.find(item => item.id === id)
        if (found === undefined) return undefined
        const path = join(root, '--workspace-demo--', id, 'session.v4.jsonl.zstd')
        try {
          await stat(path)
          return { header: found, sizeBytes: 123, location: { kind: 'jsonl', path } }
        } catch {
          return undefined
        }
      },
    },
    sessionProjections: {
      getProjections(session, keys) {
        const values = projections.get(String(session.id)) ?? {}
        return { values: Object.fromEntries(keys.filter(key => key in values).map(key => [key, values[key]])) }
      },
      getProjectionsFromCache(sessionHeader, keys) {
        const values = projections.get(String(sessionHeader.id)) ?? {}
        const selected = keys.filter(key => key in values)
        return selected.length === 0 ? undefined : {
          values: Object.fromEntries(selected.map(key => [key, values[key]])),
        }
      },
    },
    workspaceRegistry: {
      list: () => workspaces,
      get archivedSessionIds() { return [...archived] },
      get pinnedSessionIds() { return [...pinned] },
      async unarchiveSession(id) { calls.unarchived.push(id); archived.delete(id) },
      async unpinSession(id) { calls.unpinned.push(id); pinned.delete(id) },
    },
    waterfall: async () => options.activity ?? [],
    emit: (...args) => { calls.emitted.push(args) },
    get(name) {
      if (name === 'sessionProjectionCache') return { table: cacheTable }
      return undefined
    },
  }
}

test('listSessions maps metadata and hides subagent and side sessions', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-sm-list-'))
  const projections = new Map([
    ['s1', { title: 'First', sessionListMetadata: { lastPromptAt: 5000, blank: false } }],
    ['s2', { title: 'Second', sessionListMetadata: { lastPromptAt: 4000, blank: false } }],
    ['s3', { title: 'Archived', sessionListMetadata: { lastPromptAt: 3000, blank: false } }],
  ])
  const ctx = makeCtx(root, {
    headers: [
      header('s1'),
      header('s2'),
      header('s3'),
      header('hidden-subagent', { origin: 'subagent' }),
      header('hidden-side', { origin: 'side' }),
    ],
    liveSessions: [['s2', { id: 's2' }]],
    liveAgents: [['s2', { status: 'running' }]],
    workspaces: [{ id: 'w1', title: 'Work', sessionIds: ['s1', 's3'] }],
    archived: ['s3'],
    pinned: ['s1'],
    projections,
    persistedList: [{ header: header('s1'), sizeBytes: 42 }],
  })
  const operations = createSessionOperations(ctx)
  const sessions = await operations.listSessions()
  assert.deepEqual(sessions.map(session => session.sessionId), ['s1', 's2', 's3'])
  const first = sessions[0]
  assert.equal(first.title, 'First')
  assert.equal(first.updatedAt, 5000)
  assert.equal(first.workspaceTitle, 'Work')
  assert.equal(first.workspaceId, 'w1')
  assert.equal(first.sizeBytes, 42)
  assert.equal(first.live, false)
  assert.equal(first.canDelete, true)
  assert.equal(first.pinned, true)
  const second = sessions[1]
  assert.equal(second.live, true)
  assert.equal(second.running, true)
  assert.equal(second.canDelete, false)
  assert.equal(sessions[2].archived, true)
  await rm(root, { recursive: true, force: true })
})

test('deleteSessions removes the log directory and clears related state', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-sm-delete-'))
  const directory = await sessionDir(root, 's1')
  const ctx = makeCtx(root, {
    headers: [header('s1')],
    workspaces: [{ id: 'w1', title: 'Work', sessionIds: ['s1'] }],
    archived: ['s1'],
    pinned: ['s1'],
  })
  const operations = createSessionOperations(ctx)
  const result = await operations.deleteSessions(['s1', 's1'])
  assert.equal(result.deleted, 1)
  assert.equal(result.results.length, 1)
  assert.equal(result.results[0].ok, true)
  await assert.rejects(stat(directory))
  assert.deepEqual(ctx.calls.detached, ['s1'])
  assert.deepEqual(ctx.calls.unarchived, ['s1'])
  assert.deepEqual(ctx.calls.unpinned, ['s1'])
  assert.deepEqual(ctx.calls.cacheDeleted, ['s1'])
  assert.deepEqual(ctx.calls.emitted, [['api-session/removed', 's1']])
  await rm(root, { recursive: true, force: true })
})

test('deleteSessions refuses a loaded session and leaves its files intact', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-sm-live-'))
  const directory = await sessionDir(root, 's1')
  const ctx = makeCtx(root, {
    headers: [header('s1')],
    liveAgents: [['s1', { status: 'idle' }]],
  })
  const operations = createSessionOperations(ctx)
  const result = await operations.deleteSessions(['s1'])
  assert.equal(result.results[0].ok, false)
  assert.equal(result.results[0].code, 'live')
  assert.equal(result.deleted, 0)
  await stat(directory)
  await rm(root, { recursive: true, force: true })
})

test('deleteSessions refuses sessions with active work', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-sm-active-'))
  const directory = await sessionDir(root, 's1')
  const ctx = makeCtx(root, {
    headers: [header('s1')],
    activity: [{ kind: 'schedule', items: [{ id: 'r1', label: 'Daily' }] }],
  })
  const operations = createSessionOperations(ctx)
  const result = await operations.deleteSessions(['s1'])
  assert.equal(result.results[0].code, 'active')
  await stat(directory)
  await rm(root, { recursive: true, force: true })
})

test('deleteSessions refuses unexpected storage paths and invalid ids', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-sm-unsafe-'))
  const outside = join(root, 'outside')
  await mkdir(outside, { recursive: true })
  await writeFile(join(outside, 'session.v4.jsonl.zstd'), 'log')
  const ctx = makeCtx(root, {
    headers: [header('s1')],
    stat: () => ({
      header: header('s1'),
      sizeBytes: 3,
      location: { kind: 'jsonl', path: join(outside, 'session.v4.jsonl.zstd') },
    }),
  })
  const operations = createSessionOperations(ctx)
  const result = await operations.deleteSessions(['s1', '../escape', 'a/b'])
  assert.equal(result.results[0].code, 'unsafe')
  assert.equal(result.results[1].code, 'invalid')
  assert.equal(result.results[2].code, 'invalid')
  await stat(join(outside, 'session.v4.jsonl.zstd'))
  await rm(root, { recursive: true, force: true })
})

test('deleteSessions encodes a session id the same way as the JSONL backend', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-sm-encoded-'))
  const id = 'session~special'
  const encoded = 'session~007Especial'
  const directory = await sessionDir(root, encoded)
  const ctx = makeCtx(root, {
    headers: [header(id)],
    stat: () => ({
      header: header(id),
      sizeBytes: 3,
      location: { kind: 'jsonl', path: join(directory, 'session.v4.jsonl.zstd') },
    }),
  })
  const operations = createSessionOperations(ctx)
  const result = await operations.deleteSessions([id])
  assert.equal(result.results[0].ok, true)
  await assert.rejects(stat(directory))
  await rm(root, { recursive: true, force: true })
})

test('deleteSessions uses WorkspaceRegistry.deleteSession on DSH 0.4 and cleans descendants', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-sm-official-'))
  const directory = await sessionDir(root, 's1')
  const ctx = makeCtx(root, {
    headers: [header('s1')],
    workspaces: [{ id: 'w1', title: 'Work', sessionIds: ['s1'] }],
    archived: ['s1'],
    pinned: ['s1'],
  })
  const registryCalls = []
  ctx.workspaceRegistry.deleteSession = async (id) => {
    registryCalls.push(id)
    await rm(directory, { recursive: true, force: true })
    return ['s1', 'child-side']
  }
  const operations = createSessionOperations(ctx)
  const result = await operations.deleteSessions(['s1'])
  assert.equal(result.results[0].ok, true)
  assert.deepEqual(result.results[0].deletedSessionIds, ['s1', 'child-side'])
  assert.deepEqual(registryCalls, ['s1'])
  assert.deepEqual(ctx.calls.detached, [])
  assert.deepEqual(ctx.calls.unarchived, [])
  assert.deepEqual(ctx.calls.unpinned, [])
  assert.deepEqual(ctx.calls.cacheDeleted, ['s1', 'child-side'])
  assert.deepEqual(ctx.calls.emitted, [
    ['api-session/removed', 's1'],
    ['api-session/removed', 'child-side'],
  ])
  await assert.rejects(stat(directory))
  await rm(root, { recursive: true, force: true })
})

test('deleteSessions releases an idle loaded session before official deletion', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-sm-official-live-'))
  const directory = await sessionDir(root, 's1')
  const ctx = makeCtx(root, { headers: [header('s1')] })
  let released = false
  const order = []
  const metaKey = Symbol('effect')
  const wrapper = () => {
    released = true
    order.push('release')
  }
  wrapper[metaKey] = { label: 'agentLoop.scope(s1)', children: [] }
  const fiber = { _disposables: [wrapper], parent: undefined }
  const agent = {
    id: 's1',
    status: 'idle',
    session: { header: header('s1') },
    ctx: { fiber },
  }
  const liveSession = { id: 's1', header: header('s1') }
  ctx.agents = { get: id => (!released && id === 's1' ? agent : undefined) }
  ctx.sessions = { get: id => (!released && id === 's1' ? liveSession : undefined) }
  ctx.workspaceRegistry.deleteSession = async () => {
    order.push('delete')
    assert.equal(released, true)
    await rm(directory, { recursive: true, force: true })
    return ['s1']
  }
  const operations = createSessionOperations(ctx)
  const result = await operations.deleteSessions(['s1'])
  assert.equal(result.results[0].ok, true)
  assert.deepEqual(order, ['release', 'delete'])
  assert.deepEqual(ctx.calls.cacheDeleted, ['s1'])
  assert.deepEqual(ctx.calls.emitted, [['api-session/removed', 's1']])
  await assert.rejects(stat(directory))
  await rm(root, { recursive: true, force: true })
})

test('deleteSessions refuses a running session before release or official deletion', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-sm-official-running-'))
  const directory = await sessionDir(root, 's1')
  const ctx = makeCtx(root, {
    headers: [header('s1')],
    liveAgents: [['s1', { id: 's1', status: 'running' }]],
    liveSessions: [['s1', { id: 's1' }]],
  })
  let registryCalls = 0
  ctx.workspaceRegistry.deleteSession = async () => {
    registryCalls += 1
    return ['s1']
  }
  const operations = createSessionOperations(ctx)
  const result = await operations.deleteSessions(['s1'])
  assert.equal(result.results[0].code, 'running')
  assert.equal(registryCalls, 0)
  assert.deepEqual(ctx.calls.cacheDeleted, [])
  assert.deepEqual(ctx.calls.emitted, [])
  await stat(directory)
  await rm(root, { recursive: true, force: true })
})

test('deleteSessions still attempts official deletion when no lifecycle disposer is exposed', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-sm-official-nodisposer-'))
  const directory = await sessionDir(root, 's1')
  const ctx = makeCtx(root, {
    headers: [header('s1')],
    liveAgents: [['s1', { id: 's1', status: 'idle' }]],
    liveSessions: [['s1', { id: 's1' }]],
  })
  let registryCalls = 0
  ctx.workspaceRegistry.deleteSession = async () => {
    registryCalls += 1
    const error = new Error('still owned')
    error.name = 'SessionAlreadyOwnedError'
    throw error
  }
  const result = await createSessionOperations(ctx).deleteSessions(['s1'])
  assert.equal(result.results[0].code, 'busy')
  assert.equal(registryCalls, 1)
  await stat(directory)
  await rm(root, { recursive: true, force: true })
})

test('deleteSessions maps WorkspaceRegistry.deleteSession errors to plugin result codes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-sm-official-errors-'))
  const cases = [
    ['WorkspaceUnknownSessionError', 'not-found'],
    ['WorkspaceSessionDeleteOriginError', 'subagent'],
    ['WorkspaceSessionDeleteUnsupportedError', 'unsupported'],
    ['WorkspaceSessionReleaseTimeoutError', 'busy'],
    ['SessionAlreadyOwnedError', 'busy'],
    ['WorkspaceActiveSessionError', 'active'],
    ['WorkspaceSessionDeleteFailedError', 'storage'],
    ['SomeUnexpectedError', 'storage'],
  ]
  for (const [name, expectedCode] of cases) {
    const ctx = makeCtx(root, { headers: [header('s1')] })
    ctx.workspaceRegistry.deleteSession = async () => {
      const error = new Error(`${name} failure`)
      error.name = name
      throw error
    }
    const result = await createSessionOperations(ctx).deleteSessions(['s1'])
    assert.equal(result.results[0].code, expectedCode, name)
    assert.equal(result.results[0].ok, false, name)
    assert.deepEqual(ctx.calls.cacheDeleted, [], name)
    assert.deepEqual(ctx.calls.emitted, [], name)
  }
  await rm(root, { recursive: true, force: true })
})
