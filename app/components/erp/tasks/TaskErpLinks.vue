<script setup lang="ts">
import { useTasksService, type TaskErpLink, type TaskErpLinkedTask, type TaskErpRecord, type TaskErpRecordType } from '~/modulos/erp/tasks/tasks.service'

const props = defineProps<{ taskId: string; canEdit: boolean; compact?: boolean }>()
const modalOpen = defineModel<boolean>('open', { default: false })
const service = useTasksService()
const toast = useToast()

const typeOptions: Array<{ label: string; value: TaskErpRecordType; icon: string }> = [
  { label: 'Presupuestos', value: 'SALES_QUOTE', icon: 'i-lucide-file-text' },
  { label: 'Órdenes de venta', value: 'SALES_ORDER', icon: 'i-lucide-file-check-2' },
  { label: 'Facturas', value: 'SALES_INVOICE', icon: 'i-lucide-receipt' },
  { label: 'Pagos, cobros y egresos', value: 'PAYMENT', icon: 'i-lucide-wallet' },
  { label: 'Cheques', value: 'CHECK', icon: 'i-lucide-landmark' },
]

const links = ref<TaskErpLink[]>([])
const candidates = ref<TaskErpRecord[]>([])
const type = ref<TaskErpRecordType>(props.compact ? 'SALES_QUOTE' : 'SALES_ORDER')
const search = ref('')
const selectedId = ref('')
const confirmAdditionalLink = ref(false)
const loadingLinks = ref(false)
const loadingCandidates = ref(false)
const saving = ref(false)
const removingId = ref('')
const candidateError = ref('')
let searchTimer: ReturnType<typeof setTimeout> | undefined
let requestSequence = 0

const selectedCandidate = computed(() => candidates.value.find(candidate => candidate.id === selectedId.value) ?? null)
const selectedCandidateLinkedTasks = computed(() => selectedCandidate.value?.linked_tasks ?? [])

function formatDate(value: string | null) {
  if (!value) return 'Sin fecha'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Sin fecha' : new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeZone: 'America/Argentina/Buenos_Aires' }).format(date)
}

function formatAmount(amount?: string | null, currency?: string | null) {
  if (amount === undefined || amount === null || amount === '') return null
  const numeric = Number(amount)
  if (!Number.isFinite(numeric)) return null
  const code = currency && /^[A-Z]{3}$/.test(currency) ? currency : 'ARS'
  try {
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency: code, maximumFractionDigits: 2 }).format(numeric)
  } catch {
    return `${numeric.toLocaleString('es-AR')} ${code}`
  }
}

function linkedTaskSummary(tasks: TaskErpLinkedTask[] = []) {
  const names = tasks.slice(0, 2).map(task => `${task.task_key} ${task.title}`).join(' · ')
  return `${names}${tasks.length > 2 ? ` y ${tasks.length - 2} más` : ''}`
}

async function loadLinks() {
  loadingLinks.value = true
  try {
    links.value = await service.getTaskErpLinks(props.taskId)
  } catch (error: any) {
    toast.add({ title: 'No se pudieron cargar los vínculos del ERP', description: error?.data?.message ?? error?.message, color: 'error' })
  } finally {
    loadingLinks.value = false
  }
}

async function loadCandidates() {
  const sequence = ++requestSequence
  loadingCandidates.value = true
  candidateError.value = ''
  selectedId.value = ''
  confirmAdditionalLink.value = false
  try {
    const result = await service.getTaskErpLinkCandidates(props.taskId, type.value, search.value.trim())
    if (sequence === requestSequence) candidates.value = result
  } catch (error: any) {
    if (sequence !== requestSequence) return
    candidates.value = []
    candidateError.value = error?.data?.message ?? 'No se pudieron buscar registros para este tipo.'
  } finally {
    if (sequence === requestSequence) loadingCandidates.value = false
  }
}

function openPicker() {
  search.value = ''
  modalOpen.value = true
}

function closePicker() {
  modalOpen.value = false
}

