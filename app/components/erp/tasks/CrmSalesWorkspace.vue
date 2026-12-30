<script setup lang="ts">
import CrmSalesClientSelect from './CrmSalesClientSelect.vue'
import CrmSalesContacts from './CrmSalesContacts.vue'
import CrmSalesDocumentList from './CrmSalesDocumentList.vue'
import CrmSalesOpportunityModal from './CrmSalesOpportunityModal.vue'
import { useCompanyRole } from '~/composables/useCompanyRole'
import { usePartyDirectoryAccess } from '~/modulos/access-control/composables/usePartyDirectoryAccess'
import { useRoles } from '~/modulos/access-control/composables/useRoles'
import { useDocumentPermissions } from '~/modulos/erp/documents/composables/useDocumentPermissions'
import type { Document } from '~/modulos/erp/facturas/types/factura.types'
import { DocumentsSalesService } from '~/modulos/erp/sales/services/sales.service'
import { salesStages, salesTaskCode, salesTaskRoute, useTaskSalesService, type SalesStage, type SalesTask, type SalesTaskGroup, type SalesPipelineFilters } from '~/modulos/erp/tasks/task-sales.service'
import { useTasksService, type TaskMember, type TaskLabel, type TaskCategory } from '~/modulos/erp/tasks/tasks.service'
import { usePlatformModulesStore } from '~/modulos/platform-modules/platform-modules.store'

const service = useTaskSalesService()
const taskService = useTasksService()
const { isOwner } = useCompanyRole()
const { hasPermission } = useRoles()
const { canReadCustomers } = usePartyDirectoryAccess()
const { can: canDocument } = useDocumentPermissions()
const modules = usePlatformModulesStore()
const toast = useToast()
const canCreate = computed(() => isOwner.value || hasPermission('tasks.create'))
const canUpdate = computed(() => isOwner.value || hasPermission('tasks.update'))
const documentCategories = computed(() => modules.hasModule('SALES')
  ? ['QUOTE', 'ORDER', 'INVOICE', 'CREDIT_NOTE', 'DEBIT_NOTE'].filter(category => canDocument('sales', category, 'read')).join(',')
  : '')

