<script setup lang="ts">
import AsteriskTable from '~/components/Tablas/AsteriskTable.vue'
import type { ExtendedColumn } from '~/components/Tablas/types/tablas.types'
import { reportTableFilter } from '~/modulos/erp/management-reports/report-table-filter'
import { useAuthStore } from '~/modulos/auth/auth.store'
import { ArcaSettingsService } from '~/modulos/erp/fiscal/services/arca-settings.service'
import { getArgentinaDateKey } from '~/modulos/erp/checks/utils/check-dates'
import { vepState, parseVeps, type VepRow, type VepDraft } from '~/modulos/erp/fiscal/arca-vep'

const props = defineProps<{ cuit: string, companyId: string, readOnly: boolean }>()
const auth = useAuthStore()
const draft = useState<VepDraft | null>('arca-vep-draft', () => null)
const rows = ref<VepRow[]>([])
const registered = ref(new Set<string>())
const paid = ref(new Set<string>())
const onlyPending = ref(true)
const pasteOpen = ref(false)
const pasted = ref('')
const today = ref(getArgentinaDateKey())
const classified = computed(() => rows.value.map(row => ({
  ...row, paymentState: vepState(row, today.value, paid.value.has(row.id))
})))
type PreviewRow = typeof classified.value[number]
const pending = computed(() => classified.value.filter(row => row.paymentState === 'A pagar'))
const unknownCount = computed(() => classified.value.filter(row => row.paymentState === 'Revisar estado').length)
const visible = computed(() => onlyPending.value ? pending.value : classified.value)
const total = computed(() => pending.value.reduce((cents, row) => cents + Math.round(row.amount * 100), 0) / 100)
const error = ref('')
const loading = ref(false)
const input = ref<HTMLInputElement>()
const button = resolveComponent('UButton')
const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' })
let revision = 0
onBeforeUnmount(() => { revision++ })

async function preview(event: Event) {
  const field = event.target as HTMLInputElement
  const file = field.files?.[0]
  field.value = ''
  if (!file) return
  await loadPreview(file)
}

async function loadPreview(source: File | string) {
  if (loading.value) return
  const current = ++revision
  error.value = ''
  rows.value = []
  loading.value = true
  try {
    let content: string
    if (typeof source === 'string') {
      content = source
    } else {
      if (source.size > 512 * 1024) throw new Error('El archivo supera los 512 KB.')
      const buffer = await source.arrayBuffer()
      const text = new TextDecoder().decode(buffer)
      content = text.includes('�') ? new TextDecoder('windows-1252').decode(buffer) : text
    }
    if (current !== revision) return
    const parsed = parseVeps(content, props.cuit)
    const existing = await ArcaSettingsService.registeredVeps(parsed.map(row => row.id))
    if (current !== revision) return
    registered.value = new Set(existing.map(item => item.vep_number))
    paid.value = new Set(existing.filter(item => item.status === 'PAID' || item.paid_at).map(item => item.vep_number))
    today.value = getArgentinaDateKey()
    onlyPending.value = true
    pasted.value = ''
    pasteOpen.value = false
    rows.value = parsed
  } catch (err) {
    if (current === revision) error.value = err instanceof Error ? err.message : 'No se pudo leer la consulta.'
  } finally {
    if (current === revision) loading.value = false
  }
}

async function associate(row: VepRow) {
  if (!auth.user || props.companyId !== auth.selectedCompany?.id || props.readOnly || registered.value.has(row.id) || vepState(row, getArgentinaDateKey(), paid.value.has(row.id)) !== 'A pagar') return
  draft.value = { companyId: props.companyId, userId: auth.user.id, row }
  await navigateTo('/erp/fiscal/withholdings?view=payable&from=arca')
}

