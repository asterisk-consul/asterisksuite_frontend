<script setup lang="ts">
import { useTasksService, type TaskBoard, type TaskBoardColumnOption, type TaskErpLinkedTask, type TaskErpRecordType, type TaskRecord } from '~/modulos/erp/tasks/tasks.service'
import { useRoles } from '~/modulos/access-control/composables/useRoles'
import { useAuthStore } from '~/modulos/auth/auth.store'
import { usePlatformModulesStore } from '~/modulos/platform-modules/platform-modules.store'

const props = defineProps<{
  type: TaskErpRecordType
  recordId: string
  recordTitle: string
  partyId?: string | null
  partyName?: string | null
  recordDate?: string | null
}>()

const service = useTasksService()
const toast = useToast()
const auth = useAuthStore()
const platformModules = usePlatformModulesStore()
const { hasPermission } = useRoles()
const isTaskOwner = computed(() => auth.selectedCompany?.role === 'OWNER')
const canCreateTask = computed(() => isTaskOwner.value || hasPermission('tasks.create'))
const canStartFollowUp = computed(() => platformModules.hasModule('CRM') && (
  isTaskOwner.value || hasPermission('tasks.read') && hasPermission('tasks.update')
))
const followUpUnavailableReason = computed(() => {
  if (!platformModules.hasModule('CRM')) return 'El módulo CRM y Tareas no está habilitado para esta empresa.'
  if (!isTaskOwner.value && (!hasPermission('tasks.read') || !hasPermission('tasks.update'))) return 'Necesitás permiso de lectura y actualización de tareas para vincular este registro.'
  return null
})

const open = ref(false)
const mode = ref<'EXISTING' | 'CREATE'>('CREATE')
const loading = ref(false)
const saving = ref(false)
const search = ref('')
const boards = ref<TaskBoard[]>([])
const tasks = ref<TaskRecord[]>([])
const linkedTasks = ref<TaskErpLinkedTask[]>([])
const columns = ref<TaskBoardColumnOption[]>([])
const boardId = ref('')
const columnId = ref('')
const title = ref('')
const description = ref('')
const selectedTaskId = ref('')
const confirmAdditionalFollowUp = ref(false)

const boardOptions = computed(() => {
  const matching = props.partyId ? boards.value.filter(board => !board.party_id || board.party_id === props.partyId) : boards.value
  return matching.map(board => ({ label: `${board.name}${board.party?.name ? ` · ${board.party.name}` : ''}`, value: board.id }))
})
const columnOptions = computed(() => columns.value.filter(column => !column.is_closed).map(column => ({ label: column.name, value: column.id })))
const linkedTaskIds = computed(() => new Set(linkedTasks.value.map(task => task.id)))
const taskOptions = computed(() => {
  const query = search.value.trim().toLocaleLowerCase('es-AR')
  return tasks.value.filter(task => !task.completed_at && !linkedTaskIds.value.has(task.id) && (!query || task.title.toLocaleLowerCase('es-AR').includes(query) || task.board?.name.toLocaleLowerCase('es-AR').includes(query)))
})

function formatLinkedAt(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeZone: 'America/Argentina/Buenos_Aires' }).format(date)
}

async function loadOptions() {
  loading.value = true
  try {
    const [boardResults, taskResults, linkedTaskResults] = await Promise.all([
      service.getBoards(0, 100),
      props.partyId ? service.getByParty(props.partyId, 100) : Promise.resolve([]),
      service.getTasksForErpRecord(props.type, props.recordId),
    ])
    boards.value = boardResults
    tasks.value = taskResults.filter(task => !task.completed_at)
    linkedTasks.value = linkedTaskResults
    confirmAdditionalFollowUp.value = false
    const matchingBoard = props.partyId ? boardResults.find(board => board.party_id === props.partyId) : undefined
    const firstBoard = matchingBoard ?? boardResults.find(board => !board.party_id) ?? boardResults[0]
    boardId.value = firstBoard?.id ?? ''
    title.value = `Seguimiento · ${props.recordTitle}`
    description.value = `Seguimiento iniciado desde el ERP: ${props.recordTitle}${props.partyName ? `\nCliente: ${props.partyName}` : ''}${props.recordDate ? `\nFecha del registro: ${props.recordDate.slice(0, 10)}` : ''}`
    if (!canCreateTask.value || ((props.partyId && taskResults.length) || (linkedTaskResults.length && taskResults.length))) mode.value = 'EXISTING'
    else mode.value = 'CREATE'
  } catch (error: any) {
    toast.add({ title: 'No se pudieron cargar las opciones de tareas', description: error?.data?.message ?? error?.message, color: 'error' })
    open.value = false
  } finally {
    loading.value = false
  }
}

