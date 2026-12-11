<script setup lang="ts">
import { useAuthStore } from '~/modulos/auth/auth.store'
import { useTaskTimerStore } from '~/modulos/erp/tasks/task-timer.store'
import { useRoles } from '~/modulos/access-control/composables/useRoles'
import { formatTaskTimer } from '~/modulos/erp/tasks/task-time.utils'
import TaskTimerRow from './TaskTimerRow.vue'
import TaskTimerQuickCreateModal from './TaskTimerQuickCreateModal.vue'

const auth = useAuthStore()
const timer = useTaskTimerStore()
const { hasPermission, fetchMyPermissionsIfNeeded } = useRoles()
const toast = useToast()
const companyId = computed(() => auth.selectedCompany?.id)
const userId = computed(() => auth.user?.id)
const notificationsAvailable = ref(false)
const quickCreateOpen = ref(false)
const isOwner = computed(() => auth.selectedCompany?.role === 'OWNER')
const canStartTaskTimers = computed(() => isOwner.value || (hasPermission('tasks.read') && hasPermission('tasks.update')))
const canCreateAndStartTask = computed(() => isOwner.value || (hasPermission('tasks.read') && hasPermission('tasks.create') && hasPermission('tasks.update')))
const dockElement = ref<HTMLElement | null>(null)
const dockWidth = ref(440)
const compact = ref(true)
const dockStorageKey = computed(() => `task-timer-dock:${companyId.value ?? 'none'}:${userId.value ?? 'none'}`)
const dockStyle = computed(() => ({ width: `${dockWidth.value}px` }))
const longestTimer = computed(() => timer.timers
  .map(active => ({ active, elapsed: timer.elapsedSeconds(active.task_id) }))
  .sort((left, right) => right.elapsed - left.elapsed)[0])
let stopWatching: (() => void) | undefined
let stopDockWatch: (() => void) | undefined
let resizeObserver: ResizeObserver | undefined

watch(dockStorageKey, (key) => {
  if (!import.meta.client) return
  dockWidth.value = 440
  compact.value = true
  try {
    const savedSize = JSON.parse(localStorage.getItem(key) || 'null')
    if (Number.isFinite(savedSize?.width)) dockWidth.value = Math.max(300, Math.min(1600, Math.round(savedSize.width)))
    compact.value = localStorage.getItem(`${key}:compact`) === 'true'
  } catch {
    // Keep the default panel size when browser storage is unavailable.
  }
}, { immediate: true })

watch([() => timer.timers.length > 0, companyId, userId], async ([hasTimers, company, user]) => {
  if (!import.meta.client || !hasTimers || !company || !user || auth.selectedCompany?.role === 'OWNER') return
  try { await fetchMyPermissionsIfNeeded(company, user) } catch { /* The task timer dock remains usable without create permissions. */ }
}, { immediate: true })

onMounted(() => {
  notificationsAvailable.value = 'Notification' in window && Notification.permission === 'default'
  resizeObserver = new ResizeObserver(([entry]) => {
    if (!entry || compact.value) return
    const bounds = entry.target.getBoundingClientRect()
    const nextWidth = Math.round(bounds.width)
    if (nextWidth === dockWidth.value) return
    dockWidth.value = nextWidth
    try { localStorage.setItem(dockStorageKey.value, JSON.stringify({ width: nextWidth })) } catch { /* Resizing still works without persistence. */ }
  })
  stopDockWatch = watch(dockElement, (element, previous) => {
    if (previous) resizeObserver?.unobserve(previous)
    if (element) resizeObserver?.observe(element)
  }, { immediate: true, flush: 'post' })
  let initialized = false
  stopWatching = watch([companyId, userId], async ([company, user]) => {
    // A selection can change before navigation, while the old tenant host still wins.
    // Clear synchronously and let the new document load its own timers.
    timer.reset()
    if (initialized || !company || !user) return
    await nextTick()
    if (company !== companyId.value || user !== userId.value || initialized) return
    initialized = true
    try { await timer.activate() } catch { /* The layout also serves users without tasks.read. */ }
  }, { immediate: true, flush: 'sync' })
})

onBeforeUnmount(() => {
  stopWatching?.()
  stopDockWatch?.()
  resizeObserver?.disconnect()
  timer.reset()
})

function toggleCompact() {
  compact.value = !compact.value
  try { localStorage.setItem(`${dockStorageKey.value}:compact`, String(compact.value)) } catch { /* Compact mode still works without persistence. */ }
}

function onQuickTaskCreated(task: { id: string; title: string; boardName: string; timerStarted: boolean; timerError?: string }) {
  toast.add({
    title: task.timerStarted ? 'Tarea creada y temporizador iniciado' : 'Tarea creada, temporizador no iniciado',
    description: task.timerStarted ? `${task.title} · ${task.boardName}` : `${task.title} · ${task.timerError ?? 'No se pudo iniciar el temporizador.'}`,
    color: task.timerStarted ? 'success' : 'warning',
  })
}

async function enableDesktopNotifications() {
  const generation = timer.generation
  const permission = await Notification.requestPermission()
  if (generation !== timer.generation) return
  notificationsAvailable.value = permission === 'default'
  toast.add({ title: permission === 'granted' ? 'Avisos del navegador habilitados' : 'El navegador no autorizó los avisos', color: permission === 'granted' ? 'success' : 'warning' })
}

