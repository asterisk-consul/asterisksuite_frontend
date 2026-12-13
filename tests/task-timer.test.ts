import assert from 'node:assert/strict'
import test from 'node:test'
import { useTasksService, type TaskActiveTimer } from '../app/modulos/erp/tasks/tasks.service.ts'
import { createTaskTimerSession, timerElapsedSeconds } from '../app/modulos/erp/tasks/task-timer.session.ts'

const base = '/api/backend/erp/tasks'

test('timer calls address the selected task and carry the timer key', async (t) => {
  const calls: unknown[] = []
  t.mock.method(globalThis, '$fetch', async (...args: unknown[]) => { calls.push(args) })
  const api = useTasksService()
  await api.listTimers('b')
  await api.startTimer('a')
  await api.startTimer('b')
  await api.pauseTimer('a', 'key-a')
  await api.resumeTimer('a', 'key-a')
  await api.confirmTimerContinuation('b', 'key-b')
  await api.finishTimer('a', 'key-a', 'Nota A')
  await api.finishTimer('b', 'key-b')
  assert.deepEqual(calls, [
    [`${base}/timers`, { query: { cursor: 'b' } }],
    [`${base}/a/timers/start`, { method: 'POST' }],
    [`${base}/b/timers/start`, { method: 'POST' }],
    [`${base}/a/timers/pause`, { method: 'PATCH', body: { timer_key: 'key-a' } }],
    [`${base}/a/timers/resume`, { method: 'PATCH', body: { timer_key: 'key-a' } }],
    [`${base}/b/timers/continuation/confirm`, { method: 'PATCH', body: { timer_key: 'key-b' } }],
    [`${base}/a/timers/finish`, { method: 'POST', body: { timer_key: 'key-a', description: 'Nota A' } }],
    [`${base}/b/timers/finish`, { method: 'POST', body: { timer_key: 'key-b', description: undefined } }],
  ])
})

// Nuxt provides $fetch at runtime; tests replace the transport without starting Nuxt.
Object.defineProperty(globalThis, '$fetch', { value: () => {}, writable: true, configurable: true })

const epoch = Date.UTC(2026, 0, 1)
const minute = 60_000
const at = (minutes: number) => epoch + minutes * minute
const makeTimer = (id: string, start: number, key = `key-${id}`): TaskActiveTimer => ({
  task_id: id, task_title: `Tarea ${id}`, board_id: 'board', board_name: 'Tablero',
  board_allows_timer: true, max_timer_hours: 1, timer_key: key,
  continuation_confirmed: false, started_at: new Date(at(start)).toISOString(), elapsed_seconds: 0, paused: false,
})

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

function setup(overrides: Partial<ReturnType<typeof useTasksService>> = {}) {
  let rows: TaskActiveTimer[] = []
  let pending = new Set<string>()
  const api = {
    ...useTasksService(),
    listTimers: async () => ({ timers: [], next_cursor: null }),
    ...overrides,
  }
  const session = createTaskTimerSession(api, (timers, busy) => { rows = timers; pending = busy })
  return { session, rows: () => rows, busy: () => [...pending] }
}

const workLog = (id: string, minutes: number, description: string | null = null) => ({
  success: true, work_log: { id: `log-${id}`, task_id: id, user_id: 'user', minutes, description, created_at: new Date(at(minutes)).toISOString() },
})

test('A records 30 min while B is at 15 min; pause, resume and finish affect only their target', async () => {
  const a = makeTimer('a', 0)
  const b = makeTimer('b', 15)
  const paused = { ...b, paused: true, started_at: null, elapsed_seconds: 15 * 60 }
  const resumed = { ...paused, paused: false, started_at: new Date(at(40)).toISOString() }
  const note = 'Nota A'
  const { session, rows } = setup({
    startTimer: async id => id === 'a' ? a : b,
    pauseTimer: async (id, key) => { assert.deepEqual([id, key], ['b', b.timer_key]); return paused },
    resumeTimer: async (id, key) => { assert.deepEqual([id, key], ['b', b.timer_key]); return resumed },
    finishTimer: async (id, key, description) => {
      assert.deepEqual([id, key, description], ['a', a.timer_key, note])
      return workLog(id, 30, description)
    },
  })
  await session.start('a')
  await session.start('b')
  assert.deepEqual(rows().map(timer => timerElapsedSeconds(timer, at(30)) / 60), [30, 15])
  assert.deepEqual(await session.finish(a, note), workLog('a', 30, note))
  assert.deepEqual(rows(), [b])
  await session.update(b, 'pauseTimer')
  assert.deepEqual(rows(), [paused])
  assert.equal(timerElapsedSeconds(rows()[0]!, at(40)), 15 * 60)
  await session.update(b, 'resumeTimer')
  assert.equal(timerElapsedSeconds(rows()[0]!, at(45)), 20 * 60)
})

