<script setup lang="ts">
import CrmSalesClientSelect from './CrmSalesClientSelect.vue'
import TaskErpLinks from './TaskErpLinks.vue'
import { salesStages, salesTaskCode, salesTaskRoute, useTaskSalesService, type SalesStage, type SalesTask } from '~/modulos/erp/tasks/task-sales.service'
import { useTasksService, type TaskBoard, type TaskBoardColumnOption } from '~/modulos/erp/tasks/tasks.service'

const props = defineProps<{
  mode: 'new' | 'add' | 'detail'
  task?: SalesTask
  initialClient?: { id: string; label: string }
  canUpdate: boolean
}>()
const emit = defineEmits<{ saved: []; close: [] }>()
const service = useTaskSalesService()
const tasks = useTasksService()
const toast = useToast()
const title = ref('')
const boards = ref<TaskBoard[]>([])
const columns = ref<TaskBoardColumnOption[]>([])
const boardId = ref<string>()
const columnId = ref<string>()
const client = ref<{ id: string; label: string } | undefined>(props.initialClient)
const due = ref('')
const stage = ref<SalesStage>(props.task?.sales_stage ?? 'NEW')
const candidate = ref<{ id: string; label: string }>()
const candidateTerm = ref('')
const matches = ref<{ id: string; label: string }[]>([])
const loading = ref(false)
const saving = ref(false)
const searchFailed = ref(false)
const error = ref('')
const erpPickerOpen = ref(false)
const menuUi = { content: 'z-[10030] max-w-[calc(100vw-2rem)]' }
const stageOptions = salesStages.map(({ label, value }) => ({ label, value }))
const availableBoards = computed(() => props.initialClient
  ? boards.value.filter(item => !item.party_id || item.party_id === props.initialClient?.id)
  : boards.value)
const boardItems = computed(() => availableBoards.value.map(item => ({ value: item.id, label: item.name })))
const columnItems = computed(() => columns.value.map(item => ({ value: item.id, label: item.name })))
const board = computed(() => boards.value.find(item => item.id === boardId.value))
const candidateItems = computed(() => {
  const selected = candidate.value
  return selected && !matches.value.some(item => item.id === selected.id) ? [selected, ...matches.value] : matches.value
})
const modalTitle = computed(() => props.mode === 'detail' && !props.task?.sales_stage
  ? 'Convertir en oportunidad'
  : ({ new: 'Nueva oportunidad', add: 'Agregar tarea existente', detail: 'Oportunidad' })[props.mode])
const canSubmit = computed(() => !loading.value && !saving.value && (
  props.mode === 'new' ? title.value.trim().length >= 2 && !!boardId.value && !!columnId.value
    : props.mode === 'add' ? !!candidate.value
      : !!props.task && props.canUpdate && stage.value !== props.task.sales_stage
))

onMounted(async () => {
  if (props.mode !== 'new') return
  loading.value = true
  try {
    boards.value = await tasks.getBoards()
    boardId.value = (availableBoards.value.find(item => props.initialClient && item.party_id === props.initialClient.id)
      ?? availableBoards.value.find(item => item.is_default) ?? availableBoards.value[0])?.id
    if (!boardId.value) error.value = 'No hay tableros disponibles para este cliente.'
  } catch {
    error.value = 'No se pudieron cargar los tableros.'
  } finally {
    if (!boardId.value) loading.value = false
  }
})

watch(boardId, async (id, _, onCleanup) => {
  columns.value = []
  columnId.value = undefined
  client.value = props.initialClient
  if (!id) return
  let current = true
  onCleanup(() => { current = false })
  loading.value = true
  error.value = ''
  try {
    const result = await tasks.getBoardColumns(id)
    if (!current) return
    columns.value = result.filter(item => !item.is_closed)
    columnId.value = columns.value[0]?.id
    if (!columnId.value) error.value = 'Este tablero no tiene listas abiertas.'
  } catch {
    if (current) error.value = 'No se pudieron cargar las listas del tablero.'
  } finally {
    if (current) loading.value = false
  }
})

watch(candidateTerm, (value, _, onCleanup) => {
  const search = value.trim()
  matches.value = []
  searchFailed.value = false
  loading.value = search.length >= 2
  if (!loading.value) return
  const controller = new AbortController()
  const timer = setTimeout(async () => {
    try {
      const result = await service.searchTasks(search, controller.signal)
      if (controller.signal.aborted) return
      matches.value = result.map(item => ({ id: item.id, label: `${salesTaskCode(item)} · ${item.title}` }))
    } catch {
      if (!controller.signal.aborted) searchFailed.value = true
    } finally {
      if (!controller.signal.aborted) loading.value = false
    }
  }, 250)
  onCleanup(() => {
    clearTimeout(timer)
    controller.abort()
  })
})

