<script setup lang="ts">
definePageMeta({ middleware: ['auth', 'management-reports'] })

const route = useRoute()
const toast = useToast()
const exporting = ref(false)
const queryText = (key: string) => typeof route.query[key] === 'string' ? route.query[key] as string : ''
const rubro = computed(() => queryText('rubro'))
useHead({ title: computed(() => `${rubro.value || 'Detalle de gastos'} | AsteriskSuite`) })

interface Movement {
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
  base: number
  net: number
}
interface Report {
  companies: { id: string; name: string }[]
  accounts: { rubro: string; code: string; name: string; payments: Movement[] }[]
  unassigned: { payments: Movement[] }
}

const filters = computed(() => ({
  date_from: queryText('date_from'),
  date_to: queryText('date_to'),
  company_ids: queryText('company_ids'),
}))
const backLink = computed(() => ({ path: '/erp/reports/expenses-by-account', query: filters.value }))
const validSelection = computed(() => !!rubro.value && !!filters.value.company_ids)
const { data, status, error, refresh } = await useAsyncData(
  'expense-rubro-detail',
  () => validSelection.value
    ? $fetch<Report>('/api/backend/treasury/expenses-by-account/consolidated', { params: filters.value })
    : Promise.resolve(null),
  { watch: [filters, rubro], server: false },
)

// El saldo es el gasto neto acumulado del período, sin saldo inicial.
const movements = computed(() => {
  const items = (data.value?.accounts ?? [])
    .filter(account => account.rubro === rubro.value)
    .flatMap(account => account.payments.map(payment => ({ ...payment, account: `${account.code} · ${account.name}` })))
  if (rubro.value === 'Sin cuenta contable') {
    items.push(...(data.value?.unassigned.payments ?? []).map(payment => ({ ...payment, account: 'Sin cuenta contable' })))
  }
  items.sort((a, b) => a.date.localeCompare(b.date)
    || a.company_id.localeCompare(b.company_id) || a.number - b.number || a.id.localeCompare(b.id))
  let balance = 0
  return items.map(item => {
    balance += Math.round(item.net * 100)
    return { ...item, balance: balance / 100 }
  })
})
const total = computed(() => movements.value.reduce((sum, item) => sum + Math.round(item.base * 100), 0) / 100)
const netTotal = computed(() => movements.value.at(-1)?.balance ?? 0)
const money = (amount: number, currency = 'ARS') => new Intl.NumberFormat('es-AR', {
  style: 'currency', currency, maximumFractionDigits: 2,
}).format(amount)
const dateLabel = (date: string) => new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC' }).format(new Date(date))
const methodLabels: Record<string, string> = {
  CASH: 'Efectivo', CHECK: 'Cheque', BANK_TRANSFER: 'Transferencia', CREDIT_CARD: 'Tarjeta crédito',
  DEBIT_CARD: 'Tarjeta débito', VIRTUAL_WALLET: 'Billetera virtual', VALE: 'Vale RRHH',
}