async function addLink() {
  if (!selectedCandidate.value || selectedCandidate.value.already_linked_to_current_task || saving.value || (selectedCandidateLinkedTasks.value.length > 0 && !confirmAdditionalLink.value)) return
  saving.value = true
  try {
    const saved = await service.createTaskErpLink(props.taskId, selectedCandidate.value.type, selectedCandidate.value.id)
    links.value = [saved, ...links.value]
    modalOpen.value = false
    toast.add({ title: 'Registro vinculado a la tarea', color: 'success' })
  } catch (error: any) {
    toast.add({ title: 'No se pudo vincular el registro', description: error?.data?.message ?? error?.message, color: 'error' })
  } finally {
    saving.value = false
  }
}

function selectCandidate(candidate: TaskErpRecord) {
  selectedId.value = candidate.id
  confirmAdditionalLink.value = false
}

async function removeLink(link: TaskErpLink) {
  if (removingId.value) return
  removingId.value = link.link_id
  try {
    await service.deleteTaskErpLink(props.taskId, link.link_id)
    links.value = links.value.filter(item => item.link_id !== link.link_id)
    toast.add({ title: 'Se quitó el vínculo', color: 'success' })
  } catch (error: any) {
    toast.add({ title: 'No se pudo quitar el vínculo', description: error?.data?.message ?? error?.message, color: 'error' })
  } finally {
    removingId.value = ''
  }
}

watch([type, search, modalOpen], ([, , isOpen]) => {
  if (!isOpen) return
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => void loadCandidates(), 220)
})

watch(() => props.taskId, () => void loadLinks(), { immediate: true })
onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer)
  requestSequence++
})
</script>