async function cancelFinish() {
  try { await timer.cancelFinish() } catch (error: any) {
    toast.add({ title: 'No se pudo reanudar el temporizador', description: error?.data?.message ?? error.message, color: 'error' })
  }
}

async function submitFinish() {
  const target = timer.finishTimer
  if (!target || timer.finishDialogLoading) return
  try {
    const result = await timer.finish(target, timer.finishDescription.trim() || undefined)
    if (result) toast.add({ title: 'Tiempo registrado', description: `${result.work_log.minutes} min · ${target.task_title}`, color: 'success' })
  } catch (error: any) {
    toast.add({ title: 'No se pudo finalizar el temporizador', description: error?.data?.message ?? error.message, color: 'error' })
  }
}
</script>

<template>
  <section v-if="timer.timers.length" ref="dockElement" :style="dockStyle" aria-label="Temporizadores de tareas" :class="['fixed bottom-4 right-4 z-[60] flex max-h-[min(70dvh,42rem)] min-h-12 min-w-[18rem] max-w-[calc(100vw-2rem)] flex-col gap-2 overflow-auto rounded-xl border border-primary/40 bg-elevated/95 p-3 shadow-xl backdrop-blur', compact ? 'resize-none' : 'resize-x']" :title="compact ? undefined : 'Arrastrá la esquina inferior derecha para cambiar el ancho'">
    <header class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-sm font-semibold">Temporizadores de tareas</h2>
      <div class="flex items-center gap-1">
        <UButton :icon="compact ? 'i-lucide-maximize-2' : 'i-lucide-minimize-2'" color="neutral" variant="ghost" size="xs" :aria-label="compact ? 'Expandir temporizadores' : 'Contraer temporizadores'" :title="compact ? 'Expandir' : 'Modo compacto'" @click="toggleCompact" />
        <UButton v-if="canStartTaskTimers || canCreateAndStartTask" label="Agregar tarea" icon="i-lucide-plus" color="neutral" variant="ghost" size="xs" @click="() => { quickCreateOpen = true }" />
      </div>
    </header>
    <div class="grid grid-cols-2 gap-2 rounded-lg border border-default bg-elevated/50 px-3 py-2 text-xs">
      <div class="min-w-0">
        <p class="text-muted">Tareas con temporizador</p>
        <p class="mt-0.5 font-semibold tabular-nums">{{ timer.timers.length }} {{ timer.timers.length === 1 ? 'abierta' : 'abiertas' }}</p>
      </div>
      <div v-if="longestTimer" class="min-w-0 text-right" :title="longestTimer.active.task_title">
        <p class="text-muted">Más tiempo</p>
        <p class="mt-0.5 truncate font-mono font-semibold tabular-nums text-success">{{ formatTaskTimer(longestTimer.elapsed) }} <span class="font-sans font-normal text-muted">· {{ longestTimer.active.task_title }}</span></p>
      </div>
    </div>
    <template v-if="!compact">
      <ul class="flex max-h-[min(55dvh,24rem)] flex-col gap-2 overflow-y-auto p-1" aria-label="Tareas con temporizador abierto">
        <TaskTimerRow
          v-for="active in timer.timers"
          :key="JSON.stringify([timer.generation, active.task_id, active.timer_key])"
          :active="active"
          :storage-key="`task-timer-continuity:${companyId}:${userId}:${active.task_id}:${active.timer_key}`"
        />
      </ul>
      <UButton v-if="notificationsAvailable" label="Activar avisos del navegador" icon="i-lucide-bell-ring" color="neutral" variant="ghost" size="xs" class="self-start" @click="enableDesktopNotifications" />
    </template>
  </section>

  <TaskTimerQuickCreateModal v-model:open="quickCreateOpen" :can-start="canStartTaskTimers" :can-create="canCreateAndStartTask" @created="onQuickTaskCreated" />

  <UModal :open="timer.finishDialogOpen" title="Registrar tiempo de la tarea" description="El temporizador queda pausado mientras completás el registro." :dismissible="!timer.finishDialogLoading" :ui="{ overlay: 'z-[10000]', content: 'z-[10001] sm:max-w-lg' }" @update:open="open => { if (!open) void cancelFinish() }">
    <template #body>
      <div v-if="timer.finishTimer" class="flex flex-col gap-4">
        <div class="rounded-lg border border-default bg-elevated/40 p-3">
          <p class="truncate text-sm font-medium">{{ timer.finishTimer.task_title }}</p>
          <p class="mt-1 font-mono text-lg tabular-nums text-success">{{ formatTaskTimer(timer.elapsedSeconds(timer.finishTimer.task_id)) }}</p>
        </div>
        <UFormField label="Descripción de lo que hiciste (opcional)" description="Quedará junto al tiempo registrado en el historial de la tarea.">
          <UTextarea v-model="timer.finishDescription" maxlength="500" :rows="3" class="w-full" placeholder="Contá brevemente qué trabajo realizaste…" />
        </UFormField>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full flex-wrap justify-end gap-2">
        <UButton label="Seguir trabajando" color="neutral" variant="outline" :disabled="timer.finishDialogLoading" @click="cancelFinish" />
        <UButton label="Finalizar y registrar" icon="i-lucide-square" color="error" :loading="timer.finishDialogLoading" @click="submitFinish" />
      </div>
    </template>
  </UModal>
</template>
