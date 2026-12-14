<script setup lang="ts">
import { useTasksService, type TaskComment, type TaskRecord } from '~/modulos/erp/tasks/tasks.service'
import { taskRelationLabel } from '~/modulos/erp/tasks/task-display.utils'
import { usePhotosService } from '~/modulos/logistica/media/photos/photos.service'
import TaskLinkedText from './TaskLinkedText.vue'
import type { MediaAttachment } from '~/modulos/logistica/media/photos/photos.types'

const props = defineProps<{ task: TaskRecord }>()
const emit = defineEmits<{
  previewAttachment: [file: MediaAttachment]
  downloadAttachment: [file: MediaAttachment]
}>()

type Section = 'comments' | 'attachments' | 'subtasks' | 'relations'

const tasksService = useTasksService()
const photosService = usePhotosService()
const activeSection = ref<Section | null>(null)
const comments = shallowRef<TaskComment[]>()
const attachments = shallowRef<MediaAttachment[]>()
const taskDetails = shallowRef<TaskRecord>()
const loading = ref(false)
const failed = ref(false)
const panelId = useId()
let controller: AbortController | undefined

const sections = computed(() => ([
  { id: 'comments', label: 'Comentarios', icon: 'i-lucide-message-square', count: props.task.comments_count },
  { id: 'attachments', label: 'Adjuntos', icon: 'i-lucide-paperclip', count: props.task.attachments_count },
  { id: 'subtasks', label: 'Subtareas', icon: 'i-lucide-list-tree', count: props.task.subtasks_count },
  { id: 'relations', label: 'Vinculadas', icon: 'i-lucide-link-2', count: props.task.relations_count },
] as const).filter(section => (section.count ?? 0) > 0))

const relatedTasks = computed(() => {
  if (activeSection.value === 'subtasks') {
    return (taskDetails.value?.subtasks ?? []).map(task => ({ id: task.id, task, relation: 'Subtarea' }))
  }
  return (taskDetails.value?.relations ?? []).map(relation => ({
    id: `${relation.task.id}:${relation.direction}`,
    task: relation.task,
    relation: taskRelationLabel(relation),
  }))
})

const commentDateFormatter = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'medium', timeStyle: 'short',
})

