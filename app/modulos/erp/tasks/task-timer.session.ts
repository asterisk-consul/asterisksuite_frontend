import type { TaskActiveTimer, useTasksService } from './tasks.service'

type TimerService = Pick<ReturnType<typeof useTasksService>, 'listTimers' | 'startTimer' | 'pauseTimer' | 'resumeTimer' | 'confirmTimerContinuation' | 'finishTimer'>
export type TimerIdentity = Pick<TaskActiveTimer, 'task_id' | 'timer_key'>

export function timerElapsedSeconds(timer: TaskActiveTimer, now: number) {
  const live = timer.started_at ? Math.max(0, Math.floor((now - Date.parse(timer.started_at)) / 1000)) : 0
  return timer.elapsed_seconds + live
}

export function createTaskTimerSession(api: TimerService, publish: (timers: TaskActiveTimer[], busy: Set<string>) => void) {
  const timers = new Map<string, TaskActiveTimer>()
  const busy = new Set<string>()
  let closed = false
  let listing: Set<string> | undefined

  function emit() {
    publish([...timers.values()], new Set(busy))
  }

  function get(identity: TimerIdentity) {
    const timer = timers.get(identity.task_id)
    return !closed && timer?.timer_key === identity.timer_key ? timer : undefined
  }

  async function refresh() {
    if (closed) return
    // Any task touched while reading pages keeps its newer local state.
    const dirty = new Set(busy)
    listing = dirty
    const incoming = new Map<string, TaskActiveTimer>()
    let cursor: string | undefined
    try {
      do {
        const page = await api.listTimers(cursor)
        if (closed || listing !== dirty) return
        for (const timer of page.timers) incoming.set(timer.task_id, timer)
        cursor = page.next_cursor ?? undefined
      } while (cursor)
      for (const id of timers.keys()) if (!dirty.has(id) && !incoming.has(id)) timers.delete(id)
      for (const [id, timer] of incoming) if (!dirty.has(id)) timers.set(id, timer)
      emit()
    } catch (error) {
      if (!closed && listing === dirty) throw error
    } finally {
      if (listing === dirty) listing = undefined
    }
  }

  async function run<T>(taskId: string, request: () => Promise<T>, apply: (response: T) => void) {
    if (closed || busy.has(taskId)) return
    busy.add(taskId)
    listing?.add(taskId)
    emit()
    if (closed) return
    let result: T | undefined
    try {
      result = await request()
      if (closed) return
      apply(result)
    } catch (error) {
      if (!closed) throw error
    } finally {
      busy.delete(taskId)
      if (!closed) emit()
    }
    return closed ? undefined : result
  }

  function save(taskId: string, timer: TaskActiveTimer, key?: string) {
    if (timer.task_id !== taskId || (key !== undefined && timer.timer_key !== key)) {
      throw new Error('La respuesta no corresponde al temporizador solicitado.')
    }
    timers.set(taskId, timer)
  }

  function start(taskId: string) {
    return run(taskId, () => api.startTimer(taskId), timer => save(taskId, timer))
  }

  function update(identity: TimerIdentity, action: 'pauseTimer' | 'resumeTimer' | 'confirmTimerContinuation') {
    if (!get(identity)) return
    const { task_id: id, timer_key: key } = identity
    return run(id, () => api[action](id, key), timer => {
      if (timer) save(id, timer, key)
      else timers.delete(id) // A transition can reconcile a timer that just expired.
    })
  }

  function finish(identity: TimerIdentity, description?: string) {
    if (!get(identity)) return
    const { task_id: id, timer_key: key } = identity
    return run(id, () => api.finishTimer(id, key, description), ({ work_log }) => {
      if (work_log.task_id !== id) throw new Error('El registro de tiempo no corresponde a la tarea solicitada.')
      timers.delete(id)
    })
  }

  function close() {
    closed = true
    timers.clear()
    busy.clear()
    emit()
  }

  return { refresh, start, update, finish, get, close }
}
