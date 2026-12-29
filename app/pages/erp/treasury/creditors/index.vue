<script setup lang="ts">
import { h, resolveComponent } from 'vue'
import type { ButtonProps, DropdownMenuItem } from '@nuxt/ui'
import AsteriskTable from '~/components/Tablas/AsteriskTable.vue'
import type { TableFilter } from '~/components/Tablas/types/tablas.types'
import CurrentAccountCurrencySwitch from '~/components/current-account/CurrentAccountCurrencySwitch.vue'
import type { CurrentAccountCurrencyView } from '~/modulos/erp/current-accounts/types/current-accounts.types'
import type { ExtendedColumn } from '~/components/Tablas/types/tablas.types'
import { useCreditorsService, creditorMoney as money, creditorDate, creditorStatus } from '~/modulos/erp/creditors/creditors.service'
import { useRoles } from '~/modulos/access-control/composables/useRoles'
import { useCompanyRole } from '~/composables/useCompanyRole'
import { useCurrencies } from '~/modulos/erp/currencies/composables/useCurrencies'
import BusinessPartyModal from '~/modulos/logistica/master-data/bussiness-parties/components/BusinnesPartyModal.vue'

definePageMeta({ middleware: ['auth'] })
const service = useCreditorsService()
const toast = useToast()
const route = useRoute()
const router = useRouter()
const { hasPermission } = useRoles()
const { isOwner } = useCompanyRole()
const canCreate = computed(() => isOwner.value || hasPermission('creditors.create'))
const can = (permission: string) => isOwner.value || hasPermission(permission)
const canCreateDirect = computed(() => canCreate.value && can('creditors.confirm'))
const UButtonComponent = resolveComponent('UButton')
const UDropdownMenuComponent = resolveComponent('UDropdownMenu')
const moneyIfAvailable = (value: unknown, currency: string) => value == null || value === '' ? '—' : money(value, currency)
const canCreateCreditor = computed(() => isOwner.value || hasPermission('business_parties.create'))
const { init: initCurrencies, codeSelectItems: currencies } = useCurrencies()
const rows = ref<any[]>([])
const summary = ref<any[]>([])
const currencyView = ref<CurrentAccountCurrencyView>('native')
const summaryLoading = ref(false)
const missingHistoricalRates = computed(() => Number(summary.value.find((bucket: any) => Number(bucket.missing_rates) > 0)?.missing_rates ?? 0))
const hideSettled = ref(true)
const total = ref(0)
const page = ref(1)
const search = ref('')
const tableFilters = ref<TableFilter[]>(route.query.party_id ? [{ id: 'creditor-party', column: 'party_id', operator: 'equals', value: String(route.query.party_id) }] : [])
const partyFilter = computed(() => String(tableFilters.value.find(filter => filter.column === 'party_id')?.value ?? 'ALL'))
const loading = ref(false)
const error = ref('')
const modal = ref(false)
const partyModal = ref(false)
const creditorModal = ref(false)
const headerLinks = computed<ButtonProps[]>(() => [
  ...(canCreateCreditor.value ? [{ label: 'Nuevo acreedor', icon: 'i-lucide-user-round-plus', variant: 'outline' as const, onClick: () => { creditorModal.value = true } }] : []),
  ...(canCreate.value ? [{ label: 'Simular préstamo', icon: 'i-lucide-calculator', variant: 'outline' as const, onClick: () => openLoanModal('simulate') }] : []),
  ...(canCreateDirect.value ? [{ label: 'Crear deuda', icon: 'i-lucide-circle-plus', onClick: () => openLoanModal('direct') }] : [])
])
const saving = ref(false)
const modalMode = ref<'simulate' | 'direct'>('simulate')
const priorPaymentsExist = ref(false)
const partySearch = ref('')
const parties = ref<any[]>([])
const partyOptions = computed(() => parties.value.map(p => ({ label: `${p.name}${p.type === 'PARTNER' ? ' · Socio' : ''}${(p.roles ?? []).some((r: any) => r.role === 'CREDITOR') ? ' · Acreedor' : ''}`, value: p.id })))
const preview = ref<any>(null)
const form = reactive({ party_id: '', name: '', capital_amount: 0, currency_code: 'ARS', start_date: new Date().toLocaleDateString('en-CA'), first_due_date: new Date().toLocaleDateString('en-CA'), installments: 1, interval_months: 1, interest_mode: 'NONE', interest_value: 0, interest_frequency: 'MONTHLY', origin: 'EXISTING_DEBT', notes: '' })
const modes = [{ label: 'Sin intereses / definir después', value: 'NONE' }, { label: 'Importe total pactado', value: 'FIXED' }, { label: 'Tasa por período sobre capital original', value: 'ORIGINAL_CAPITAL' }, { label: 'Tasa por período sobre capital pendiente', value: 'OUTSTANDING_CAPITAL' }]
const interestFrequencyItems = [{ label: 'Mensual', value: 'MONTHLY' }, { label: 'Bimestral (cada 2 meses)', value: 'BIMONTHLY' }, { label: 'Anual', value: 'ANNUAL' }]
const estimatedInterest = computed(() => {
  const capital = Number(form.capital_amount)
  const installments = Number(form.installments)
  const rate = Number(form.interest_value)
  if (!Number.isFinite(capital) || capital <= 0 || !Number.isInteger(installments) || installments < 1) return 0
  if (form.interest_mode === 'NONE') return 0
  if (form.interest_mode === 'FIXED') return Math.round((Number(form.interest_value) + Number.EPSILON) * 100) / 100
  if (!Number.isFinite(rate) || rate < 0) return 0
  const [startYear, startMonth] = form.start_date.slice(0, 7).split('-').map(Number)
  const [dueYear, dueMonth] = form.first_due_date.slice(0, 7).split('-').map(Number)
  const firstMonths = Math.max(0, (dueYear - startYear) * 12 + dueMonth - startMonth)
  const periodMonths = form.interest_frequency === 'ANNUAL' ? 12 : form.interest_frequency === 'BIMONTHLY' ? 2 : 1
  const cents = Math.round(capital * 100)
  const capitalBase = Math.floor(cents / installments)
  const remainder = cents - capitalBase * installments
  let balance = Math.round(capital * 100) / 100
  let total = 0
  for (let index = 0; index < installments; index++) {
    const capitalPart = (capitalBase + (index < remainder ? 1 : 0)) / 100
    const base = form.interest_mode === 'ORIGINAL_CAPITAL' ? capital : balance
    const elapsedMonths = index === 0 ? firstMonths : Number(form.interval_months)
    total += Math.round((base * rate / 100 * elapsedMonths / periodMonths + Number.EPSILON) * 100) / 100
    balance = Math.round((balance - capitalPart + Number.EPSILON) * 100) / 100
  }
  return Math.round((total + Number.EPSILON) * 100) / 100
})
function openLoanModal(mode: 'simulate' | 'direct') {
  modalMode.value = mode
  priorPaymentsExist.value = false
  preview.value = null
  modal.value = true
}
const columns = computed<ExtendedColumn<any>[]>(() => [
  { accessorKey: 'name', header: 'Préstamo / propuesta', meta: { label: 'Descripción' } },
  { id: 'party_id', header: 'Acreedor', accessorFn: row => row.party.id, cell: ({ row }) => row.original.party.name, meta: { label: 'Acreedor', filter: { type: 'select', operators: ['equals'], options: partyOptions.value } } },
  { accessorKey: 'capital_amount', header: 'Capital vigente', cell: ({ row }) => money(row.original.capital_amount, row.original.currency_code), meta: { label: 'Capital vigente' } },
  { accessorKey: 'debt_total', header: 'Deuda total', cell: ({ row }) => moneyIfAvailable(row.original.debt_total, row.original.currency_code), meta: { label: 'Deuda total' } },
  { accessorKey: 'paid_amount', header: 'Pagado', cell: ({ row }) => moneyIfAvailable(row.original.paid_amount, row.original.currency_code), meta: { label: 'Pagado' } },
  { accessorKey: 'pending_amount', header: 'Saldo pendiente', cell: ({ row }) => moneyIfAvailable(row.original.pending_amount, row.original.currency_code), meta: { label: 'Saldo pendiente' } },
  { accessorKey: 'last_payment_date', header: 'Último pago', cell: ({ row }) => row.original.last_payment_date ? creditorDate(row.original.last_payment_date) : '—', meta: { label: 'Último pago' } },
  { accessorKey: 'status', header: 'Estado', cell: ({ row }) => creditorStatus[row.original.display_status ?? row.original.status], meta: { label: 'Estado' } },
  { accessorKey: 'origin', header: 'Origen', cell: ({ row }) => row.original.origin === 'EXISTING_DEBT' ? 'Deuda existente' : 'Ingreso de dinero nuevo', meta: { label: 'Origen' } },
  {
    id: 'actions',
    header: '',
    meta: { label: 'Acciones', filter: false, disableColumnVisibility: true, class: { th: 'text-right', td: 'text-right' } },
    enableHiding: false,
    cell: ({ row }) => {
      const loan = row.original
      const openDetail = () => { void router.push(`/erp/treasury/creditors/${loan.id}`) }
      const actions: DropdownMenuItem[] = []
      if (loan.status === 'SIMULATION' && can('creditors.confirm')) {
        actions.push({ label: 'Registrar deuda', icon: 'i-lucide-check', onSelect: () => { void router.push({ path: `/erp/treasury/creditors/${loan.id}`, query: { action: 'activate' } }) } })
      }
      if (loan.status === 'ACTIVE' && loan.display_status !== 'SETTLED' && can('creditors.pay') && can('payments.create')) {
        actions.push({ label: loan.origin === 'NEW_FUNDS' ? 'Registrar ingreso / pagar cuotas' : 'Pagar cuotas', icon: 'i-lucide-hand-coins', onSelect: () => { void router.push({ path: `/erp/treasury/creditors/${loan.id}`, query: { action: 'pay' } }) } })
      }
      if (loan.status === 'ACTIVE' && can('creditors.interest')) {
        actions.push({ label: 'Agregar deuda', icon: 'i-lucide-circle-plus', onSelect: () => { void router.push({ path: `/erp/treasury/creditors/${loan.id}`, query: { action: 'debt' } }) } })
        actions.push({ label: 'Ajustar intereses', icon: 'i-lucide-percent', onSelect: () => { void router.push({ path: `/erp/treasury/creditors/${loan.id}`, query: { action: 'interest' } }) } })
      }
      return h('div', { class: 'flex justify-end gap-1', onClick: (event: Event) => event.stopPropagation() }, [
        h(UButtonComponent, { icon: 'i-lucide-eye', color: 'neutral', variant: 'ghost', size: 'sm', 'aria-label': `Ver detalle de ${loan.name}`, title: 'Ver detalle', onClick: openDetail }),
        ...(actions.length ? [h(UDropdownMenuComponent, { items: actions, content: { align: 'end' } }, {
          default: () => h(UButtonComponent, { icon: 'i-lucide-ellipsis-vertical', color: 'neutral', variant: 'ghost', size: 'sm', 'aria-label': `Más acciones para ${loan.name}`, title: 'Más acciones' })
        })] : [])
      ])
    }
  }
])
let loadVersion = 0
let summaryVersion = 0
async function loadSummary() {
  const version = ++summaryVersion
  summaryLoading.value = true
  try {
    const party_id = partyFilter.value === 'ALL' ? undefined : partyFilter.value
    const result = await service.summary(party_id, currencyView.value, hideSettled.value)
    if (version === summaryVersion) summary.value = result
  } catch (e: any) {
    if (version === summaryVersion) toast.add({ title: 'No se pudo actualizar el resumen', description: e?.data?.message, color: 'error' })
  } finally {
    if (version === summaryVersion) summaryLoading.value = false
  }
}
async function load() {
  const version = ++loadVersion
  loading.value = true
  error.value = ''
  try {
    const party_id = partyFilter.value === 'ALL' ? undefined : partyFilter.value
    const result = await service.list({ page: page.value, search: search.value, party_id, hide_settled: hideSettled.value })
    if (version !== loadVersion) return
    rows.value = result.rows
    if (party_id && !parties.value.some(row => row.id === party_id) && result.rows.length) {
      parties.value = [{ ...result.rows[0].party, roles: [{ role: 'CREDITOR' }] }, ...parties.value]
    }
    total.value = result.total
  } catch (e: any) { if (version === loadVersion) error.value = e?.data?.message ?? 'No se pudieron cargar los acreedores' }
  finally { if (version === loadVersion) loading.value = false }
}
watch([page, search, partyFilter, hideSettled], load)
watch([partyFilter, hideSettled, currencyView], loadSummary)
watch([search, partyFilter, hideSettled], () => { page.value = 1 })
let partyVersion = 0
watch(partySearch, async (value) => {
  const version = ++partyVersion
  try { const result = await service.parties(value); if (version === partyVersion) parties.value = result } catch (e: any) { toast.add({ title: 'No se pudieron buscar terceros', description: e?.data?.message, color: 'error' }) }
})
watch(form, () => { preview.value = null }, { deep: true })
async function simulate() {
  if (saving.value) return
  saving.value = true
  try { preview.value = await service.simulate({ capital_amount: form.capital_amount, start_date: form.start_date, first_due_date: form.first_due_date, installments: form.installments, interval_months: form.interval_months, interest_mode: form.interest_mode, interest_value: form.interest_mode === 'NONE' ? 0 : form.interest_value, interest_frequency: form.interest_frequency }) }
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
async function createDirect() {
  if (saving.value || !canCreateDirect.value || !form.party_id || !form.name.trim()) return
  saving.value = true
  try {
    const created = await service.create({ ...form, interest_value: form.interest_mode === 'NONE' ? 0 : form.interest_value })
    modal.value = false
    const detailPath = `/erp/treasury/creditors/${created.id}`
    if (form.origin === 'EXISTING_DEBT' && priorPaymentsExist.value) {
      toast.add({ title: 'Completá los pagos previos', description: 'La deuda quedó lista para registrar. Cargá sus fechas e importes sin generar movimientos de caja o banco.', color: 'info' })
      await navigateTo({ path: detailPath, query: { action: 'activate' } })
      return
    }
    try {
      await service.activate(created.id, { opening_payments: [] })
      toast.add({ title: 'Deuda creada', description: form.origin === 'NEW_FUNDS' ? 'La deuda quedó registrada. El ingreso en caja o banco se carga desde el detalle.' : 'La deuda quedó registrada y ya podés consultar sus cuotas.', color: 'success' })
      await navigateTo(detailPath)
    } catch (activationError: any) {
      toast.add({ title: 'La deuda se creó como propuesta', description: activationError?.data?.message ?? 'No se pudo completar el registro. Continuá desde el detalle del préstamo.', color: 'warning' })
      await navigateTo({ path: detailPath, query: { action: 'activate' } })
    }
  } catch (e: any) {
    toast.add({ title: 'No se pudo crear la deuda', description: e?.data?.message, color: 'error' })
  } finally { saving.value = false }
}
async function submitLoanForm() {
  if (modalMode.value === 'direct') await createDirect()
  else await save()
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
function creditorCreated(party: any) {
  parties.value = [party, ...parties.value.filter(p => p.id !== party.id)]
  toast.add({ title: 'Acreedor creado', description: 'Ya podés seleccionarlo al simular un préstamo.', color: 'success' })
}
onMounted(async () => {
  await Promise.all([load(), loadSummary()])
  try { await initCurrencies(); parties.value = await service.parties() } catch (e: any) { toast.add({ title: 'No se pudieron cargar las opciones', description: e?.data?.message, color: 'error' }) }
})
</script>

<template>
  <div class="flex flex-col gap-5">
    <AppPageHeader title="Acreedores y préstamos" description="Deudas, condiciones y devoluciones por acreedor." :links="headerLinks" />
    <UAlert v-if="error" :title="error" color="error" />
    <div class="flex flex-col gap-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div><h2 class="font-semibold">Deuda total acordada <span v-if="summaryLoading" class="text-xs font-normal text-muted">· Actualizando</span></h2><p class="text-xs text-muted">{{ currencyView === 'USD' ? 'Convertida según la cotización histórica de cada componente de la deuda.' : 'Capital más intereses acordados, separado por moneda.' }}</p></div>
        <CurrentAccountCurrencySwitch v-model="currencyView" native-label="Moneda original" />
      </div>
      <UAlert v-if="currencyView === 'USD' && missingHistoricalRates > 0" color="warning" variant="soft" title="Faltan cotizaciones históricas" :description="`No se pueden convertir ${missingHistoricalRates} acciones a dólares. Revisá las cotizaciones de las fechas correspondientes.`" />
      <div v-if="summary.length" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <UCard v-for="bucket in summary" :key="bucket.currency_code" class="overflow-hidden border-primary/25 bg-primary/5" :ui="{ body: 'p-4' }">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-xs font-semibold uppercase tracking-wide text-muted">Deuda total · {{ bucket.currency_code }}</p>
              <strong class="mt-1 block text-2xl tabular-nums">{{ bucket.total_debt == null ? 'No disponible' : money(bucket.total_debt, bucket.currency_code) }}</strong>
              <p class="mt-2 text-xs text-muted">Capital {{ bucket.capital_total == null ? '—' : money(bucket.capital_total, bucket.currency_code) }} · Intereses {{ bucket.interest_total == null ? '—' : money(bucket.interest_total, bucket.currency_code) }}</p>
            </div>
            <span class="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"><UIcon name="i-lucide-users-round" class="size-4" />{{ bucket.creditor_count }} {{ Number(bucket.creditor_count) === 1 ? 'acreedor' : 'acreedores' }}</span>
          </div>
        </UCard>
      </div>
      <p v-else class="text-sm text-muted">No hay deudas registradas para este filtro.</p>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-default bg-elevated/20 px-3 py-2">
      <p class="text-xs text-muted">Los totales no descuentan pagos ni representan el saldo pendiente actual. El resumen cuenta acreedores únicos por moneda.</p>
      <USwitch v-model="hideSettled" label="Ocultar deudas saldadas" />
    </div>
    <p class="text-xs text-muted">La tabla muestra el capital original, el total acordado, lo pagado, el saldo pendiente y la fecha del último pago. Usá <strong>Filtros</strong> para elegir el acreedor. Las simulaciones y los ingresos pendientes no se suman al resumen.</p>
    <AsteriskTable v-model:page="page" v-model:search="search" v-model:filters="tableFilters" :data="rows" :columns="columns" :loading="loading" server-side :page-size="25" :total-rows="total" storage-key="creditor-loans" search-placeholder="Buscar por descripción del préstamo" :on-row-click="(row: any) => navigateTo(`/erp/treasury/creditors/${row.id}`)" />

    <UModal v-model:open="modal" :title="modalMode === 'direct' ? 'Crear deuda' : 'Simular préstamo'" :description="modalMode === 'direct' ? 'Registrá el acuerdo directamente, sin guardar una simulación intermedia.' : 'Compará una propuesta antes de registrar la deuda. Podés agregar los intereses ahora o después.'" :ui="{ content: 'sm:max-w-5xl' }">
      <template #body>
        <form class="flex flex-col gap-5" @submit.prevent="submitLoanForm">
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField label="Parte interesada" required><div class="flex gap-2"><USelectMenu v-model="form.party_id" v-model:search-term="partySearch" :items="partyOptions" value-key="value" ignore-filter placeholder="Buscar un tercero existente" class="w-full" /><UButton v-if="isOwner || hasPermission('business_parties.create')" icon="i-lucide-plus" aria-label="Crear parte interesada" variant="outline" @click="() => { partyModal = true }" /></div><p class="mt-1 text-xs text-muted">Puede ser un socio, proveedor u otro tercero. Se agrega el rol Acreedor a su misma ficha.</p></UFormField>
            <UFormField label="Descripción" required><UInput v-model="form.name" maxlength="150" class="w-full" required /></UFormField>
            <UFormField :label="form.origin === 'EXISTING_DEBT' ? 'Capital original de la deuda' : 'Capital a recibir'" required><UInput v-model.number="form.capital_amount" type="number" min="0.01" step="0.01" class="w-full" required /><p v-if="form.origin === 'EXISTING_DEBT'" class="mt-1 text-xs text-muted">Al registrar, vas a poder indicar las cuotas o el importe que ya pagaste para calcular el saldo restante.</p></UFormField>
            <UFormField label="Moneda"><USelect v-model="form.currency_code" :items="currencies" value-key="value" class="w-full" /></UFormField>
            <UFormField label="Origen"><USelect v-model="form.origin" :items="[{ label: 'Deuda que ya existía (sin mover fondos)', value: 'EXISTING_DEBT' }, { label: 'Dinero nuevo a recibir en caja / banco', value: 'NEW_FUNDS' }]" value-key="value" class="w-full" /></UFormField>
            <UFormField label="Fecha de inicio"><UInput v-model="form.start_date" type="date" class="w-full" required /></UFormField>
            <UFormField label="Primer vencimiento"><UInput v-model="form.first_due_date" type="date" :min="form.start_date" class="w-full" required /></UFormField>
            <UFormField label="Cantidad de cuotas"><UInput v-model.number="form.installments" type="number" min="1" max="360" class="w-full" required /></UFormField>
            <UFormField label="Frecuencia de cuotas"><USelect v-model="form.interval_months" :items="[{ label: 'Mensual', value: 1 }, { label: 'Bimestral', value: 2 }, { label: 'Trimestral', value: 3 }, { label: 'Semestral', value: 6 }, { label: 'Anual', value: 12 }]" value-key="value" class="w-full" /></UFormField>
            <UFormField label="Intereses"><div class="flex items-center gap-1"><USelect v-model="form.interest_mode" :items="modes" value-key="value" class="min-w-0 flex-1" /><UPopover :ui="{ content: 'w-80' }"><UButton icon="i-lucide-circle-help" color="neutral" variant="ghost" size="xs" aria-label="Cómo se calculan los intereses" /><template #content><div class="flex flex-col gap-2 p-3 text-sm"><p>La tasa ingresada corresponde a la frecuencia elegida: mensual, bimestral o anual.</p><p>El interés simple de cada cuota se calcula sobre el capital base × tasa por período ÷ 100 × períodos transcurridos. Los períodos se prorratean según la fecha de vencimiento y la frecuencia. No hay capitalización.</p><p>Ejemplo: $100.000 al 10% anual con vencimiento dentro de un año suma $10.000 de interés. Si configurás una sola cuota anual, devuelve el capital más ese interés en la fecha indicada.</p></div></template></UPopover></div></UFormField>
            <UFormField v-if="form.interest_mode !== 'NONE'" :label="form.interest_mode === 'FIXED' ? 'Importe total de intereses' : 'Tasa por período (%)'"><UInput v-model.number="form.interest_value" type="number" min="0" step="0.01" class="w-full" /></UFormField>
            <UFormField v-if="['ORIGINAL_CAPITAL', 'OUTSTANDING_CAPITAL'].includes(form.interest_mode)" label="Frecuencia de la tasa"><USelect v-model="form.interest_frequency" :items="interestFrequencyItems" value-key="value" class="w-full" /></UFormField>
            <UFormField label="Notas"><UTextarea v-model="form.notes" maxlength="2000" class="w-full" /></UFormField>
          </div>
          <div v-if="form.interest_mode !== 'NONE'" class="rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm"><p>Interés {{ form.interest_mode === 'FIXED' ? 'pactado' : 'estimado' }}: <strong>{{ money(estimatedInterest, form.currency_code) }}</strong></p><p>Capital más intereses: <strong>{{ money(Number(form.capital_amount) + estimatedInterest, form.currency_code) }}</strong></p><p v-if="['ORIGINAL_CAPITAL', 'OUTSTANDING_CAPITAL'].includes(form.interest_mode)" class="mt-1 text-xs text-muted">La tasa {{ form.interest_frequency === 'ANNUAL' ? 'anual' : form.interest_frequency === 'BIMONTHLY' ? 'bimestral' : 'mensual' }} se prorratea por el tiempo hasta cada vencimiento. El primer período se calcula desde la fecha de inicio hasta el primer vencimiento.</p></div>
          <p class="text-xs text-muted">El capital se amortiza en partes iguales. El interés es simple, sin capitalización automática. Al activar, los intereses iniciales pasan a formar parte de la deuda acordada.</p>
          <template v-if="modalMode === 'simulate'">
            <UButton label="Calcular proyección" icon="i-lucide-calculator" variant="outline" :loading="saving" class="self-start" @click="simulate" />
            <template v-if="preview"><p class="font-semibold">Capital {{ money(preview.capital, form.currency_code) }} + intereses {{ money(preview.interest, form.currency_code) }} = {{ money(preview.total, form.currency_code) }}</p><AsteriskTable :data="preview.installments" :columns="previewColumns" :page-size="12" storage-key="creditor-simulation" /></template>
          </template>
          <div v-else class="flex flex-col gap-3 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm">
            <p>Se calcularán las cuotas y la deuda quedará registrada al guardar.</p>
            <USwitch v-if="form.origin === 'EXISTING_DEBT'" v-model="priorPaymentsExist" label="Esta deuda ya tuvo pagos previos" />
            <p v-if="form.origin === 'EXISTING_DEBT' && priorPaymentsExist" class="text-xs text-muted">Después de crearla, vas a cargar cada pago previo con su fecha e importe para calcular el saldo correcto. No se generan movimientos de caja ni banco.</p>
            <p v-else-if="form.origin === 'NEW_FUNDS'" class="text-xs text-muted">El ingreso real en caja o banco se registra por separado desde el detalle de la deuda.</p>
          </div>
          <div class="flex justify-end gap-2"><UButton label="Cerrar" variant="ghost" @click="() => { modal = false }" /><UButton v-if="modalMode === 'simulate'" type="submit" label="Guardar simulación" :loading="saving" :disabled="!preview || !form.party_id || !form.name.trim()" /><UButton v-else type="submit" label="Crear deuda" icon="i-lucide-circle-plus" :loading="saving" :disabled="!canCreateDirect || !form.party_id || !form.name.trim()" /></div>
        </form>
      </template>
    </UModal>
    <BusinessPartyModal v-model:open="partyModal" @success="partyCreated" />
    <BusinessPartyModal v-if="creditorModal" v-model:open="creditorModal" :allowed-types="['CREDITOR']" header-title="Nuevo acreedor" @success="creditorCreated" />
  </div>
</template>
