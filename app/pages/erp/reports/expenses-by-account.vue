<script setup lang="ts">
import { useCompanyNavigation } from '~/composables/useCompanyNavigation'

definePageMeta({ middleware: ['auth', 'management-reports'] })
useHead({ title: 'Gastos por cuenta consolidado | AsteriskSuite' })

const toast = useToast()
const route = useRoute()
const router = useRouter()
const filtersReady = ref(false)

const dateFrom = ref('')
const dateTo = ref('')
const loading = ref(false)
const exporting = ref<'xlsx' | 'pdf' | null>(null)

interface ExpensePayment {
  id: string
  company_id: string
  company_name: string
  number: number
  date: string
  type: string
  party_name: string | null
  payment_method: string
  amount: number
  currency_code: string
  converted_amount: number | null
  base: number
  net: number
  description: string | null
  reference: string | null
  documents: Array<{ id: string; number: number; type: string; ref: string | null }>
}

interface AccountGroup {
  rubro: string
  code: string
  name: string
  account_type: string
  count: number
  total_por_cuenta: number
  total_neto: number
  by_currency: Record<string, number>
  monthly: Record<string, number>
  monthly_neto: Record<string, number>
  by_company: Record<string, number>
  payments: ExpensePayment[]
}

interface CompanyOption {
  id: string
  name: string
  subdomain: string | null
}

interface MonthlyRow {
  month: string
  total_mensual: number
  total_neto: number
  by_company: Record<string, number>
}

interface RubroRow {
  rubro: string
  count: number
  total_por_cuenta: number
  total_neto: number
}

interface ConsolidatedTotals {
  total_general: number
  total_neto: number
  total_por_cuenta: number
  unassigned: number
  count: number
}

interface ConsolidatedData {
  generated_at: string
  period: { date_from: string | null; date_to: string | null }
  companies: Array<Pick<CompanyOption, 'id' | 'name' | 'subdomain'>>
  accounts: AccountGroup[]
  unassigned: { count: number; total_por_cuenta: number; total_neto: number; payments: ExpensePayment[] }
  monthly: MonthlyRow[]
  rubros: RubroRow[]
  totals: ConsolidatedTotals
  currency_note: string
}

const data = ref<ConsolidatedData | null>(null)
const companies = ref<CompanyOption[]>([])
const selectedCompanyIds = ref<string[]>([])

// Empresas del pedido: Bistro, Condiseño y Avanzia.
const TARGET_SUBDOMAINS = ['avanzia', 'bistro', 'condiseno']

const expanded = ref<Set<string>>(new Set())
const viewExpanded = ref(false)
const viewExpandLabel = computed(() => viewExpanded.value ? 'Salir de la vista expandida' : 'Expandir gastos por cuenta contable')

const { openCompanyPathInNewTab } = useCompanyNavigation()

const exportOptions = computed(() => [
  { label: 'Excel (.xlsx)', icon: 'i-lucide-file-spreadsheet', onSelect: () => void downloadFile('xlsx') },
  { label: 'PDF (.pdf)', icon: 'i-lucide-file-text', onSelect: () => void downloadFile('pdf') },
])

function toggleViewExpanded() {
  viewExpanded.value = !viewExpanded.value
}

function openPaymentDetail(p: ExpensePayment) {
  const isVale = p.type.startsWith('VALE_')
  const path = isVale
    ? '/erp/rrhh/vales'
    : `/erp/treasury/payments/${encodeURIComponent(p.id)}`
  openCompanyPathInNewTab(p.company_id, path)
}

function paymentDetailLabel(p: ExpensePayment) {
  return p.type.startsWith('VALE_')
    ? `Abrir el vale número ${p.number}`
    : `Abrir el pago número ${p.number}`
}

function movementSummary(p: ExpensePayment) {
  const parts: string[] = []
  if (p.description) parts.push(p.description)
  for (const doc of p.documents ?? []) {
    parts.push(`${doc.type} ${doc.number}${doc.ref ? ` (${doc.ref})` : ''}`)
  }
  if (p.reference) parts.push(`Ref. ${p.reference}`)
  return parts.length ? parts.join(' · ') : 'Sin descripción'
}

const METHOD_LABELS: Record<string, string> = {
  CASH: 'Efectivo',
  CHECK: 'Cheque',
  BANK_TRANSFER: 'Transferencia',
  CREDIT_CARD: 'Tarjeta crédito',
  DEBIT_CARD: 'Tarjeta débito',
  VIRTUAL_WALLET: 'Billetera virtual',
}

function fmtMoney(amount?: number | null, currency = 'ARS') {
  if (amount === undefined || amount === null) return '$0'
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount)
}

