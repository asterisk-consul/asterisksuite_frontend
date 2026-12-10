<script setup lang="ts">
import { useFinancialInvestmentsService } from '~/modulos/erp/financial-investments/financial-investments.service'
import { useBankAccounts } from '~/modulos/erp/bank-accounts/composables/useBankAccounts'
import BankAccountBalanceSelect from '~/modulos/erp/bank-accounts/components/BankAccountBalanceSelect.vue'

definePageMeta({ middleware: ['auth'] })

type PortfolioStatusFilter = 'OPEN' | 'MATURED' | 'DRAFT' | 'CLOSED' | 'ALL'

const service = useFinancialInvestmentsService()
const { bankAccounts, init: initBanks } = useBankAccounts()
const toast = useToast()
const loading = ref(true)
const saving = ref(false)
const rows = ref<any[]>([])
const summary = ref<any>({ by_currency: [], upcoming_maturities: [] })
const modalOpen = ref(false)
const statusFilter = ref<PortfolioStatusFilter>('OPEN')
const investmentTypeFilter = ref('ALL')
const currencyFilter = ref('ALL')
const searchQuery = ref('')
const loadError = ref('')

const today = () => new Date().toISOString().slice(0, 10)
const form = reactive<any>({ type: 'FIXED_TERM', name: '', institution_name: '', currency_code: 'ARS', source_bank_account_id: '', destination_bank_account_id: '', capital_amount: null, start_date: today(), maturity_date: '', annual_nominal_rate: null, day_count_basis: 365, liquidity_type: 'NON_CANCELABLE', early_cancel_available_from: '', early_cancel_annual_rate: null, initial_unit_value: null, units: null, auto_renew: false, reference: '', notes: '' })

const money = (value: any, currency = 'ARS') => new Intl.NumberFormat('es-AR', { style: 'currency', currency }).format(Number(value || 0))
const dateLabel = (value?: string) => value ? new Date(value).toLocaleDateString('es-AR', { timeZone: 'UTC' }) : 'Sin vencimiento'
const typeLabel = (type: string) => ({ FIXED_TERM: 'Plazo fijo', INVESTMENT_FUND: 'Fondo / FIMA', OTHER: 'Otra inversión' }[type] || type)
const statusLabel = (status: string, type: string) => ({ DRAFT: 'Borrador', ACTIVE: 'Activa', MATURED_PENDING_SETTLEMENT: 'Vencida por liquidar', REDEMPTION_REQUESTED: 'Rescate solicitado', REDEEMED: type === 'FIXED_TERM' ? 'Liquidada' : 'Rescatada', RENEWED: 'Renovada', CANCELLED: 'Cancelada' }[status] || status)
const statusColor = (status: string) => status === 'ACTIVE' ? 'success' : status === 'MATURED_PENDING_SETTLEMENT' ? 'warning' : status === 'CANCELLED' ? 'error' : 'neutral'
const availableBankAccounts = computed(() => bankAccounts.value.filter(account => account.active && account.currency_code === form.currency_code))
const currencyOptions = computed(() => [...new Set(rows.value.map(row => row.currency_code).filter(Boolean))].sort().map(value => ({ label: value, value })))

const statusCounts = computed(() => {
  const visibleStatus = (row: any) => row.display_status || row.status
  return {
    OPEN: rows.value.filter(row => ['ACTIVE', 'MATURED_PENDING_SETTLEMENT', 'REDEMPTION_REQUESTED'].includes(visibleStatus(row))).length,
    MATURED: rows.value.filter(row => visibleStatus(row) === 'MATURED_PENDING_SETTLEMENT').length,
    DRAFT: rows.value.filter(row => visibleStatus(row) === 'DRAFT').length,
    CLOSED: rows.value.filter(row => ['REDEEMED', 'RENEWED', 'CANCELLED'].includes(visibleStatus(row))).length,
    ALL: rows.value.length
  }
})

