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
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-semibold">Total por cuenta</h3>
            <UBadge :label="`${data.accounts.length} cuentas`" variant="soft" size="sm" />
          </div>
        </template>

        <div v-if="data.accounts.length === 0" class="py-8 text-center text-sm text-muted">
          <UIcon name="i-lucide-bar-chart-3" class="mx-auto mb-2 text-2xl opacity-30" />
          <p>Sin movimientos con cuenta contable en el período seleccionado</p>
        </div>

        <div v-else class="space-y-2">
          <div
            v-for="acc in data.accounts"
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
            </div>

            <div v-if="expanded.has(acc.code || acc.name)" class="border-t border-default bg-muted/20">
              <div class="flex items-center gap-3 px-4 py-2 text-xs font-semibold text-muted border-b border-default">
                <span class="w-24 shrink-0">Empresa</span>
                <span class="w-24 shrink-0">Fecha</span>
                <span class="flex-1">Tercero</span>
                <span class="w-32 shrink-0">Importe</span>
                <span class="w-36 text-right">Total por cuenta</span>
                <span class="w-36 text-right">Total Neto</span>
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
              </div>
            </div>
          </div>
        </div>

        <!-- Sin asignar -->
        <div v-if="data.unassigned.count > 0" class="mt-4 border border-warning/40 rounded-lg overflow-hidden">
          <div class="flex items-center gap-3 px-4 py-3">
            <UIcon name="i-lucide-alert-triangle" class="text-warning shrink-0" />
            <span class="text-sm font-medium flex-1">Sin cuenta contable asignada</span>
            <UBadge :label="`${data.unassigned.count} movimientos`" color="warning" variant="subtle" size="xs" />
            <span class="text-sm font-semibold w-36 text-right">{{ fmtMoney(data.unassigned.total_por_cuenta) }}</span>
            <span class="text-sm w-36 text-right text-success font-medium">{{ fmtMoney(data.unassigned.total_neto) }}</span>
          </div>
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
  </UPage>
</template>