async function loadColumns(id: string) {
  if (!id) { columns.value = []; columnId.value = ''; return }
  try {
    columns.value = await service.getBoardColumns(id)
    columnId.value = columns.value.find(column => !column.is_closed)?.id ?? ''
  } catch (error: any) {
    columns.value = []
    columnId.value = ''
    toast.add({ title: 'No se pudieron cargar las listas del tablero', description: error?.data?.message ?? error?.message, color: 'error' })
  }
}

function openModal() {
  if (!canStartFollowUp.value) {
    toast.add({ title: 'No se puede iniciar el seguimiento', description: followUpUnavailableReason.value ?? 'Revisá los permisos de Tareas.', color: 'warning' })
    return
  }
  search.value = ''
  selectedTaskId.value = ''
  confirmAdditionalFollowUp.value = false
  open.value = true
  void loadOptions()
}

function closeModal() {
  open.value = false
}

async function createFollowUp() {
  if (!canCreateTask.value || !boardId.value || !columnId.value || title.value.trim().length < 2 || (linkedTasks.value.length > 0 && !confirmAdditionalFollowUp.value) || saving.value) return
  saving.value = true
  try {
    const task = await service.createTask(boardId.value, {
      title: title.value.trim(),
      description: description.value.trim() || null,
      column_id: columnId.value,
      party_id: props.partyId ?? null,
    })
    try {
      await service.createTaskErpLink(task.id, props.type, props.recordId)
      toast.add({ title: 'Se creó la tarea y se vinculó el registro del ERP', color: 'success' })
    } catch (linkError: any) {
      toast.add({ title: 'La tarea se creó, pero no se pudo vincular el registro', description: linkError?.data?.message ?? linkError?.message, color: 'warning' })
    }
    open.value = false
  } catch (error: any) {
    toast.add({ title: 'No se pudo crear la tarea de seguimiento', description: error?.data?.message ?? error?.message, color: 'error' })
  } finally {
    saving.value = false
  }
}

async function linkExistingTask() {
  if (!selectedTaskId.value || (linkedTasks.value.length > 0 && !confirmAdditionalFollowUp.value) || saving.value) return
  saving.value = true
  try {
    await service.createTaskErpLink(selectedTaskId.value, props.type, props.recordId)
    toast.add({ title: 'El registro quedó vinculado a la tarea', color: 'success' })
    open.value = false
  } catch (error: any) {
    toast.add({ title: 'No se pudo vincular el registro', description: error?.data?.message ?? error?.message, color: 'error' })
  } finally {
    saving.value = false
  }
}

function selectTask(taskId: string) {
  selectedTaskId.value = taskId
  confirmAdditionalFollowUp.value = false
}

watch(boardId, id => { if (open.value && id) void loadColumns(id) })
</script>