async function loadSection(section: Section) {
  controller?.abort()
  loading.value = false
  failed.value = false

  if (section === 'comments' && comments.value) return
  if (section === 'attachments' && attachments.value) return
  if ((section === 'subtasks' || section === 'relations') && taskDetails.value) return

  controller = new AbortController()
  const { signal } = controller
  loading.value = true
  try {
    if (section === 'comments') {
      const result = await tasksService.getComments(props.task.id, signal)
      if (!signal.aborted) comments.value = result
    } else if (section === 'attachments') {
      const result = await photosService.findTaskAttachments(props.task.id, signal)
      if (!signal.aborted) attachments.value = result
    } else {
      const result = await tasksService.getTask(props.task.id, signal)
      if (!signal.aborted) taskDetails.value = result
    }
  } catch {
    if (!signal.aborted) failed.value = true
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

function toggleSection(section: Section) {
  if (activeSection.value === section) {
    controller?.abort()
    activeSection.value = null
    return
  }
  activeSection.value = section
  void loadSection(section)
}

function retrySection() {
  if (activeSection.value) void loadSection(activeSection.value)
}

onScopeDispose(() => controller?.abort())
</script>

<template>
  <div v-if="sections.length" class="mt-4 flex min-w-0 flex-col gap-2.5 border-t border-default/70 pt-3">
    <div class="flex flex-wrap gap-1.5" role="group" aria-label="Información de la tarea">
      <UButton
        v-for="section in sections"
        :key="section.id"
        :icon="section.icon"
        :color="activeSection === section.id ? 'primary' : 'neutral'"
        :variant="activeSection === section.id ? 'subtle' : 'outline'"
        :aria-expanded="activeSection === section.id"
        :aria-controls="activeSection === section.id ? panelId : undefined"
        size="sm"
        @click="toggleSection(section.id)"
      >
        {{ section.label }}
        <span class="text-xs tabular-nums text-muted">{{ section.count }}</span>
      </UButton>
    </div>

    <div
      v-if="activeSection"
      :id="panelId"
      :aria-busy="loading"
      :aria-label="sections.find(section => section.id === activeSection)?.label"
      role="region"
      class="max-h-72 min-w-0 overflow-y-auto overscroll-contain rounded-lg border border-default bg-default/45 p-2.5"
    >
      <p v-if="loading" role="status" class="flex items-center gap-2 p-2 text-sm text-muted">
        <UIcon name="i-lucide-loader-circle" class="size-4 animate-spin" />Cargando…
      </p>
      <div v-else-if="failed" class="flex flex-wrap items-center justify-between gap-2 p-2">
        <p role="alert" class="text-sm text-error">No se pudo cargar esta sección.</p>
        <UButton label="Reintentar" icon="i-lucide-refresh-cw" color="neutral" variant="outline" size="xs" @click="retrySection" />
      </div>

      <template v-else-if="activeSection === 'comments'">
        <p v-if="!comments?.length" class="p-2 text-sm text-muted">Todavía no hay comentarios.</p>
        <ul v-else class="flex flex-col gap-2">
          <li v-for="comment in comments" :key="comment.id" class="flex min-w-0 items-start gap-2.5 rounded-md bg-elevated/35 p-2.5">
            <UAvatar :src="comment.author?.avatar ?? undefined" :alt="comment.author?.name ?? 'Usuario'" size="sm" loading="lazy" class="shrink-0" aria-hidden="true" />
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-baseline gap-x-2">
                <span class="text-sm font-medium">{{ comment.author?.name ?? 'Usuario' }}</span>
                <time :datetime="comment.created_at" class="text-xs text-muted">{{ commentDateFormatter.format(new Date(comment.created_at)) }}</time>
                <span v-if="comment.edited_at" class="text-xs text-muted">Editado</span>
              </div>
              <TaskLinkedText :text="comment.content" class="mt-1" />
            </div>
          </li>
        </ul>
      </template>

      <template v-else-if="activeSection === 'attachments'">
        <p v-if="!attachments?.length" class="p-2 text-sm text-muted">Todavía no hay archivos adjuntos.</p>
        <ul v-else class="grid gap-2 sm:grid-cols-2">
          <li v-for="file in attachments" :key="file.id" class="flex min-w-0 items-center gap-2 rounded-md border border-default p-2">
            <button type="button" class="group flex min-w-0 flex-1 items-center gap-2 rounded text-left hover:text-primary" @click="emit('previewAttachment', file)">
              <span class="grid size-10 shrink-0 place-items-center overflow-hidden rounded bg-elevated">
                <img v-if="file.thumb_url" :src="file.thumb_url" alt="" loading="lazy" class="size-full object-cover" />
                <UIcon v-else name="i-lucide-file" class="size-5 text-muted" aria-hidden="true" />
              </span>
              <span class="min-w-0 truncate text-sm" :title="file.file_name">{{ file.file_name }}</span>
            </button>
            <UButton icon="i-lucide-download" color="neutral" variant="ghost" size="xs" :aria-label="`Descargar ${file.file_name}`" @click="emit('downloadAttachment', file)" />
          </li>
        </ul>
      </template>

      <template v-else>
        <p v-if="!relatedTasks.length" class="p-2 text-sm text-muted">{{ activeSection === 'subtasks' ? 'Todavía no hay subtareas.' : 'Todavía no hay tareas vinculadas.' }}</p>
        <ul v-else class="flex flex-col gap-1.5">
          <li v-for="{ id, task: item, relation } in relatedTasks" :key="id" class="min-w-0">
            <NuxtLink
              :to="{ path: '/erp/tasks', query: { board_id: item.board_id, task_id: item.id } }"
              class="flex min-w-0 items-start gap-2.5 rounded-md border border-default p-2.5 hover:bg-elevated/60"
            >
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span class="font-mono text-xs text-primary">{{ item.board.task_key_prefix }}{{ item.task_number }}</span>
                  <span class="text-sm font-medium wrap-anywhere">{{ item.title }}</span>
                </div>
                <div class="mt-1 flex flex-wrap items-center gap-1.5">
                  <UBadge v-if="activeSection === 'relations'" color="info" variant="subtle" size="sm">{{ relation }}</UBadge>
                  <UBadge :color="item.completed_at ? 'success' : 'neutral'" variant="subtle" size="sm">{{ item.column.name }}</UBadge>
                </div>
              </div>
              <UIcon name="i-lucide-arrow-up-right" class="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
            </NuxtLink>
          </li>
        </ul>
      </template>
    </div>
  </div>
</template>