function fmtDate(d?: string) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function fmtMonth(month: string) {
  return new Date(`${month}-01T00:00:00`).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })
}

function toggleExpand(id: string) {
  if (expanded.value.has(id)) {
    expanded.value.delete(id)
  } else {
    expanded.value.add(id)
  }
}

// --- Asignación / reasignación de cuentas contables ---
interface AccountOption {
  id: string
  code: string
  name: string
  account_type: string
}

type AssignMode = 'unassigned' | 'reassign'

const unassignedExpanded = ref(false)
const selectedUnassigned = ref<Set<string>>(new Set())
const assignOpen = ref(false)
const assigning = ref(false)
const assignCatalogLoading = ref(false)
const assignCatalog = ref<Record<string, AccountOption[]>>({})
const assignPicks = ref<Record<string, string>>({})
const assignMode = ref<AssignMode>('unassigned')
const assignCandidates = ref<ExpensePayment[]>([])
const assignCurrentCodes = ref<Record<string, string>>({})
const assignTitle = ref('Asignar cuenta contable')
const accountSearch = ref('')

function unassignedKey(p: ExpensePayment) {
  return `${p.company_id}:${p.id}`
}

const unassignedList = computed(() => data.value?.unassigned.payments ?? [])
const selectedUnassignedCount = computed(() => selectedUnassigned.value.size)
const allUnassignedSelected = computed(() =>
  unassignedList.value.length > 0 && selectedUnassigned.value.size === unassignedList.value.length,
)
const selectedUnassignedPayments = computed(() =>
  unassignedList.value.filter((p) => selectedUnassigned.value.has(unassignedKey(p))),
)

const filteredAccounts = computed(() => {
  const accounts = data.value?.accounts ?? []
  const q = accountSearch.value.trim().toLowerCase()
  if (!q) return accounts
  return accounts.filter((a) =>
    [a.code, a.name, a.rubro].some((v) => (v ?? '').toLowerCase().includes(q)),
  )
})

const assignSelectedCount = computed(() => assignCandidates.value.length)
const assignSelectedTotal = computed(() =>
  Math.round(assignCandidates.value.reduce((s, p) => s + Number(p.base || p.amount || 0), 0) * 100) / 100,
)
const assignCompanies = computed(() => {
  const map = new Map<string, string>()
  for (const p of assignCandidates.value) map.set(p.company_id, p.company_name)
  return [...map.entries()].map(([id, name]) => ({ id, name }))
})
const assignReady = computed(() =>
  assignCompanies.value.length > 0
  && assignCompanies.value.every((c) => assignPicks.value[c.id]),
)

function toggleUnassignedSelection(p: ExpensePayment) {
  const key = unassignedKey(p)
  const next = new Set(selectedUnassigned.value)
  if (next.has(key)) {
    next.delete(key)
  } else {
    next.add(key)
  }
  selectedUnassigned.value = next
}

function toggleSelectAllUnassigned() {
  selectedUnassigned.value = allUnassignedSelected.value
    ? new Set()
    : new Set(unassignedList.value.map(unassignedKey))
}

function clearUnassignedSelection() {
  selectedUnassigned.value = new Set()
}

function companyAccountOptions(companyId: string) {
  return (assignCatalog.value[companyId] ?? []).map((a) => ({ label: `${a.code} · ${a.name}`, value: a.id }))
}

function countSelectedForCompany(companyId: string) {
  return assignCandidates.value.filter((p) => p.company_id === companyId).length
}

function prefillPicks(codesByCompany: Record<string, string>) {
  const picks: Record<string, string> = {}
  for (const [companyId, code] of Object.entries(codesByCompany)) {
    if (!code) continue
    const match = (assignCatalog.value[companyId] ?? []).find((a) => a.code === code)
    if (match) picks[companyId] = match.id
  }
  for (const companyId of Object.keys(assignCatalog.value)) {
    if (picks[companyId]) continue
    const accounts = assignCatalog.value[companyId] ?? []
    if (accounts.length === 1 && accounts[0]) picks[companyId] = accounts[0].id
  }
  assignPicks.value = picks
}

async function loadAssignCatalog(companyIds: string[]) {
  const groups = await $fetch<Array<{ company_id: string; accounts: AccountOption[] }>>(
    '/api/backend/treasury/expenses-by-account/accounts',
    { params: { company_ids: companyIds.join(',') } },
  )
  const catalog: Record<string, AccountOption[]> = {}
  for (const group of groups) catalog[group.company_id] = group.accounts
  assignCatalog.value = catalog
}

