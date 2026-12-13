<script setup lang="ts">
import { useTaskTimerStore } from '~/modulos/erp/tasks/task-timer.store'
import { startSelectedTaskTimers } from '~/modulos/erp/tasks/task-timer-board'
import { useTasksService, type TaskBoard, type TaskBoardColumnOption, type TaskColumn, type TaskRecord } from '~/modulos/erp/tasks/tasks.service'

const props = defineProps<{ open: boolean; canStart: boolean; canCreate: boolean }>()
const emit = defineEmits<{
  'update:open': [open: boolean]
  created: [task: { id: string; title: string; boardName: string; timerStarted: boolean; timerError?: string }]
}>()

const service = useTasksService()
const timer = useTaskTimerStore()
const toast = useToast()
const mode = ref<'select' | 'create'>('select')
const boards = ref<TaskBoard[]>([])
const columns = ref<TaskBoardColumnOption[]>([])
const boardTasks = ref<Array<TaskBoard & { columns: TaskColumn[] }> | null>(null)
const selectedBoardId = ref('')
const selectedColumnId = ref('')
const selectedTaskIds = ref<string[]>([])
const title = ref('')
const description = ref('')
const loadingBoards = ref(false)
const loadingColumns = ref(false)
const loadingTasks = ref(false)
const saving = ref(false)
const starting = ref(false)
const errorMessage = ref('')
const taskErrors = ref<Record<string, string>>({})
let requestId = 0

const timerBoards = computed(() => boards.value.filter(board => board.allow_task_timer))
const boardOptions = computed(() => timerBoards.value.map(board => ({
  label: board.party?.name ? `${board.name} · ${board.party.name}` : board.name,
  value: board.id,
})))
const openColumns = computed(() => columns.value.filter(column => !column.is_closed))
const columnOptions = computed(() => openColumns.value.map(column => ({ label: column.name, value: column.id })))
const selectedBoard = computed(() => timerBoards.value.find(board => board.id === selectedBoardId.value))
const taskOptions = computed(() => (boardTasks.value?.columns ?? []).flatMap(column => column.tasks
  .filter(task => !task.completed_at && !column.is_closed && !timer.byTask.has(task.id))
  .map(task => ({ id: task.id, label: `${taskKey(task, boardTasks.value?.task_key_prefix ?? '')} · ${task.title} · ${column.name}` }))))
const tasksLimited = computed(() => (boardTasks.value?.columns ?? []).some(column => column.limited))
const canSubmitTask = computed(() => props.canCreate && props.canStart && timer.ready && title.value.trim().length >= 2 && !!selectedBoardId.value && !!selectedColumnId.value && !saving.value && !loadingColumns.value)
const canStartSelection = computed(() => props.canStart && timer.ready && selectedTaskIds.value.length > 0 && !starting.value && !loadingTasks.value)

watch(() => props.open, (open) => {
  if (open) {
    mode.value = props.canCreate ? 'create' : 'select'
    void loadBoards()
  } else {
    requestId++
  }
})

function taskKey(task: TaskRecord, prefix: string) {
  return task.task_number ? `${prefix}${task.task_number}` : task.id.slice(0, 8)
}

async function loadBoards() {
  const request = ++requestId
  title.value = ''
  description.value = ''
  selectedTaskIds.value = []
  taskErrors.value = {}
  errorMessage.value = ''
  loadingBoards.value = true
  boards.value = []
  columns.value = []
  boardTasks.value = null
  selectedBoardId.value = ''
  selectedColumnId.value = ''

  try {
    const result: TaskBoard[] = []
    let skip = 0
    while (true) {
      const page = await service.getBoards(skip, 100)
      if (request !== requestId) return
      result.push(...page)
      if (page.length < 100) break
      skip += page.length
    }
    boards.value = result
    const preferred = result.find(board => board.is_default && board.allow_task_timer) ?? result.find(board => board.allow_task_timer)
    if (!preferred) return
    selectedBoardId.value = preferred.id
    await loadBoardOptions(preferred.id, request)
  } catch (error: any) {
    if (request === requestId) errorMessage.value = error?.data?.message ?? error.message ?? 'No se pudieron cargar los tableros.'
  } finally {
    if (request === requestId) loadingBoards.value = false
  }
}