const views = [
  { value: 'summary', label: 'Resumen', icon: 'i-lucide-layout-dashboard' },
  { value: 'pipeline', label: 'Oportunidades', icon: 'i-lucide-columns-3' },
  { value: 'clients', label: 'Clientes', icon: 'i-lucide-building-2' },
] as const
const view = ref<typeof views[number]['value']>('summary')
const groups = ref<SalesTaskGroup[]>([])
const loading = ref(true)
const pipelineError = ref(false)
const showClosed = ref(false)
const stagePages = ref<Partial<Record<SalesStage, number>>>({})
const loadingStage = ref<SalesStage>()
const modalMode = ref<'new' | 'add' | 'detail'>()
const currentTask = ref<SalesTask>()
const mounted = ref(false)
let pipelineRequest = 0
const filterOpen = ref(false)
const filterSearch = ref('')
const filterClient = ref<{ id: string; label: string }>()
const filterPriority = ref<'ALL' | NonNullable<SalesPipelineFilters['priority']>>('ALL')
const filterDue = ref<'ALL' | NonNullable<SalesPipelineFilters['due_status']>>('ALL')
const filterMember = ref('ALL')
const filterCategory = ref('ALL')
const filterLabel = ref('ALL')
const members = ref<TaskMember[]>([])
const categories = ref<TaskCategory[]>([])
const labels = ref<TaskLabel[]>([])
const metadataError = ref(false)
const metadataLoading = ref(false)
const metadataLoaded = ref(false)
const draggedTask = ref<SalesTask>()
const dropStage = ref<SalesStage>()
const moving = ref(false)
const priorityFilters = [
  { label: 'Todas', value: 'ALL' }, { label: 'Baja', value: 'LOW' },
  { label: 'Normal', value: 'NORMAL' }, { label: 'Alta', value: 'HIGH' }, { label: 'Urgente', value: 'URGENT' },
]
const dueFilters = [
  { label: 'Todos', value: 'ALL' }, { label: 'Vencidas', value: 'OVERDUE' },
  { label: 'Hoy', value: 'TODAY' }, { label: 'Mañana', value: 'TOMORROW' }, { label: 'Sin vencimiento', value: 'NO_DUE' },
]
const pipelineFilters = computed<SalesPipelineFilters>(() => ({
  search: filterSearch.value.trim() || undefined,
  party_id: filterClient.value?.id,
  priority: filterPriority.value === 'ALL' ? undefined : filterPriority.value,
  due_status: filterDue.value === 'ALL' ? undefined : filterDue.value,
  member_ids: filterMember.value === 'ALL' ? undefined : filterMember.value,
  category_ids: filterCategory.value === 'ALL' ? undefined : filterCategory.value,
  label_ids: filterLabel.value === 'ALL' ? undefined : filterLabel.value,
}))
const filterCount = computed(() => Object.values(pipelineFilters.value).filter(Boolean).length)
const memberItems = computed(() => [
  { label: 'Todas las personas', value: 'ALL' }, { label: 'Mis tareas', value: 'ME' },
  { label: 'Sin responsable', value: 'NONE' }, ...members.value.map(item => ({ label: item.name, value: item.id })),
])
const categoryItems = computed(() => [{ label: 'Todas', value: 'ALL' }, ...categories.value.map(item => ({ label: item.board?.name ? `${item.name} · ${item.board.name}` : item.name, value: item.id }))])
const labelItems = computed(() => [{ label: 'Todas', value: 'ALL' }, ...labels.value.filter(item => item.name).map(item => ({ label: item.name!, value: item.id }))])

async function loadFilterOptions() {
  if (metadataLoaded.value || metadataLoading.value) return
  metadataLoading.value = true
  metadataError.value = false
  try {
    const result = await Promise.all([taskService.getMembers(), taskService.getCategories(), taskService.getLabels()])
    ;[members.value, categories.value, labels.value] = result
    metadataLoaded.value = true
  } catch {
    metadataError.value = true
  } finally {
    metadataLoading.value = false
  }
}

function clearFilters() {
  filterSearch.value = ''
  filterClient.value = undefined
  filterPriority.value = filterDue.value = 'ALL'
  filterMember.value = filterCategory.value = filterLabel.value = 'ALL'
}

async function moveOpportunity(stage: SalesStage) {
  const task = draggedTask.value
  draggedTask.value = undefined
  dropStage.value = undefined
  if (!task || !canUpdate.value || moving.value || task.sales_stage === stage) return
  moving.value = true
  try {
    await service.updateStage(task.id, stage)
    toast.add({ title: 'Etapa comercial actualizada', color: 'success' })
    await loadPipeline()
  } catch {
    toast.add({ title: 'No se pudo cambiar la etapa', color: 'error' })
  } finally {
    moving.value = false
  }
}

function startDrag(event: DragEvent, task: SalesTask) {
  if (!canUpdate.value || moving.value) { event.preventDefault(); return }
  draggedTask.value = task
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', task.id)
  }
}

const client = ref<{ id: string; label: string }>()
const clientTasks = ref<SalesTask[]>([])
const clientLoading = ref(false)
const clientError = ref(false)
const clientRefresh = ref(0)
const documents = ref<Document[]>([])
const documentsTotal = ref(0)
const documentsLoading = ref(false)
const documentsError = ref(false)

const isClosed = (stage: SalesStage) => stage === 'WON' || stage === 'LOST'
const openGroups = computed(() => groups.value.filter(group => !isClosed(group.stage)))
const activeCount = computed(() => openGroups.value.reduce((total, group) => total + group.total, 0))
const wonCount = computed(() => groups.value.find(group => group.stage === 'WON')?.total ?? 0)
const stages = computed(() => salesStages.filter(stage => showClosed.value || !isClosed(stage.value)))
const followUps = computed(() => openGroups.value.flatMap(group => group.items)
  .sort((a, b) => (a.due_at ?? '9999').localeCompare(b.due_at ?? '9999')).slice(0, 5))
