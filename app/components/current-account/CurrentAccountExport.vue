<script setup lang="ts">
import { ENTRY_TYPE_CONFIG } from '~/modulos/erp/current-accounts/columns'
import { useExcelExport } from '~/composables/useExcelExport'
import { resolveCurrentAccountPaymentDescription, resolveEntrySide, resolveHrValeLabel } from '~/modulos/erp/current-accounts/utils'
import { balanceChartColor } from '~/modulos/erp/current-accounts/balance-utils'

const props = defineProps<{
  entries: any[]
  account: any
  partyTypeLabel?: string
  currencyCode?: string
  projected?: boolean
  displayBalance?: number | null
  disabled?: boolean
  iconOnly?: boolean
}>()

const { exportToExcel } = useExcelExport()

const entryTypeLabel = (entry: any) => entry.reference_type === 'exchange_difference'
  ? 'Diferencia de cambio'
  : resolveHrValeLabel(entry, props.account?.party_type) ?? ENTRY_TYPE_CONFIG[entry.type]?.label ?? entry.type

const formatCurrency = (amount: number | null) => {
  if (amount === null) return '—'
  const num = Number(amount) || 0
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: props.currencyCode ?? 'ARS',
    maximumFractionDigits: 2
  }).format(num)
}

const normalizedEntries = computed(() => {
  if (props.projected) {
    return [...props.entries]
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
        || (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.id.localeCompare(b.id))
      .map(entry => ({ ...entry, visible_amount: entry.display?.amount ?? null, visible_balance: entry.display?.balance_after ?? null }))
  }
  const replacementByDocument = new Map<string, number>()
  for (const entry of props.entries) {
    if (!entry.reference_id) continue
    const amount = Number(entry.converted_amount ?? entry.amount) || 0
    if (entry.type === 'ORDER_INVOICE_REPLACEMENT') {
      replacementByDocument.set(entry.reference_id, (replacementByDocument.get(entry.reference_id) ?? 0) + amount)
    } else if (entry.type === 'ORDER_INVOICE_REPLACEMENT_REVERSAL') {
      replacementByDocument.set(entry.reference_id, Math.max(0, (replacementByDocument.get(entry.reference_id) ?? 0) - amount))
    }
  }

  let runningBalance = 0
  return [...props.entries]
    .filter(entry => !['ORDER_INVOICE_REPLACEMENT', 'ORDER_INVOICE_REPLACEMENT_REVERSAL'].includes(entry.type))
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .map((entry) => {
      const amount = Number(entry.converted_amount ?? entry.amount) || 0
      const replacement = entry.type === 'INVOICE' && entry.reference_id
        ? replacementByDocument.get(entry.reference_id) ?? 0
        : 0
      const visibleAmount = Math.max(0, amount - replacement)
      runningBalance += resolveEntrySide(entry, props.account?.party_type ?? '') === 'debit'
        ? visibleAmount
        : -visibleAmount
      return { ...entry, visible_amount: visibleAmount, visible_balance: runningBalance }
    })
})

// Exportar a Excel
const exportEntries = () => {
  const partyName = props.account?.party?.name ?? 'tercero'
  const sorted = normalizedEntries.value
  
  exportToExcel({
    filename: `movimientos_${partyName.replace(/\s+/g, '_')}`,
    sheetName: 'Movimientos',
    columns: [
      { key: 'date', label: 'Fecha', width: 18, format: (v: any) => v ? new Date(v).toLocaleDateString('es-AR') : '' },
      { key: 'type_label', label: 'Tipo', width: 20 },
      { key: 'original_amount', label: 'Monto original', width: 15 },
      { key: 'currency_code', label: 'Moneda', width: 10 },
      { key: 'exchange_rate', label: 'Tipo cambio', width: 12 },
      { key: 'debit', label: `Débito (${props.currencyCode ?? 'ARS'})`, width: 15, format: (v: any) => v != null ? formatCurrency(v) : '' },
      { key: 'credit', label: `Crédito (${props.currencyCode ?? 'ARS'})`, width: 15, format: (v: any) => v != null ? formatCurrency(v) : '' },
      { key: 'balance_after', label: `Saldo (${props.currencyCode ?? 'ARS'})`, width: 15, format: (v: any) => formatCurrency(v) },
      { key: 'description', label: 'Descripción', width: 70 },
    ],
    data: sorted.map(e => ({
      ...e,
      type_label: entryTypeLabel(e),
      original_amount: `${e.currency_code || 'ARS'} ${Number(e.amount).toFixed(2)}`,
      debit: resolveEntrySide(e, props.account?.party_type ?? '') === 'debit' ? e.visible_amount : null,
      credit: resolveEntrySide(e, props.account?.party_type ?? '') === 'credit' ? e.visible_amount : null,
      balance_after: e.visible_balance,
      description: resolveCurrentAccountPaymentDescription(e),
    }))
  })
}

