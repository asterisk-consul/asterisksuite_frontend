<script setup lang="ts">
import { useTasksService, type TaskHistoryEntry, type TaskHistoryPage } from '~/modulos/erp/tasks/tasks.service'
import { formatTaskDuration } from '~/modulos/erp/tasks/task-time.utils'

const props = defineProps<{ taskId: string }>()
const service = useTasksService()
const entries = ref<TaskHistoryEntry[]>([])
const creation = ref<TaskHistoryPage['creation'] | null>(null)
const nextCursor = ref<string | null>(null)
const loading = ref(false)
const error = ref(false)
let activeRequest: AbortController | null = null

const relativeTime = new Intl.RelativeTimeFormat('es-AR', { numeric: 'auto' })
const exactTime = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Argentina/Buenos_Aires',
})
const timeUnits: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 86400], ['month', 30 * 86400], ['day', 86400], ['hour', 3600], ['minute', 60],
]

function eventAge(value: string) {
  const seconds = Math.floor((Date.now() - new Date(value).getTime()) / 1000)
  if (seconds < 60 || !Number.isFinite(seconds)) return 'Recién'
  const [unit, interval] = timeUnits.find(([, size]) => seconds >= size) ?? ['minute', 60]
  return relativeTime.format(-Math.floor(seconds / interval), unit)
}

async function load(cursor?: string) {
  activeRequest?.abort()
  const request = new AbortController()
  activeRequest = request
  if (!cursor) {
    entries.value = []
    creation.value = null
    nextCursor.value = null
  }
  loading.value = true
  error.value = false
  try {
    const page = await service.getTaskHistory(props.taskId, cursor, request.signal)
    if (request.signal.aborted) return
    entries.value = cursor ? [...entries.value, ...page.items] : page.items
    creation.value = page.creation
    nextCursor.value = page.next_cursor
  } catch {
    if (!request.signal.aborted) error.value = true
  } finally {
    if (activeRequest === request) {
      activeRequest = null
      loading.value = false
    }
  }
}

watch(() => props.taskId, () => { void load() }, { immediate: true })
onBeforeUnmount(() => activeRequest?.abort())
</script>

<template>
  <div class="flex min-w-0 flex-col gap-3 pt-3" :aria-busy="loading">
    <ol v-if="entries.length" class="divide-y divide-default">
      <li v-for="entry in entries" :key="entry.id" class="flex items-start gap-2.5 px-1 py-3">
        <UAvatar :src="entry.author?.avatar ?? undefined" :alt="entry.author?.name" :icon="entry.author ? undefined : 'i-lucide-user-round'" loading="lazy" size="sm" class="mt-0.5 shrink-0" aria-hidden="true" />
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p class="min-w-0 break-words text-sm">
              <span class="font-semibold">{{ entry.author?.name ?? 'Autor no disponible' }}</span>
              {{ entry.message }}<template v-if="entry.minutes != null"> · {{ formatTaskDuration(entry.minutes) }}</template>
            </p>
            <time :datetime="entry.occurred_at" :title="exactTime.format(new Date(entry.occurred_at))" class="shrink-0 text-xs text-muted">
              {{ eventAge(entry.occurred_at) }}
            </time>
          </div>
          <p v-if="entry.details" class="mt-1 whitespace-pre-wrap break-words text-xs text-muted">{{ entry.details }}</p>
          <ul v-if="entry.changes.length" class="mt-1.5 flex flex-col gap-1 text-xs text-muted">
            <li v-for="change in entry.changes" :key="change.label" class="flex flex-wrap items-baseline gap-x-1.5 break-words">
              <span class="font-medium text-default">{{ change.label }}</span>
              <template v-if="change.before !== null && change.after !== null">
                <span>{{ change.before }}</span>
                <span aria-hidden="true">→</span>
                <span class="sr-only">a</span>
                <span>{{ change.after }}</span>
              </template>
              <span v-else>actualizada</span>
            </li>
          </ul>
        </div>
      </li>
    </ol>
    <p v-else-if="!error && !loading && creation" class="rounded-lg border border-dashed border-default p-4 text-sm text-muted">
      Todavía no hay otros cambios registrados.
    </p>

    <div v-if="loading && !entries.length" role="status" class="flex items-center gap-2 py-2 text-sm text-muted">
      <UIcon name="i-lucide-loader-circle" class="size-4 animate-spin" /> Cargando historial…
    </div>
    <p v-if="error" role="status" class="text-sm text-error">No se pudo cargar el historial.</p>
    <UButton
      v-if="error || nextCursor"
      :label="error ? 'Reintentar' : 'Ver cambios anteriores'"
      color="neutral"
      variant="outline"
      size="sm"
      class="self-start"
      :loading="loading"
      @click="load(nextCursor ?? undefined)"
    />

    <footer v-if="creation" class="flex items-start justify-between gap-2 border-t border-default pt-3">
      <div class="flex min-w-0 items-start gap-2.5">
        <UIcon name="i-lucide-file-plus-2" class="mt-0.5 size-4 shrink-0 text-muted" />
        <div class="min-w-0">
          <p class="break-words text-sm font-medium">{{ creation.author ? `Creada por ${creation.author.name}` : 'Tarea creada · autor no disponible' }}</p>
          <time :datetime="creation.occurred_at" class="text-xs text-muted">{{ exactTime.format(new Date(creation.occurred_at)) }}</time>
        </div>
      </div>
      <UButton
        icon="i-lucide-refresh-cw"
        aria-label="Actualizar historial"
        title="Actualizar historial"
        color="neutral"
        variant="ghost"
        size="xs"
        :disabled="loading"
        @click="load()"
      />
    </footer>
  </div>
</template>
