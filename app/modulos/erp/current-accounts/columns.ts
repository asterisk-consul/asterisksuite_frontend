import { h } from 'vue'
import { NuxtLink, UButton } from '#components'
import type { CurrentAccountEntry } from '~/modulos/erp/current-accounts/types/current-accounts.types'
import type { TableColumn } from '@nuxt/ui'
import { createTableBuilder } from '@/composables/table/createColumns'
import { getDisplayedEntryAmount, getDisplayedEntryBalance, resolveCurrentAccountDescription, resolveEntrySide, resolveHrValeLabel } from './utils'
import DocumentChainPopover from '~/components/current-account/DocumentChainPopover.vue'

type Row = CurrentAccountEntry

export const ENTRY_TYPE_CONFIG: Record<string, { label: string; color?: string; side?: 'debit' | 'credit' }> = {
  PAYMENT: { label: 'Pago', color: 'error', side: 'debit' },
  VALE_DEBIT: { label: 'Vale · egreso', color: 'error', side: 'debit' },
  VALE_CREDIT: { label: 'Vale · ingreso', color: 'success', side: 'credit' },
  WITHHOLDING: { label: 'Retención', color: 'warning', side: 'debit' },
  COLLECTION: { label: 'Cobro', color: 'success', side: 'credit' },
  ADVANCE: { label: 'A cuenta', color: 'info', side: 'credit' },
  LOAN: { label: 'Préstamo', color: 'primary', side: 'credit' },
  LOAN_PAYMENT: { label: 'Pago préstamo', color: 'warning', side: 'debit' },
  ADJUSTMENT: { label: 'Ajuste', color: 'neutral', side: 'debit' },
  TRANSFER: { label: 'Transferencia', color: 'info', side: 'debit' },
  CHECK_ISSUED: { label: 'Cheque emitido', color: 'warning', side: 'debit' },
  CHECK_RECEIVED: { label: 'Cheque recibido', color: 'success', side: 'credit' },
  INVOICE: { label: 'Factura', color: 'primary', side: 'debit' },
  SUELDO: { label: 'Recibo de sueldo', color: 'primary', side: 'credit' },
  CREDIT_NOTE: { label: 'Nota de crédito', color: 'success', side: 'credit' },
  ORDER_INVOICE_REPLACEMENT: { label: 'Reemplazo OV → factura', color: 'info', side: 'credit' },
  ORDER_INVOICE_REPLACEMENT_REVERSAL: { label: 'Reversión reemplazo OV → factura', color: 'warning', side: 'debit' },
  DEBIT_NOTE: { label: 'Nota de débito', color: 'secondary', side: 'debit' },
  NO_DEBIT: { label: 'No débito', color: 'neutral', side: 'credit' },
  DEBIT: { label: 'Débito', color: 'warning', side: 'debit' },
  CREDIT: { label: 'Crédito', color: 'success', side: 'credit' },
  OPENING_BALANCE: { label: 'Saldo inicial', color: 'info', side: 'credit' }
}

function resolveReferenceLink(entry: CurrentAccountEntry, partyType?: string): { to: string; label: string } | null {
  if (entry.reference_type === 'exchange_difference' && entry.reference_id) {
    return partyType === 'CUSTOMER'
      ? { to: `/erp/sales/${entry.reference_id}`, label: 'Comprobante' }
      : { to: `/erp/purchases/purchases-documents/${entry.reference_id}`, label: 'Comprobante' }
  }
  if (entry.reference_type === 'withholding') {
    return { to: '/erp/fiscal/withholdings', label: 'Retención fiscal' }
  }
  if (entry.payment_id || entry.reference_type === 'payment') {
    const id = entry.payment_id ?? entry.reference_id
    if (id) return { to: `/erp/treasury/payments/${id}`, label: 'Pago' }
  }
  if (entry.reference_type === 'document' || entry.reference_type === 'document_reversal' || entry.reference_type === 'document_balance_adjustment') {
    if (!entry.reference_id) return null
    const category = entry.document_chain?.find(node => node.id === entry.reference_id)?.category
    const label = entry.reference_type === 'document_balance_adjustment'
      ? 'Ajuste de comprobante'
      : entry.type === 'OPENING_BALANCE' ? 'Saldo inicial' : category === 'ORDER' ? 'Orden de venta' : 'Factura'
    if (partyType === 'CUSTOMER') {
      return { to: category === 'ORDER' ? `/erp/orders/${entry.reference_id}` : `/erp/sales/${entry.reference_id}`, label }
    }
    return { to: `/erp/purchases/purchases-documents/${entry.reference_id}`, label }
  }
  if (entry.reference_type === 'order_invoice_replacement' && entry.reference_id) {
    return { to: `/erp/sales/${entry.reference_id}`, label: 'Factura' }
  }
  return null
}

