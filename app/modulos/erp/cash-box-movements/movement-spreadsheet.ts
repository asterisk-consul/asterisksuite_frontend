import type { CashBoxMovement } from './types/cash-box-movements.types'
import { getCashBoxMovementBadge, MOVEMENT_TYPE_CONFIG } from './movement-columns'
import { movementDeltaInCents } from './cash-box-history'

const headers = ['Fecha', 'Tipo', 'Descripción', 'Referencia', 'Moneda', 'Importe', 'Saldo anterior', 'Saldo', 'Estado']

function movementRow(movement: CashBoxMovement, cancelled: boolean) {
  const delta = movementDeltaInCents(movement) / 100
  const amount = delta || (MOVEMENT_TYPE_CONFIG[movement.type]?.side === 'out' ? -1 : 1) * Math.abs(Number(movement.amount))
  const date = new Date(movement.date)
  return [
    Number.isNaN(date.getTime()) ? movement.date : date.toLocaleString('es-AR'),
    getCashBoxMovementBadge(movement).label,
    movement.description ?? '',
    movement.reference_type ?? '',
    movement.currency_code,
    amount,
    Number(movement.balance_before),
    Number(movement.balance_after),
    cancelled ? 'Anulado' : 'Vigente'
  ]
}

// Evitá que Excel interprete descripciones o referencias como fórmulas.
function csvCell(value: string | number) {
  const text = typeof value === 'string' && /^[\s]*[=+@-]/.test(value) ? `'${value}` : String(value)
  return `"${text.replace(/"/g, '""')}"`
}

export async function exportCashBoxMovements(
  boxName: string,
  movements: CashBoxMovement[],
  cancelledIds: Set<string>,
  scope: 'today' | 'history',
  format: 'xlsx' | 'csv'
) {
  const rows = [headers, ...movements.map(movement => movementRow(movement, cancelledIds.has(movement.id)))]
  const safeName = boxName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase()
  const filename = `movimientos-caja-${safeName || 'caja'}-${scope === 'today' ? 'hoy' : 'historico'}`
  if (format === 'xlsx') {
    const XLSX = await import('xlsx')
    const workbook = XLSX.utils.book_new()
    const sheet = XLSX.utils.aoa_to_sheet(rows)
    sheet['!cols'] = [22, 24, 44, 24, 12, 18, 18, 18, 14].map(wch => ({ wch }))
    XLSX.utils.book_append_sheet(workbook, sheet, 'Movimientos')
    XLSX.writeFile(workbook, `${filename}.xlsx`)
    return
  }
  const csv = rows.map(row => row.map(csvCell).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${filename}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