<template>
  <UButton label="Vincular con Tareas" icon="i-lucide-list-plus" color="neutral" variant="outline" size="sm" :title="followUpUnavailableReason ?? 'Crear una tarea de seguimiento o vincular una existente'" @click="openModal" />
  <UModal v-model:open="open" title="Dar seguimiento desde Tareas" description="Vinculá este registro a una tarea existente o creá una nueva." :ui="{ overlay: 'z-[10050]', content: 'z-[10051] w-[calc(100vw-1rem)] sm:max-w-xl' }">
    <template #body>
      <div class="flex flex-col gap-4">
        <div class="rounded-lg border border-default bg-elevated/30 p-3">
          <p class="text-xs text-muted">Registro de origen</p>
          <p class="mt-1 font-medium">{{ recordTitle }}</p>
          <p v-if="partyName" class="mt-1 text-sm text-muted">{{ partyName }}</p>
        </div>
        <section v-if="linkedTasks.length" class="rounded-lg border border-warning/40 bg-warning/5 p-3">
          <div class="flex items-start gap-2">
            <UIcon name="i-lucide-triangle-alert" class="mt-0.5 size-4 shrink-0 text-warning" />
            <div class="min-w-0">
              <p class="text-sm font-semibold">Este registro ya tiene {{ linkedTasks.length }} {{ linkedTasks.length === 1 ? 'tarea vinculada' : 'tareas vinculadas' }}</p>
              <p class="mt-0.5 text-xs text-muted">Revisá los seguimientos existentes antes de agregar otro.</p>
            </div>
          </div>
          <div class="mt-2 max-h-36 space-y-1 overflow-y-auto">
            <NuxtLink v-for="task in linkedTasks" :key="task.id" :to="{ path: '/erp/tasks', query: { board_id: task.board_id, task_id: task.id } }" class="flex min-w-0 items-center gap-2 rounded-md bg-elevated/50 px-2.5 py-2 transition-colors hover:bg-elevated hover:text-primary">
              <span class="shrink-0 rounded border border-default px-1.5 py-0.5 font-mono text-[10px] text-primary">{{ task.task_key }}</span>
              <span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium">{{ task.title }}</span><span class="block truncate text-xs text-muted">{{ task.board_name }} · {{ task.completed ? 'Finalizada' : task.column_name }} · {{ formatLinkedAt(task.linked_at) }}</span></span>
              <UIcon name="i-lucide-arrow-up-right" class="size-4 shrink-0 text-muted" aria-hidden="true" />
            </NuxtLink>
          </div>
        </section>
        <UAlert v-if="!canCreateTask" color="neutral" variant="subtle" icon="i-lucide-info" title="Podés vincular una tarea existente" description="Tu permiso actual no permite crear tareas nuevas." />
        <div class="grid grid-cols-2 rounded-lg bg-elevated p-1">
          <button type="button" class="rounded-md px-3 py-2 text-sm font-medium transition-colors" :class="mode === 'CREATE' ? 'bg-default text-highlighted shadow-sm' : 'text-muted hover:text-highlighted'" :disabled="!canCreateTask || !boardOptions.length" @click="mode = 'CREATE'; confirmAdditionalFollowUp = false">Crear nueva</button>
          <button type="button" class="rounded-md px-3 py-2 text-sm font-medium transition-colors" :class="mode === 'EXISTING' ? 'bg-default text-highlighted shadow-sm' : 'text-muted hover:text-highlighted'" :disabled="!partyId || !tasks.length" @click="mode = 'EXISTING'; confirmAdditionalFollowUp = false">Vincular existente</button>
        </div>
        <div v-if="loading" class="flex items-center gap-2 py-5 text-sm text-muted"><UIcon name="i-lucide-loader-circle" class="size-4 animate-spin" />Cargando tableros y tareas…</div>
        <template v-else-if="mode === 'CREATE'">
          <UFormField label="Tablero" required><USelectMenu v-model="boardId" :items="boardOptions" value-key="value" :disabled="!canCreateTask" placeholder="Elegí un tablero" class="w-full" :ui="{ content: 'z-[10052]' }" /></UFormField>
          <UFormField label="Lista" required><USelectMenu v-model="columnId" :items="columnOptions" value-key="value" :disabled="!canCreateTask" placeholder="Elegí una lista abierta" class="w-full" :ui="{ content: 'z-[10052]' }" /></UFormField>
          <UFormField label="Título" required><UInput v-model="title" :disabled="!canCreateTask" maxlength="200" class="w-full" /></UFormField>
          <UFormField label="Descripción"><UTextarea v-model="description" :disabled="!canCreateTask" :rows="3" class="w-full" /></UFormField>
          <p v-if="!boardOptions.length" class="text-sm text-warning">No hay un tablero disponible que coincida con el cliente de este registro.</p>
        </template>
        <template v-else>
          <UFormField label="Buscar tarea"><UInput v-model="search" icon="i-lucide-search" placeholder="Nombre del tablero o de la tarea" class="w-full" /></UFormField>
          <div class="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-default p-1">
            <button v-for="task in taskOptions" :key="task.id" type="button" class="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left hover:bg-elevated" :class="selectedTaskId === task.id ? 'bg-primary/10 ring-1 ring-primary/50' : ''" @click="selectTask(task.id)">
              <UIcon :name="selectedTaskId === task.id ? 'i-lucide-check-circle-2' : 'i-lucide-circle'" class="size-4 shrink-0" :class="selectedTaskId === task.id ? 'text-primary' : 'text-muted'" />
              <span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium">{{ task.title }}</span><span class="block truncate text-xs text-muted">{{ task.board?.name ?? 'Tablero' }} · {{ task.column?.name ?? 'Sin estado' }}</span></span>
            </button>
            <p v-if="!taskOptions.length" class="p-3 text-sm text-muted">{{ linkedTaskIds.size ? 'Las tareas que ya tienen este registro vinculado se ocultan para evitar duplicados.' : 'No hay tareas disponibles para ese cliente.' }}</p>
          </div>
        </template>
        <label v-if="linkedTasks.length && (mode === 'CREATE' || selectedTaskId)" class="flex items-start gap-2 rounded-lg border border-warning/30 p-3 text-sm" :class="confirmAdditionalFollowUp ? 'bg-warning/10' : ''">
          <UCheckbox v-model="confirmAdditionalFollowUp" />
          <span>Confirmo que necesito agregar otro seguimiento a este registro, que ya está vinculado a {{ linkedTasks.length }} {{ linkedTasks.length === 1 ? 'tarea' : 'tareas' }}.</span>
        </label>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2"><UButton label="Cancelar" color="neutral" variant="outline" :disabled="saving" @click="closeModal" /><UButton v-if="mode === 'CREATE'" label="Crear y vincular" icon="i-lucide-list-plus" :loading="saving" :disabled="loading || !canCreateTask || !boardId || !columnId || title.trim().length < 2 || (linkedTasks.length > 0 && !confirmAdditionalFollowUp)" @click="createFollowUp" /><UButton v-else label="Vincular tarea" icon="i-lucide-link-2" :loading="saving" :disabled="loading || !selectedTaskId || (linkedTasks.length > 0 && !confirmAdditionalFollowUp)" @click="linkExistingTask" /></div>
    </template>
  </UModal>
</template>