function formatCurrency(amount: number | string | null | undefined, currency = 'ARS'): string {
  const num = Number(amount) || 0
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency, maximumFractionDigits: 2 }).format(num)
}

export const currentAccountEntryColumns = (actions: {
  onSortFieldSelect?: (columnId: string) => void
  onViewDetails?: (entry: Row) => void
  partyType?: string
  baseCurrency?: string
  projected?: boolean
  canDeleteManualAdjustments?: boolean
  onDeleteManualAdjustment?: (entry: Row) => void
}): TableColumn<Row>[] => {
  const build = createTableBuilder<Row>({
    locale: 'es-AR',
    onSortFieldSelect: actions?.onSortFieldSelect
  })

  const baseCurrency = actions?.baseCurrency ?? 'ARS'
  const valeFilterLabels: Record<string, string> = actions?.partyType === 'PARTNER'
    ? { VALE_DEBIT: 'Retiros, reembolsos y préstamos', VALE_CREDIT: 'Aportes y vales de socio' }
    : actions?.partyType === 'EMPLOYEE'
      ? { VALE_DEBIT: 'Vales de empleado · Débito', VALE_CREDIT: 'Vales de empleado · Crédito' }
      : {}

  return [
    ...build([
      {
        id: 'details',
        label: '',
        column: { enableSorting: false, enableHiding: false },
        meta: { label: 'Detalle', disableColumnVisibility: true },
        cell: ({ row }) => h(UButton, {
          icon: 'i-lucide-eye',
          size: 'sm',
          color: 'neutral',
          variant: 'ghost',
          'aria-label': 'Ver detalle del movimiento',
          onClick: () => actions.onViewDetails?.(row.original)
        })
      },
      {
        key: 'date',
        label: 'Fecha',
        sortable: true,
        date: true
      },
      {
        key: 'type',
        label: 'Tipo',
        sortable: true,
        badge: {
          resolve: (row) => {
            const config = ENTRY_TYPE_CONFIG[row.type]
            let label = resolveHrValeLabel(row, actions?.partyType) ?? config?.label ?? row.type

            if (row.reference_type === 'order_invoice_replacement') {
              label = 'Reemplazo OV → factura'
            }

            if (row.reference_type === 'exchange_difference') {
              label = 'Diferencia de cambio'
            }

            if (row.type === 'INVOICE' && (actions?.partyType === 'EMPLOYEE' || actions?.partyType === 'PARTNER')) {
              label = 'Recibo de sueldo'
            }

            if (row.type === 'ADJUSTMENT' && row.description?.startsWith('Anulación Vale #')) {
              label = 'Anulación de vale'
            }
            if (row.reference_type === 'document_balance_adjustment') {
              label = 'Ajuste de diferencia'
            }

            return {
              label,
              color: (config?.color as any) ?? 'neutral'
            }
          }
        },
        meta: {
          filter: {
            type: 'select',
            operators: ['equals'],
            options: Object.entries(ENTRY_TYPE_CONFIG).map(([value, config]) => ({
              label: valeFilterLabels[value] ?? config.label,
              value
            }))
          }
        }
      },
      {
        key: 'reference',
        label: 'Comprobante',
        cell: ({ row }) => {
          const entry = row.original
          const link = resolveReferenceLink(entry, actions?.partyType)
          if (!link) {
            if (entry.reference_type === 'hr_vale') {
              return entry.description?.match(/Vale #\d+/)?.[0] ?? 'Vale'
            }
            return '—'
          }
          const text = resolveCurrentAccountDescription(entry.description) || link.label
          const hasChain = entry.document_chain && entry.document_chain.length > 1
          return h('div', { class: 'inline-flex items-center gap-1' }, [
            h(
              NuxtLink,
              {
                to: link.to,
                class: 'inline-flex items-center gap-1 text-primary hover:underline text-sm font-medium'
              },
              () => [
                h('span', text),
                h('i', { class: 'i-lucide-external-link text-xs' })
              ]
            ),
            hasChain
              ? h(DocumentChainPopover, { chain: entry.document_chain!, partyType: actions?.partyType })
              : null
          ])
        }
      },
      {
        key: 'user_name',
        label: 'Usuario',
        sortable: true,
        cell: ({ row }) => row.original.user_name ?? '—'
      },
      {
        key: 'original_amount',
        label: 'Monto original',
        cell: ({ row }) => {
          const value = row.original.amount
          if (value == null) return '—'
          const currency = row.original.currency_code || baseCurrency
          return h('div', { class: 'text-sm' }, [
            h('span', {}, formatCurrency(value, currency)),
            row.original.exchange_rate
              ? h('span', { class: 'text-xs text-muted ml-1' }, `@ ${row.original.exchange_rate}`)
              : null
          ])
        }
      },
      {
        key: 'debit',
        label: 'Debito',
        cell: ({ row }) => {
          if (resolveEntrySide(row.original, actions?.partyType) !== 'debit') return '—'
          const value = getDisplayedEntryAmount(row.original)
          if (value == null) return '—'
          return h('span', { class: 'font-medium' }, formatCurrency(value, baseCurrency))
        }
      },
      {
        key: 'credit',
        label: 'Credito',
        cell: ({ row }) => {
          if (resolveEntrySide(row.original, actions?.partyType) !== 'credit') return '—'
          const value = getDisplayedEntryAmount(row.original)
          if (value == null) return '—'
          return h('span', { class: 'font-medium' }, formatCurrency(value, baseCurrency))
        }
      },
      {
        key: 'balance_before',
        label: 'Saldo ant.',
        cell: ({ row }) => {
          const value = getDisplayedEntryBalance(row.original, 'balance_before')
          if (value == null) return '—'
          return formatCurrency(value, baseCurrency)
        }
      },
      {
        key: 'balance_after',
        label: 'Saldo',
        sortable: true,
        accessorFn: row => getDisplayedEntryBalance(row, 'balance_after'),
        cell: ({ row }) => {
          const value = getDisplayedEntryBalance(row.original, 'balance_after')
          if (value == null) return '—'
          return h('span', { class: 'font-semibold' }, formatCurrency(value, baseCurrency))
        }
      },
      {
        key: 'description',
        label: 'Descripción',
        cell: ({ row }) => resolveCurrentAccountDescription(row.original.description) ?? '—'
      }
    ]).filter(column => !actions.projected || column.id !== 'original_amount'),
    ...(actions.canDeleteManualAdjustments && actions.onDeleteManualAdjustment
      ? [{
          id: 'actions',
          header: '',
          cell: ({ row }: any) => row.original.type === 'ADJUSTMENT'
            && ['manual_balance_correction', 'document_balance_adjustment'].includes(row.original.reference_type ?? '')
            && !row.original.payment_id
            ? h(UButton, {
                icon: 'i-lucide-trash-2',
                color: 'error',
                variant: 'ghost',
                size: 'xs',
                'aria-label': 'Eliminar ajuste',
                onClick: () => actions.onDeleteManualAdjustment?.(row.original)
              })
            : null
        } as TableColumn<Row>]
      : [])
  ]
}