async function save(nextStage: SalesStage | null = stage.value) {
  if (saving.value || (nextStage !== null && !canSubmit.value)) return
  const id = props.task?.id ?? candidate.value?.id
  saving.value = true
  error.value = ''
  try {
    if (props.mode === 'new' && boardId.value && columnId.value && nextStage) {
      await tasks.createTask(boardId.value, {
        title: title.value.trim(),
        column_id: columnId.value,
        party_id: board.value?.party_id ?? client.value?.id ?? null,
        // El vencimiento de fecha sola termina al final de la jornada local.
        due_at: due.value ? `${due.value}T23:59:59-03:00` : null,
        sales_stage: nextStage,
      })
    } else if (id && props.canUpdate) {
      await service.updateStage(id, nextStage)
    } else {
      return
    }
    toast.add({ title: nextStage === null ? 'Tarea quitada de Oportunidades' : 'Oportunidad guardada', color: 'success' })
    emit('saved')
  } catch {
    error.value = 'No se pudo guardar la oportunidad. Revisá los datos e intentá de nuevo.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal :open="true" :dismissible="!saving" :close="!saving" :title="modalTitle" :ui="{ content: 'z-[10000] max-w-lg', overlay: 'z-[9999]', footer: 'justify-between flex-wrap' }" @update:open="!$event && !saving && emit('close')">
    <template #body>
      <form id="crm-opportunity-form" class="flex flex-col gap-4" @submit.prevent="save()">
        <UAlert v-if="error" color="error" variant="soft" :title="error" />
        <template v-if="mode === 'new'">
          <UFormField label="Título" required><UInput v-model="title" class="w-full" :maxlength="200" autofocus /></UFormField>
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField label="Tablero" required><USelectMenu v-model="boardId" :items="boardItems" value-key="value" :ui="menuUi" class="w-full" /></UFormField>
            <UFormField label="Lista" required><USelect v-model="columnId" :items="columnItems" :ui="menuUi" :disabled="loading || !columnItems.length" class="w-full" /></UFormField>
          </div>
          <UAlert v-if="!loading && !boards.length && !error" color="neutral" variant="subtle" title="Creá un tablero para registrar oportunidades." />
          <UFormField label="Cliente">
            <span v-if="board?.party_id" class="text-sm">{{ board.party?.name ?? 'Cliente del tablero' }}</span>
            <CrmSalesClientSelect v-else v-model="client" />
          </UFormField>
          <UFormField label="Vencimiento"><UInput v-model="due" type="date" class="w-full" /></UFormField>
        </template>
        <UFormField v-else-if="mode === 'add'" label="Tarea" required>
          <USelectMenu v-model="candidate" v-model:search-term="candidateTerm" :items="candidateItems" :ui="menuUi" :loading="loading" ignore-filter placeholder="Buscar por código, título o cliente" class="w-full">
            <template #empty>{{ searchFailed ? 'No se pudieron buscar las tareas' : candidateTerm.trim().length < 2 ? 'Escribí al menos dos caracteres' : 'Sin coincidencias' }}</template>
          </USelectMenu>
        </UFormField>
        <div v-else-if="task" class="flex flex-col gap-1">
          <p class="text-sm font-semibold">{{ salesTaskCode(task) }} · {{ task.title }}</p>
          <p class="text-sm text-muted">{{ task.board.name }} · {{ task.party?.name ?? 'Sin cliente' }} · {{ task.column.name }}</p>
        </div>
        <UFormField label="Etapa comercial">
          <USelect v-model="stage" :items="stageOptions" :ui="menuUi" :disabled="saving || (mode === 'detail' && !canUpdate)" class="w-full" />
        </UFormField>
      </form>
      <div v-if="mode === 'detail' && task?.sales_stage && task" class="mt-4 flex min-w-0 flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-semibold">Presupuesto y seguimiento del ERP</h3>
          <UButton v-if="canUpdate" size="xs" color="neutral" variant="outline" icon="i-lucide-link-2" label="Vincular registro" @click="erpPickerOpen = true" />
        </div>
        <TaskErpLinks v-model:open="erpPickerOpen" :task-id="task.id" :can-edit="canUpdate" compact />
      </div>
    </template>
    <template #footer>
      <UButton v-if="mode === 'detail' && task" :to="salesTaskRoute(task)" color="neutral" variant="outline" icon="i-lucide-arrow-up-right" label="Abrir tarea" />
      <div v-else />
      <div class="flex flex-wrap gap-2">
        <UButton v-if="mode === 'detail' && task?.sales_stage && canUpdate" color="neutral" variant="ghost" label="Quitar de Ventas" :disabled="saving" @click="save(null)" />
        <UButton v-if="mode !== 'detail' || canUpdate" type="submit" form="crm-opportunity-form" :label="mode === 'detail' && !task?.sales_stage ? 'Convertir en oportunidad' : 'Guardar'" :disabled="!canSubmit" :loading="saving" />
        <UButton v-else color="neutral" variant="ghost" label="Cerrar" @click="emit('close')" />
      </div>
    </template>
  </UModal>
</template>
