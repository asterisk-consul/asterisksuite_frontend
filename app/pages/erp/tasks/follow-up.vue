<script setup lang="ts">
import { useTasksService, type TaskFollowUpResponse, type TaskRecord } from '~/modulos/erp/tasks/tasks.service'
import TaskNavigationDock from '~/components/erp/tasks/TaskNavigationDock.vue'
import TaskWorkspaceHeader from '~/components/erp/tasks/TaskWorkspaceHeader.vue'

definePageMeta({ middleware: ['auth'] })
useHead({ title: 'Seguimiento de tareas | AsteriskSuite' })

const service = useTasksService()
const router = useRouter()
const response = ref<TaskFollowUpResponse | null>(null)
const loading = ref(true)
const errorMessage = ref('')
const ageThreshold = useCookie<number>('crm-task-follow-up-days', { default: () => 7, maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
const ageThresholdDraft = ref(Number(ageThreshold.value))
const activeAgeThreshold = computed(() => response.value?.days ?? Number(ageThreshold.value))
const validAgeThreshold = computed(() => Number.isInteger(ageThresholdDraft.value) && ageThresholdDraft.value >= 1 && ageThresholdDraft.value <= 365)
const canApplyAgeThreshold = computed(() => validAgeThreshold.value && ageThresholdDraft.value !== activeAgeThreshold.value)

const unassignedGroups = computed(() => groupByBoard(response.value?.unassigned ?? []))
const mineGroups = computed(() => groupByBoard(response.value?.mine ?? []))

function groupByBoard(tasks: TaskRecord[]) {
  const groups = new Map<string, { id: string; name: string; tasks: TaskRecord[] }>()
  for (const task of tasks) {
    const id = task.board_id ?? 'unknown'
    let group = groups.get(id)
    if (!group) {
      group = { id, name: task.board?.name ?? 'Tablero', tasks: [] }
      groups.set(id, group)
    }
    group.tasks.push(task)
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'))
}

function taskKey(task: TaskRecord) {
  return `${task.board?.task_key_prefix ?? 'TK'}${task.task_number ?? ''}`
}

function priorityLabel(priority: TaskRecord['priority']) {
  return ({ URGENT: 'Urgente', HIGH: 'Alta', NORMAL: 'Normal', LOW: 'Baja' } as const)[priority]
}

function priorityColor(priority: TaskRecord['priority']) {
  return ({ URGENT: 'error', HIGH: 'warning', NORMAL: 'primary', LOW: 'info' } as const)[priority]
}

function createdLabel(value?: string) {
  if (!value) return 'Fecha de creación no disponible'
  const date = new Date(value)
  const days = Math.max(0, Math.floor((Date.now() - date.getTime()) / 86_400_000))
  const dateText = new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'short', year: 'numeric',
  }).format(date)
  return `Creada hace ${days} ${days === 1 ? 'día' : 'días'} · ${dateText}`
}

function dueLabel(value?: string | null) {
  if (!value) return 'Sin vencimiento'
  return `Vence ${new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'short', year: 'numeric',
  }).format(new Date(value))}`
}

function openTask(task: TaskRecord) {
  if (!task.board_id) return
  void router.push({ path: '/erp/tasks', query: { board_id: task.board_id, task_id: task.id } })
}

async function load(days = Number(ageThreshold.value)) {
  loading.value = true
  errorMessage.value = ''
  try {
    response.value = await service.getFollowUpTasks(days)
  } catch (error: any) {
    errorMessage.value = error?.data?.message ?? error?.message ?? 'No se pudieron cargar las tareas de seguimiento.'
  } finally {
    loading.value = false
  }
}

function applyAgeThreshold() {
  if (!canApplyAgeThreshold.value) return
  ageThreshold.value = ageThresholdDraft.value
  void load(ageThresholdDraft.value)
}

onMounted(() => {
  const savedDays = Number(ageThreshold.value)
  ageThreshold.value = Number.isInteger(savedDays) && savedDays >= 1 && savedDays <= 365 ? savedDays : 7
  ageThresholdDraft.value = ageThreshold.value
  void load(ageThreshold.value)
})
</script>

<template>
  <UPage class="mx-auto !block w-full min-w-0 max-w-full px-3 pb-28 sm:px-6" :ui="{ center: 'flex min-w-0 flex-col gap-4' }">
    <TaskWorkspaceHeader title="Seguimiento" description="Revisá tareas antiguas que siguen abiertas y dales continuidad." />

    <div class="flex min-w-0 flex-wrap items-center gap-2 rounded-lg border border-default px-3 py-2">
      <label for="task-follow-up-days" class="text-sm font-medium">Antigüedad mínima</label>
      <UInput id="task-follow-up-days" v-model.number="ageThresholdDraft" type="number" min="1" max="365" class="w-20" size="sm" />
      <span class="text-sm text-muted">días</span>
      <UButton label="Aplicar" icon="i-lucide-check" color="primary" size="sm" :disabled="!canApplyAgeThreshold" :loading="loading" @click="applyAgeThreshold" />
      <UButton icon="i-lucide-refresh-cw" color="neutral" variant="outline" size="sm" aria-label="Actualizar seguimiento" title="Actualizar seguimiento" :loading="loading" @click="load" />
    </div>

    <UAlert v-if="errorMessage" color="error" variant="soft" icon="i-lucide-circle-alert" title="No se pudo cargar el seguimiento" :description="errorMessage" />

    <div class="grid min-w-0 gap-3 sm:grid-cols-2">
      <UPageCard variant="subtle" class="min-w-0" :ui="{ container: 'min-w-0 flex-row items-center gap-3 p-3 sm:p-4 lg:flex' }">
        <span class="grid size-9 shrink-0 place-items-center rounded-lg bg-warning/10 text-warning"><UIcon name="i-lucide-user-round-x" class="size-5" /></span>
        <div><p class="text-xs text-muted">Sin responsable · más de {{ activeAgeThreshold }} días</p><p class="text-xl font-semibold tabular-nums">{{ loading ? '—' : response?.unassigned.length ?? 0 }}</p></div>
      </UPageCard>
      <UPageCard variant="subtle" class="min-w-0" :ui="{ container: 'min-w-0 flex-row items-center gap-3 p-3 sm:p-4 lg:flex' }">
        <span class="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><UIcon name="i-lucide-user-round-check" class="size-5" /></span>
        <div><p class="text-xs text-muted">Asignadas a vos · más de {{ activeAgeThreshold }} días</p><p class="text-xl font-semibold tabular-nums">{{ loading ? '—' : response?.mine.length ?? 0 }}</p></div>
      </UPageCard>
    </div>

    <div v-if="loading" class="grid gap-3 lg:grid-cols-2">
      <USkeleton v-for="index in 2" :key="index" class="h-56 rounded-xl" />
    </div>

    <template v-else-if="response">
      <UAlert v-if="response.limited" color="warning" variant="subtle" icon="i-lucide-triangle-alert" title="Lista acotada" description="Se muestran las 500 tareas más antiguas. Refiná la revisión desde cada tablero." />

      <section class="grid min-w-0 items-start gap-4 xl:grid-cols-2">
        <UPageCard variant="subtle" class="min-w-0" :ui="{ container: 'min-w-0 gap-4 p-3 sm:p-4 lg:flex' }">
          <div class="flex items-start justify-between gap-3">
            <div><h2 class="text-sm font-semibold">Sin responsable</h2><p class="mt-0.5 text-xs text-muted">Tareas de los proyectos creadas hace más de {{ response.days }} días y todavía abiertas.</p></div>
            <UBadge color="warning" variant="subtle">{{ response.unassigned.length }}</UBadge>
          </div>
          <div v-if="!unassignedGroups.length" class="rounded-lg border border-dashed border-default px-4 py-8 text-center text-xs text-muted">No hay tareas antiguas sin responsable.</div>
          <div v-for="group in unassignedGroups" :key="`unassigned-${group.id}`" class="space-y-2">
            <h3 class="flex items-center justify-between border-b border-default pb-1.5 text-xs font-semibold"><span class="truncate">{{ group.name }}</span><span class="text-muted">{{ group.tasks.length }}</span></h3>
            <article v-for="task in group.tasks" :key="task.id" class="flex min-w-0 items-center gap-2 rounded-lg border border-default bg-default/30 p-2.5">
              <span class="min-w-0 flex-1">
                <span class="flex flex-wrap items-center gap-1.5"><span class="font-mono text-[10px] text-muted">{{ taskKey(task) }}</span><UBadge :color="priorityColor(task.priority) as any" variant="subtle" size="xs">{{ priorityLabel(task.priority) }}</UBadge></span>
                <span class="mt-1 block truncate text-xs font-semibold" :title="task.title">{{ task.title }}</span>
                <span class="mt-0.5 block truncate text-[10px] text-muted">{{ createdLabel(task.created_at) }} · {{ task.column?.name ?? 'Abierta' }} · {{ dueLabel(task.due_at) }}</span>
              </span>
              <UButton label="Abrir" icon="i-lucide-arrow-up-right" size="xs" color="neutral" variant="outline" class="shrink-0" @click="openTask(task)" />
            </article>
          </div>
        </UPageCard>

        <UPageCard variant="subtle" class="min-w-0" :ui="{ container: 'min-w-0 gap-4 p-3 sm:p-4 lg:flex' }">
          <div class="flex items-start justify-between gap-3">
            <div><h2 class="text-sm font-semibold">Asignadas a vos</h2><p class="mt-0.5 text-xs text-muted">Tareas asignadas a vos, creadas hace más de {{ response.days }} días y todavía abiertas.</p></div>
            <UBadge color="primary" variant="subtle">{{ response.mine.length }}</UBadge>
          </div>
          <div v-if="!mineGroups.length" class="rounded-lg border border-dashed border-default px-4 py-8 text-center text-xs text-muted">No tenés tareas antiguas abiertas.</div>
          <div v-for="group in mineGroups" :key="`mine-${group.id}`" class="space-y-2">
            <h3 class="flex items-center justify-between border-b border-default pb-1.5 text-xs font-semibold"><span class="truncate">{{ group.name }}</span><span class="text-muted">{{ group.tasks.length }}</span></h3>
            <article v-for="task in group.tasks" :key="task.id" class="flex min-w-0 items-center gap-2 rounded-lg border border-default bg-default/30 p-2.5">
              <span class="min-w-0 flex-1">
                <span class="flex flex-wrap items-center gap-1.5"><span class="font-mono text-[10px] text-muted">{{ taskKey(task) }}</span><UBadge :color="priorityColor(task.priority) as any" variant="subtle" size="xs">{{ priorityLabel(task.priority) }}</UBadge></span>
                <span class="mt-1 block truncate text-xs font-semibold" :title="task.title">{{ task.title }}</span>
                <span class="mt-0.5 block truncate text-[10px] text-muted">{{ createdLabel(task.created_at) }} · {{ task.column?.name ?? 'Abierta' }} · {{ dueLabel(task.due_at) }}</span>
              </span>
              <UButton label="Abrir" icon="i-lucide-arrow-up-right" size="xs" color="neutral" variant="outline" class="shrink-0" @click="openTask(task)" />
            </article>
          </div>
        </UPageCard>
      </section>
    </template>
  </UPage>
  <TaskNavigationDock active="followup" />
</template>