async function openAssignModal(options?: {
  mode?: AssignMode
  payments?: ExpensePayment[]
  currentCodes?: Record<string, string>
  title?: string
}) {
  const mode = options?.mode ?? 'unassigned'
  let payments: ExpensePayment[] = []
  let currentCodes: Record<string, string> = {}

  if (mode === 'unassigned') {
    payments = options?.payments ?? selectedUnassignedPayments.value
    if (!options?.payments?.length && !payments.length) return
  } else {
    payments = options?.payments ?? []
    currentCodes = options?.currentCodes ?? {}
    if (!payments.length) return
  }

  assignMode.value = mode
  assignCandidates.value = payments
  assignCurrentCodes.value = currentCodes
  assignTitle.value = options?.title
    ?? (mode === 'reassign' ? 'Reasignar cuenta contable' : 'Asignar cuenta contable')
  assignOpen.value = true
  assigning.value = false
  assignPicks.value = {}
  assignCatalog.value = {}
  assignCatalogLoading.value = true
  try {
    const companyIds = [...new Set(payments.map((p) => p.company_id))]
    await loadAssignCatalog(companyIds)
    prefillPicks(currentCodes)
  } catch (e: any) {
    toast.add({ title: 'Error al cargar cuentas contables', description: e?.data?.message || e.message, color: 'error', icon: 'i-lucide-alert-circle' })
    assignOpen.value = false
  } finally {
    assignCatalogLoading.value = false
  }
}

function openReassignRow(p: ExpensePayment, currentCode?: string) {
  const codes: Record<string, string> = {}
  if (currentCode) codes[p.company_id] = currentCode
  void openAssignModal({
    mode: 'reassign',
    payments: [p],
    currentCodes: codes,
    title: 'Reasignar cuenta contable',
  })
}

function openReassignGroup(acc: AccountGroup) {
  const codes: Record<string, string> = {}
  for (const p of acc.payments) codes[p.company_id] = acc.code
  void openAssignModal({
    mode: 'reassign',
    payments: [...acc.payments],
    currentCodes: codes,
    title: 'Reasignar cuenta del grupo',
  })
}

async function submitAssign() {
  if (!assignReady.value || assigning.value || !assignCandidates.value.length) return
  assigning.value = true
  try {
    const items = assignCandidates.value.map((p) => ({
      payment_id: p.id,
      company_id: p.company_id,
      account_id: assignPicks.value[p.company_id],
    }))
    const result = await $fetch<{ assigned_count: number; failed: Array<{ payment_id: string; message: string }> }>(
      '/api/backend/treasury/expenses-by-account/assign',
      { method: 'POST', body: { items } },
    )
    if (result.failed.length) {
      toast.add({
        title: `${result.assigned_count} actualizados · ${result.failed.length} con error`,
        description: result.failed[0]?.message,
        color: 'warning',
        icon: 'i-lucide-alert-triangle',
      })
    } else {
      toast.add({
        title: result.assigned_count === 1
          ? 'Movimiento actualizado'
          : `${result.assigned_count} movimientos actualizados`,
        color: 'success',
        icon: 'i-lucide-circle-check',
      })
    }
    assignOpen.value = false
    selectedUnassigned.value = new Set()
    assignCandidates.value = []
    await loadData()
  } catch (e: any) {
    toast.add({ title: 'Error al guardar cuenta', description: e?.data?.message || e.message, color: 'error', icon: 'i-lucide-alert-circle' })
  } finally {
    assigning.value = false
  }
}

const selectedCompanyIdsKey = computed(() => selectedCompanyIds.value.join(','))
const companyOptions = computed(() => companies.value.map((c) => ({ label: c.name, value: c.id })))

function buildParams() {
  const params: Record<string, any> = {}
  if (dateFrom.value) params.date_from = dateFrom.value
  if (dateTo.value) params.date_to = dateTo.value
  params.company_ids = selectedCompanyIdsKey.value
  return params
}

function rubroLink(rubro: string) {
  return { path: '/erp/reports/expenses-by-account-detail', query: { ...filterQuery(), rubro } }
}

function filterQuery() {
  return { date_from: dateFrom.value, date_to: dateTo.value, company_ids: selectedCompanyIdsKey.value }
}

async function saveFilters() {
  await router.replace({ query: { ...route.query, ...filterQuery() } })
}

async function loadData() {
  if (!selectedCompanyIds.value.length) {
    data.value = null
    return
  }
  loading.value = true
  selectedUnassigned.value = new Set()
  try {
    data.value = await $fetch<ConsolidatedData>('/api/backend/treasury/expenses-by-account/consolidated', {
      params: buildParams(),
    })
  } catch (e: any) {
    toast.add({ title: 'Error al cargar reporte', description: e?.data?.message || e.message, color: 'error', icon: 'i-lucide-alert-circle' })
  } finally {
    loading.value = false
  }
}