const filtered = computed(() => {
  const query = searchQuery.value.trim().toLocaleLowerCase('es-AR')
  return rows.value.filter(row => {
    const status = row.display_status || row.status
    const isOpen = ['ACTIVE', 'MATURED_PENDING_SETTLEMENT', 'REDEMPTION_REQUESTED'].includes(status)
    const isClosed = ['REDEEMED', 'RENEWED', 'CANCELLED'].includes(status)
    if (statusFilter.value === 'OPEN' && !isOpen) return false
    if (statusFilter.value === 'MATURED' && status !== 'MATURED_PENDING_SETTLEMENT') return false
    if (statusFilter.value === 'DRAFT' && status !== 'DRAFT') return false
    if (statusFilter.value === 'CLOSED' && !isClosed) return false
    if (investmentTypeFilter.value !== 'ALL' && row.type !== investmentTypeFilter.value) return false
    if (currencyFilter.value !== 'ALL' && row.currency_code !== currencyFilter.value) return false
    if (query && ![row.name, row.institution_name, row.source_bank_account?.bank_name, row.source_bank_account?.name]
      .some(value => String(value || '').toLocaleLowerCase('es-AR').includes(query))) return false
    return true
  })
})

const upcomingMaturities = computed(() => (summary.value.upcoming_maturities || []).slice(0, 4))
const expectedUnits = computed(() => form.type === 'INVESTMENT_FUND' && form.capital_amount && form.initial_unit_value ? Number(form.capital_amount) / Number(form.initial_unit_value) : 0)
const fixedTermDays = computed(() => {
  if (!form.start_date || !form.maturity_date) return 0
  return Math.max(0, Math.round((new Date(`${form.maturity_date}T00:00:00Z`).getTime() - new Date(`${form.start_date}T00:00:00Z`).getTime()) / 86400000))
})
const expectedFixedTermInterest = computed(() => {
  if (!form.capital_amount || !form.annual_nominal_rate || !fixedTermDays.value) return 0
  return Number(form.capital_amount) * (Number(form.annual_nominal_rate) / 100) * fixedTermDays.value / Number(form.day_count_basis || 365)
})
const expectedFixedTermTotal = computed(() => Number(form.capital_amount || 0) + expectedFixedTermInterest.value)
const canSubmit = computed(() => {
  if (!form.name || !form.source_bank_account_id || !Number(form.capital_amount)) return false
  if (form.type === 'FIXED_TERM') {
    const baseComplete = Boolean(form.maturity_date && fixedTermDays.value > 0 && Number(form.annual_nominal_rate) >= 0)
    return form.liquidity_type === 'PRE_CANCELABLE'
      ? baseComplete && Boolean(form.early_cancel_available_from) && Number(form.early_cancel_annual_rate) >= 0
      : baseComplete
  }
  if (form.type === 'INVESTMENT_FUND') return Number(form.initial_unit_value) > 0
  return true
})

const load = async () => {
  loading.value = true
  loadError.value = ''
  try {
    ;[rows.value, summary.value] = await Promise.all([service.findAll(), service.summary()])
  } catch (error: any) {
    loadError.value = error?.data?.message || error?.message || 'No se pudo cargar la cartera de inversiones.'
  } finally {
    loading.value = false
  }
}

const openCreate = () => {
  Object.assign(form, { type: 'FIXED_TERM', name: '', institution_name: '', currency_code: 'ARS', source_bank_account_id: '', destination_bank_account_id: '', capital_amount: null, start_date: today(), maturity_date: '', annual_nominal_rate: null, day_count_basis: 365, liquidity_type: 'NON_CANCELABLE', early_cancel_available_from: '', early_cancel_annual_rate: null, initial_unit_value: null, units: null, auto_renew: false, reference: '', notes: '' })
  modalOpen.value = true
}

watch(() => form.source_bank_account_id, id => { if (id && !form.destination_bank_account_id) form.destination_bank_account_id = id })
watch(() => form.type, type => {
  if (type === 'FIXED_TERM') { form.initial_unit_value = null; form.units = null }
  if (type === 'INVESTMENT_FUND') { form.maturity_date = ''; form.annual_nominal_rate = null; form.auto_renew = false }
})
watch(() => form.liquidity_type, type => { if (type === 'NON_CANCELABLE') { form.early_cancel_available_from = ''; form.early_cancel_annual_rate = null } })

const save = async () => {
  if (saving.value) return
  saving.value = true
  try {
    const investment = await service.create({ ...form, units: form.type === 'INVESTMENT_FUND' ? (form.units || expectedUnits.value) : undefined, maturity_date: form.type === 'FIXED_TERM' ? form.maturity_date : undefined, annual_nominal_rate: form.type === 'FIXED_TERM' ? form.annual_nominal_rate : undefined, initial_unit_value: form.type === 'INVESTMENT_FUND' ? form.initial_unit_value : undefined })
    const account = investment.source_bank_account
    const debit = money(investment.capital_amount, investment.currency_code)
    toast.add({
      title: 'Inversión constituida',
      description: account
        ? `${account.name} · Débito ${debit} · Saldo disponible ${money(account.balance, account.currency_code)}`
        : `Se debitaron ${debit} de la cuenta de origen.`,
      color: 'success',
      actions: [{ label: 'Ver cuenta de origen', to: `/erp/treasury/bank-accounts/${investment.source_bank_account_id}` }]
    })
    modalOpen.value = false
    await Promise.allSettled([load(), initBanks()])
  } catch (error: any) {
    toast.add({ title: 'No se pudo constituir', description: error?.data?.message || error?.message, color: 'error' })
  } finally {
    saving.value = false
  }
}

