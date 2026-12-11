<script setup lang="ts">
import type { TaskRecord } from '~/modulos/erp/tasks/tasks.service'
import { taskDescriptionPreview } from '~/modulos/erp/tasks/task-display.utils'
import type { MediaAttachment } from '~/modulos/logistica/media/photos/photos.types'
import TaskAgendaQuickView from './TaskAgendaQuickView.vue'

const props = defineProps<{
  tasks: TaskRecord[]
  selectedDate: string
  todayDate: string
  loading?: boolean
  limited?: boolean
  canComplete?: boolean
  completionTaskId?: string
}>()

const emit = defineEmits<{
  selectDate: [date: string]
  openTask: [task: TaskRecord]
  completeTask: [task: TaskRecord]
  previewAttachment: [file: MediaAttachment]
  downloadAttachment: [file: MediaAttachment]
}>()

const timeZone = 'America/Argentina/Buenos_Aires'
const dateKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
})
const dueDateFormatter = new Intl.DateTimeFormat('es-AR', { timeZone, dateStyle: 'medium' })
const dayLabelFormatter = new Intl.DateTimeFormat('es-AR', {
  timeZone, weekday: 'long', day: 'numeric', month: 'long',
})
const weekdayFormatter = new Intl.DateTimeFormat('es-AR', { timeZone, weekday: 'short' })
const dueFilters = [
  { id: 'overdue', label: 'Vencidas', dot: 'bg-error', color: 'error' },
  { id: 'due', label: 'Para ese día', dot: 'bg-warning', color: 'warning' },
  { id: 'undated', label: 'Sin fecha', dot: 'bg-info', color: 'info' },
] as const
type DueFilter = typeof dueFilters[number]['id']

const dueFilter = ref<DueFilter | null>(null)
const featuredIndex = ref(0)
const resultsId = useId()

const weekDays = computed(() => {
  const [year, month, day] = props.todayDate.split('-').map(Number)
  return Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(Date.UTC(year, month - 1, day + offset, 15))
    const value = dateKey(date)
    return {
      value,
      label: dayLabelFormatter.format(date),
      weekday: weekdayFormatter.format(date).replace('.', ''),
      day: Number(value.slice(-2)),
      today: value === props.todayDate,
    }
  })
})

const selectedDateLabel = computed(() => dayLabelFormatter.format(new Date(`${props.selectedDate}T15:00:00.000Z`)))

const taskGroups = computed(() => {
  const groups: Record<DueFilter, TaskRecord[]> = { overdue: [], due: [], undated: [] }
  for (const task of props.tasks) {
    const status = dueStatus(task)
    if (status) groups[status].push(task)
  }
  return groups
})
const filteredTasks = computed(() => dueFilter.value ? taskGroups.value[dueFilter.value] : props.tasks)
const leadTask = computed(() => filteredTasks.value[featuredIndex.value] ?? null)
const followingTasks = computed(() => filteredTasks.value.filter(task => task.id !== leadTask.value?.id))

watch([() => props.selectedDate, dueFilter, filteredTasks], ([date, filter, items], [previousDate, previousFilter, previousItems]) => {
  if (date !== previousDate || filter !== previousFilter) {
    featuredIndex.value = 0
    return
  }
  const previousTaskId = previousItems[featuredIndex.value]?.id
  const retainedIndex = items.findIndex(task => task.id === previousTaskId)
  featuredIndex.value = retainedIndex >= 0 ? retainedIndex : Math.min(featuredIndex.value, Math.max(0, items.length - 1))
})

function moveFeaturedTask(offset: number) {
  const count = filteredTasks.value.length
  if (count > 1) featuredIndex.value = (featuredIndex.value + offset + count) % count
}

function dateKey(date: Date) {
  const parts = dateKeyFormatter.formatToParts(date)
  return `${parts.find(part => part.type === 'year')?.value}-${parts.find(part => part.type === 'month')?.value}-${parts.find(part => part.type === 'day')?.value}`
}

function keyFor(task: TaskRecord) {
  return `${task.board?.task_key_prefix ?? 'TK'}${task.task_number ?? ''}`
}

const leadDescription = computed(() => taskDescriptionPreview(leadTask.value?.description ?? ''))

function priorityLabel(priority: TaskRecord['priority']) {
  return ({ URGENT: 'Urgente', HIGH: 'Alta', NORMAL: 'Normal', LOW: 'Baja' } as const)[priority]
}

function priorityColor(priority: TaskRecord['priority']) {
  return ({ URGENT: 'error', HIGH: 'warning', NORMAL: 'primary', LOW: 'info' } as const)[priority]
}

