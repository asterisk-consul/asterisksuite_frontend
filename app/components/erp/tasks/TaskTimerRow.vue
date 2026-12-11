<script setup lang="ts">
import type { TaskActiveTimer } from '~/modulos/erp/tasks/tasks.service'
import { useTaskTimerStore } from '~/modulos/erp/tasks/task-timer.store'
import { formatTaskTimer } from '~/modulos/erp/tasks/task-time.utils'

const props = withDefaults(defineProps<{ active: TaskActiveTimer; storageKey: string; watchdog?: boolean }>(), { watchdog: true })
const timer = useTaskTimerStore()
const router = useRouter()
const toast = useToast()
const generation = timer.generation
const promptOpen = ref(false)
const confirmedHere = ref(localStorage.getItem(props.storageKey) === 'confirmed')
const attempted = new Set<'limit' | 'timeout'>()
let notification: Notification | undefined

const elapsed = computed(() => timer.elapsedSeconds(props.active.task_id))
const maxSeconds = computed(() => props.active.max_timer_hours * 3600)
const busy = computed(() => timer.isBusy(props.active.task_id))
const promptAt = computed(() => Math.max(0, maxSeconds.value - 15 * 60))
const secondsLeft = computed(() => Math.max(0, Math.min(15, promptAt.value + 15 - elapsed.value)))
const taskLink = computed(() => ({ path: '/erp/tasks', query: { board_id: props.active.board_id, task_id: props.active.task_id } }))

function isCurrent(active = props.active) {
  return timer.generation === generation && timer.byTask.get(active.task_id)?.timer_key === active.timer_key
}

function clearPrompt() {
  promptOpen.value = false
  notification?.close()
  notification = undefined
}

function showPrompt() {
  promptOpen.value = true
  if (document.visibilityState !== 'hidden' || !('Notification' in window) || Notification.permission !== 'granted') return
  notification = new Notification('¿Seguís trabajando en esta tarea?', {
    body: `${props.active.task_title}: confirmá en la aplicación en ${secondsLeft.value} segundos.`,
    requireInteraction: true,
  })
  notification.onclick = () => {
    if (!isCurrent()) return
    window.focus()
    void router.push(taskLink.value)
    notification?.close()
  }
}

async function finishAutomatically(reason: 'limit' | 'timeout') {
  if (attempted.has(reason)) return
  attempted.add(reason)
  const active = props.active
  const limit = reason === 'limit'
  const description = limit ? `Detención automática por alcanzar el límite de ${active.max_timer_hours} horas.` : 'Detención automática por falta de respuesta al aviso de continuidad.'
  try {
    const result = await timer.finish(active, description)
    if (!result) return
    const message = limit ? 'Se alcanzó el tope configurado.' : 'No se confirmó que seguías trabajando.'
    toast.add({ title: 'Temporizador detenido automáticamente', description: `${active.task_title} · ${result.work_log.minutes} min · ${message}`, color: 'warning' })
  } catch (error: any) {
    try { await timer.fetchActive() } catch { /* The scheduler may have closed it first. */ }
    if (isCurrent(active)) toast.add({ title: 'No se pudo detener el temporizador', description: error?.data?.message ?? error.message, color: 'error' })
  }
}

if (props.watchdog) watch([() => props.active, elapsed, busy, confirmedHere, secondsLeft], ([active, seconds, pending, confirmed, remaining]) => {
  if (!isCurrent(active)) return
  if (seconds >= maxSeconds.value) {
    clearPrompt()
    if (!pending) void finishAutomatically('limit')
  } else if (active.continuation_confirmed || confirmed || seconds < promptAt.value) {
    clearPrompt()
  } else if (remaining === 0) {
    clearPrompt()
    if (!pending) void finishAutomatically('timeout')
  } else if (active.paused) {
    clearPrompt()
  } else if (!promptOpen.value) {
    showPrompt()
  }
}, { immediate: true })

function onStorage(event: StorageEvent) {
  if (isCurrent() && event.key === props.storageKey && event.newValue === 'confirmed') confirmedHere.value = true
}

if (props.watchdog) onMounted(() => window.addEventListener('storage', onStorage))
onBeforeUnmount(() => {
  if (props.watchdog) window.removeEventListener('storage', onStorage)
  clearPrompt()
})

async function act(action: 'toggle' | 'finish' | 'continue' | 'stop') {
  const active = props.active
  if (!isCurrent(active) || busy.value) return
  try {
    if (action === 'toggle') await timer.toggle(active)
    else if (action === 'finish') await timer.requestFinish(active)
    else if (action === 'continue') {
      if (await timer.confirmContinuation(active) && isCurrent(active)) {
        confirmedHere.value = true
        localStorage.setItem(props.storageKey, 'confirmed')
      }
    } else {
      const result = await timer.finish(active, 'Detenido desde el aviso de continuidad.')
      if (result) toast.add({ title: 'Tiempo registrado', description: `${result.work_log.minutes} min · ${active.task_title}`, color: 'success' })
    }
  } catch (error: any) {
    if (isCurrent(active)) toast.add({ title: 'No se pudo actualizar el temporizador', description: error?.data?.message ?? error.message, color: 'error' })
  }
}
</script>

<template>
  <li class="flex flex-col gap-2 rounded-lg border border-default p-2">
    <div class="flex items-center gap-2">
      <div class="min-w-0 flex-1">
        <NuxtLink :to="taskLink" class="block truncate text-sm font-medium hover:underline" :title="active.task_title">{{ active.task_title }}</NuxtLink>
        <span class="block font-mono text-xs tabular-nums" :class="active.paused ? 'text-warning' : 'text-success'">{{ formatTaskTimer(elapsed) }}{{ active.paused ? ' · Pausado' : ' · En curso' }}</span>
      </div>
      <div class="flex shrink-0 gap-1">
        <UButton :icon="active.paused ? 'i-lucide-play' : 'i-lucide-pause'" color="neutral" variant="ghost" size="sm" :disabled="busy || timer.isFinishing(active)" :aria-label="`${active.paused ? 'Reanudar' : 'Pausar'}: ${active.task_title}`" :title="active.paused ? 'Reanudar' : 'Pausar'" @click="act('toggle')" />
        <UButton icon="i-lucide-square" color="error" variant="ghost" size="sm" :disabled="busy || !!timer.finishTarget" :aria-label="`Finalizar: ${active.task_title}`" title="Finalizar y registrar el tiempo" @click="act('finish')" />
      </div>
    </div>
    <div v-if="promptOpen" class="flex flex-col gap-2 rounded-md bg-warning/10 p-2">
      <p role="status" class="text-xs text-default">¿Seguís trabajando en {{ active.task_title }}? Tenés 15 segundos para confirmar y seguir hasta el tope de {{ active.max_timer_hours }} horas.</p>
      <div class="flex flex-wrap gap-2">
        <UButton label="No, detener" color="neutral" variant="outline" size="xs" :disabled="busy" @click="act('stop')" />
        <UButton :label="`Sí, seguir (${secondsLeft}s)`" size="xs" :disabled="busy || secondsLeft === 0" @click="act('continue')" />
      </div>
    </div>
  </li>
</template>
