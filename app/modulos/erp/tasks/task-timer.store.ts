import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { useTasksService, type TaskActiveTimer } from './tasks.service'
import { createTaskTimerSession, timerElapsedSeconds, type TimerIdentity } from './task-timer.session'

export const useTaskTimerStore = defineStore('task-timer', () => {
  const api = useTasksService()
  const timers = shallowRef<TaskActiveTimer[]>([])
  const busy = shallowRef(new Set<string>())
  const now = ref(Date.now())
  const generation = ref(0)
  const ready = ref(false)
  const finishTarget = shallowRef<TimerIdentity>()
  const finishDialogOpen = ref(false)
  const finishDescription = ref('')
  let resumeAfterCancel = false
  let ticker: ReturnType<typeof setInterval> | undefined
  let session: ReturnType<typeof createTaskTimerSession> | undefined

  const byTask = computed(() => new Map(timers.value.map(timer => [timer.task_id, timer])))
  const finishTimer = computed(() => finishTarget.value && session?.get(finishTarget.value) && byTask.value.get(finishTarget.value.task_id))
  const finishDialogLoading = computed(() => Boolean(finishTarget.value && busy.value.has(finishTarget.value.task_id)))

  function closeFinishDialog() {
    finishTarget.value = undefined
    finishDialogOpen.value = false
    finishDescription.value = ''
    resumeAfterCancel = false
  }

  function publish(active: TaskActiveTimer[], pending: Set<string>) {
    timers.value = active
    busy.value = pending
    now.value = Date.now()
    if (finishTarget.value && !session?.get(finishTarget.value)) closeFinishDialog()
    if (active.some(timer => timer.started_at)) {
      ticker ??= setInterval(() => { now.value = Date.now() }, 1000)
    } else if (ticker !== undefined) {
      clearInterval(ticker)
      ticker = undefined
    }
  }

  function reset() {
    generation.value++
    ready.value = false
    session?.close()
    session = undefined
  }

  function activate() {
    reset()
    session = createTaskTimerSession(api, publish)
    ready.value = true
    return session.refresh()
  }

  function elapsedSeconds(taskId: string) {
    const timer = byTask.value.get(taskId)
    return timer ? timerElapsedSeconds(timer, now.value) : 0
  }

  function isBusy(taskId: string) { return busy.value.has(taskId) }
  function isFinishing(identity: TimerIdentity) {
    return finishTarget.value?.task_id === identity.task_id && finishTarget.value?.timer_key === identity.timer_key
  }

  function toggle(identity: TimerIdentity) {
    const current = session?.get(identity)
    if (current && !isFinishing(identity)) return session?.update(identity, current.paused ? 'resumeTimer' : 'pauseTimer')
  }

  async function requestFinish(identity: TimerIdentity) {
    const active = session
    const current = active?.get(identity)
    if (!active || !current || finishTarget.value || isBusy(identity.task_id)) return
    finishTarget.value = { task_id: identity.task_id, timer_key: identity.timer_key }
    const wasRunning = Boolean(current.started_at)
    try {
      if (wasRunning && !await active.update(identity, 'pauseTimer')) return
      if (session !== active || !active.get(identity)) return
      resumeAfterCancel = wasRunning
      finishDialogOpen.value = true
    } finally {
      if (session === active && isFinishing(identity) && !finishDialogOpen.value) closeFinishDialog()
    }
  }

  async function cancelFinish() {
    const active = session
    const target = finishTarget.value
    if (!active || !target || !finishDialogOpen.value || isBusy(target.task_id)) return
    if (resumeAfterCancel && active.get(target)?.paused) await active.update(target, 'resumeTimer')
    if (session === active && isFinishing(target)) closeFinishDialog()
  }

  return {
    timers, byTask, now, ready, generation, finishTarget, finishTimer, finishDialogOpen, finishDialogLoading, finishDescription,
    activate, reset, elapsedSeconds, isBusy, isFinishing, toggle, requestFinish, cancelFinish,
    fetchActive: () => session?.refresh(),
    start: (taskId: string) => session?.start(taskId),
    finish: (identity: TimerIdentity, description?: string) => session?.finish(identity, description),
    confirmContinuation: (identity: TimerIdentity) => session?.update(identity, 'confirmTimerContinuation'),
  }
})