const dateFormatter = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'short',
})

function dueLabel(value: string | null) {
  return value ? `Vence ${dateFormatter.format(new Date(value))}` : 'Sin vencimiento'
}

async function loadPipeline() {
  const request = ++pipelineRequest
  loading.value = true
  pipelineError.value = false
  loadingStage.value = undefined
  try {
    const result = await service.getPipeline(undefined, 1, view.value === 'pipeline' ? pipelineFilters.value : undefined)
    if (request !== pipelineRequest) return
    groups.value = result.groups
    stagePages.value = {}
  } catch {
    if (request === pipelineRequest) pipelineError.value = true
  } finally {
    if (request === pipelineRequest) loading.value = false
  }
}

async function loadMore(stage: SalesStage) {
  const group = groups.value.find(item => item.stage === stage)
  if (!group || group.total <= group.items.length || loading.value || loadingStage.value) return
  const request = pipelineRequest
  const page = (stagePages.value[stage] ?? 1) + 1
  loadingStage.value = stage
  try {
    const extra = (await service.getPipeline(stage, page, view.value === 'pipeline' ? pipelineFilters.value : undefined)).groups[0]
    if (request !== pipelineRequest || !extra) return
    const ids = new Set(group.items.map(task => task.id))
    group.items.push(...extra.items.filter(task => !ids.has(task.id)))
    group.total = extra.total
    stagePages.value[stage] = page
  } catch {
    if (request === pipelineRequest) toast.add({ title: 'No se pudieron cargar más oportunidades', color: 'error' })
  } finally {
    if (request === pipelineRequest) loadingStage.value = undefined
  }
}

function openDetail(task: SalesTask) {
  currentTask.value = task
  modalMode.value = 'detail'
}

function openOpportunityForm(mode: 'new' | 'add') {
  modalMode.value = mode
}

function selectView(value: typeof views[number]['value']) {
  view.value = value
}

function opportunitySaved() {
  modalMode.value = undefined
  clientRefresh.value++
  void loadPipeline()
}

onMounted(() => {
  mounted.value = true
  void loadPipeline()
})

watch(view, (next, previous) => {
  if (next === 'pipeline' || previous === 'pipeline') void loadPipeline()
})

watch(pipelineFilters, (_, __, onCleanup) => {
  if (view.value !== 'pipeline') return
  ++pipelineRequest
  loadingStage.value = undefined
  loading.value = true
  const timer = setTimeout(() => void loadPipeline(), 250)
  onCleanup(() => clearTimeout(timer))
})

const clientId = computed(() => view.value === 'clients' ? client.value?.id : undefined)
watch([mounted, clientId, clientRefresh], async ([ready, id], _, onCleanup) => {
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  clientTasks.value = []
  clientError.value = false
  clientLoading.value = ready && !!id
  if (!ready || !id) return
  try {
    const items = await service.getClientTasks(id, controller.signal)
    if (!controller.signal.aborted) clientTasks.value = items
  } catch {
    if (!controller.signal.aborted) clientError.value = true
  } finally {
    if (!controller.signal.aborted) clientLoading.value = false
  }
})

watch([mounted, documentCategories, view, clientId], async ([ready, categories, currentView, id], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  documents.value = []
  documentsTotal.value = 0
  documentsError.value = false
  const shouldLoad = ready && !!categories && (currentView === 'summary' || (currentView === 'clients' && !!id))
  documentsLoading.value = shouldLoad
  if (!shouldLoad) return
  try {
    const result = await DocumentsSalesService.getPage({
      page: 1, pageSize: currentView === 'summary' ? 5 : 10,
      categories, party_id: id, sort: 'date', order: 'desc',
    })
    if (!current) return
    documents.value = result.items
    documentsTotal.value = result.pagination.total
  } catch {
    if (current) documentsError.value = true
  } finally {
    if (current) documentsLoading.value = false
  }
})
</script>