onMounted(async () => { await Promise.all([initBanks(), load()]) })
</script>

<template>
  <UPage>
    <div class="flex flex-col gap-5">
    <AppPageHeader title="Inversiones" description="Controlá capital, rendimientos y vencimientos de tu cartera.">
      <template #links>
        <UButton data-global-create-shortcut class="group/create" icon="i-lucide-plus" label="Nueva inversión" aria-keyshortcuts="Alt+N" @click="openCreate">
          <template #trailing><KeyboardShortcutHint :keys="['Alt', 'N']" size="2xs" reveal-on-hover /></template>
        </UButton>
      </template>
    </AppPageHeader>

    <div :class="upcomingMaturities.length ? 'grid gap-4 xl:grid-cols-[minmax(20rem,0.9fr)_minmax(0,1.6fr)]' : 'grid gap-4'">
      <section aria-label="Resumen de inversiones" class="grid content-start gap-3">
      <div v-for="item in summary.by_currency" :key="item.currency_code" class="relative overflow-hidden rounded-xl border border-default bg-elevated p-4">
        <div class="absolute inset-y-0 left-0 w-1 bg-primary" />
        <div class="flex items-start justify-between gap-3 pl-1">
          <div>
            <p class="text-xs font-medium uppercase tracking-wide text-muted">Valor actual · {{ item.currency_code }}</p>
            <p class="mt-1 text-2xl font-semibold tabular-nums">{{ money(item.current_value, item.currency_code) }}</p>
          </div>
          <UBadge :label="`${item.count} ${item.count === 1 ? 'inversión' : 'inversiones'}`" color="neutral" variant="subtle" />
        </div>
        <div class="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-default pt-2 pl-1 text-sm">
          <span class="text-muted">Capital {{ money(item.capital, item.currency_code) }}</span>
          <span :class="Number(item.accrued_return) >= 0 ? 'text-success' : 'text-error'">Rendimiento {{ money(item.accrued_return, item.currency_code) }}</span>
        </div>
      </div>
      <div v-if="!summary.by_currency?.length && !loading" class="rounded-xl border border-dashed border-default bg-elevated/40 p-4">
        <p class="font-medium">Todavía no hay inversiones activas</p>
        <p class="mt-1 text-sm text-muted">Cuando constituyas una, vas a ver acá el capital y su valor actualizado.</p>
      </div>
      <div v-if="loading && !summary.by_currency?.length" class="rounded-xl border border-default bg-elevated p-4">
        <USkeleton class="h-7 w-56" /><USkeleton class="mt-3 h-4 w-72" />
      </div>
      </section>

    <section v-if="upcomingMaturities.length" class="rounded-xl border border-default bg-default p-4">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="font-semibold">Vencimientos y liquidaciones</h2>
          <p class="text-sm text-muted">Plazos fijos próximos o pendientes de liquidación.</p>
        </div>
        <UBadge :label="`${upcomingMaturities.length} para revisar`" color="warning" variant="subtle" />
      </div>
      <div class="grid gap-2 sm:grid-cols-2">
        <NuxtLink v-for="item in upcomingMaturities" :key="item.id" :to="`/erp/treasury/investments/${item.id}`" class="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-default bg-elevated px-3 py-2 transition hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-primary">
          <div class="min-w-0">
            <p class="truncate text-sm font-medium">{{ item.name }}</p>
            <p class="text-xs text-muted">{{ dateLabel(item.maturity_date) }}<span v-if="item.days_remaining != null"> · {{ item.days_remaining === 0 ? 'vencido' : `${item.days_remaining} días` }}</span></p>
          </div>
          <span class="shrink-0 text-sm font-semibold tabular-nums">{{ money(item.current_value, item.currency_code) }}</span>
        </NuxtLink>
      </div>
    </section>
    </div>

    <section class="overflow-hidden rounded-xl border border-default bg-default">
      <div class="flex flex-col gap-3 border-b border-default p-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div class="flex items-center gap-2">
            <h2 class="text-lg font-semibold">Cartera</h2>
            <UBadge :label="`${filtered.length} ${filtered.length === 1 ? 'resultado' : 'resultados'}`" color="neutral" variant="subtle" />
          </div>
          <p class="text-sm text-muted">Filtrá por estado, tipo y moneda.</p>
        </div>
        <div class="grid gap-2 sm:grid-cols-2 lg:w-[39rem] lg:grid-cols-[minmax(12rem,1fr)_11rem_10rem]">
          <UInput v-model="searchQuery" icon="i-lucide-search" placeholder="Buscar inversión…" aria-label="Buscar inversión por nombre o institución" class="sm:col-span-2 lg:col-span-1" />
          <USelect v-model="investmentTypeFilter" :items="[{label:'Todos los tipos',value:'ALL'},{label:'Plazo fijo',value:'FIXED_TERM'},{label:'Fondo / FIMA',value:'INVESTMENT_FUND'},{label:'Otros',value:'OTHER'}]" value-key="value" aria-label="Filtrar por tipo de inversión" />
          <USelect v-model="currencyFilter" :items="[{label:'Todas las monedas',value:'ALL'}, ...currencyOptions]" value-key="value" aria-label="Filtrar por moneda" />
        </div>
      </div>

      <div class="flex gap-1 overflow-x-auto border-b border-default px-4" role="group" aria-label="Filtrar cartera por estado">
        <UButton v-for="item in [
          { value: 'OPEN', label: 'Pendientes' },
          { value: 'MATURED', label: 'Vencidas' },
          { value: 'DRAFT', label: 'Borradores' },
          { value: 'CLOSED', label: 'Cerradas' },
          { value: 'ALL', label: 'Todas' }
        ]" :key="item.value" :label="`${item.label} · ${statusCounts[item.value as PortfolioStatusFilter]}`" size="sm" class="rounded-none border-b-2 px-3" :class="statusFilter === item.value ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-highlighted'" variant="ghost" :aria-pressed="statusFilter === item.value" @click="statusFilter = item.value as PortfolioStatusFilter" />
      </div>

      <div v-if="loading" class="grid gap-3 p-4 xl:grid-cols-2">
        <div v-for="n in 4" :key="n" class="rounded-lg border border-default p-4"><USkeleton class="h-5 w-2/3" /><USkeleton class="mt-3 h-4 w-1/3" /><USkeleton class="mt-5 h-12 w-full" /></div>
      </div>
      <div v-else-if="loadError" class="m-4 flex flex-wrap items-center justify-between gap-3">
        <UAlert class="min-w-0 flex-1" title="No se pudo cargar la cartera" :description="loadError" color="error" variant="subtle" />
        <UButton label="Reintentar" icon="i-lucide-refresh-cw" variant="outline" @click="load" />
      </div>
      <div v-else-if="filtered.length" class="grid gap-3 p-4 xl:grid-cols-2">
        <NuxtLink v-for="row in filtered" :key="row.id" :to="`/erp/treasury/investments/${row.id}`" class="group block rounded-xl border border-default bg-elevated/60 p-4 transition hover:border-primary/50 hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <strong class="truncate text-base">{{ row.name }}</strong>
                <UBadge :label="typeLabel(row.type)" color="neutral" variant="subtle" />
                <UBadge :label="statusLabel(row.display_status || row.status, row.type)" :color="statusColor(row.display_status || row.status)" variant="subtle" />
              </div>
              <p class="mt-1 truncate text-sm text-muted">{{ row.institution_name || row.source_bank_account?.bank_name || 'Sin institución' }}<span v-if="row.source_bank_account?.name"> · {{ row.source_bank_account.name }}</span></p>
            </div>
            <UIcon name="i-lucide-arrow-up-right" class="mt-1 shrink-0 text-muted transition group-hover:text-primary" />
          </div>
          <div class="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-default pt-3 sm:grid-cols-4">
            <div><p class="text-xs text-muted">Capital</p><strong class="text-sm tabular-nums">{{ money(row.capital_amount, row.currency_code) }}</strong></div>
            <div><p class="text-xs text-muted">Valor actual</p><strong class="text-sm tabular-nums">{{ money(row.current_value, row.currency_code) }}</strong></div>
            <div><p class="text-xs text-muted">Rendimiento</p><strong class="text-sm tabular-nums" :class="Number(row.accrued_return) >= 0 ? 'text-success' : 'text-error'">{{ money(row.accrued_return, row.currency_code) }}</strong></div>
            <div><p class="text-xs text-muted">{{ row.type === 'FIXED_TERM' ? 'Vencimiento' : row.type === 'INVESTMENT_FUND' ? 'Última valuación' : 'Inicio' }}</p><strong class="text-sm">{{ dateLabel(row.type === 'FIXED_TERM' ? row.maturity_date : row.type === 'INVESTMENT_FUND' ? row.current_unit_value_date : row.start_date) }}</strong></div>
          </div>
        </NuxtLink>
      </div>
      <div v-else class="px-4 py-12 text-center">
        <UIcon name="i-lucide-search-x" class="mx-auto size-8 text-muted" />
        <h3 class="mt-3 font-semibold">No encontramos inversiones con esos filtros</h3>
        <p class="mt-1 text-sm text-muted">Probá cambiar el estado, el tipo, la moneda o el texto de búsqueda.</p>
        <UButton label="Limpiar filtros" variant="ghost" size="sm" class="mt-3" @click="searchQuery = ''; investmentTypeFilter = 'ALL'; currencyFilter = 'ALL'; statusFilter = 'ALL'" />
      </div>
    </section>

    <UModal v-model:open="modalOpen" title="Nueva inversión" description="La confirmación debitará el capital de la cuenta bancaria." :ui="{ content: 'sm:max-w-4xl' }">
      <template #body><div class="space-y-5">
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField label="Tipo" required><USelect v-model="form.type" :items="[{label:'Plazo fijo',value:'FIXED_TERM'},{label:'Fondo / FIMA',value:'INVESTMENT_FUND'}]" value-key="value" class="w-full"/></UFormField>
          <UFormField label="Nombre" required><UInput v-model="form.name" placeholder="Ej. Plazo fijo Banco Nación" class="w-full"/></UFormField>
          <UFormField label="Institución"><UInput v-model="form.institution_name" class="w-full"/></UFormField>
          <UFormField label="Moneda" required><USelect v-model="form.currency_code" :items="['ARS','USD','EUR']" class="w-full"/></UFormField>
          <UFormField label="Cuenta de origen" description="De aquí se debita el capital al constituir la inversión." class="min-w-0" required>
            <BankAccountBalanceSelect v-model="form.source_bank_account_id" :accounts="availableBankAccounts" />
          </UFormField>
          <UFormField label="Cuenta de acreditación" description="Recibe el dinero al liquidar o rescatar." class="min-w-0">
            <BankAccountBalanceSelect v-model="form.destination_bank_account_id" :accounts="availableBankAccounts" />
          </UFormField>
          <UFormField label="Capital" required><UInput v-model.number="form.capital_amount" type="number" min="0" step="0.01" class="w-full"/></UFormField>
          <UFormField label="Fecha de constitución" required><UInput v-model="form.start_date" type="date" class="w-full"/></UFormField>
        </div>
        <div v-if="form.type === 'FIXED_TERM'" class="space-y-4 rounded-xl border border-default bg-elevated/70 p-4 sm:p-5">
          <div class="flex items-start gap-3 rounded-lg border border-info/20 bg-info/5 px-3 py-2.5">
            <UIcon name="i-lucide-calculator" class="mt-0.5 size-4 shrink-0 text-info" />
            <div><p class="text-sm font-medium">Tasa según el certificado del banco</p><p class="text-xs text-muted">Ingresá la TNA como porcentaje (por ejemplo, 35) y usá la base de cálculo informada.</p></div>
          </div>

          <div class="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <UFormField label="Fecha de vencimiento" description="Posterior a la constitución" required><UInput v-model="form.maturity_date" type="date" :min="form.start_date" class="w-full"/></UFormField>
            <UFormField label="TNA informada (%)" description="Porcentaje anual · ej. 35" required><UInput v-model.number="form.annual_nominal_rate" type="number" step="0.0001" placeholder="35" class="w-full"/></UFormField>
            <UFormField label="Base de cálculo" description="Elegí 360 o 365 días"><USelect v-model="form.day_count_basis" :items="[{label:'365 días',value:365},{label:'360 días',value:360}]" value-key="value" class="w-full"/></UFormField>
          </div>

          <div class="grid items-stretch gap-3 lg:grid-cols-2">
            <UFormField label="Disponibilidad del dinero" class="min-w-0"><USelect v-model="form.liquidity_type" :items="[{label:'Tradicional · al vencimiento',value:'NON_CANCELABLE'},{label:'Precancelable · permite retiro anticipado',value:'PRE_CANCELABLE'}]" value-key="value" class="w-full"/></UFormField>
            <div class="flex min-h-[4.25rem] items-center justify-between gap-4 rounded-lg border border-default bg-default px-3 py-2">
              <div><p class="text-sm font-medium">Renovación automática</p><p class="text-xs text-muted">Según lo informado por el banco</p></div>
              <USwitch v-model="form.auto_renew" aria-label="El banco informa renovación automática" />
            </div>
          </div>

          <div v-if="form.liquidity_type === 'PRE_CANCELABLE'" class="space-y-3 rounded-lg border border-warning/30 bg-warning/5 p-3">
            <div class="flex items-start gap-2 text-sm"><UIcon name="i-lucide-circle-alert" class="mt-0.5 size-4 shrink-0 text-warning"/><p>El retiro anticipado usa la TNA de precancelación y el interés acumulado hasta esa fecha. El importe final puede ajustarse a lo informado por el banco.</p></div>
            <div class="grid gap-3 sm:grid-cols-2">
              <UFormField label="Disponible para precancelar desde" description="Fecha mínima del banco" required><UInput v-model="form.early_cancel_available_from" type="date" :min="form.start_date" :max="form.maturity_date" class="w-full"/></UFormField>
              <UFormField label="TNA de precancelación (%)" description="Tasa para un retiro anticipado" required><UInput v-model.number="form.early_cancel_annual_rate" type="number" step="0.0001" class="w-full"/></UFormField>
            </div>
          </div>

          <div v-if="expectedFixedTermInterest" class="grid gap-2 rounded-lg border border-default bg-default p-3 sm:grid-cols-3">
            <div><p class="text-xs text-muted">Duración</p><strong>{{ fixedTermDays }} días</strong></div>
            <div><p class="text-xs text-muted">Interés estimado</p><strong class="text-success">{{ money(expectedFixedTermInterest, form.currency_code) }}</strong></div>
            <div><p class="text-xs text-muted">Valor al vencimiento</p><strong>{{ money(expectedFixedTermTotal, form.currency_code) }}</strong></div>
          </div>
        </div>
        <div v-if="form.type === 'INVESTMENT_FUND'" class="space-y-4 rounded-lg bg-elevated p-4">
          <UAlert icon="i-lucide-info" color="info" variant="subtle" title="Datos de la constancia del fondo" description="Ingresá el valor de cuotaparte informado por el banco. Si dejás vacía la cantidad, se calcula dividiendo el capital por ese valor." />
          <div class="grid gap-4 sm:grid-cols-2"><UFormField label="Valor de cuotaparte informado por el banco" description="Valor correspondiente a la fecha de suscripción" required><UInput v-model.number="form.initial_unit_value" type="number" step="0.00000001" placeholder="Ej. 125,50" class="w-full"/></UFormField><UFormField label="Cuotapartes adquiridas (opcional)" :description="expectedUnits ? `Si lo dejás vacío se guardarán ${expectedUnits.toLocaleString('es-AR', { maximumFractionDigits: 8 })} cuotapartes` : 'Primero ingresá el capital y el valor de cuotaparte'"><UInput v-model.number="form.units" type="number" step="0.00000001" placeholder="Dejar vacío para calcular" class="w-full"/></UFormField></div>
          <div v-if="expectedUnits" class="flex items-center justify-between rounded-md border border-default bg-default p-3"><span class="text-sm text-muted">Cálculo automático: capital ÷ valor de cuotaparte</span><strong>{{ expectedUnits.toLocaleString('es-AR', { maximumFractionDigits: 8 }) }} cuotapartes</strong></div>
        </div>
        <div class="grid items-start gap-4 sm:grid-cols-2"><UFormField label="Referencia"><UInput v-model="form.reference" class="w-full"/></UFormField><UFormField label="Notas"><UTextarea v-model="form.notes" :rows="1" class="w-full"/></UFormField></div>
        <div class="flex justify-end gap-2 border-t border-default pt-4"><UButton label="Cancelar" variant="ghost" :disabled="saving" @click="modalOpen=false"/><UButton label="Constituir inversión" :loading="saving" :disabled="saving || !canSubmit" @click="save"/></div>
      </div></template>
    </UModal>
    </div>
  </UPage>
</template>