function dueStatus(task: TaskRecord): DueFilter | null {
  if (!task.due_at) return 'undated'
  const dueDate = dateKey(new Date(task.due_at))
  if (dueDate < props.todayDate) return 'overdue'
  return dueDate === props.selectedDate ? 'due' : null
}

function dueLabel(task: TaskRecord) {
  if (!task.due_at) return 'Sin fecha'
  const date = dueDateFormatter.format(new Date(task.due_at))
  const status = dueStatus(task)
  if (status === 'overdue') return `Vencida · ${date}`
  if (status === 'due' && props.selectedDate === props.todayDate) return `Vence hoy · ${date}`
  return `Vence el ${date}`
}

function dueColor(task: TaskRecord) {
  const status = dueStatus(task)
  return status === 'overdue' ? 'error' : status === 'due' ? 'warning' : 'neutral'
}
</script>

<template>
  <section aria-label="Tu agenda" class="overflow-hidden rounded-xl border border-default bg-elevated/20">
    <div class="flex gap-1 overflow-x-auto border-b border-default bg-elevated/25 px-2 py-1.5 sm:gap-2 sm:px-3" role="group" aria-label="Seleccionar día">
      <button
        v-for="day in weekDays"
        :key="day.value"
        type="button"
        class="flex min-h-9 min-w-14 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
        :class="selectedDate === day.value ? 'border-primary/50 bg-primary/15 text-primary' : 'border-transparent text-muted hover:bg-elevated hover:text-default'"
        :aria-current="day.today ? 'date' : undefined"
        :aria-pressed="selectedDate === day.value"
        :aria-label="day.today ? `Hoy, ${day.label}` : day.label"
        :title="day.label"
        @click="emit('selectDate', day.value)"
      >
        <span class="text-xs font-medium capitalize">{{ day.today ? 'Hoy' : day.weekday }}</span>
        <span class="text-base font-bold leading-none tabular-nums" :class="selectedDate === day.value ? 'text-primary' : 'text-default'">{{ day.day }}</span>
      </button>
    </div>

    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 sm:px-4">
      <p v-if="selectedDate !== todayDate" class="text-sm font-medium text-default first-letter:uppercase">{{ selectedDateLabel }}</p>
      <div class="ml-auto flex flex-wrap items-center gap-1" role="group" aria-label="Filtrar tareas por vencimiento">
        <UButton
          v-for="filter in dueFilters"
          :key="filter.id"
          :color="dueFilter === filter.id ? filter.color : 'neutral'"
          :variant="dueFilter === filter.id ? 'subtle' : 'ghost'"
          size="xs"
          :aria-pressed="dueFilter === filter.id"
          :aria-controls="resultsId"
          :disabled="loading"
          @click="dueFilter = dueFilter === filter.id ? null : filter.id"
        >
          <span class="size-1.5 shrink-0 rounded-full" :class="filter.dot" aria-hidden="true" />
          <span>{{ filter.label }}</span>
          <span class="tabular-nums">{{ loading ? '–' : taskGroups[filter.id].length }}</span>
        </UButton>
        <UButton
          v-if="dueFilter"
          label="Ver todas"
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          size="xs"
          :aria-controls="resultsId"
          @click="dueFilter = null"
        />
      </div>
    </div>

    <div :id="resultsId" class="grid items-start gap-3 border-t border-default p-3 sm:p-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)]">
      <section aria-label="Carrusel de tareas por prioridad" class="flex min-w-0 flex-col rounded-lg border border-primary/25 bg-gradient-to-br from-primary/10 via-elevated/30 to-elevated/10 p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-primary">
            <UIcon name="i-lucide-sparkles" class="size-3.5" />Tareas por prioridad
          </h3>
          <div v-if="leadTask && !loading" class="flex shrink-0 items-center gap-1">
            <p aria-live="polite" aria-atomic="true" class="mr-1 text-xs tabular-nums text-muted">
              {{ featuredIndex + 1 }} de {{ filteredTasks.length }}
              <span class="sr-only">. {{ leadTask.title }}</span>
            </p>
            <template v-if="filteredTasks.length > 1">
              <UButton icon="i-lucide-chevron-left" color="neutral" variant="outline" size="sm" square aria-label="Tarea anterior" title="Tarea anterior" @click="moveFeaturedTask(-1)" />
              <UButton icon="i-lucide-chevron-right" color="neutral" variant="outline" size="sm" square aria-label="Tarea siguiente" title="Tarea siguiente" @click="moveFeaturedTask(1)" />
            </template>
          </div>
        </div>

        <div v-if="loading" class="mt-4 space-y-2"><USkeleton class="h-5 w-4/5"/><USkeleton class="h-4 w-2/3"/><USkeleton class="h-8 w-32"/></div>
        <Transition v-else enter-active-class="motion-safe:transition-opacity motion-safe:duration-150" enter-from-class="motion-safe:opacity-0">
          <div v-if="leadTask" :key="leadTask.id" class="mt-3 flex min-h-0 flex-col">
            <div class="flex flex-wrap items-center gap-1.5">
              <UBadge color="neutral" variant="outline" size="md" class="font-mono">{{ keyFor(leadTask) }}</UBadge>
              <UBadge :color="priorityColor(leadTask.priority)" variant="subtle" size="md">{{ priorityLabel(leadTask.priority) }}</UBadge>
              <UBadge :color="dueColor(leadTask)" variant="subtle" size="md">{{ dueLabel(leadTask) }}</UBadge>
              <UBadge v-if="leadTask.category?.name" color="neutral" variant="subtle" size="md">{{ leadTask.category.name }}</UBadge>
            </div>
            <h4 class="mt-2 line-clamp-2 text-base font-semibold leading-snug sm:text-lg">{{ leadTask.title }}</h4>
            <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              <span>{{ leadTask.board?.name ?? 'Tablero' }}</span>
              <span v-if="leadTask.column?.name">· {{ leadTask.column.name }}</span>
              <span v-if="leadTask.party?.name">· {{ leadTask.party.name }}</span>
            </p>
            <p v-if="leadDescription" class="mt-2 line-clamp-3 text-sm text-default wrap-anywhere">{{ leadDescription }}</p>
            <div class="mt-auto flex flex-wrap items-center gap-2 pt-4">
              <UButton label="Abrir tarea" icon="i-lucide-arrow-up-right" size="xs" @click="emit('openTask', leadTask)" />
              <UButton v-if="canComplete" label="Completar" icon="i-lucide-check" size="xs" color="neutral" variant="outline" :loading="completionTaskId === leadTask.id" :disabled="!!completionTaskId" @click="emit('completeTask', leadTask)" />
            </div>
            <TaskAgendaQuickView
              :task="leadTask"
              @preview-attachment="emit('previewAttachment', $event)"
              @download-attachment="emit('downloadAttachment', $event)"
            />
          </div>
          <p v-else class="mt-4 text-sm font-medium">{{ dueFilter ? 'No hay tareas para este filtro.' : 'No hay tareas pendientes para este día.' }}</p>
        </Transition>
      </section>

      <div class="min-w-0">
        <div class="mb-2 flex items-center justify-between gap-2 px-1">
          <h3 class="text-xs font-semibold">Tareas asignadas a vos</h3>
          <span v-if="!loading" class="text-[10px] text-muted">{{ followingTasks.length }} más</span>
        </div>
        <div v-if="loading" class="space-y-2"><USkeleton v-for="index in 6" :key="index" class="h-[4.25rem]"/></div>
        <div v-else-if="followingTasks.length" class="max-h-[min(55vh,34rem)] space-y-2 overflow-y-auto overscroll-contain pr-1">
          <article v-for="task in followingTasks" :key="task.id" class="flex min-w-0 items-center gap-2.5 rounded-lg border border-default bg-default/30 p-2.5">
            <span class="flex size-7 shrink-0 items-center justify-center rounded-md bg-elevated text-primary"><UIcon name="i-lucide-list-checks" class="size-4" /></span>
            <button type="button" class="min-w-0 flex-1 text-left" :title="task.title" @click="emit('openTask', task)">
              <span class="block truncate text-xs font-semibold">{{ task.title }}</span>
              <span class="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-[10px] text-muted">
                <span class="shrink-0 font-mono">{{ keyFor(task) }}</span>
                <span class="min-w-0 truncate">{{ task.board?.name ?? 'Tablero' }}</span>
                <span aria-hidden="true">·</span>
                <span :class="dueColor(task) === 'error' ? 'text-error' : undefined">{{ dueLabel(task) }}</span>
              </span>
            </button>
            <UBadge :color="priorityColor(task.priority)" variant="subtle" size="xs" class="hidden sm:inline-flex">{{ priorityLabel(task.priority) }}</UBadge>
            <UButton v-if="canComplete" icon="i-lucide-check" color="neutral" variant="ghost" size="xs" :aria-label="`Completar ${task.title}`" :title="'Completar tarea'" :loading="completionTaskId === task.id" :disabled="!!completionTaskId" @click="emit('completeTask', task)" />
          </article>
        </div>
        <div v-else class="flex min-h-24 items-center justify-center rounded-lg border border-dashed border-default px-4 text-center text-xs text-muted">No hay más tareas para mostrar.</div>
        <p v-if="limited" class="mt-2 px-1 text-[10px] text-muted">Se muestran hasta 200 tareas priorizadas. Usá el buscador de tableros para localizar otra.</p>
      </div>
    </div>
  </section>
</template>