<template>
  <div class="flex min-w-0 flex-col gap-4">
    <div class="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-default">
      <nav class="flex min-w-0 gap-4 overflow-x-auto" aria-label="Vistas comerciales">
        <button
          v-for="item in views"
          :key="item.value"
          type="button"
          :aria-pressed="view === item.value"
          class="inline-flex shrink-0 items-center gap-1.5 border-b-2 px-1 py-2.5 text-sm font-medium"
          :class="view === item.value ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-default'"
          @click="selectView(item.value)"
        >
          <UIcon :name="item.icon" class="size-4" />{{ item.label }}
        </button>
      </nav>
      <div v-if="view !== 'clients'" class="flex flex-wrap gap-2 pb-1.5">
        <UButton v-if="canUpdate" label="Agregar tarea" icon="i-lucide-link-2" color="neutral" variant="outline" size="sm" @click="openOpportunityForm('add')" />
        <UButton v-if="canCreate" label="Nueva oportunidad" icon="i-lucide-plus" size="sm" @click="openOpportunityForm('new')" />
      </div>
    </div>

    <UAlert v-if="pipelineError && view !== 'clients'" color="error" variant="soft" title="No se pudieron cargar las oportunidades.">
      <template #actions><UButton color="error" variant="outline" size="xs" label="Reintentar" @click="loadPipeline" /></template>
    </UAlert>

    <template v-if="view === 'summary'">
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div v-for="stat in [
          { label: 'Oportunidades abiertas', value: loading || pipelineError ? '—' : activeCount, icon: 'i-lucide-target' },
          { label: 'Oportunidades ganadas', value: loading || pipelineError ? '—' : wonCount, icon: 'i-lucide-circle-check' },
          { label: 'Comprobantes', value: !documentCategories || documentsLoading || documentsError ? '—' : documentsTotal, icon: 'i-lucide-files' },
        ]" :key="stat.label" class="flex min-w-0 items-center gap-2.5 rounded-xl border border-default bg-elevated/30 p-3">
          <span class="hidden size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary sm:grid"><UIcon :name="stat.icon" class="size-4" /></span>
          <div><p class="text-xl font-semibold tabular-nums">{{ stat.value }}</p><p class="text-xs text-muted">{{ stat.label }}</p></div>
        </div>
      </div>
      <section class="grid min-w-0 items-start gap-3 lg:grid-cols-2">
        <div class="min-w-0 overflow-hidden rounded-xl border border-default bg-default">
          <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
            <h2 class="text-sm font-semibold">Próximos seguimientos</h2>
            <UButton color="neutral" variant="ghost" size="xs" trailing-icon="i-lucide-arrow-right" label="Ver oportunidades" @click="selectView('pipeline')" />
          </div>
          <div v-if="loading" class="flex flex-col gap-2 border-t border-default p-3"><USkeleton v-for="index in 3" :key="index" class="h-10" /></div>
          <p v-else-if="!followUps.length" class="border-t border-default p-4 text-sm text-muted">
            {{ pipelineError ? 'Los seguimientos no están disponibles.' : 'Agregá una tarea existente o creá una oportunidad para empezar el seguimiento.' }}
          </p>
          <button v-else v-for="task in followUps" :key="task.id" type="button" class="flex w-full min-w-0 items-center gap-2.5 border-t border-default px-3 py-2.5 text-left hover:bg-elevated/50 sm:px-4" @click="openDetail(task)">
            <span class="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><UIcon name="i-lucide-list-checks" class="size-4" /></span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-medium">{{ task.title }}</span>
              <span class="block truncate text-xs text-muted">{{ salesTaskCode(task) }} · {{ task.party?.name ?? task.board.name }} · {{ dueLabel(task.due_at) }}</span>
            </span>
            <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 text-muted" />
          </button>
        </div>
        <CrmSalesDocumentList :documents="documents" :available="!!documentCategories" :loading="documentsLoading" :error="documentsError" />
      </section>
    </template>

    <template v-else-if="view === 'pipeline'">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <UInput v-model="filterSearch" icon="i-lucide-search" placeholder="Buscar oportunidad…" class="w-full sm:w-64" :maxlength="120" />
          <UButton icon="i-lucide-list-filter" :label="filterCount ? `Filtros · ${filterCount}` : 'Filtros'" color="neutral" :variant="filterOpen ? 'soft' : 'outline'" :aria-expanded="filterOpen" @click="filterOpen = !filterOpen; if (filterOpen) loadFilterOptions()" />
          <UButton v-if="filterCount" label="Limpiar" color="neutral" variant="ghost" size="sm" @click="clearFilters" />
        </div>
        <USwitch v-model="showClosed" size="sm" label="Mostrar ganadas y perdidas" />
      </div>
      <div v-if="filterOpen" class="flex flex-col gap-3 rounded-xl border border-default bg-elevated/30 p-3">
        <div class="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <UFormField label="Cliente"><CrmSalesClientSelect v-model="filterClient" /></UFormField>
          <UFormField label="Persona asignada"><USelect v-model="filterMember" :items="memberItems" class="w-full" /></UFormField>
          <UFormField label="Prioridad"><USelect v-model="filterPriority" :items="priorityFilters" class="w-full" /></UFormField>
          <UFormField label="Vencimiento"><USelect v-model="filterDue" :items="dueFilters" class="w-full" /></UFormField>
          <UFormField label="Categoría"><USelect v-model="filterCategory" :items="categoryItems" :disabled="metadataLoading" class="w-full" /></UFormField>
          <UFormField label="Etiqueta"><USelect v-model="filterLabel" :items="labelItems" :disabled="metadataLoading" class="w-full" /></UFormField>
        </div>
        <UButton v-if="filterClient" label="Quitar filtro de cliente" size="xs" color="neutral" variant="ghost" class="self-start" @click="filterClient = undefined" />
        <UButton v-if="metadataError" label="Reintentar opciones de filtros" size="xs" color="error" variant="outline" class="self-start" @click="loadFilterOptions" />
      </div>
      <div v-if="loading" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><USkeleton v-for="index in 4" :key="index" class="h-40" /></div>
      <div v-else class="flex min-w-0 items-start gap-2.5 overflow-x-auto pb-2">
        <section
          v-for="stage in stages" :key="stage.value"
          class="flex min-h-28 min-w-44 flex-1 flex-col gap-2 rounded-xl border bg-elevated/30 p-2.5"
          :class="dropStage === stage.value ? 'border-primary bg-primary/10' : 'border-default'"
          @dragover="event => { if (draggedTask && canUpdate) { event.preventDefault(); dropStage = stage.value } }"
          @dragleave="event => { if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) dropStage = undefined }"
          @drop.prevent="moveOpportunity(stage.value)"
        >
          <h2 class="flex items-center justify-between gap-1 px-1 text-sm font-semibold">
            {{ stage.label }}
            <UBadge :color="stage.color" size="sm" variant="subtle">{{ groups.find(group => group.stage === stage.value)?.total ?? 0 }}</UBadge>
          </h2>
          <button
            v-for="task in groups.find(group => group.stage === stage.value)?.items ?? []"
            :key="task.id"
            type="button"
            :draggable="canUpdate && !moving"
            class="flex min-w-0 flex-col items-start gap-1 rounded-lg border border-default bg-default p-2.5 text-start hover:border-primary/60"
            :class="canUpdate ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'"
            @dragstart="startDrag($event, task)"
            @dragend="draggedTask = undefined; dropStage = undefined"
            @click="openDetail(task)"
          >
            <span class="text-xs text-muted">{{ salesTaskCode(task) }}</span>
            <span class="line-clamp-2 break-words text-sm font-medium">{{ task.title }}</span>
            <span class="w-full truncate text-xs text-muted">{{ task.party?.name ?? task.board.name }}</span>
            <span v-if="task.due_at" class="text-xs text-muted">{{ dueLabel(task.due_at) }}</span>
          </button>
          <p v-if="!groups.find(group => group.stage === stage.value)?.items.length" class="px-1 py-4 text-center text-xs text-muted">Sin oportunidades</p>
          <UButton
            v-if="groups.some(group => group.stage === stage.value && group.items.length < group.total)"
            label="Ver más"
            color="neutral"
            variant="ghost"
            size="xs"
            :loading="loadingStage === stage.value"
            :disabled="!!loadingStage"
            @click="loadMore(stage.value)"
          />
        </section>
      </div>
    </template>

    <template v-else>
      <div class="flex flex-wrap items-end gap-2">
        <UFormField label="Cliente" class="w-full sm:w-80"><CrmSalesClientSelect v-model="client" /></UFormField>
        <UButton v-if="client" size="sm" color="neutral" variant="ghost" label="Limpiar" @click="client = undefined" />
        <UButton v-if="client && canCreate" size="sm" icon="i-lucide-plus" label="Nueva oportunidad" @click="openOpportunityForm('new')" />
      </div>
      <section v-if="client" class="grid min-w-0 items-start gap-3 lg:grid-cols-2">
        <div class="min-w-0 overflow-hidden rounded-xl border border-default bg-default">
          <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
            <h2 class="text-sm font-semibold">Tareas del cliente</h2>
            <UButton v-if="modules.hasModule('SALES') && canReadCustomers" :to="`/erp/sales/customers/${client.id}`" color="neutral" variant="ghost" size="xs" label="Ver ficha" trailing-icon="i-lucide-arrow-up-right" />
          </div>
          <div v-if="clientLoading" class="flex flex-col gap-2 border-t border-default p-3"><USkeleton v-for="index in 3" :key="index" class="h-10" /></div>
          <p v-else-if="clientError || !clientTasks.length" class="border-t border-default p-4 text-sm text-muted">{{ clientError ? 'No se pudieron cargar las tareas.' : 'Este cliente todavía no tiene tareas asociadas.' }}</p>
          <div v-else v-for="task in clientTasks" :key="task.id" class="flex min-w-0 flex-wrap items-center gap-2 border-t border-default px-3 py-2.5 sm:px-4">
            <NuxtLink :to="salesTaskRoute(task)" class="min-w-0 flex-1 hover:text-primary">
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-medium">{{ task.title }}</span>
              <span class="block truncate text-xs text-muted">{{ salesTaskCode(task) }} · {{ task.board.name }} · {{ dueLabel(task.due_at) }}</span>
            </span>
            </NuxtLink>
            <UBadge size="xs" variant="subtle" :color="task.completed_at ? 'success' : 'neutral'">{{ task.column.name }}</UBadge>
            <UButton v-if="task.sales_stage" size="xs" color="neutral" variant="ghost" label="Ver oportunidad" @click="openDetail(task)" />
            <UButton v-else-if="canUpdate" size="xs" color="primary" variant="outline" icon="i-lucide-target" label="Convertir en oportunidad" @click="openDetail(task)" />
          </div>
        </div>
        <CrmSalesDocumentList :documents="documents" :available="!!documentCategories" :loading="documentsLoading" :error="documentsError" />
        <CrmSalesContacts :party-id="client.id" />
      </section>
    </template>
  </div>
  <CrmSalesOpportunityModal v-if="modalMode" :mode="modalMode" :task="modalMode === 'detail' ? currentTask : undefined" :initial-client="modalMode === 'new' && view === 'clients' ? client : undefined" :can-update="canUpdate" @close="modalMode = undefined" @saved="opportunitySaved" />
</template>
