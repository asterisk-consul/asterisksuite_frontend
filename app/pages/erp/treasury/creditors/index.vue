<script setup lang="ts">
import AsteriskTable from '~/components/Tablas/AsteriskTable.vue'
import type { ExtendedColumn } from '~/components/Tablas/types/tablas.types'
import { useCreditorsService, creditorMoney as money, creditorStatus } from '~/modulos/erp/creditors/creditors.service'
import { useRoles } from '~/modulos/access-control/composables/useRoles'
import { useCompanyRole } from '~/composables/useCompanyRole'
import { useCurrencies } from '~/modulos/erp/currencies/composables/useCurrencies'
import BusinessPartyModal from '~/modulos/logistica/master-data/bussiness-parties/components/BusinnesPartyModal.vue'

definePageMeta({ middleware: ['auth'] })
const service = useCreditorsService()
const toast = useToast()
const route = useRoute()
const { hasPermission } = useRoles()
const { isOwner } = useCompanyRole()
const canCreate = computed(() => isOwner.value || hasPermission('creditors.create'))
const { init: initCurrencies, codeSelectItems: currencies } = useCurrencies()
const rows = ref<any[]>([])
const summary = ref<any[]>([])
const total = ref(0)
const page = ref(1)
const search = ref('')
const partyFilter = ref(String(route.query.party_id ?? 'ALL'))
const loading = ref(false)
const error = ref('')
const modal = ref(false)
const partyModal = ref(false)
const saving = ref(false)
const partySearch = ref('')
const parties = ref<any[]>([])
const partyOptions = computed(() => parties.value.map(p => ({ label: `${p.name}${p.type === 'PARTNER' ? ' · Socio' : ''}${p.roles.some((r: any) => r.role === 'CREDITOR') ? ' · Acreedor' : ''}`, value: p.id })))
const preview = ref<any>(null)
const form = reactive({ party_id: '', name: '', capital_amount: 0, currency_code: 'ARS', start_date: new Date().toLocaleDateString('en-CA'), first_due_date: new Date().toLocaleDateString('en-CA'), installments: 1, interval_months: 1, interest_mode: 'NONE', interest_value: 0, origin: 'EXISTING_DEBT', notes: '' })
const modes = [{ label: 'Sin intereses / definir después', value: 'NONE' }, { label: 'Importe total pactado', value: 'FIXED' }, { label: 'Tasa mensual sobre capital original', value: 'ORIGINAL_CAPITAL' }, { label: 'Tasa mensual sobre capital pendiente', value: 'OUTSTANDING_CAPITAL' }]
const columns: ExtendedColumn<any>[] = [
  { accessorKey: 'name', header: 'Préstamo / propuesta', meta: { label: 'Descripción' } },
  { id: 'party', header: 'Acreedor', accessorFn: row => row.party.name, meta: { label: 'Acreedor' } },
  { accessorKey: 'capital_amount', header: 'Capital registrado', cell: ({ row }) => money(row.original.capital_amount, row.original.currency_code), meta: { label: 'Capital' } },
  { accessorKey: 'status', header: 'Estado', cell: ({ row }) => creditorStatus[row.original.status], meta: { label: 'Estado' } },
  { accessorKey: 'origin', header: 'Origen', cell: ({ row }) => row.original.origin === 'EXISTING_DEBT' ? 'Deuda existente' : 'Ingreso de dinero nuevo', meta: { label: 'Origen' } }
]
let loadVersion = 0
async function load() {
  const version = ++loadVersion
  loading.value = true
  error.value = ''
  try {
    const party_id = partyFilter.value === 'ALL' ? undefined : partyFilter.value
    const [result, totals] = await Promise.all([service.list({ page: page.value, search: search.value, party_id }), service.summary(party_id)])
    if (version !== loadVersion) return
    rows.value = result.rows
    if (party_id && !parties.value.some(row => row.id === party_id) && result.rows.length) {
      parties.value = [{ ...result.rows[0].party, roles: [{ role: 'CREDITOR' }] }, ...parties.value]
    }
    total.value = result.total
    summary.value = totals
  } catch (e: any) { if (version === loadVersion) error.value = e?.data?.message ?? 'No se pudieron cargar los acreedores' }
  finally { if (version === loadVersion) loading.value = false }
}
watch([page, search, partyFilter], load)
watch([search, partyFilter], () => { page.value = 1 })
let partyVersion = 0
watch(partySearch, async (value) => {
  const version = ++partyVersion
  try { const result = await service.parties(value); if (version === partyVersion) parties.value = result } catch (e: any) { toast.add({ title: 'No se pudieron buscar terceros', description: e?.data?.message, color: 'error' }) }
})
watch(form, () => { preview.value = null }, { deep: true })
async function simulate() {
  if (saving.value) return
  saving.value = true
  try { preview.value = await service.simulate({ capital_amount: form.capital_amount, first_due_date: form.first_due_date, installments: form.installments, interval_months: form.interval_months, interest_mode: form.interest_mode, interest_value: form.interest_mode === 'NONE' ? 0 : form.interest_value }) }
  catch (e: any) { toast.add({ title: 'Revisá la simulación', description: e?.data?.message, color: 'error' }) }
  finally { saving.value = false }
}
async function save() {
  if (saving.value || !preview.value || !form.party_id || !form.name.trim()) return
  saving.value = true
  try {
    const created = await service.create({ ...form, interest_value: form.interest_mode === 'NONE' ? 0 : form.interest_value })
    await navigateTo(`/erp/treasury/creditors/${created.id}`)
  } catch (e: any) { toast.add({ title: 'No se pudo guardar', description: e?.data?.message, color: 'error' }) }
  finally { saving.value = false }
}
const previewColumns: ExtendedColumn<any>[] = [
  { accessorKey: 'number', header: 'Cuota', meta: { label: 'Cuota' } },
  { accessorKey: 'due_date', header: 'Vencimiento', cell: ({ row }) => row.original.due_date.slice(0, 10), meta: { label: 'Vencimiento' } },
  ...['capital_amount', 'interest_amount', 'total', 'capital_remaining'].map((key, index) => ({ accessorKey: key, header: ['Capital', 'Interés', 'Total', 'Capital restante'][index], cell: ({ row }: any) => money(row.original[key], form.currency_code), meta: { label: ['Capital', 'Interés', 'Total', 'Capital restante'][index] } }))
]
async function partyCreated(party: any) {
  parties.value = [party, ...parties.value.filter(p => p.id !== party.id)]
  form.party_id = party.id
}
onMounted(async () => {
  await load()
  try { await initCurrencies(); parties.value = await service.parties() } catch (e: any) { toast.add({ title: 'No se pudieron cargar las opciones', description: e?.data?.message, color: 'error' }) }
})
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div><h1 class="text-2xl font-semibold">Acreedores y préstamos</h1><p class="text-sm text-muted">Capital, intereses y devoluciones por tercero. Los importes se muestran por moneda.</p></div>
      <UButton v-if="canCreate" label="Simular préstamo" icon="i-lucide-calculator" @click="() => { modal = true }" />
    </div>
    <UAlert v-if="error" :title="error" color="error" />
    <div class="flex flex-wrap gap-3">
      <UFormField label="Cuenta del acreedor"><USelectMenu v-model="partyFilter" v-model:search-term="partySearch" :items="[{ label: 'Todos los acreedores', value: 'ALL' }, ...partyOptions]" value-key="value" ignore-filter class="min-w-64" /></UFormField>
    </div>
    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <UCard v-for="bucket in summary" :key="bucket.currency_code" :ui="{ body: 'p-4' }">
        <p class="text-sm text-muted">Deuda registrada · {{ bucket.currency_code }}</p><strong class="text-xl">{{ money(bucket.total_pending, bucket.currency_code) }}</strong>
        <p class="mt-2 text-xs text-muted">Capital {{ money(bucket.capital_pending, bucket.currency_code) }} · Intereses {{ money(bucket.interest_pending, bucket.currency_code) }}</p>
      </UCard>
    </div>
    <p class="text-xs text-muted">El resumen incluye deuda activa con fondos recibidos o saldo previo. Las simulaciones y los ingresos pendientes quedan fuera. El buscador filtra los préstamos; el resumen corresponde al acreedor seleccionado.</p>
    <AsteriskTable v-model:page="page" v-model:search="search" :data="rows" :columns="columns" :loading="loading" server-side :page-size="25" :total-rows="total" storage-key="creditor-loans" search-placeholder="Buscar por descripción del préstamo" :on-row-click="(row: any) => navigateTo(`/erp/treasury/creditors/${row.id}`)" />

    <UModal v-model:open="modal" title="Simular préstamo" description="Compará una propuesta antes de registrar la deuda. Podés agregar los intereses ahora o después." :ui="{ content: 'sm:max-w-5xl' }">
      <template #body>
        <form class="flex flex-col gap-5" @submit.prevent="save">
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField label="Parte interesada" required><div class="flex gap-2"><USelectMenu v-model="form.party_id" v-model:search-term="partySearch" :items="partyOptions" value-key="value" ignore-filter placeholder="Buscar un tercero existente" class="w-full" /><UButton v-if="isOwner || hasPermission('business_parties.create')" icon="i-lucide-plus" aria-label="Crear parte interesada" variant="outline" @click="() => { partyModal = true }" /></div><p class="mt-1 text-xs text-muted">Puede ser un socio, proveedor u otro tercero. Se agrega el rol Acreedor a su misma ficha.</p></UFormField>
            <UFormField label="Descripción" required><UInput v-model="form.name" maxlength="150" class="w-full" required /></UFormField>
            <UFormField label="Capital pendiente / a recibir" required><UInput v-model.number="form.capital_amount" type="number" min="0.01" step="0.01" class="w-full" required /></UFormField>
            <UFormField label="Moneda"><USelect v-model="form.currency_code" :items="currencies" value-key="value" class="w-full" /></UFormField>
            <UFormField label="Origen"><USelect v-model="form.origin" :items="[{ label: 'Deuda que ya existía (sin mover fondos)', value: 'EXISTING_DEBT' }, { label: 'Dinero nuevo a recibir en caja / banco', value: 'NEW_FUNDS' }]" value-key="value" class="w-full" /></UFormField>
            <UFormField label="Fecha de inicio"><UInput v-model="form.start_date" type="date" class="w-full" required /></UFormField>
            <UFormField label="Primer vencimiento"><UInput v-model="form.first_due_date" type="date" :min="form.start_date" class="w-full" required /></UFormField>
            <UFormField label="Cantidad de cuotas"><UInput v-model.number="form.installments" type="number" min="1" max="360" class="w-full" required /></UFormField>
            <UFormField label="Frecuencia"><USelect v-model="form.interval_months" :items="[{ label: 'Mensual', value: 1 }, { label: 'Bimestral', value: 2 }, { label: 'Trimestral', value: 3 }, { label: 'Semestral', value: 6 }, { label: 'Anual', value: 12 }]" value-key="value" class="w-full" /></UFormField>
            <UFormField label="Intereses"><USelect v-model="form.interest_mode" :items="modes" value-key="value" class="w-full" /></UFormField>
            <UFormField v-if="form.interest_mode !== 'NONE'" :label="form.interest_mode === 'FIXED' ? 'Importe total de intereses' : 'Tasa mensual (%)'"><UInput v-model.number="form.interest_value" type="number" min="0" step="0.01" class="w-full" /></UFormField>
            <UFormField label="Notas"><UTextarea v-model="form.notes" maxlength="2000" class="w-full" /></UFormField>
          </div>
          <p class="text-xs text-muted">Amortización de capital en partes iguales. La tasa mensual se multiplica por los meses entre cuotas. Sin capitalización automática. Al activar, los intereses iniciales pasan a formar parte de la deuda acordada.</p>
          <UButton label="Calcular proyección" icon="i-lucide-calculator" variant="outline" :loading="saving" class="self-start" @click="simulate" />
          <template v-if="preview"><p class="font-semibold">Capital {{ money(preview.capital, form.currency_code) }} + intereses {{ money(preview.interest, form.currency_code) }} = {{ money(preview.total, form.currency_code) }}</p><AsteriskTable :data="preview.installments" :columns="previewColumns" :page-size="12" storage-key="creditor-simulation" /></template>
          <div class="flex justify-end gap-2"><UButton label="Cerrar" variant="ghost" @click="() => { modal = false }" /><UButton type="submit" label="Guardar simulación" :loading="saving" :disabled="!preview || !form.party_id || !form.name.trim()" /></div>
        </form>
      </template>
    </UModal>
    <BusinessPartyModal v-model:open="partyModal" @success="partyCreated" />
  </div>
</template>