async function selectBoard(boardId: string) {
  selectedBoardId.value = boardId
  selectedTaskIds.value = []
  taskErrors.value = {}
  const request = ++requestId
  await loadBoardOptions(boardId, request)
}

async function loadBoardOptions(boardId: string, request: number) {
  selectedColumnId.value = ''
  columns.value = []
  boardTasks.value = null
  errorMessage.value = ''
  loadingColumns.value = mode.value === 'create'
  loadingTasks.value = mode.value === 'select'

  try {
    if (mode.value === 'create') {
      const result = await service.getBoardColumns(boardId)
      if (request !== requestId) return
      columns.value = result
      selectedColumnId.value = result.find(column => !column.is_closed)?.id ?? ''
      if (!selectedColumnId.value) errorMessage.value = 'Este tablero no tiene listas abiertas para crear una tarea.'
    } else {
      const result = await service.getBoard(boardId)
      if (request !== requestId) return
      boardTasks.value = result
    }
  } catch (error: any) {
    if (request === requestId) errorMessage.value = error?.data?.message ?? error.message ?? (mode.value === 'create' ? 'No se pudieron cargar las listas del tablero.' : 'No se pudieron cargar las tareas del tablero.')
  } finally {
    if (request === requestId) {
      loadingColumns.value = false
      loadingTasks.value = false
    }
  }
}

async function setMode(nextMode: 'select' | 'create') {
  if (nextMode === 'create' && !props.canCreate) return
  if (nextMode === 'select' && !props.canStart) return
  mode.value = nextMode
  selectedTaskIds.value = []
  taskErrors.value = {}
  const boardId = selectedBoardId.value
  if (!boardId) return
  const request = ++requestId
  await loadBoardOptions(boardId, request)
}

async function startSelectedTasks() {
  if (!canStartSelection.value) return
  const selected = [...new Set(selectedTaskIds.value)].filter(id => !timer.byTask.has(id) && taskOptions.value.some(task => task.id === id))
  if (!selected.length) return

  starting.value = true
  taskErrors.value = {}
  try {
    const results = await startSelectedTaskTimers(selected, id => timer.start(id))
    const failures: Record<string, string> = {}
    let succeeded = 0
    for (const result of results) {
      if (result.status === 'failed') failures[result.taskId] = result.error
      else succeeded++
    }
    taskErrors.value = failures
    selectedTaskIds.value = selected.filter(id => failures[id])
    if (succeeded) toast.add({ title: succeeded === 1 ? 'Temporizador iniciado' : 'Temporizadores iniciados', description: `${succeeded} tarea${succeeded === 1 ? '' : 's'} comenzó${succeeded === 1 ? '' : 'aron'} a registrar tiempo.`, color: 'success' })
    if (!Object.keys(failures).length) emit('update:open', false)
  } finally {
    starting.value = false
  }
}

