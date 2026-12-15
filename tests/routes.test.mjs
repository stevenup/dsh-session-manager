import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, stat, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../index.js'

function header(id) {
  return { version: 4, id, createdAt: 1000, cwd: '/workspace/demo', isSeeded: false }
}

function makeRequest(method, body = '', headers = {}) {
  return {
    method,
    headers,
    resume() {},
    async *[Symbol.asyncIterator]() {
      if (body !== '') yield Buffer.from(body)
    },
  }
}

function makeResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(name, value) { this.headers[name.toLowerCase()] = value },
    end(chunk = '') { this.body = String(chunk) },
    json() { return JSON.parse(this.body) },
  }
}

async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'dsh-sm-routes-'))
  const directory = join(root, '--workspace-demo--', 's1')
  await mkdir(directory, { recursive: true })
  await writeFile(join(directory, 'session.v4.jsonl.zstd'), 'log')
  const routes = []
  const headers = [header('s1')]
  const calls = { detached: [], cacheDeleted: [], emitted: [] }
  const ctx = {
    webServer: {
      register(route) {
        routes.push(route)
        return () => {}
      },
    },
    effect(fn) { fn() },
    logger: { warn() {} },
    agents: { get: () => undefined },
    sessions: { get: () => undefined },
    sessionQuery: { async listSessions() { return [{ header: header('s1'), live: false, persisted: true }] } },
    sessionPersistence: {
      async list() { return [{ header: header('s1'), sizeBytes: 3 }] },
      async stat(id) {
        if (id !== 's1') return undefined
        try {
          await stat(join(directory, 'session.v4.jsonl.zstd'))
        } catch {
          return undefined
        }
        return {
          header: header('s1'),
          sizeBytes: 3,
          location: { kind: 'jsonl', path: join(directory, 'session.v4.jsonl.zstd') },
        }
      },
    },
    sessionProjections: {
      getProjections() { return { values: {} } },
      getProjectionsFromCache() { return undefined },
    },
    workspaceRegistry: {
      list: () => [{
        id: 'w1',
        title: 'Work',
        sessionIds: ['s1'],
        async detachSession(id) { calls.detached.push(id) },
      }],
      archivedSessionIds: [],
      pinnedSessionIds: [],
      async unarchiveSession() {},
      async unpinSession() {},
    },
    waterfall: async () => [],
    emit(...args) { calls.emitted.push(args) },
    get(name) {
      if (name === 'sessionProjectionCache') {
        return { table: { async delete(id) { calls.cacheDeleted.push(id) } } }
      }
      return undefined
    },
  }
  apply(ctx)
  assert.deepEqual(routes.map(route => [route.kind, route.path]), [
    ['exact', '/session-manager/list'],
    ['exact', '/session-manager/delete'],
  ])
  const byPath = new Map(routes.map(route => [route.path, route]))
  return { root, directory, ctx, calls, byPath }
}

const owner = { principal: { kind: 'owner' } }
const guest = { principal: { kind: 'guest' } }

test('list route returns owner-visible sessions and rejects non-owners', async () => {
  const fixture = await setup()
  try {
    const route = fixture.byPath.get('/session-manager/list')
    const res = makeResponse()
    await route.handler(makeRequest('GET'), res, owner)
    assert.equal(res.statusCode, 200)
    const body = res.json()
    assert.equal(body.sessions.length, 1)
    assert.equal(body.sessions[0].sessionId, 's1')
    assert.equal(body.sessions[0].workspaceTitle, 'Work')

    const denied = makeResponse()
    await route.handler(makeRequest('GET'), denied, guest)
    assert.equal(denied.statusCode, 403)

    const wrongMethod = makeResponse()
    await route.handler(makeRequest('POST'), wrongMethod, owner)
    assert.equal(wrongMethod.statusCode, 405)
    assert.equal(wrongMethod.headers.allow, 'GET')
  } finally {
    await rm(fixture.root, { recursive: true, force: true })
  }
})

test('delete route validates the request and deletes a stored session', async () => {
  const fixture = await setup()
  try {
    const route = fixture.byPath.get('/session-manager/delete')
    if (route.auth !== 'required') throw new Error('delete route must require authentication')

    const wrongType = makeResponse()
    await route.handler(makeRequest('POST', '{}', { 'content-type': 'text/plain' }), wrongType, owner)
    assert.equal(wrongType.statusCode, 415)

    const badBody = makeResponse()
    await route.handler(makeRequest('POST', '{"sessionIds":[]}', { 'content-type': 'application/json' }), badBody, owner)
    assert.equal(badBody.statusCode, 400)

    const res = makeResponse()
    await route.handler(
      makeRequest('POST', '{"sessionIds":["s1"]}', { 'content-type': 'application/json' }),
      res,
      owner,
    )
    assert.equal(res.statusCode, 200)
    const body = res.json()
    assert.equal(body.deleted, 1)
    assert.equal(body.results[0].ok, true)
    await assert.rejects(stat(fixture.directory))
    assert.deepEqual(fixture.calls.detached, ['s1'])
    assert.deepEqual(fixture.calls.cacheDeleted, ['s1'])
    assert.deepEqual(fixture.calls.emitted, [['api-session/removed', 's1']])

    const missing = makeResponse()
    await route.handler(
      makeRequest('POST', '{"sessionIds":["s1"]}', { 'content-type': 'application/json' }),
      missing,
      owner,
    )
    assert.equal(missing.statusCode, 200)
    assert.equal(missing.json().results[0].code, 'not-found')

    const denied = makeResponse()
    await route.handler(
      makeRequest('POST', '{"sessionIds":["s1"]}', { 'content-type': 'application/json' }),
      denied,
      guest,
    )
    assert.equal(denied.statusCode, 403)
  } finally {
    await rm(fixture.root, { recursive: true, force: true })
  }
})