// Imprimir
const printStatement = () => {
  const partyName = props.account?.party?.name ?? 'Tercero'
  const sorted = normalizedEntries.value
  
  const entriesHtml = sorted.map(e => {
    const isDebit = resolveEntrySide(e, props.account?.party_type ?? '') === 'debit'
    const amountInBase = e.visible_amount
    return `<tr>
      <td style="padding:6px 8px;border-bottom:1px solid #eee">${new Date(e.date).toLocaleDateString('es-AR')}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #eee">${entryTypeLabel(e)}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #eee">${e.currency_code || 'ARS'} ${Number(e.amount).toFixed(2)}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">${isDebit ? formatCurrency(amountInBase) : ''}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">${!isDebit ? formatCurrency(amountInBase) : ''}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right;font-weight:bold">${formatCurrency(e.visible_balance)}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #eee">${e.description || ''}</td>
    </tr>`
  }).join('')

  const balance = props.projected ? props.displayBalance ?? null : Number(props.account?.balance ?? 0)
  const balanceClass = balance === null ? '' : `color:${balanceChartColor(balance, props.account?.party_type)}`

  const html = `<!DOCTYPE html><html><head><title>Estado de Cuenta - ${partyName}</title>
    <style>body{font-family:Arial,sans-serif;margin:20px;font-size:12px}table{width:100%;border-collapse:collapse}th{background:#f5f5f5;padding:6px 8px;border-bottom:2px solid #ddd;text-align:left}.header{display:flex;justify-content:space-between;margin-bottom:20px}.balance{font-size:18px;font-weight:bold}</style>
  </head><body>
    <div class="header">
      <div><h2>Estado de Cuenta</h2><p>${partyName}</p><p>${props.partyTypeLabel || ''}</p></div>
      <div style="text-align:right"><p>Fecha: ${new Date().toLocaleDateString('es-AR')}</p><p class="balance" style="${balanceClass}">Saldo: ${formatCurrency(balance)}</p></div>
    </div>
    <table><thead><tr><th>Fecha</th><th>Tipo</th><th>Monto original</th><th style="text-align:right">Débito</th><th style="text-align:right">Crédito</th><th style="text-align:right">Saldo</th><th>Descripción</th></tr></thead><tbody>${entriesHtml}</tbody></table>
  </body></html>`

  const printWindow = window.open('', '_blank')
  printWindow?.document.write(html)
  printWindow?.document.close()
  printWindow?.print()
}

const actions = [
  { label: 'Exportar Excel', icon: 'i-lucide-download', run: exportEntries },
  { label: 'Imprimir', icon: 'i-lucide-printer', run: printStatement }
]
</script>

<template>
  <div class="flex shrink-0 items-center gap-2">
    <template v-for="action in actions" :key="action.label">
      <UTooltip v-if="iconOnly" :text="action.label" :delay-duration="300">
        <UButton
          :icon="action.icon"
          :aria-label="action.label"
          variant="outline"
          size="sm"
          square
          class="size-7 justify-center"
          :disabled="disabled"
          @click="action.run"
        />
      </UTooltip>
      <UButton
        v-else
        :label="action.label"
        :icon="action.icon"
        variant="outline"
        size="sm"
        :disabled="disabled"
        @click="action.run"
      />
    </template>
  </div>
</template>