test('keeps different task responses independent and merges paginated data without reviving a finished timer', async () => {
  const a = makeTimer('a', 0)
  const b = makeTimer('b', 15)
  const c = makeTimer('c', 15)
  const replyA = deferred<TaskActiveTimer>()
  const replyB = deferred<TaskActiveTimer>()
  const laterPage = deferred<{ timers: TaskActiveTimer[]; next_cursor: null }>()
  const cursors: Array<string | undefined> = []
  const { session, rows, busy } = setup({
    listTimers: async (cursor) => {
      cursors.push(cursor)
      return cursor ? laterPage.promise : { timers: [a], next_cursor: 'a' }
    },
    startTimer: id => id === 'a' ? replyA.promise : replyB.promise,
    finishTimer: async id => workLog(id, 30),
  })
  const listing = session.refresh()
  const first = session.start('a')
  const second = session.start('b')
  assert.deepEqual(busy(), ['a', 'b'])
  replyB.resolve(b)
  await second
  assert.deepEqual(rows(), [b])
  replyA.resolve(a)
  await first
  await session.finish(a)
  laterPage.resolve({ timers: [c], next_cursor: null })
  await listing
  assert.deepEqual(cursors, [undefined, 'a'])
  assert.deepEqual(rows(), [b, c])
  assert.deepEqual(busy(), [])
})

test('a superseded listing cannot replace a newer timer key or request another page', async () => {
  const old = makeTimer('a', 0, 'old')
  const replacement = makeTimer('a', 10, 'replacement')
  const older = deferred<{ timers: TaskActiveTimer[]; next_cursor: string }>()
  const calls: Array<string | undefined> = []
  const { session, rows } = setup({
    listTimers: async (cursor) => {
      calls.push(cursor)
      return calls.length === 1 ? older.promise : { timers: [replacement], next_cursor: null }
    },
  })
  const outdated = session.refresh()
  await session.refresh()
  older.resolve({ timers: [old], next_cursor: 'a' })
  await outdated
  assert.deepEqual(calls, [undefined, undefined])
  assert.deepEqual(rows(), [replacement])
})

test('closing a company drops delayed mutations, errors and later pages even when task IDs are reused', async () => {
  const a = makeTimer('same-id', 0, 'old-key')
  const b = makeTimer('same-id', 0, 'new-key')
  const oldStart = deferred<TaskActiveTimer>()
  const oldPause = deferred<TaskActiveTimer>()
  const oldPage = deferred<{ timers: TaskActiveTimer[]; next_cursor: string }>()
  let listCalls = 0
  const old = setup({
    listTimers: async () => ++listCalls === 1 ? { timers: [a], next_cursor: null } : oldPage.promise,
    startTimer: () => oldStart.promise,
    pauseTimer: () => oldPause.promise,
  })
  await old.session.refresh()
  const listing = old.session.refresh()
  const start = old.session.start('other-task')
  const pause = old.session.update(a, 'pauseTimer')
  old.session.close()
  const current = setup({ listTimers: async () => ({ timers: [b], next_cursor: null }) })
  await current.session.refresh()
  oldPage.resolve({ timers: [a], next_cursor: a.task_id })
  oldStart.resolve(makeTimer('other-task', 1))
  oldPause.reject(new Error('Respuesta tardía'))
  assert.deepEqual(await Promise.all([listing, start, pause]), [undefined, undefined, undefined])
  assert.equal(listCalls, 2)
  assert.deepEqual(old.rows(), [])
  assert.deepEqual(old.busy(), [])
  assert.deepEqual(current.rows(), [b])
  assert.equal(current.session.update(a, 'pauseTimer'), undefined)
  assert.equal(current.session.finish(a), undefined)
  assert.deepEqual(current.rows(), [b])
})

test('closing the company while an action is queued prevents dispatch in the new tenant', async () => {
  let requests = 0
  const session = createTaskTimerSession({
    ...useTasksService(),
    startTimer: async id => { requests++; return makeTimer(id, 0) },
  }, (_timers, busy) => {
    if (busy.has('a')) session.close()
  })
  assert.equal(await session.start('a'), undefined)
  assert.equal(requests, 0)
})

test('server-side expiry during pause removes only the expired timer', async () => {
  const a = makeTimer('a', 0)
  const b = makeTimer('b', 15)
  const { session, rows } = setup({
    listTimers: async () => ({ timers: [a, b], next_cursor: null }),
    pauseTimer: async () => null,
  })
  await session.refresh()
  await session.update(a, 'pauseTimer')
  assert.deepEqual(rows(), [b])
})

test('starting a paused task preserves its pause and continuation confirms only its selected timer', async () => {
  const a = { ...makeTimer('a', 0), paused: true, elapsed_seconds: 120, started_at: null }
  const b = makeTimer('b', 15)
  const confirmed = { ...b, continuation_confirmed: true }
  const { session, rows } = setup({
    listTimers: async () => ({ timers: [a, b], next_cursor: null }),
    startTimer: async () => a,
    confirmTimerContinuation: async (id, key) => { assert.deepEqual([id, key], ['b', b.timer_key]); return confirmed },
  })
  await session.refresh()
  await session.start('a')
  await session.update(b, 'confirmTimerContinuation')
  assert.deepEqual(rows(), [a, confirmed])
})