async function downloadFile(format: 'xlsx' | 'pdf') {
  if (!selectedCompanyIds.value.length) return
  exporting.value = format
  try {
    const blob = await $fetch<Blob>('/api/backend/treasury/expenses-by-account/consolidated/export', {
      params: { ...buildParams(), format },
      responseType: 'blob',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `gastos-por-cuenta-${dateFrom.value || 'inicio'}-${dateTo.value || 'hoy'}.${format}`
    link.click()
    URL.revokeObjectURL(url)
  } catch (e: any) {
    toast.add({ title: 'Error al descargar', description: e?.data?.message || e.message, color: 'error', icon: 'i-lucide-alert-circle' })
  } finally {
    exporting.value = null
  }
}

watch([dateFrom, dateTo, selectedCompanyIdsKey], async () => {
  if (!filtersReady.value) return
  await saveFilters()
  await loadData()
})

onMounted(async () => {
  const now = new Date()
  const first = new Date(now.getFullYear(), now.getMonth(), 1)
  dateFrom.value = typeof route.query.date_from === 'string' ? route.query.date_from : first.toISOString().slice(0, 10)
  dateTo.value = typeof route.query.date_to === 'string' ? route.query.date_to : now.toISOString().slice(0, 10)
  try {
    companies.value = await $fetch<CompanyOption[]>('/api/backend/treasury/expenses-by-account/consolidated/companies')
    const targets = companies.value.filter((c) => c.subdomain && TARGET_SUBDOMAINS.includes(c.subdomain))
    const restoredIds = typeof route.query.company_ids === 'string' ? route.query.company_ids.split(',') : null
    selectedCompanyIds.value = restoredIds
      ? companies.value.filter(c => restoredIds.includes(c.id)).map(c => c.id)
      : targets.map((c) => c.id)
  } catch {
    companies.value = []
  }
  await nextTick()
  filtersReady.value = true
  await saveFilters()
  await loadData()
})
</script>

<template>
  <UPage :class="viewExpanded ? 'fixed inset-0 z-40 m-0 !block h-dvh min-w-0 max-w-none overflow-y-auto overflow-x-clip bg-default px-2 pb-3 pt-2 sm:px-3' : 'mx-auto !block w-0 min-w-full max-w-[1700px] overflow-x-clip px-4 pb-10 sm:px-6'">
    <div :class="viewExpanded ? 'flex min-h-[calc(100dvh-6rem)] flex-col gap-3' : 'flex flex-col gap-5'">
      <AppPageHeader
        title="Gastos por cuenta contable"
        description="Reporte consolidado de Bistro, Condiseño y Avanzia · neto sin impuestos · mes del pago"
        :hide-sidebar-toggle="viewExpanded"
      >
        <template #links>
          <UButton label="Reportes" icon="i-lucide-arrow-left" variant="ghost" to="/erp/reports" />
          <UDropdownMenu :items="exportOptions" :content="{ align: 'end' }">
            <UButton
              label="Descargar"
              icon="i-lucide-download"
              trailing-icon="i-lucide-chevron-down"
              color="neutral"
              variant="outline"
              :loading="!!exporting"
              :disabled="!selectedCompanyIds.length || !!exporting"
              title="Descargar el reporte en Excel o PDF"
            />
          </UDropdownMenu>
          <UButton
            :icon="viewExpanded ? 'i-lucide-minimize-2' : 'i-lucide-maximize-2'"
            color="neutral"
            variant="outline"
            :aria-label="viewExpandLabel"
            :title="viewExpandLabel"
            :aria-pressed="viewExpanded"
            @click="toggleViewExpanded"
          />
        </template>
      </AppPageHeader>

      <!-- Filtros -->
      <UPageCard variant="subtle">
        <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(18rem,2fr)_repeat(2,minmax(11rem,1fr))] xl:items-end">
          <UFormField label="Empresas">
            <USelectMenu
              v-model="selectedCompanyIds"
              :items="companyOptions"
              value-key="value"
              multiple
              searchable
              placeholder="Elegir empresas"
              class="w-full"
              :disabled="loading"
            >
              <template #default>
                <span class="block min-w-0 truncate text-left">{{ selectedCompanyIds.length }} seleccionadas</span>
              </template>
            </USelectMenu>
          </UFormField>
          <UFormField label="Desde">
            <UInput v-model="dateFrom" type="date" class="w-full" :disabled="loading" />
          </UFormField>
          <UFormField label="Hasta">
            <UInput v-model="dateTo" type="date" class="w-full" :disabled="loading" />
          </UFormField>
        </div>
      </UPageCard>

      <div v-if="!selectedCompanyIds.length" class="rounded-lg border border-warning/40 bg-warning/5 px-4 py-3 text-sm text-warning">
        Seleccioná al menos una empresa para ver el reporte consolidado.
      </div>

      <div v-if="loading" class="space-y-2">
        <div v-for="i in 5" :key="i" class="h-14 rounded-lg bg-muted animate-pulse" />
      </div>

      <template v-else-if="data">
      <!-- Totales literales del pedido -->
      <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
        <UCard>
          <div class="text-center">
            <p class="text-xs text-muted">Total general</p>
            <p class="text-2xl font-bold text-primary">{{ fmtMoney(data.totals.total_general) }}</p>
          </div>
        </UCard>
        <UCard>
          <div class="text-center">
            <p class="text-xs text-muted">Total por cuenta</p>
            <p class="text-2xl font-bold">{{ fmtMoney(data.totals.total_por_cuenta) }}</p>
          </div>
        </UCard>
        <UCard>
          <div class="text-center">
            <p class="text-xs text-muted">Total Neto</p>
            <p class="text-2xl font-bold text-success">{{ fmtMoney(data.totals.total_neto) }}</p>
          </div>
        </UCard>
        <UCard>
          <div class="text-center">
            <p class="text-xs text-muted">Cuentas con movimientos</p>
            <p class="text-2xl font-bold">{{ data.accounts.length }}</p>
          </div>
        </UCard>
      </div>

      <!-- Rubros -->
      <UCard v-if="data.rubros.length > 0">
        <template #header>
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-semibold">Rubros</h3>
            <UBadge :label="`${data.rubros.length} rubros`" variant="soft" size="sm" />
          </div>
        </template>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="text-left text-xs text-muted border-b border-default">
                <th class="py-2 pr-4 font-medium">Rubro</th>
                <th class="py-2 pr-4 font-medium text-right">Movimientos</th>
                <th class="py-2 pr-4 font-medium text-right">Total por cuenta</th>
                <th class="py-2 font-medium text-right">Total Neto</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in data.rubros" :key="row.rubro" class="border-b border-default last:border-b-0">
                <td class="py-2 pr-4 font-medium">
                  <UButton
                    :to="rubroLink(row.rubro)"
                    :label="row.rubro"
                    icon="i-lucide-arrow-up-right"
                    variant="link"
                    color="primary"
                    size="xs"
                    class="h-auto max-w-56 justify-start truncate px-0 font-medium"
                  />
                </td>
                <td class="py-2 pr-4 text-right font-mono">{{ row.count }}</td>
                <td class="py-2 pr-4 text-right font-mono">{{ fmtMoney(row.total_por_cuenta) }}</td>
                <td class="py-2 text-right font-mono">{{ fmtMoney(row.total_neto) }}</td>
              </tr>
              <tr class="bg-muted/40 font-semibold">
                <td class="py-2 pr-4">TOTAL GENERAL</td>
                <td class="py-2 pr-4 text-right font-mono">{{ data.totals.count }}</td>
                <td class="py-2 pr-4 text-right font-mono">{{ fmtMoney(data.totals.total_general) }}</td>
                <td class="py-2 text-right font-mono">{{ fmtMoney(data.totals.total_neto) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </UCard>

      <!-- Total mensual -->
      <UCard v-if="data.monthly.length > 0">
        <template #header>
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-semibold">Total mensual</h3>
            <UBadge :label="`${data.monthly.length} meses`" variant="soft" size="sm" />
          </div>
        </template>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="text-left text-xs text-muted border-b border-default">
                <th class="py-2 pr-4 font-medium">Mes</th>
                <th
                  v-for="company in data.companies"
                  :key="company.id"
                  class="py-2 pr-4 font-medium text-right"
                >
                  {{ company.name }}
                </th>
                <th class="py-2 pr-4 font-medium text-right">Total mensual</th>
                <th class="py-2 font-medium text-right">Total Neto</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in data.monthly" :key="row.month" class="border-b border-default last:border-b-0">
                <td class="py-2 pr-4 capitalize">{{ fmtMonth(row.month) }}</td>
                <td
                  v-for="company in data.companies"
                  :key="company.id"
                  class="py-2 pr-4 text-right font-mono"
                >
                  {{ fmtMoney(row.by_company[company.id] ?? 0) }}
                </td>
                <td class="py-2 pr-4 text-right font-semibold font-mono">{{ fmtMoney(row.total_mensual) }}</td>
                <td class="py-2 text-right font-mono">{{ fmtMoney(row.total_neto) }}</td>
              </tr>
              <tr class="bg-muted/40 font-semibold">
                <td class="py-2 pr-4">TOTAL GENERAL</td>
                <td
                  v-for="company in data.companies"
                  :key="company.id"
                  class="py-2 pr-4 text-right font-mono"
                >
                  {{ fmtMoney(data.monthly.reduce((sum, r) => sum + (r.by_company[company.id] ?? 0), 0)) }}
                </td>
                <td class="py-2 pr-4 text-right font-mono">{{ fmtMoney(data.totals.total_general) }}</td>
                <td class="py-2 text-right font-mono">{{ fmtMoney(data.totals.total_neto) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="mt-3 text-xs text-muted">{{ data.currency_note }}</p>
      </UCard>

      <!-- Total por cuenta -->
      <UCard>
        <template #header>
          <div class="flex items-center justify-between gap-3 flex-wrap">
            <div class="flex items-center gap-2">
              <h3 class="text-sm font-semibold">Total por cuenta</h3>
              <UBadge
                :label="accountSearch.trim()
                  ? `${filteredAccounts.length} de ${data.accounts.length} cuentas`
                  : `${data.accounts.length} cuentas`"
                variant="soft"
                size="sm"
              />
            </div>
            <div class="relative w-64 max-w-full">
              <UIcon
                name="i-lucide-search"
                class="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
                aria-hidden="true"
              />
              <input
                v-model="accountSearch"
                type="search"
                class="w-full rounded-lg border border-default bg-background pl-8 pr-8 py-1.5 text-sm outline-none focus:border-primary/60"
                placeholder="Buscar por código, nombre o rubro"
                aria-label="Buscar cuentas contables"
              />
              <button
                v-if="accountSearch"
                type="button"
                class="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-default"
                aria-label="Limpiar búsqueda de cuentas"
                @click="() => { accountSearch = '' }"
              >
                <UIcon name="i-lucide-x" class="size-4" />
              </button>
            </div>
          </div>
        </template>

        <div v-if="data.accounts.length === 0" class="py-8 text-center text-sm text-muted">
          <UIcon name="i-lucide-bar-chart-3" class="mx-auto mb-2 text-2xl opacity-30" />
          <p>Sin movimientos con cuenta contable en el período seleccionado</p>
        </div>

        <div v-else-if="filteredAccounts.length === 0" class="py-8 text-center text-sm text-muted">
          <UIcon name="i-lucide-search-x" class="mx-auto mb-2 text-2xl opacity-30" />
          <p>No hay cuentas que coincidan con “{{ accountSearch }}”</p>
          <UButton label="Limpiar búsqueda" variant="soft" size="xs" class="mt-2" @click="() => { accountSearch = '' }" />
        </div>

        <div v-else class="space-y-2">
          <div
            v-for="acc in filteredAccounts"
            :key="acc.code || acc.name"
            class="border border-default rounded-lg overflow-hidden"
          >
            <div
              class="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-elevated/50 transition-colors"
              @click="toggleExpand(acc.code || acc.name)"
            >
              <UIcon
                :name="expanded.has(acc.code || acc.name) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
                class="text-muted shrink-0"
              />
              <UBadge :label="acc.rubro" variant="subtle" size="xs" color="info" />
              <span class="text-xs font-mono text-muted w-24 shrink-0">{{ acc.code }}</span>
              <span class="text-sm font-medium flex-1 truncate">{{ acc.name }}</span>
              <UBadge :label="`${acc.count} movimientos`" variant="soft" size="xs" />
              <span class="text-sm font-semibold w-36 text-right">{{ fmtMoney(acc.total_por_cuenta) }}</span>
              <span class="text-sm w-36 text-right text-success font-medium">{{ fmtMoney(acc.total_neto) }}</span>
              <UButton
                label="Reasignar cuenta"
                icon="i-lucide-refresh-cw"
                color="warning"
                variant="soft"
                size="xs"
                class="shrink-0"
                :aria-label="`Reasignar la cuenta ${acc.code}`"
                @click.stop="openReassignGroup(acc)"
              />
            </div>

            <div v-if="expanded.has(acc.code || acc.name)" class="border-t border-default bg-muted/20">
              <div class="flex items-center gap-3 px-4 py-2 text-xs font-semibold text-muted border-b border-default">
                <span class="w-24 shrink-0">Empresa</span>
                <span class="w-24 shrink-0">Fecha</span>
                <span class="flex-1">Tercero</span>
                <span class="w-32 shrink-0">Importe</span>
                <span class="w-36 text-right">Total por cuenta</span>
                <span class="w-36 text-right">Total Neto</span>
                <span class="w-24 shrink-0" />
              </div>
              <div
                v-for="p in acc.payments"
                :key="`${p.company_id}:${p.id}`"
                class="flex items-center gap-3 px-4 py-2 text-sm border-b border-default last:border-b-0"
              >
                <span class="text-xs shrink-0 w-24">{{ p.company_name }}</span>
                <span class="text-xs text-muted w-24 shrink-0">{{ fmtDate(p.date) }}</span>
                <span class="flex-1 min-w-0">
                  <UButton
                    :label="p.party_name ?? `Pago #${p.number}`"
                    icon="i-lucide-arrow-up-right"
                    variant="link"
                    color="primary"
                    size="xs"
                    class="h-auto max-w-full justify-start truncate px-0 text-left font-medium"
                    :aria-label="paymentDetailLabel(p)"
                    :title="paymentDetailLabel(p)"
                    @click="openPaymentDetail(p)"
                  />
                  <p class="truncate text-xs text-muted" :title="movementSummary(p)">
                    {{ movementSummary(p) }}
                  </p>
                </span>
                <span class="w-32 text-right font-medium">
                  {{ fmtMoney(p.amount, p.currency_code) }}
                </span>
                <span class="w-36 text-right font-mono text-xs">{{ fmtMoney(p.base) }}</span>
                <span class="w-36 text-right font-mono text-xs text-success">{{ fmtMoney(p.net) }}</span>
                <UButton
                  label="Reasignar"
                  color="warning"
                  variant="soft"
                  size="xs"
                  class="shrink-0 w-24 justify-center"
                  :aria-label="`Reasignar cuenta del pago ${p.number}`"
                  @click="openReassignRow(p, acc.code)"
                />
              </div>
            </div>
          </div>
        </div>

        <!-- Sin asignar -->
        <div v-if="data.unassigned.count > 0" class="mt-4 border border-warning/40 rounded-lg overflow-hidden">
          <div
            class="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-elevated/50 transition-colors"
            @click="unassignedExpanded = !unassignedExpanded"
          >
            <UIcon
              :name="unassignedExpanded ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
              class="text-muted shrink-0"
            />
            <UIcon name="i-lucide-alert-triangle" class="text-warning shrink-0" />
            <span class="text-sm font-medium flex-1">Sin cuenta contable asignada</span>
            <UBadge :label="`${data.unassigned.count} movimientos`" color="warning" variant="subtle" size="xs" />
            <span class="text-sm font-semibold w-36 text-right">{{ fmtMoney(data.unassigned.total_por_cuenta) }}</span>
            <span class="text-sm w-36 text-right text-success font-medium">{{ fmtMoney(data.unassigned.total_neto) }}</span>
          </div>

          <template v-if="unassignedExpanded">
            <!-- Selección y acciones -->
            <div class="flex flex-wrap items-center gap-3 border-t border-default bg-warning/5 px-4 py-2">
              <UCheckbox
                :model-value="allUnassignedSelected"
                :aria-label="allUnassignedSelected ? 'Quitar selección de todos' : 'Seleccionar todos'"
                @update:model-value="toggleSelectAllUnassigned"
              />
              <span class="text-xs text-muted">
                {{ selectedUnassignedCount ? `${selectedUnassignedCount} seleccionados` : 'Seleccionar movimientos para asignar cuenta' }}
              </span>
              <div class="ml-auto flex items-center gap-2">
                <UButton
                  v-if="selectedUnassignedCount"
                  label="Limpiar"
                  variant="ghost"
                  size="xs"
                  @click="clearUnassignedSelection"
                />
                <UButton
                  label="Asignar cuenta"
                  icon="i-lucide-link"
                  color="primary"
                  variant="soft"
                  size="xs"
                  :disabled="!selectedUnassignedCount"
                  @click="openAssignModal()"
                />
              </div>
            </div>

            <!-- Columnas -->
            <div class="flex items-center gap-3 px-4 py-2 text-xs font-semibold text-muted border-b border-default">
              <span class="w-6 shrink-0" />
              <span class="w-24 shrink-0">Empresa</span>
              <span class="w-24 shrink-0">Fecha</span>
              <span class="flex-1">Tercero</span>
              <span class="w-32 shrink-0 text-right">Importe</span>
              <span class="w-36 shrink-0 text-right">Total por cuenta</span>
              <span class="w-36 shrink-0 text-right">Total Neto</span>
              <span class="w-20 shrink-0" />
            </div>

            <div
              v-for="p in data.unassigned.payments"
              :key="unassignedKey(p)"
              class="flex items-center gap-3 px-4 py-2 text-sm border-b border-default last:border-b-0"
            >
              <UCheckbox
                :model-value="selectedUnassigned.has(unassignedKey(p))"
                :aria-label="`Seleccionar pago ${p.number}`"
                @update:model-value="toggleUnassignedSelection(p)"
              />
              <span class="text-xs shrink-0 w-24">{{ p.company_name }}</span>
              <span class="text-xs text-muted w-24 shrink-0">{{ fmtDate(p.date) }}</span>
              <span class="flex-1 min-w-0">
                <UButton
                  :label="p.party_name ?? `Pago #${p.number}`"
                  icon="i-lucide-arrow-up-right"
                  variant="link"
                  color="primary"
                  size="xs"
                  class="h-auto max-w-full justify-start truncate px-0 text-left font-medium"
                  :aria-label="paymentDetailLabel(p)"
                  :title="paymentDetailLabel(p)"
                  @click="openPaymentDetail(p)"
                />
                <p class="truncate text-xs text-muted" :title="movementSummary(p)">
                  {{ movementSummary(p) }}
                </p>
              </span>
              <span class="w-32 text-right font-medium">
                {{ fmtMoney(p.amount, p.currency_code) }}
              </span>
              <span class="w-36 text-right font-mono text-xs">{{ fmtMoney(p.base) }}</span>
              <span class="w-36 text-right font-mono text-xs text-success">{{ fmtMoney(p.net) }}</span>
              <UButton
                label="Asignar"
                color="warning"
                variant="soft"
                size="xs"
                class="shrink-0"
                :aria-label="`Asignar cuenta al pago ${p.number}`"
                @click="openAssignModal({ payments: [p] })"
              />
            </div>
          </template>
        </div>

        <!-- Pie de totales -->
        <div class="mt-4 flex flex-wrap justify-end gap-6 border-t border-default pt-4 text-sm font-semibold">
          <span>Total general: <span class="font-mono">{{ fmtMoney(data.totals.total_general) }}</span></span>
          <span>Total por cuenta: <span class="font-mono">{{ fmtMoney(data.totals.total_por_cuenta) }}</span></span>
          <span>Total Neto: <span class="font-mono text-success">{{ fmtMoney(data.totals.total_neto) }}</span></span>
        </div>
      </UCard>
      </template>
    </div>

    <!-- Asignar / reasignar cuenta contable -->
    <UModal v-model:open="assignOpen" :title="assignTitle" :ui="{ content: 'sm:max-w-xl' }">
      <template #body>
        <div class="space-y-4">
          <div class="flex flex-wrap items-center gap-3 text-sm text-muted">
            <span>
              {{ assignSelectedCount }}
              {{ assignSelectedCount === 1 ? 'movimiento seleccionado' : 'movimientos seleccionados' }}
            </span>
            <span v-if="assignMode === 'reassign'" class="font-medium text-default">
              Importe: {{ fmtMoney(assignSelectedTotal) }}
            </span>
            <UBadge
              v-if="assignMode === 'reassign'"
              label="Reasignación"
              color="warning"
              variant="subtle"
              size="xs"
            />
          </div>
          <p class="text-sm text-muted">
            Elegí la cuenta contable para cada empresa involucrada.
            <template v-if="assignMode === 'unassigned'">
              Los movimientos sin cuenta quedarán imputados a la seleccionada.
            </template>
            <template v-else>
              Se reemplaza la cuenta actual por la nueva.
            </template>
          </p>

          <div v-if="assignCatalogLoading" class="space-y-2">
            <div v-for="i in 3" :key="i" class="h-16 rounded-lg bg-muted animate-pulse" />
          </div>

          <div v-else class="space-y-4">
            <div
              v-for="company in assignCompanies"
              :key="company.id"
              class="rounded-lg border border-default p-3 space-y-2"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm font-medium truncate">{{ company.name }}</span>
                <UBadge :label="`${countSelectedForCompany(company.id)} movimientos`" variant="soft" size="xs" />
              </div>
              <p
                v-if="assignCurrentCodes[company.id]"
                class="text-xs text-muted"
              >
                Cuenta actual:
                <span class="font-mono">{{ assignCurrentCodes[company.id] }}</span>
              </p>
              <p v-if="!(assignCatalog[company.id]?.length)" class="text-xs text-warning">
                La empresa no tiene cuentas contables activas.
              </p>
              <UFormField v-else label="Cuenta contable">
                <USelectMenu
                  v-model="assignPicks[company.id]"
                  :items="companyAccountOptions(company.id)"
                  value-key="value"
                  searchable
                  clear
                  placeholder="Buscar por código o nombre"
                  class="w-full"
                />
              </UFormField>
            </div>
          </div>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full items-center justify-end gap-2">
          <UButton label="Cancelar" variant="ghost" :disabled="assigning" @click="() => { assignOpen = false }" />
          <UButton
            :label="assignMode === 'reassign' ? 'Reasignar' : 'Asignar'"
            :icon="assignMode === 'reassign' ? 'i-lucide-refresh-cw' : 'i-lucide-link'"
            :loading="assigning"
            :disabled="!assignReady || assignCatalogLoading"
            @click="submitAssign"
          />
        </div>
      </template>
    </UModal>
  </UPage>
</template>