async function submitTask() {
  const taskTitle = title.value.trim()
  const board = selectedBoard.value
  if (!canSubmitTask.value || !board) return

  saving.value = true
  errorMessage.value = ''
  try {
    const task = await service.createTask(board.id, {
      title: taskTitle,
      description: description.value.trim() || null,
      column_id: selectedColumnId.value,
      party_id: board.party_id ?? null,
      priority: 'NORMAL',
    })

    let timerStarted = false
    let timerError: string | undefined
    try {
      if (!await timer.start(task.id)) throw new Error('No se pudo iniciar el temporizador.')
      timerStarted = true
    } catch (error: any) {
      timerError = error?.data?.message ?? error.message ?? 'No se pudo iniciar el temporizador.'
    }

    emit('created', { id: task.id, title: taskTitle, boardName: board.name, timerStarted, timerError })
    emit('update:open', false)
  } catch (error: any) {
    errorMessage.value = error?.data?.message ?? error.message ?? 'No se pudo crear la tarea.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal :open="props.open" title="Agregar tarea al temporizador" description="Creá una tarea nueva o iniciá el seguimiento de una o varias tareas existentes." :dismissible="!saving && !starting" :ui="{ content: 'sm:max-w-2xl' }" @update:open="open => emit('update:open', open)">
    <template #body>
      <div class="flex max-h-[min(70dvh,42rem)] flex-col gap-4 overflow-y-auto">
        <div class="grid grid-cols-2 gap-2 rounded-lg border border-default bg-elevated/40 p-1" role="tablist" aria-label="Tipo de tarea para agregar">
          <UButton label="Seleccionar existentes" icon="i-lucide-list-checks" color="neutral" :variant="mode === 'select' ? 'soft' : 'ghost'" :disabled="!canStart || loadingBoards || starting || saving" role="tab" :aria-selected="mode === 'select'" @click="setMode('select')" />
          <UButton label="Crear nueva" icon="i-lucide-plus" color="neutral" :variant="mode === 'create' ? 'soft' : 'ghost'" :disabled="!canCreate || loadingBoards || starting || saving" role="tab" :aria-selected="mode === 'create'" @click="setMode('create')" />
        </div>

        <UFormField label="Tablero" description="Solo se muestran tableros con temporizadores habilitados." required>
          <USelectMenu :model-value="selectedBoardId" :items="boardOptions" value-key="value" searchable :loading="loadingBoards" :disabled="loadingBoards || starting || saving || !boardOptions.length" class="w-full" placeholder="Elegir tablero" @update:model-value="selectBoard" />
        </UFormField>

        <template v-if="mode === 'select'">
          <UFormField label="Tareas abiertas" description="Seleccioná una o varias tareas para iniciar sus temporizadores.">
            <USelectMenu v-model="selectedTaskIds" :items="taskOptions" value-key="id" label-key="label" multiple searchable :loading="loadingTasks" :disabled="!canStart || loadingTasks || starting || !selectedBoardId" class="w-full" placeholder="Buscar y seleccionar tareas…" />
          </UFormField>
          <p v-if="!loadingTasks && selectedBoardId && !taskOptions.length" class="rounded-lg border border-dashed border-default p-4 text-center text-sm text-muted">No hay tareas abiertas disponibles para temporizar en este tablero. Las tareas con un temporizador activo ya están en el panel.</p>
          <p v-if="tasksLimited" class="text-xs text-warning">Se muestran las tareas cargadas del tablero; algunas listas superan el límite de 100 tareas.</p>
          <ul v-if="Object.keys(taskErrors).length" class="flex flex-col gap-1 rounded-md border border-error/30 bg-error/5 p-3 text-sm" aria-label="Tareas que no pudieron iniciar">
            <li v-for="(message, id) in taskErrors" :key="id"><span class="font-medium">{{ taskOptions.find(task => task.id === id)?.label ?? id }}:</span> {{ message }}</li>
          </ul>
        </template>

        <form v-else class="flex flex-col gap-4" @submit.prevent="submitTask">
          <UFormField label="Título" required>
            <UInput v-model="title" autofocus maxlength="240" class="w-full" placeholder="¿Qué hay que hacer?" />
          </UFormField>

          <UFormField label="Lista" required>
            <USelectMenu v-model="selectedColumnId" :items="columnOptions" value-key="value" :loading="loadingColumns" :disabled="loadingColumns || !columnOptions.length || saving" class="w-full" placeholder="Elegir lista" />
          </UFormField>

          <UFormField label="Descripción" description="Opcional">
            <UTextarea v-model="description" :rows="3" maxlength="5000" class="w-full" placeholder="Agregá un contexto breve…" />
          </UFormField>
        </form>

        <UAlert v-if="errorMessage" color="error" variant="subtle" icon="i-lucide-circle-alert" :description="errorMessage" />
        <p v-else-if="!loadingBoards && !timerBoards.length" class="text-sm text-muted">No hay tableros con temporizadores habilitados. Activá esta opción desde la regla de tiempo del tablero.</p>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton label="Cancelar" color="neutral" variant="outline" :disabled="saving || starting" @click="emit('update:open', false)" />
        <UButton v-if="mode === 'select'" label="Iniciar temporizadores" icon="i-lucide-play" :loading="starting" :disabled="!canStartSelection" @click="startSelectedTasks" />
        <UButton v-else label="Crear e iniciar" icon="i-lucide-plus" :loading="saving" :disabled="!canSubmitTask" @click="submitTask" />
      </div>
    </template>
  </UModal>
</template>