<template>
  <section v-if="loadingLinks || links.length || compact" class="min-w-0 space-y-3 border-t border-default pt-4">
    <div class="flex flex-wrap items-center gap-2">
      <UIcon name="i-lucide-network" class="size-5 text-muted" />
      <h3 class="font-semibold">Registros del ERP</h3>
      <UBadge color="neutral" variant="subtle">{{ links.length }}</UBadge>
      <UButton v-if="canEdit" label="Agregar registro" icon="i-lucide-plus" color="neutral" variant="outline" size="sm" class="ml-auto" title="Vincular otro registro del ERP" @click="openPicker" />
    </div>

    <div v-if="loadingLinks" class="flex items-center gap-2 rounded-lg border border-default p-3 text-sm text-muted"><UIcon name="i-lucide-loader-circle" class="size-4 animate-spin" />Cargando registros vinculados…</div>
    <p v-else-if="compact && !links.length" class="text-sm text-muted">Todavía no hay registros del ERP vinculados a esta oportunidad.</p>
    <div v-else-if="compact" class="flex flex-col gap-2">
      <div v-for="link in links" :key="link.link_id" class="flex min-w-0 items-start gap-2 rounded-lg border border-default p-3">
        <div class="min-w-0 flex-1">
          <p class="text-xs text-muted">{{ typeOptions.find(option => option.value === link.type)?.label }}</p>
          <NuxtLink v-if="link.href" :to="link.href" class="text-sm font-semibold text-primary hover:underline">{{ link.title }}</NuxtLink>
          <p v-else class="text-sm font-semibold">{{ link.title }}</p>
          <div class="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
            <span>{{ link.status }}</span><span>{{ formatDate(link.date) }}</span>
            <span v-if="link.delivery_date">Entrega {{ formatDate(link.delivery_date) }}</span>
            <span v-if="formatAmount(link.amount, link.currency_code)">{{ formatAmount(link.amount, link.currency_code) }}</span>
            <span v-if="formatAmount(link.paid_amount, link.currency_code)">Cobrado {{ formatAmount(link.paid_amount, link.currency_code) }}</span>
          </div>
        </div>
        <UButton v-if="canEdit" icon="i-lucide-unlink" color="neutral" variant="ghost" size="xs" :loading="removingId === link.link_id" :aria-label="`Quitar vínculo con ${link.title}`" @click="removeLink(link)" />
      </div>
    </div>
    <div v-else class="overflow-x-auto rounded-lg border border-default">
      <div class="min-w-[60rem]">
        <div class="grid grid-cols-[11rem_minmax(18rem,1fr)_9rem_8rem_10rem_2.5rem] border-b border-default bg-elevated/30 px-3 py-2 text-xs font-semibold text-muted">
          <span>Tipo</span><span>Registro</span><span>Estado</span><span>Fecha</span><span>Monto</span><span />
        </div>
        <div v-for="link in links" :key="link.link_id" class="grid grid-cols-[11rem_minmax(18rem,1fr)_9rem_8rem_10rem_2.5rem] items-center border-b border-default px-3 py-2.5 last:border-b-0 hover:bg-elevated/20">
          <span class="flex min-w-0 items-center gap-2 text-sm text-muted"><UIcon :name="typeOptions.find(option => option.value === link.type)?.icon ?? 'i-lucide-file-text'" class="size-4 shrink-0" /><span class="truncate">{{ typeOptions.find(option => option.value === link.type)?.label ?? 'Registro ERP' }}</span></span>
          <span class="min-w-0 pr-3">
            <NuxtLink v-if="link.href" :to="link.href" class="flex min-w-0 items-center gap-1 truncate text-sm font-semibold hover:text-primary hover:underline"><span class="truncate">{{ link.title }}</span><UIcon name="i-lucide-arrow-up-right" class="size-3.5 shrink-0 text-muted" aria-hidden="true" /></NuxtLink>
            <span v-else class="block truncate text-sm font-semibold">{{ link.title }}</span>
            <span class="block truncate text-xs text-muted">{{ link.party_name ?? 'Sin cliente asociado' }}</span>
          </span>
          <span><UBadge color="neutral" variant="subtle" size="xs">{{ link.status }}</UBadge></span>
          <span class="text-sm text-muted">{{ formatDate(link.date) }}<span v-if="link.delivery_date" class="block text-xs">Entrega {{ formatDate(link.delivery_date) }}</span></span>
          <span class="text-sm tabular-nums">{{ formatAmount(link.amount, link.currency_code) ?? '—' }}<span v-if="formatAmount(link.paid_amount, link.currency_code)" class="mt-0.5 block text-xs text-muted">Pagado {{ formatAmount(link.paid_amount, link.currency_code) }}</span></span>
          <span class="flex justify-end"><UButton v-if="canEdit" icon="i-lucide-unlink" color="neutral" variant="ghost" size="xs" :loading="removingId === link.link_id" :disabled="!!removingId" :aria-label="`Quitar vínculo con ${link.title}`" title="Quitar vínculo" @click="removeLink(link)" /></span>
        </div>
      </div>
    </div>
  </section>

  <UModal v-model:open="modalOpen" title="Vincular un registro del ERP" description="Elegí un registro para seguirlo desde esta tarea." :ui="{ overlay: 'z-[10050]', content: 'z-[10051] w-[calc(100vw-1rem)] sm:max-w-2xl' }">
    <template #body>
      <div class="flex flex-col gap-3">
        <UFormField label="Tipo de registro"><USelectMenu v-model="type" :items="typeOptions.map(({ label, value }) => ({ label, value }))" value-key="value" class="w-full" :ui="{ content: 'z-[10052]' }" /></UFormField>
        <UFormField label="Buscar"><UInput v-model="search" icon="i-lucide-search" placeholder="Número, cliente o referencia" class="w-full" /></UFormField>
        <div class="max-h-[min(55vh,28rem)] min-h-28 space-y-1 overflow-y-auto rounded-lg border border-default p-1">
          <div v-if="loadingCandidates" class="flex items-center gap-2 p-3 text-sm text-muted"><UIcon name="i-lucide-loader-circle" class="size-4 animate-spin" />Buscando registros…</div>
          <p v-else-if="candidateError" class="p-3 text-sm text-error">{{ candidateError }}</p>
          <button v-for="candidate in candidates" :key="candidate.id" type="button" :disabled="candidate.already_linked_to_current_task" class="flex w-full items-start gap-3 rounded-md px-3 py-2.5 text-left transition-colors enabled:hover:bg-elevated disabled:cursor-not-allowed disabled:opacity-70" :class="selectedId === candidate.id ? 'bg-primary/10 ring-1 ring-primary/50' : ''" @click="selectCandidate(candidate)">
            <span class="flex size-8 shrink-0 items-center justify-center rounded-md bg-elevated text-muted"><UIcon :name="typeOptions.find(option => option.value === candidate.type)?.icon ?? 'i-lucide-file-text'" class="size-4" /></span>
            <span class="min-w-0 flex-1">
              <span class="flex flex-wrap items-center gap-2"><span class="truncate text-sm font-medium">{{ candidate.title }}</span><UBadge color="neutral" variant="subtle" size="xs">{{ candidate.status }}</UBadge><UBadge v-if="candidate.already_linked_to_current_task" color="warning" variant="subtle" size="xs">Ya vinculada a esta tarea</UBadge></span>
              <span class="mt-1 block truncate text-xs text-muted">{{ candidate.party_name ?? 'Sin cliente asociado' }} · {{ formatDate(candidate.date) }}<template v-if="formatAmount(candidate.amount, candidate.currency_code)"> · {{ formatAmount(candidate.amount, candidate.currency_code) }}</template></span>
              <span v-if="candidate.linked_tasks?.length" class="mt-1.5 flex items-center gap-1.5 text-xs text-warning"><UIcon name="i-lucide-link-2" class="size-3.5 shrink-0" />{{ candidate.already_linked_to_current_task ? 'Ya vinculada a esta tarea' : `Ya vinculada a ${candidate.linked_tasks.length} ${candidate.linked_tasks.length === 1 ? 'tarea' : 'tareas'}` }}<span class="truncate text-muted">· {{ linkedTaskSummary(candidate.linked_tasks) }}</span></span>
            </span>
            <UIcon v-if="selectedId === candidate.id" name="i-lucide-check-circle-2" class="mt-1 size-4 shrink-0 text-primary" />
          </button>
          <p v-if="!loadingCandidates && !candidateError && !candidates.length" class="p-3 text-sm text-muted">No hay registros disponibles con esa búsqueda.</p>
        </div>
        <section v-if="selectedCandidateLinkedTasks.length" class="rounded-lg border border-warning/40 bg-warning/5 p-3">
          <div class="flex items-start gap-2">
            <UIcon name="i-lucide-triangle-alert" class="mt-0.5 size-4 shrink-0 text-warning" />
            <div class="min-w-0">
              <p class="text-sm font-semibold">Este registro ya tiene {{ selectedCandidateLinkedTasks.length }} {{ selectedCandidateLinkedTasks.length === 1 ? 'vínculo' : 'vínculos' }}</p>
              <p class="mt-0.5 text-xs text-muted">Revisá las tareas existentes. Si es intencional, confirmá para vincularlo también a esta tarea.</p>
            </div>
          </div>
          <div class="mt-2 max-h-32 space-y-1 overflow-y-auto">
            <NuxtLink v-for="task in selectedCandidateLinkedTasks" :key="task.id" :to="{ path: '/erp/tasks', query: { board_id: task.board_id, task_id: task.id } }" class="flex min-w-0 items-center gap-2 rounded-md bg-elevated/50 px-2.5 py-2 transition-colors hover:bg-elevated hover:text-primary">
              <span class="shrink-0 rounded border border-default px-1.5 py-0.5 font-mono text-[10px] text-primary">{{ task.task_key }}</span>
              <span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium">{{ task.title }}</span><span class="block truncate text-xs text-muted">{{ task.board_name }} · {{ task.completed ? 'Finalizada' : task.column_name }} · {{ formatDate(task.linked_at) }}</span></span>
              <UIcon name="i-lucide-arrow-up-right" class="size-4 shrink-0 text-muted" aria-hidden="true" />
            </NuxtLink>
          </div>
          <label class="mt-3 flex cursor-pointer items-start gap-2 border-t border-warning/20 pt-3 text-sm">
            <UCheckbox v-model="confirmAdditionalLink" />
            <span>Confirmo que necesito vincular este registro también a la tarea actual.</span>
          </label>
        </section>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2"><UButton label="Cancelar" color="neutral" variant="outline" :disabled="saving" @click="closePicker" /><UButton :label="selectedCandidateLinkedTasks.length ? 'Vincular igualmente' : 'Vincular'" icon="i-lucide-link-2" :loading="saving" :disabled="!selectedCandidate || saving || (selectedCandidateLinkedTasks.length > 0 && !confirmAdditionalLink)" @click="addLink" /></div>
    </template>
  </UModal>
</template>