const columns: ExtendedColumn<PreviewRow>[] = [
  { accessorKey: 'id', header: 'Nro. VEP', filterFn: reportTableFilter, meta: { label: 'Nro. VEP', filter: { type: 'text', operators: ['contains', 'equals'] } } },
  { accessorKey: 'description', header: 'Descripción', filterFn: reportTableFilter, meta: { label: 'Descripción', filter: { type: 'text', operators: ['contains'] } } },
  { accessorKey: 'amount', header: 'Importe', filterFn: reportTableFilter, meta: { label: 'Importe', filter: { type: 'number', operators: ['equals', 'gt', 'lt'] } }, cell: ({ row }) => money.format(row.original.amount) },
  { accessorKey: 'dueDate', header: 'Vencimiento', filterFn: reportTableFilter, meta: { label: 'Vencimiento', filter: { type: 'date-range', operators: ['between'] } }, cell: ({ row }) => row.original.dueDate?.split('-').reverse().join('/') || '—' },
  { accessorKey: 'paymentState', header: 'Situación', filterFn: reportTableFilter, meta: { label: 'Situación', filter: { type: 'text', operators: ['contains'] } } },
  { accessorKey: 'status', header: 'Estado en ARCA al exportar', filterFn: reportTableFilter, meta: { label: 'Estado', filter: { type: 'text', operators: ['contains'] } } },
  { accessorKey: 'paidAt', header: 'Fecha de pago', filterFn: reportTableFilter, meta: { label: 'Fecha de pago', filter: { type: 'text', operators: ['contains'] } } },
  { id: 'actions', header: 'Retenciones', meta: { label: 'Retenciones', filter: false }, cell: ({ row }) => {
    if (registered.value.has(row.original.id)) return 'Ya registrado'
    if (props.readOnly || row.original.paymentState !== 'A pagar') return 'Solo consulta'
    return h(button, { label: 'Asociar', size: 'xs', variant: 'outline', onClick: () => associate(row.original) })
  } }
]
</script>

<template>
  <div class="flex w-full min-w-0 flex-col gap-4">
    <div>
      <h3 class="font-semibold">VEP a pagar</h3>
      <p class="mt-1 text-sm text-muted">En Presentación de DDJJ y Pagos → Pagos → Consulta, elegí Pendientes para el CUIT {{ cuit }}. Copiá la tabla con sus encabezados o abrí el CSV con Estado, Nro. VEP, CUIT e Importe. Hasta 500 filas y 512 KB.</p>
      <p class="mt-1 text-sm text-muted">Los estados corresponden al momento de la consulta que importaste. No genera pagos ni guarda datos. Para registrar un VEP de retenciones, elegí Asociar y revisá las retenciones en el siguiente paso.</p>
    </div>
    <div class="flex flex-wrap items-center gap-3">
      <input ref="input" type="file" accept=".csv,.tsv,.txt" hidden @change="preview">
      <UButton label="Pegar consulta" icon="i-lucide-clipboard-paste" :disabled="loading" @click="pasteOpen = !pasteOpen" />
      <UButton variant="outline" label="Abrir CSV" icon="i-lucide-file-up" :loading="loading" @click="input?.click()" />
      <template v-if="rows.length">
        <UBadge variant="subtle">{{ rows.length }} VEP</UBadge>
        <UButton label="Limpiar" variant="ghost" color="neutral" @click="rows = []; pasted = ''; pasteOpen = false; registered.clear(); paid.clear()" />
      </template>
    </div>
    <div v-if="pasteOpen" class="flex flex-col items-start gap-2">
      <UTextarea v-model="pasted" :maxlength="524288" :rows="4" class="w-full" placeholder="Pegá las filas con los encabezados de ARCA" />
      <UButton label="Revisar pendientes" :disabled="!pasted.trim()" :loading="loading" @click="loadPreview(pasted)" />
    </div>
    <UAlert v-if="error" color="error" variant="subtle" title="Revisá la consulta" :description="error" />
    <template v-if="rows.length">
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-default p-4">
        <div>
          <p class="text-sm text-muted">A pagar según la consulta · {{ pending.length }} de {{ rows.length }} VEP</p>
          <p class="text-xl font-semibold tabular-nums">{{ money.format(total) }}</p>
          <p class="text-xs text-muted">Excluye los vencidos, anulados, sin estado reconocido y pagados en ARCA o Tesorería.</p>
        </div>
        <USwitch v-model="onlyPending" label="Solo a pagar" />
      </div>
      <UAlert v-if="unknownCount" color="warning" variant="subtle" :title="unknownCount + ' VEP con estado pendiente de revisión'"
        description="Revisá la columna Estado en ARCA al exportar con Solo a pagar desactivado." />
      <p v-if="!visible.length" class="text-sm text-muted">No se identificaron VEP a pagar en esta consulta.</p>
    </template>
    <AsteriskTable v-if="visible.length" compact storage-key="arca-vep-preview" :data="visible" :columns="columns" search-placeholder="Buscar VEP..."
      :filter-fields="[{ id: 'id', label: 'Nro. VEP' }]"
      :sort-fields="[{ value: 'dueDate', label: 'Vencimiento' }, { value: 'amount', label: 'Importe' }, { value: 'id', label: 'Nro. VEP' }]" />
  </div>
</template>
