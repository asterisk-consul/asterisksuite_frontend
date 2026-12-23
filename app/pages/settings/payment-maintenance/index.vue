<script setup lang="ts">
import { h } from 'vue'
import { UCheckbox } from '#components'
import AsteriskTable from '~/components/Tablas/AsteriskTable.vue'
import type { ExtendedColumn } from '~/components/Tablas/types/tablas.types'
import { useAuthStore } from '~/modulos/auth/auth.store'
definePageMeta({ middleware: ['auth'] })
const { isOwnerOrAdmin } = useCompanyRole()
const toast = useToast()
type Row = {
  id: string
  number?: number
  type?: string
  party?: string
  currency?: string | null
  actual?: number
  calculated?: number
  difference?: number
  difference?: number
  cancelledPayments?: number[]
  eligible: boolean
  error?: string
}
const endpoint = '/api/backend/erp/payment-maintenance/historical-payments'
const rows = ref<Row[]>([])
const selected = ref<string[]>([])
const cursor = ref<string | null>(null)
const loaded = ref(false)
const busy = ref(false)
const confirmOpen = ref(false)
const error = ref('')
const diagnostics = ref<{ cancelledPayments: number; activeLinks: number } | null>(null)
const manualReview = ref(0)
const auth = useAuthStore()
watch(() => auth.selectedCompany?.id, () => {
  rows.value = []
  selected.value = []
  cursor.value = null
  loaded.value = false
  confirmOpen.value = false
  error.value = ''
  diagnostics.value = null
  manualReview.value = 0
})

async function loadPreview(reset = false) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  if (reset) {
    diagnostics.value = null
    manualReview.value = 0
    rows.value = []
    selected.value = []
    cursor.value = null
    loaded.value = false
  }
  try {
    const companyId = auth.selectedCompany?.id
    // Una página puede contener candidatos ya conciliados. Seguir hasta
    // encontrar diferencias o agotar la consulta.
    do {
      const previous = cursor.value
      const result = await $fetch<{ items: Row[]; nextCursor: string | null; manualReview?: number; diagnostics?: { cancelledPayments: number; activeLinks: number } | null }>(endpoint, {
        query: previous ? { cursor: previous } : {}
      })
      if (companyId !== auth.selectedCompany?.id) return
      diagnostics.value = result.diagnostics ?? null
      manualReview.value += result.manualReview ?? 0
      rows.value.push(...result.items.filter(row => row.eligible && (row.difference ?? 0) !== 0))
      cursor.value = result.nextCursor
      loaded.value = true
      if (cursor.value && cursor.value === previous) throw new Error('La consulta no avanzó')
      if (result.items.length) break
    } while (cursor.value)
  } catch (e: any) {
    error.value = e?.data?.message ?? 'No se pudo consultar la empresa activa.'
  } finally { busy.value = false }
}

function toggle(id: string, value: boolean) {
  selected.value = value ? [...new Set([...selected.value, id])] : selected.value.filter(x => x !== id)
}

async function repair() {
  if (busy.value || !selected.value.length || selected.value.length > 50) return
  busy.value = true
  error.value = ''
  try {
    const result = await $fetch<{ corrected: number }>(endpoint, { method: 'POST', body: { ids: selected.value } })
    confirmOpen.value = false
    toast.add({ title: 'Regularización completada', description: `Comprobantes corregidos: ${result.corrected}`, color: 'success' })
    busy.value = false
    await loadPreview(true)
  } catch (e: any) {
    confirmOpen.value = false
    error.value = e?.data?.message ?? 'No se pudo regularizar. Volvé a consultar la vista previa.'
  } finally { busy.value = false }
}
const money = (n: number | undefined, currency?: string | null) =>
  n == null ? '—' : `${currency ?? ''} ${n.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
const columns = computed<ExtendedColumn<Row>[]>(() => [
  { id: 'choose', header: 'Elegir', meta: { label: 'Elegir' }, cell: ({ row }: any) =>
    row.original.eligible ? h(UCheckbox, {
      modelValue: selected.value.includes(row.original.id),
      'onUpdate:modelValue': (v: unknown) => toggle(row.original.id, v === true)
    }) : null },
  { id: 'document', header: 'Comprobante', meta: { label: 'Comprobante' }, cell: ({ row }: any) => `${row.original.type ?? ''} #${row.original.number ?? '—'}` },
  { accessorKey: 'party', header: 'Tercero', meta: { label: 'Tercero', filter: { type: 'text' } } },
  { id: 'actual', header: 'Pagado actual', meta: { label: 'Pagado actual' }, cell: ({ row }: any) => money(row.original.actual, row.original.currency) },
  { id: 'calculated', header: 'Pagado calculado', meta: { label: 'Pagado calculado' }, cell: ({ row }: any) => money(row.original.calculated, row.original.currency) },
  { id: 'status', header: 'Estado', meta: { label: 'Estado' }, cell: ({ row }: any) => {
    const r = row.original
    return [r.error || (r.eligible ? 'Corregible' : 'Revisión manual'), r.cancelledPayments?.length ? `Pago ${r.cancelledPayments.join(', ')}` : ''].filter(Boolean).join(' · ')
  } }
])
</script>

<template>
  <div class="flex flex-col gap-5">
    <AppPageHeader title="Regularizar pagos anulados" description="Herramienta interna de la empresa activa.">
      <template #actions><UButton to="/settings" label="Volver a Ajustes" variant="outline" /></template>
    </AppPageHeader>
    <UAlert v-if="!isOwnerOrAdmin" color="warning" title="Acceso reservado a OWNER y ADMIN" />
    <template v-else>
      <UAlert color="info" title="Revisión de comprobantes históricos" description="Compara los importes pagados con las aplicaciones vigentes. Solo permite corregir diferencias explicadas por pagos anulados. Caja, bancos y cuenta corriente permanecen intactos." />
      <div class="flex flex-wrap gap-2">
        <UButton label="Consultar vista previa" icon="i-lucide-search" :loading="busy" @click="loadPreview(true)" />
        <UButton v-if="selected.length" label="Regularizar seleccionados" color="warning" :disabled="busy || selected.length > 50" @click="confirmOpen = true" />
      </div>
      <UAlert v-if="error" color="error" :title="error" />
      <UAlert v-if="loaded && !rows.length && !cursor" color="info" title="No hay diferencias corregibles para mostrar" :description="diagnostics ? `Pagos anulados o revertidos: ${diagnostics.cancelledPayments}. Vínculos activos: ${diagnostics.activeLinks}.` : 'Los comprobantes que ya coinciden con sus aplicaciones vigentes se omiten.'" />
      <p v-if="manualReview" class="text-sm text-muted">{{ manualReview }} comprobantes requieren revisión manual en las páginas consultadas.</p>
      <AsteriskTable v-if="rows.length" :data="rows" :columns="columns" :get-row-id="row => row.id" storage-key="historical-payment-maintenance" />
      <UButton v-if="cursor" label="Ver más" variant="outline" :loading="busy" @click="loadPreview()" />
      <UModal v-model:open="confirmOpen" title="Confirmar regularización">
        <template #body>
          <div class="flex flex-col gap-4">
            <p>Se recalcularán {{ selected.length }} comprobantes seleccionados y se registrará la corrección en auditoría.</p>
            <div class="flex justify-end gap-2">
              <UButton label="Cancelar" color="neutral" variant="outline" @click="confirmOpen = false" />
              <UButton label="Confirmar" color="warning" :loading="busy" @click="repair" />
            </div>
          </div>
        </template>
      </UModal>
    </template>
  </div>
</template>
