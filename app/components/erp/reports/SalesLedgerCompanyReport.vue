<script setup lang="ts">
import { h, onBeforeUnmount, onMounted, watch } from 'vue'
import { UBadge, UButton } from '#components'
import AsteriskTable from '~/components/Tablas/AsteriskTable.vue'
import type { ExtendedColumn, TableFilter } from '~/components/Tablas/types/tablas.types'
import { useManagementReportsService } from '~/modulos/erp/management-reports/management-reports.service'
import type { SalesLedgerDateBasis, SalesLedgerReport, SalesLedgerReportQuery, SalesLedgerRow } from '~/modulos/erp/management-reports/sales-ledger-report.types'
import { getStatusLabel } from '~/modulos/erp/documents/types/document-statuses'
import { paymentMethodLabel } from '~/modulos/erp/management-reports/payment-methods'
import { useCompanyNavigation } from '~/composables/useCompanyNavigation'

const service = useManagementReportsService()
const { openCompanyPathInNewTab } = useCompanyNavigation()
const today = new Date()
const localDate = (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
const filters = reactive({
  date_from: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`,
  date_to: localDate(today),
  date_basis: 'DOCUMENT' as SalesLedgerDateBasis,
  apply_commissionable_products: false,
})
const dateBasisOptions: Array<{ label: string; value: SalesLedgerDateBasis }> = [
  { label: 'Fecha del documento', value: 'DOCUMENT' },
  { label: 'Fecha de cobro', value: 'COLLECTION' },
]
const companies = ref<Awaited<ReturnType<typeof service.getConsolidatedCompanies>>>([])
const selectedCompanyIds = ref<string[]>([])
const report = ref<SalesLedgerReport | null>(null)
const metadata = ref<SalesLedgerReport['metadata'] | null>(null)
const byCollection = computed(() => report.value?.period.basis === 'COLLECTION')
const paidLabel = computed(() => byCollection.value ? 'Cobrado en el período' : 'Cobrado')
const search = ref('')
const tableFilters = ref<TableFilter[]>([])
const page = ref(1)
const pageSize = 25
const loadingCompanies = ref(false)
const loading = ref(false)
const exporting = ref(false)
const errorMessage = ref('')
const hasGenerated = ref(false)
const expandedRows = ref<Record<string, boolean>>({})
const expandedKind = ref<Record<string, 'products' | 'invoices' | 'payments'>>({})
const viewExpanded = ref(false)
const viewExpandLabel = computed(() => viewExpanded.value ? 'Salir de la vista expandida' : 'Expandir Comisiones de venta')
let searchTimer: ReturnType<typeof setTimeout> | undefined
const toast = useToast()
const sellerGroupOptions = [
  { label: 'Sillas hoteleras', value: 'SILLAS_HOTELERAS' },
  { label: 'Dismo', value: 'DISMO' },
  { label: 'Mercado Libre', value: 'MERCADO_LIBRE' },
]
const badgePalette = [
  { backgroundColor: '#205db3', color: '#deebff' },
  { backgroundColor: '#216b52', color: '#d5f3e6' },
  { backgroundColor: '#793da0', color: '#f0defa' },
  { backgroundColor: '#9b4e00', color: '#ffe1bf' },
  { backgroundColor: '#be185d', color: '#fce7f3' },
  { backgroundColor: '#0f766e', color: '#ccfbf1' },
]

function companyBadgeStyle(name: string) {
  const hash = [...name.toLocaleLowerCase('es')].reduce((value, character) => value * 31 + character.charCodeAt(0), 0) >>> 0
  return badgePalette[hash % badgePalette.length]!
}

function groupBadgeStyle(group: SalesLedgerRow['seller_group']) {
  return group === 'SILLAS_HOTELERAS' ? badgePalette[2]!
    : group === 'DISMO' ? badgePalette[0]!
      : group === 'MERCADO_LIBRE' ? badgePalette[3]!
        : { backgroundColor: '#555b66', color: '#f0f1f3' }
}

function sellerGroupLabel(value: SalesLedgerRow['seller_group']) {
  return sellerGroupOptions.find(option => option.value === value)?.label ?? 'Sin grupo'
}

function optionsFor(column: string) {
  const available = metadata.value?.filter_options[column] ?? []
  const selected = getTableFilterValues(column)
  return [...new Set([...available, ...selected])].map(value => ({ label: value, value }))
}

function groupFilterOptions() {
  const available = metadata.value?.filter_options.seller_group ?? []
  const selected = getTableFilterValue('seller_group')
  return sellerGroupOptions.filter(option => available.includes(option.value) || option.value === selected)
}

const exportOptions = computed(() => [
  { label: 'Excel (.xlsx)', icon: 'i-lucide-file-spreadsheet', onSelect: () => void exportReport('xlsx') },
  { label: 'CSV (.csv)', icon: 'i-lucide-file-text', onSelect: () => void exportReport('csv') },
])

const companyOptions = computed(() => companies.value.map(company => ({
  label: `${company.name} · ${company.subdomain}`,
  value: company.id,
})))
const canGenerate = computed(() => selectedCompanyIds.value.length > 0
  && selectedCompanyIds.value.length <= 20
  && Boolean(filters.date_from && filters.date_to)
  && filters.date_from <= filters.date_to)

function getTableFilterValues(column: string) {
  return tableFilters.value
    .filter(filter => filter.column === column && typeof filter.value === 'string')
    .map(filter => String(filter.value).trim())
    .filter(Boolean)
}

function getTableFilterValue(column: string) {
  return tableFilters.value.find(filter => filter.column === column && filter.value !== '' && filter.value != null)?.value
}

function getTableFilterQuery() {
  const category = getTableFilterValue('category')
  const sellerGroup = getTableFilterValue('seller_group')
  return {
    company_name: getTableFilterValues('company_name'),
    point_of_sale: getTableFilterValues('point_of_sale'),
    document_reference: getTableFilterValues('document_reference'),
    product_name: getTableFilterValues('product_names'),
    seller: getTableFilterValues('seller_name'),
    seller_group: sellerGroupOptions.some(option => option.value === sellerGroup) ? sellerGroup as 'SILLAS_HOTELERAS' | 'DISMO' | 'MERCADO_LIBRE' : undefined,
    customer: getTableFilterValues('customer_name'),
    status_search: getTableFilterValues('status_label'),
    category: category === 'ORDER' || category === 'INVOICE' ? category : undefined,
  }
}

function currentQuerySignature() {
  return JSON.stringify({
    company_ids: selectedCompanyIds.value,
    date_from: filters.date_from,
    date_to: filters.date_to,
    date_basis: filters.date_basis,
    apply_commissionable_products: filters.apply_commissionable_products,
    search: search.value.trim(),
    ...getTableFilterQuery(),
  })
}

function getReportQuery(): SalesLedgerReportQuery {
  return {
    company_ids: [...selectedCompanyIds.value],
    ...filters,
    search: search.value.trim() || undefined,
    ...getTableFilterQuery(),
  }
}

function formatMoney(value: number, currencyCode: string) {
  const amount = Number(value) || 0
  try {
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency: currencyCode || 'ARS', maximumFractionDigits: 2 }).format(amount)
  } catch {
    return `${currencyCode || 'ARS'} ${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(amount)}`
  }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value))
}

function documentPath(row: SalesLedgerRow) {
  return row.category === 'ORDER'
    ? `/erp/orders/${encodeURIComponent(row.document_id)}`
    : `/erp/sales/${encodeURIComponent(row.document_id)}`
}

function openPaymentDetail(row: SalesLedgerRow, paymentId: string) {
  openCompanyPathInNewTab(row.company_id, `/erp/treasury/payments/${encodeURIComponent(paymentId)}`)
}

function toggleDetails(row: SalesLedgerRow, kind: 'products' | 'invoices' | 'payments') {
  if (expandedRows.value[row.id] && expandedKind.value[row.id] === kind) {
    expandedRows.value = { ...expandedRows.value, [row.id]: false }
    return
  }
  expandedRows.value = { ...expandedRows.value, [row.id]: true }
  expandedKind.value = { ...expandedKind.value, [row.id]: kind }
}

function toggleViewExpanded() {
  viewExpanded.value = !viewExpanded.value
}

const columns = computed<ExtendedColumn<SalesLedgerRow>[]>(() => [
  { accessorKey: 'company_name', header: 'Empresa', meta: { label: 'Empresa', filter: { type: 'select', options: optionsFor('company_name') } }, cell: ({ row }: any) => h(UBadge, { variant: 'subtle', size: 'xs', class: 'max-w-40 truncate font-semibold', style: companyBadgeStyle(row.original.company_name) }, () => row.original.company_name) },
  { accessorKey: 'point_of_sale', header: 'PV', meta: { label: 'Punto de venta', filter: { type: 'select', options: optionsFor('point_of_sale') } }, cell: ({ row }: any) => row.original.point_of_sale || '—' },
  {
    accessorKey: 'document_reference', header: 'OV / Factura', meta: { label: 'OV / Factura', filter: { type: 'select', options: optionsFor('document_reference') } },
    cell: ({ row }: any) => h(UButton, {
      label: row.original.document_reference,
      icon: 'i-lucide-arrow-up-right',
      variant: 'link',
      color: 'primary',
      size: 'xs',
      class: 'h-auto max-w-56 justify-start truncate px-0 font-medium',
      onClick: () => { openCompanyPathInNewTab(row.original.company_id, documentPath(row.original)) },
    }),
  },
  { accessorKey: 'category', header: 'Documento', meta: { label: 'Documento', filter: { type: 'select', options: [{ label: 'Orden de venta', value: 'ORDER' }, { label: 'Factura sin OV', value: 'INVOICE' }] } }, cell: ({ row }: any) => row.original.category === 'ORDER' ? 'OV' : 'Factura sin OV' },
  { accessorKey: 'date', header: 'Fecha del documento', meta: { label: 'Fecha del documento', filter: false }, cell: ({ row }: any) => formatDate(row.original.date) },
  { accessorKey: 'seller_name', header: 'Vendedor', meta: { label: 'Vendedor', filter: { type: 'select', options: optionsFor('seller_name') } } },
  { accessorKey: 'seller_group', header: 'Grupo', meta: { label: 'Grupo', filter: { type: 'select', options: groupFilterOptions() } }, cell: ({ row }: any) => h(UBadge, { variant: 'subtle', size: 'xs', class: 'max-w-40 truncate font-semibold', style: groupBadgeStyle(row.original.seller_group) }, () => sellerGroupLabel(row.original.seller_group)) },
  { accessorKey: 'customer_name', header: 'Cliente', meta: { label: 'Cliente', filter: { type: 'select', options: optionsFor('customer_name') } } },
  { id: 'status_label', accessorFn: (row: SalesLedgerRow) => getStatusLabel(row.category, row.status), header: 'Estado', meta: { label: 'Estado', filter: { type: 'select', options: optionsFor('status_label') } }, cell: ({ row }: any) => getStatusLabel(row.original.category, row.original.status) },
  {
    id: 'product_names', accessorFn: (row: SalesLedgerRow) => row.products.map(product => `${product.name} ${product.sku ?? ''}`).join(' '), header: 'Productos', meta: { label: 'Productos', filter: { type: 'select', options: optionsFor('product_names') } },
    cell: ({ row }: any) => row.original.products.length
      ? h(UButton, { label: `${row.original.products.length} artículos`, icon: 'i-lucide-box', color: 'neutral', variant: 'soft', size: 'xs', onClick: () => toggleDetails(row.original, 'products') })
      : h('span', { class: 'text-muted' }, '—'),
  },
  {
    accessorKey: 'invoices', header: 'Facturas', meta: { label: 'Facturas', filter: false },
    cell: ({ row }: any) => row.original.invoices.length
      ? h(UButton, { label: `${row.original.invoices.length} facturas`, icon: 'i-lucide-files', color: 'neutral', variant: 'soft', size: 'xs', onClick: () => toggleDetails(row.original, 'invoices') })
      : h('span', { class: 'text-muted' }, row.original.category === 'ORDER' ? 'Sin facturar' : '—'),
  },
  {
    accessorKey: 'payments', header: 'Cobros', meta: { label: 'Cobros', filter: false },
    cell: ({ row }: any) => row.original.payments.length
      ? h(UButton, { label: `${row.original.payments.length} cobros`, icon: 'i-lucide-hand-coins', color: 'neutral', variant: 'soft', size: 'xs', class: 'cursor-pointer', onClick: () => toggleDetails(row.original, 'payments') })
      : h('span', { class: 'text-muted' }, 'Sin cobros'),
  },
  { accessorKey: 'commission_base_amount', header: 'Base sin IVA', meta: { label: 'Base sin IVA', filter: false }, cell: ({ row }: any) => h('span', { class: 'block text-right font-semibold tabular-nums text-highlighted' }, formatMoney(row.original.commission_base_amount, row.original.currency_code)) },
  { accessorKey: 'paid_amount', header: paidLabel.value, meta: { label: paidLabel.value, filter: false }, cell: ({ row }: any) => h('span', { class: 'block text-right tabular-nums' }, formatMoney(row.original.paid_amount, row.original.currency_code)) },
  { accessorKey: 'balance', header: 'Saldo actual', meta: { label: 'Saldo actual', filter: false }, cell: ({ row }: any) => h('span', { class: 'block text-right font-semibold tabular-nums text-primary' }, formatMoney(row.original.balance, row.original.currency_code)) },
])

async function loadCompanies() {
  loadingCompanies.value = true
  try {
    companies.value = await service.getConsolidatedCompanies()
    selectedCompanyIds.value = companies.value.slice(0, 20).map(company => company.id)
  } catch (error: any) {
    errorMessage.value = error?.data?.message ?? error?.message ?? 'No se pudieron cargar las empresas.'
  } finally {
    loadingCompanies.value = false
  }
}

async function loadPage(nextPage = 1) {
  if (!canGenerate.value || loading.value) return
  page.value = nextPage
  loading.value = true
  errorMessage.value = ''
  const requestedQuerySignature = currentQuerySignature()
  try {
    report.value = await service.getSalesLedger({
      ...getReportQuery(),
      include_metadata: nextPage === 1,
      page: nextPage,
      page_size: pageSize,
    })
    if (report.value.metadata) metadata.value = report.value.metadata
    hasGenerated.value = true
  } catch (error: any) {
    report.value = null
    errorMessage.value = error?.data?.message ?? error?.message ?? 'No se pudo generar el reporte.'
  } finally {
    loading.value = false
    if (hasGenerated.value && currentQuerySignature() !== requestedQuerySignature) {
      if (searchTimer) clearTimeout(searchTimer)
      searchTimer = undefined
      void loadPage(1)
    }
  }
}

function generateReport() {
  hasGenerated.value = false
  metadata.value = null
  expandedRows.value = {}
  expandedKind.value = {}
  void loadPage(1)
}

async function exportReport(format: 'xlsx' | 'csv') {
  if (!report.value || exporting.value || !canGenerate.value) return
  exporting.value = true
  const query = getReportQuery()
  try {
    const blob = await service.exportSalesLedger({ ...query, format })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `comisiones-de-venta${query.date_basis === 'COLLECTION' ? '-por-cobro' : ''}-${query.date_from}-${query.date_to}.${format}`
    anchor.click()
    URL.revokeObjectURL(url)
  } catch (error: any) {
    toast.add({
      title: 'No se pudo descargar el reporte',
      description: error?.data?.message ?? error?.message ?? 'Probá acotando las fechas o los filtros.',
      color: 'error',
    })
  } finally {
    exporting.value = false
  }
}

watch([
  selectedCompanyIds,
  () => filters.date_from,
  () => filters.date_to,
  () => filters.date_basis,
  () => filters.apply_commissionable_products,
], () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = undefined
  report.value = null
  metadata.value = null
  hasGenerated.value = false
  page.value = 1
  expandedRows.value = {}
  expandedKind.value = {}
}, { deep: true })

watch(tableFilters, () => {
  if (!hasGenerated.value) return
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => void loadPage(1), 350)
}, { deep: true })

watch(search, () => {
  if (!hasGenerated.value) return
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => void loadPage(1), 350)
})

onMounted(() => void loadCompanies())
onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer)
})
</script>

<template>
  <UPage :class="viewExpanded ? 'fixed inset-0 z-40 m-0 !block h-dvh min-w-0 max-w-none overflow-y-auto overflow-x-clip bg-default px-2 pb-3 pt-2 sm:px-3' : 'mx-auto !block w-0 min-w-full max-w-[1700px] overflow-x-clip px-4 pb-10 sm:px-6'">
    <div :class="viewExpanded ? 'flex min-h-[calc(100dvh-6rem)] flex-col gap-3' : 'flex flex-col gap-5'">
      <AppPageHeader
        title="Comisiones de venta"
        description="Consultá la base para comisiones sin IVA junto con los cobros y saldos de cada venta."
        :hide-sidebar-toggle="viewExpanded"
      >
        <template #links>
          <UDropdownMenu :items="exportOptions" :content="{ align: 'end' }">
            <UButton
              label="Descargar"
              icon="i-lucide-download"
              trailing-icon="i-lucide-chevron-down"
              color="neutral"
              variant="outline"
              :loading="exporting"
              :disabled="!report || exporting"
              title="Descargar el reporte en Excel o CSV"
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

      <UPageCard variant="subtle">
        <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(11rem,1.5fr)_minmax(10rem,1fr)_repeat(2,minmax(8.25rem,1fr))_auto] xl:items-end">
          <UFormField label="Empresas" :hint="selectedCompanyIds.length > 20 ? 'Reducí la selección a un máximo de 20 empresas.' : 'Hasta 20 empresas por consulta'">
            <USelectMenu
              v-model="selectedCompanyIds"
              :items="companyOptions"
              value-key="value"
              multiple
              searchable
              placeholder="Elegir empresas"
              class="w-full"
              :disabled="loadingCompanies || loading"
            >
              <template #default>
                <span class="block min-w-0 truncate text-left">{{ selectedCompanyIds.length }} seleccionadas</span>
              </template>
            </USelectMenu>
          </UFormField>
          <UFormField label="Filtrar por">
            <USelect v-model="filters.date_basis" :items="dateBasisOptions" value-key="value" class="w-full" :disabled="loading" />
          </UFormField>
          <UFormField label="Desde">
            <UInput v-model="filters.date_from" type="date" class="w-full" :disabled="loading" />
          </UFormField>
          <UFormField label="Hasta">
            <UInput v-model="filters.date_to" type="date" class="w-full" :disabled="loading" />
          </UFormField>
          <UButton
            label="Generar reporte"
            icon="i-lucide-chart-no-axes-combined"
            :loading="loading"
            :disabled="!canGenerate || loadingCompanies || loading"
            class="w-full xl:w-auto"
            @click="generateReport"
          />
        </div>
        <div class="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-default pt-3">
          <div class="min-w-0">
            <USwitch v-model="filters.apply_commissionable_products" label="Solo productos comisionables" :disabled="loading" />
            <p class="mt-1 text-xs text-muted">
              {{ filters.apply_commissionable_products
                ? 'Excluye los renglones no comisionables. En ventas antiguas sin marca guardada, toma la configuración actual del producto.'
                : 'Apagado: incluye todos los productos y calcula la base sin IVA.' }}
            </p>
          </div>
          <UBadge color="success" variant="subtle" size="xs">
            {{ filters.apply_commissionable_products ? 'Criterio por producto' : 'Todos · sin IVA' }}
          </UBadge>
        </div>
      </UPageCard>

      <UAlert v-if="errorMessage" color="error" variant="soft" title="No se pudo generar el reporte" :description="errorMessage" />

      <div v-if="report && metadata" class="grid gap-3 sm:grid-cols-2" :class="loading && page === 1 ? 'opacity-60' : ''">
        <UPageCard variant="subtle">
          <p class="text-sm text-muted">Base de comisión · sin IVA</p>
          <div v-if="metadata.commission_totals.length" class="mt-2 flex flex-col gap-1">
            <p v-for="total in metadata.commission_totals" :key="`sales-${total.currency_code}`" class="text-xl font-semibold tabular-nums text-highlighted">
              {{ formatMoney(total.commission_base_amount, total.currency_code) }}
            </p>
          </div>
          <p v-else class="mt-2 text-xl font-semibold tabular-nums">{{ formatMoney(0, 'ARS') }}</p>
        </UPageCard>
        <UPageCard variant="subtle">
          <p class="text-sm text-muted">{{ byCollection ? paidLabel : 'Total cobrado' }}</p>
          <div v-if="metadata.totals.length" class="mt-2 flex flex-col gap-1">
            <p v-for="total in metadata.totals" :key="`paid-${total.currency_code}`" class="text-xl font-semibold tabular-nums text-primary">
              {{ formatMoney(total.paid_amount, total.currency_code) }}
            </p>
          </div>
          <p v-else class="mt-2 text-xl font-semibold tabular-nums">{{ formatMoney(0, 'ARS') }}</p>
        </UPageCard>
        <p v-if="loading && page === 1" class="text-xs text-muted sm:col-span-2">Actualizando totales y opciones de filtros…</p>
        <p v-else-if="!metadata.complete" class="text-xs text-muted sm:col-span-2">Totales calculados sobre los primeros {{ metadata.covered_rows.toLocaleString('es-AR') }} documentos. Acotá el período o los filtros para ver el total completo.</p>
      </div>

      <section v-if="hasGenerated || loading" class="flex min-w-0 flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="flex items-center gap-1.5">
              <h2 class="font-semibold text-highlighted">Ventas para liquidar comisiones</h2>
              <UPopover mode="hover" :open-delay="150" :close-delay="150" :content="{ align: 'start' }">
                <UButton icon="i-lucide-circle-help" color="neutral" variant="ghost" size="xs" class="cursor-help" aria-label="Cómo se agrupan las ventas" title="Cómo se agrupan las ventas" />
                <template #content>
                  <div class="max-w-sm p-3 text-sm leading-relaxed">
                    <p class="font-semibold text-highlighted">Cómo se agrupa</p>
                    <p class="mt-1 text-muted">Las facturas vinculadas se muestran en la fila de su OV. Cada factura sin OV tiene su propia fila.</p>
                    <p class="mt-2 text-muted">{{ byCollection ? 'El cobrado incluye las aplicaciones del período. La base de comisión de las ventas seleccionadas excluye el IVA guardado. El saldo actual conserva el total bruto.' : 'El período usa la fecha de la OV o de la factura independiente. La base de comisión excluye el IVA guardado; el cobrado y el saldo conservan los importes brutos.' }}</p>
                    <p class="mt-2 text-muted">{{ filters.apply_commissionable_products
                      ? 'Los renglones con snapshot conservan la marca guardada al emitir. Los documentos antiguos sin snapshot usan la configuración actual del producto para excluir artículos no comisionables.'
                      : 'Con el switch apagado entran todos los productos y se calcula la base sin IVA. En documentos históricos se resta el IVA guardado; si no hay detalle, no se estima.' }}</p>
                  </div>
                </template>
              </UPopover>
            </div>
            <p class="text-xs text-muted">{{ report?.total_rows ?? 0 }} documentos · pagos y productos se abren desde cada fila<span v-if="report && report.total_rows > report.available_rows"> · mostrá hasta 5.000 resultados; acotá el período o la búsqueda para consultar el resto</span></p>
          </div>
          <UBadge v-if="report" color="primary" variant="subtle">{{ byCollection ? 'Por cobro' : 'Por documento' }} · {{ report.period.from }} a {{ report.period.to }}</UBadge>
        </div>

        <div v-if="loading && !report" class="space-y-2"><USkeleton class="h-10 w-full" /><USkeleton class="h-10 w-full" /></div>
        <div v-else-if="report" class="min-w-0 overflow-x-auto">
          <UAlert
            v-if="report.items.length === 0"
            color="neutral"
            variant="subtle"
            class="mb-3"
            title="Sin resultados"
            description="No hay documentos con la búsqueda y los filtros seleccionados. Podés quitarlos desde el botón Filtros de la tabla."
          />
          <AsteriskTable
            compact
            server-side
            manual-filtering
            storage-key="sales-ledger-multi-company"
            :data="report.items"
            :columns="columns"
            :loading="loading"
            :get-row-id="(row: SalesLedgerRow) => row.id"
            :page-size="pageSize"
            :page="page"
            :total-rows="report.available_rows"
            :expanded-options="{ getRowCanExpand: () => true }"
            :table-min-width="2020"
            search-placeholder="Buscar OV, cliente, vendedor, producto o factura..."
            v-model:filters="tableFilters"
            v-model:search="search"
            v-model:expanded="expandedRows"
            @update:page="loadPage"
          >
            <template #expanded="{ row }">
              <section class="mx-2 my-2 rounded-lg border border-primary/20 bg-elevated/30 p-3 sm:mx-4 sm:p-4">
                <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 class="font-semibold text-highlighted">{{ row.original.document_reference }}</h3>
                    <p class="text-xs text-muted">{{ row.original.company_name }} · {{ row.original.customer_name }}</p>
                  </div>
                  <UButton label="Cerrar detalle" icon="i-lucide-x" color="neutral" variant="ghost" size="xs" @click="() => { expandedRows = { ...expandedRows, [row.original.id]: false } }" />
                </div>

                <div v-if="expandedKind[row.original.id] === 'products'" class="flex flex-col gap-2">
                  <h4 class="text-sm font-semibold">Productos de la {{ row.original.category === 'ORDER' ? 'OV' : 'factura' }}</h4>
                  <div v-if="!row.original.products.length" class="text-sm text-muted">
                    {{ filters.apply_commissionable_products ? 'No hay renglones comisionables para mostrar.' : 'El documento no tiene productos cargados.' }}
                  </div>
                  <div v-for="product in row.original.products" :key="product.id" class="grid gap-2 rounded-md border border-default bg-default/50 px-3 py-2 text-sm sm:grid-cols-[minmax(0,2fr)_minmax(5rem,0.7fr)_minmax(7rem,1fr)_minmax(8rem,1fr)] sm:items-center">
                    <div class="min-w-0">
                      <p class="truncate font-medium text-highlighted">{{ product.name }}{{ product.variant ? ` · ${product.variant}` : '' }}</p>
                      <p v-if="product.sku" class="text-xs text-muted">SKU {{ product.sku }}</p>
                    </div>
                    <span class="text-muted">Cant. {{ new Intl.NumberFormat('es-AR', { maximumFractionDigits: 3 }).format(product.quantity) }}</span>
                    <span class="text-muted">Unit. {{ formatMoney(product.unit_price, product.currency_code) }}</span>
                    <div class="font-medium tabular-nums">
                      <p>Renglón {{ formatMoney(product.line_amount, product.currency_code) }}</p>
                      <p class="text-xs font-normal text-muted">
                        {{ product.commissionable_snapshot === null
                          ? product.commissionable_for_report === null
                            ? 'Criterio histórico'
                            : product.commissionable_for_report
                              ? 'Comisionable · marca actual'
                              : 'No comisionable · marca actual'
                          : product.commissionable_snapshot
                            ? `Comisiona ${product.commission_base_amount === null ? '' : formatMoney(product.commission_base_amount, product.currency_code)}`
                            : filters.apply_commissionable_products ? 'Excluido de comisión' : 'No comisionable · incluido en esta vista' }}
                      </p>
                    </div>
                  </div>
                </div>

                <div v-else-if="expandedKind[row.original.id] === 'invoices'" class="flex flex-col gap-2">
                  <h4 class="text-sm font-semibold">Facturas asociadas</h4>
                  <div v-if="!row.original.invoices.length" class="text-sm text-muted">Todavía no hay facturas asociadas a esta OV.</div>
                  <div v-for="invoice in row.original.invoices" :key="invoice.id" class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-default bg-default/50 px-3 py-2 text-sm">
                    <div class="min-w-0">
                      <p class="font-medium text-highlighted">{{ invoice.reference }}</p>
                      <p class="text-xs text-muted">PV {{ invoice.point_of_sale || '—' }} · {{ formatDate(invoice.date) }} · {{ getStatusLabel('INVOICE', invoice.status) }}</p>
                    </div>
                    <span class="font-medium tabular-nums">{{ formatMoney(invoice.total, invoice.currency_code) }}</span>
                  </div>
                </div>

                <div v-else-if="expandedKind[row.original.id] === 'payments'" class="flex flex-col gap-2">
                  <h4 class="text-sm font-semibold">Cobros aplicados</h4>
                  <div v-if="!row.original.payments.length" class="text-sm text-muted">No hay cobros confirmados aplicados a esta venta.</div>
                  <div v-for="payment in row.original.payments" :key="payment.id" class="grid gap-2 rounded-md border border-default bg-default/50 px-3 py-2 text-sm sm:grid-cols-[minmax(0,1.5fr)_minmax(8rem,1fr)_minmax(10rem,1.5fr)] sm:items-center">
                    <div class="min-w-0">
                      <UButton
                        :label="`Cobro #${payment.number} · ${paymentMethodLabel(payment.method)}`"
                        icon="i-lucide-arrow-up-right"
                        color="primary"
                        variant="link"
                        size="xs"
                        class="h-auto max-w-full justify-start truncate cursor-pointer px-0 text-left font-medium"
                        :aria-label="`Abrir el cobro número ${payment.number}`"
                        :title="`Abrir el cobro número ${payment.number}`"
                        @click="openPaymentDetail(row.original, payment.id)"
                      />
                      <p class="truncate text-xs text-muted">{{ payment.reference || payment.description || 'Sin referencia' }}</p>
                    </div>
                    <span class="tabular-nums">{{ formatDate(payment.date) }} · {{ formatMoney(payment.amount_applied, payment.currency_code) }}</span>
                    <span class="truncate text-xs text-muted">Aplicado a: {{ payment.applied_to.join(', ') }}</span>
                  </div>
                  <p v-if="row.original.credited_amount > 0" class="mt-1 text-xs text-muted">Notas de crédito confirmadas: {{ formatMoney(row.original.credited_amount, row.original.currency_code) }}</p>
                </div>
              </section>
            </template>
          </AsteriskTable>
        </div>
      </section>
    </div>
  </UPage>
</template>