async function downloadExcel() {
  if (!data.value || status.value === 'pending' || exporting.value) return
  exporting.value = true
  try {
    const XLSX = await import('xlsx')
    const workbook = XLSX.utils.book_new()
    const rows: (string | number)[][] = [
      ['Fecha', 'Empresa', 'Movimiento', 'Tercero', 'Cuenta contable', 'Medio', 'Moneda original', 'Importe original', 'Importe ARS', 'Neto ARS', 'Saldo acumulado neto ARS'],
      ...movements.value.map(item => [
        dateLabel(item.date), item.company_name, `${item.type} #${item.number}`, item.party_name || '',
        item.account, methodLabels[item.payment_method] || item.payment_method, item.currency_code,
        item.amount, item.base, item.net, item.balance,
      ]),
      ['TOTAL', '', `${movements.value.length} movimientos`, '', '', '', '', '', total.value, netTotal.value, netTotal.value],
    ]
    const sheet = XLSX.utils.aoa_to_sheet(rows)
    sheet['!cols'] = [14, 24, 24, 32, 40, 22, 18, 22, 22, 22, 28].map(wch => ({ wch }))
    sheet['!autofilter'] = { ref: `A1:K${movements.value.length + 1}` }
    for (let row = 1; row < rows.length; row++) {
      for (let col = 7; col <= 10; col++) {
        const cell = sheet[XLSX.utils.encode_cell({ r: row, c: col })]
        if (cell?.t === 'n') cell.z = '#,##0.00'
      }
    }
    XLSX.utils.book_append_sheet(workbook, sheet, 'Movimientos')
    const info = XLSX.utils.aoa_to_sheet([
      ['Rubro', rubro.value],
      ['Desde', filters.value.date_from || 'Desde el inicio'],
      ['Hasta', filters.value.date_to || 'Sin fecha final'],
      ['Empresas', data.value.companies.map(company => company.name).join(', ')],
      ['Moneda de totales', 'ARS'],
      ['Saldo acumulado', 'Suma de los importes netos del período desde cero, sin saldo inicial.'],
      ['Movimientos', movements.value.length],
      ['Total del rubro', total.value],
      ['Total Neto', netTotal.value],
    ])
    info['!cols'] = [{ wch: 24 }, { wch: 90 }]
    XLSX.utils.book_append_sheet(workbook, info, 'Información')
    const name = rubro.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9-]+/g, '-').toLowerCase()
    XLSX.writeFile(workbook, `${name}-${filters.value.date_from || 'inicio'}-${filters.value.date_to || 'sin-fin'}.xlsx`)
  } catch {
    toast.add({ title: 'No se pudo descargar el Excel', description: 'Intentá nuevamente.', color: 'error' })
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <UPage class="space-y-4">
    <AppPageHeader :title="rubro || 'Detalle de gastos'" description="Composición del rubro · movimientos e importes detallados">
      <template #links>
        <UButton label="Excel" icon="i-lucide-file-spreadsheet" variant="outline" :loading="exporting" :disabled="!data || status === 'pending' || !!error" @click="downloadExcel" />
        <UButton label="Volver al reporte" icon="i-lucide-arrow-left" variant="ghost" :to="backLink" />
      </template>
    </AppPageHeader>

    <p class="text-sm text-muted">
      Período: {{ filters.date_from ? dateLabel(filters.date_from) : 'Desde el inicio' }}
      — {{ filters.date_to ? dateLabel(filters.date_to) : 'Sin fecha final' }}
      <span v-if="data"> · {{ data.companies.map(company => company.name).join(', ') }}</span>
    </p>

    <UAlert v-if="!validSelection" color="warning" title="Seleccioná un rubro desde el reporte" description="El detalle necesita el rubro y las empresas seleccionadas." />
    <div v-else-if="status === 'pending'" role="status" class="py-8 text-center text-muted">Cargando movimientos…</div>
    <UAlert v-else-if="error" color="error" title="No se pudo cargar el detalle">
      <template #description><UButton label="Reintentar" variant="outline" @click="refresh()" /></template>
    </UAlert>
    <template v-else-if="data">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <UCard><p class="text-sm text-muted">Movimientos</p><p class="text-2xl font-bold">{{ movements.length }}</p></UCard>
        <UCard><p class="text-sm text-muted">Total del rubro (ARS)</p><p class="text-2xl font-bold">{{ money(total) }}</p></UCard>
        <UCard><p class="text-sm text-muted">Total Neto (ARS)</p><p class="text-2xl font-bold text-success">{{ money(netTotal) }}</p></UCard>
      </div>
      <UCard>
        <template #header><h2 class="font-semibold">Movimientos que componen el rubro</h2></template>
        <p class="mb-4 text-sm text-muted">Ordenados por fecha ascendente. El saldo acumulado suma los importes netos del período desde cero; no representa un saldo de caja o cuenta corriente. Totales en ARS.</p>
        <p v-if="!movements.length" class="py-8 text-center text-muted">No hay movimientos para este rubro con los filtros seleccionados.</p>
        <div v-else class="overflow-x-auto">
          <table class="w-full text-sm">
            <caption class="sr-only">Detalle de {{ rubro }}</caption>
            <thead class="text-xs text-muted border-b border-default">
              <tr>
                <th scope="col" class="p-2 text-left">Fecha</th>
                <th scope="col" class="p-2 text-left">Empresa</th>
                <th scope="col" class="p-2 text-left">Movimiento</th>
                <th scope="col" class="p-2 text-left">Tercero</th>
                <th scope="col" class="p-2 text-left">Cuenta contable</th>
                <th scope="col" class="p-2 text-left">Medio</th>
                <th scope="col" class="p-2 text-right">Importe original</th>
                <th scope="col" class="p-2 text-right">Importe ARS</th>
                <th scope="col" class="p-2 text-right">Neto ARS</th>
                <th scope="col" class="p-2 text-right">Saldo acumulado neto</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in movements" :key="`${item.company_id}:${item.type}:${item.id}`" class="border-b border-default hover:bg-muted/30">
                <td class="p-2 whitespace-nowrap">{{ dateLabel(item.date) }}</td>
                <td class="p-2">{{ item.company_name }}</td>
                <td class="p-2 whitespace-nowrap">{{ item.type }} #{{ item.number }}</td>
                <td class="p-2">{{ item.party_name || '—' }}</td>
                <td class="p-2">{{ item.account }}</td>
                <td class="p-2">{{ methodLabels[item.payment_method] || item.payment_method }}</td>
                <td class="p-2 text-right whitespace-nowrap font-mono">{{ money(item.amount, item.currency_code) }}</td>
                <td class="p-2 text-right whitespace-nowrap font-mono">{{ money(item.base) }}</td>
                <td class="p-2 text-right whitespace-nowrap font-mono">{{ money(item.net) }}</td>
                <td class="p-2 text-right whitespace-nowrap font-mono font-semibold">{{ money(item.balance) }}</td>
              </tr>
            </tbody>
            <tfoot class="bg-muted/40 font-semibold">
              <tr>
                <th scope="row" colspan="7" class="p-2 text-left">TOTAL · {{ movements.length }} movimientos</th>
                <td class="p-2 text-right whitespace-nowrap font-mono">{{ money(total) }}</td>
                <td class="p-2 text-right whitespace-nowrap font-mono">{{ money(netTotal) }}</td>
                <td class="p-2 text-right whitespace-nowrap font-mono">{{ money(netTotal) }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </UCard>
    </template>
  </UPage>
</template>
