import { h } from 'vue'
import type { TableColumn } from '@nuxt/ui'
import { UBadge, UButton } from '#components'
import type { Check } from '~/modulos/erp/checks/types/checks.types'
import { createTableBuilder } from '@/composables/table/createColumns'
import StatusToggle from '@/components/ui/PopoverTableActive.vue'
import { getArgentinaDateKey, getCheckDateKey } from './utils/check-dates'

type Row = Check
const statusConfig: Record<string, { label: string }> = {
  PENDING: { label: 'Pendiente' }, CONFIRMED: { label: 'Confirmado' },
  CLEARED: { label: 'Acreditado / debitado' }, BOUNCED: { label: 'Rechazado' },
  REJECTED: { label: 'Rechazado' }, CANCELLED: { label: 'Cancelado' }
}

function getAvailableStatuses(row: Check, permissions: { canDeposit?: boolean; canReject?: boolean }) {
  const clearedLabel = row.is_own ? 'Debitado' : row.bank_account_id || row.bank_account_external_id || row.deposit_date ? 'Depositado' : 'Cobrado / aplicado'
  const all = [
    { value: 'PENDING', label: 'Pendiente', color: 'warning' as const },
    { value: 'CONFIRMED', label: 'Confirmado', color: 'info' as const },
    { value: 'CLEARED', label: row.status === 'CLEARED' ? clearedLabel : 'Depositar', badgeLabel: clearedLabel, color: 'success' as const },
    { value: 'BOUNCED', label: 'Rechazar (bounce)', color: 'error' as const },
    { value: 'CANCELLED', label: 'Cancelar', color: 'neutral' as const }
  ]
  if (['CLEARED', 'CANCELLED', 'BOUNCED'].includes(row.status))
    return all.map(option => ({ ...option, disabled: option.value !== row.status }))
  // Un cheque propio se confirma al confirmar el pago al que está asociado.
  // Los cheques de terceros se resuelven desde Pendiente, sin confirmación manual.
  const allowed = row.is_own
    ? row.status === 'CONFIRMED' ? ['CONFIRMED', 'CANCELLED'] : ['PENDING', 'CANCELLED']
    : row.check_format === 'ECHEQ'
      ? row.status === 'CONFIRMED' ? ['CONFIRMED', 'BOUNCED'] : ['PENDING', 'BOUNCED']
      : row.status === 'CONFIRMED' ? ['CONFIRMED', 'CLEARED', 'BOUNCED'] : ['PENDING', 'CLEARED', 'BOUNCED']
  return all.map(option => {
    const hasPermission = option.value === 'CLEARED'
      ? permissions.canDeposit
      : ['CANCELLED', 'BOUNCED'].includes(option.value)
        ? permissions.canReject
        : true
    return {
      ...option,
      disabled: !allowed.includes(option.value) || option.value === row.status || !hasPermission
    }
  })
}

export function hasInactivePaymentLink(check: Check) {
  if (!check.payment_id) return false
  const relatedPayments = getRelatedPayments(check)
  const hasActiveAssociation = relatedPayments.some(payment => !isInactivePayment(payment))
  return !hasActiveAssociation && Boolean(!check.payment || isInactivePayment(check.payment))
}

export function canReleaseInactivePaymentLink(check: Check) {
  return hasInactivePaymentLink(check)
}

function isInactivePayment(payment: NonNullable<Check['payment']>) {
  return Boolean(payment.deleted_at || ['CANCELLED', 'REVERSED'].includes(payment.status))
}

function getRelatedPayments(check: Check) {
  const relatedPayments = new Map<string, NonNullable<Check['payment']>>()
  if (check.payment) relatedPayments.set(check.payment.id, check.payment)
  for (const allocation of check.payment_allocations ?? []) {
    if (allocation.payment) relatedPayments.set(allocation.payment.id, allocation.payment)
  }
  return [...relatedPayments.values()]
}

function getRelatedParties(check: Check) {
  const parties = new Map<string, NonNullable<NonNullable<Check['payment']>['party']>>()
  for (const payment of getRelatedPayments(check)) {
    if (payment.party) parties.set(payment.party.id, payment.party)
  }
  return [...parties.values()]
}

export const checkColumns = (actions: {
  onDetail?: (row: Row) => void; onEdit?: (row: Row) => void; onDelete?: (row: Row) => void
  onDeposit?: (row: Row) => void; onResolve?: (row: Row) => void; onProcess?: (row: Row) => void
  onRevert?: (row: Row) => void; onSortFieldSelect?: (columnId: string) => void
  onStatusChange?: (row: Row, newStatus: string) => void
  onReleasePaymentLink?: (row: Row) => void
  canViewPayments?: boolean
  canDeposit?: boolean
  canReject?: boolean
  canReleasePaymentLink?: boolean
}): TableColumn<Row>[] => {
  const build = createTableBuilder<Row>({ locale: 'es-AR', onSortFieldSelect: actions.onSortFieldSelect })
  return build([
    {
      id: 'check_number', accessorFn: row => `${row.check_number} ${row.bank_name || ''}`, label: 'Cheque', sortable: true,
      cell: ({ row }) => h('button', {
        class: 'group flex min-w-36 flex-col items-start text-left', onClick: () => actions.onDetail?.(row.original)
      }, [
        h('span', { class: 'font-semibold text-highlighted group-hover:text-primary' }, `N° ${row.original.check_number}`),
        h('span', { class: 'text-xs text-muted' }, row.original.bank_name || 'Banco sin informar')
      ]),
      meta: { class: { th: 'min-w-40', td: 'min-w-40' } }
    },
    {
      key: 'status', label: 'Estado', sortable: true,
      cell: ({ row }) => {
        const isOverdue = ['PENDING', 'CONFIRMED'].includes(row.original.status)
          && getCheckDateKey(row.original.due_date) < getArgentinaDateKey()
        const options = getAvailableStatuses(row.original, actions)
        return h('div', { class: 'flex min-w-40 flex-col items-start gap-1' }, [
          h(StatusToggle, {
            modelValue: row.original.status, options,
            disabled: !options.some(option => !option.disabled && option.value !== row.original.status),
            title: 'Cambiar estado', badgeClass: 'px-2.5 py-1 text-sm font-semibold',
            'onUpdate:modelValue': (value: unknown) => {
              if (typeof value === 'string') actions.onStatusChange?.(row.original, value)
            }
          }),
          ...(isOverdue ? [h('span', { class: 'inline-flex items-center gap-1 text-xs font-medium text-error' }, [
            h('span', { class: 'i-lucide-circle-alert size-3.5' }), 'Vencido'
          ])] : [])
        ])
      },
      meta: {
        class: { th: 'min-w-44', td: 'min-w-44' },
        filter: { type: 'select', operators: ['equals'], options: Object.entries(statusConfig).map(([value, config]) => ({ label: config.label, value })) }
      }
    },
    {
      id: 'actions', label: 'Acciones', meta: { class: { th: 'min-w-56', td: 'min-w-56' } },
      cell: ({ row }) => h('div', { class: 'flex min-w-max flex-wrap gap-1' }, [
        ...(actions.canReleasePaymentLink && canReleaseInactivePaymentLink(row.original)
          ? [h(UButton, {
              icon: 'i-lucide-unlink', size: 'xs', variant: 'soft', color: 'warning',
              label: 'Desvincular', onClick: () => actions.onReleasePaymentLink?.(row.original)
            })]
          : []),
        ...(row.original.is_own && row.original.status === 'PENDING'
          ? [h('span', {
              class: 'px-2 py-1 text-xs text-muted',
              title: 'Los cheques propios se confirman cuando se confirma el pago asociado'
            }, getRelatedPayments(row.original).some(payment => !isInactivePayment(payment))
              ? 'Confirmar el pago asociado'
              : 'Asociar a un pago para confirmar')]
          : []),
        ...(row.original.is_own && row.original.status === 'CONFIRMED' && getCheckDateKey(row.original.due_date) <= getArgentinaDateKey()
          ? actions.canDeposit
            ? [h(UButton, { icon: 'i-lucide-landmark', size: 'xs', variant: 'soft', color: 'warning', label: 'Procesar débito', onClick: () => actions.onProcess?.(row.original) })]
            : [h('span', { class: 'px-2 py-1 text-xs text-muted', title: 'Requiere el permiso checks.deposit' }, 'Sin permiso para registrar débito')]
          : []),
        ...(!row.original.is_own && ['PENDING', 'CONFIRMED'].includes(row.original.status)
          ? [
              h(UButton, { icon: 'i-lucide-list-checks', size: 'xs', variant: 'soft', color: 'primary', label: 'Resolver', onClick: () => actions.onResolve?.(row.original) }),
              ...(row.original.check_format === 'ECHEQ'
                ? [h('span', { class: 'px-2 py-1 text-xs text-muted', title: 'Se acredita automáticamente en la cuenta seleccionada al vencimiento' }, 'Acreditación automática')]
                : [h(UButton, { icon: 'i-lucide-building-2', size: 'xs', variant: 'ghost', color: 'success', label: 'Depositar', onClick: () => actions.onDeposit?.(row.original) })])
            ] : []),
        ...(actions.canDeposit && row.original.status === 'CLEARED' && (row.original.bank_account_id || row.original.bank_account_external_id)
          ? [h(UButton, { icon: 'i-lucide-undo-2', size: 'xs', variant: 'ghost', color: 'warning', label: 'Revertir', onClick: () => actions.onRevert?.(row.original) })] : []),
        ...(row.original.status !== 'CLEARED'
          ? [h(UButton, { icon: 'i-lucide-pencil', size: 'xs', variant: 'ghost', color: 'neutral', label: 'Editar', onClick: () => actions.onEdit?.(row.original) }),
              h(UButton, { icon: 'i-lucide-trash-2', size: 'xs', variant: 'ghost', color: 'error', 'aria-label': 'Eliminar cheque', onClick: () => actions.onDelete?.(row.original) })] : [])
      ])
    },
    {
      key: 'is_own', label: 'Tipo',
      badge: { resolve: row => ({ label: row.is_own ? 'Propio' : 'De tercero', color: row.is_own ? 'info' : 'neutral' }) },
      meta: { filter: { type: 'select', operators: ['equals'], options: [{ label: 'Propio', value: true }, { label: 'Tercero', value: false }] } }
    },
    {
      key: 'check_format', label: 'Formato',
      badge: { resolve: row => ({ label: row.check_format === 'ECHEQ' ? 'eCheq' : 'Físico', color: row.check_format === 'ECHEQ' ? 'info' : 'neutral' }) },
      meta: { filter: { type: 'select', operators: ['equals'], options: [{ label: 'Cheque físico', value: 'PAPER' }, { label: 'eCheq', value: 'ECHEQ' }] } }
    },
    {
      key: 'amount', label: 'Monto', sortable: true,
      cell: ({ row }) => new Intl.NumberFormat('es-AR', {
        style: 'currency', currency: row.original.currency_code || 'ARS', maximumFractionDigits: 2
      }).format(Number(row.original.amount)),
      meta: { class: { th: 'text-right', td: 'text-right font-semibold whitespace-nowrap' } }
    },
    {
      id: 'party_name', label: 'Cliente / Proveedor', accessorFn: row => getRelatedParties(row).map(party => party.name).join(' '),
      cell: ({ row }) => {
        const parties = getRelatedParties(row.original)
        return parties.length
          ? h('div', { class: 'flex min-w-36 flex-col gap-1' }, parties.map(party => h('div', { class: 'flex flex-col' }, [
              h('span', { class: 'text-sm font-medium' }, party.name),
              h('span', { class: 'text-xs text-muted' }, party.type === 'CUSTOMER' ? 'Cliente' : 'Proveedor')
            ])))
          : '—'
      }
    },
    {
      id: 'related_payments',
      label: 'Pago / Cobro',
      accessorFn: row => getRelatedPayments(row)
        .map(payment => `${payment.type === 'COLLECTION' ? 'Cobro' : 'Pago'} #${payment.number}`)
        .join(' '),
      searchValue: row => {
        const payments = getRelatedPayments(row)
        const activePayments = payments.filter(payment => !isInactivePayment(payment))
        return [
          ...payments.flatMap(payment => [
            payment.type === 'COLLECTION' ? 'Cobro' : 'Pago',
            `#${payment.number}`,
            payment.status,
            statusConfig[payment.status]?.label,
            payment.deleted_at ? 'eliminado' : '',
            payment.status === 'CANCELLED' ? 'anulado' : '',
            payment.status === 'REVERSED' ? 'revertido' : '',
            payment.status === 'REJECTED' ? 'rechazado' : ''
          ]),
          activePayments.length ? '' : 'Pendiente de asociar'
        ]
      },
      cell: ({ row }) => {
        const payments = getRelatedPayments(row.original)
        const activePayments = payments.filter(payment => !isInactivePayment(payment))
        const historicalPayments = payments.filter(isInactivePayment)
        const historicalLabel = historicalPayments
          .map(payment => `${payment.type === 'COLLECTION' ? 'Cobro' : 'Pago'} #${payment.number}${payment.deleted_at ? ' · Eliminado' : payment.status === 'CANCELLED' ? ' · Anulado' : ' · Rechazado'}`)
          .join(' · ')
        const history = historicalLabel
          ? h('span', { class: 'text-xs text-muted', title: `Historial: ${historicalLabel}` }, `Historial: ${historicalLabel}`)
          : null

        if (!activePayments.length) {
          return h('div', { class: 'flex min-w-36 flex-col items-start gap-1' }, [
            h(UBadge, { label: 'Pendiente de asociar', color: 'warning', variant: 'subtle', size: 'sm' }),
            ...(history ? [history] : [])
          ])
        }

        return h('div', { class: 'flex min-w-32 flex-col items-start gap-1' }, [
          ...activePayments.map(payment => {
            const label = `${payment.type === 'COLLECTION' ? 'Cobro' : 'Pago'} #${payment.number}`
            return actions.canViewPayments
              ? h(UButton, {
                  label,
                  to: `/erp/treasury/payments/${payment.id}`,
                  icon: 'i-lucide-arrow-up-right',
                  size: 'xs',
                  variant: 'link',
                  color: payment.type === 'COLLECTION' ? 'success' : 'primary',
                  class: 'h-auto min-h-0 px-0 py-0 font-medium',
                  onClick: (event: Event) => event.stopPropagation()
                })
              : h('span', { class: 'text-xs font-medium' }, label)
          }),
          ...(history ? [history] : [])
        ])
      },
      meta: { class: { th: 'min-w-36', td: 'min-w-36' } }
    },
    { key: 'issuer_name', label: 'Emisor', sortable: true },
    {
      id: 'bank_account_info', label: 'Cuenta bancaria',
      accessorFn: row => row.bank_account ? `${row.bank_account.bank_name} - ${row.bank_account.name}` : row.bank_account_external_id ? 'Cuenta compartida' : '—',
      cell: ({ row }) => {
        const account = row.original.bank_account
        if (!account) {
          if (row.original.bank_account_external_id) {
            return h('span', { class: 'text-xs text-primary', title: `Empresa titular: ${row.original.bank_account_company_id}` }, 'Cuenta compartida')
          }
          const label = row.original.is_own ? 'Sin cuenta asignada' : row.original.status === 'CLEARED' ? '—' : 'Se define al depositar'
          return h('span', { class: 'text-xs text-muted' }, label)
        }
        return h('div', { class: 'flex min-w-36 flex-col' }, [
          h('span', { class: 'text-sm' }, account.name), h('span', { class: 'text-xs text-muted' }, account.bank_name)
        ])
      }
    },
    {
      id: 'bank_concept_info', label: 'Concepto de acreditación',
      accessorFn: row => row.bank_concept ? `${row.bank_concept.code} ${row.bank_concept.name}` : '',
      cell: ({ row }) => row.original.bank_concept
        ? h(UBadge, { label: `${row.original.bank_concept.code} · ${row.original.bank_concept.name}`, color: 'neutral', variant: 'subtle', size: 'sm' })
        : '—',
      meta: { class: { th: 'min-w-48', td: 'min-w-48' } }
    },
    { key: 'issue_date', label: 'Emisión', sortable: true, date: true, meta: { class: { th: 'whitespace-nowrap', td: 'whitespace-nowrap text-muted' } } },
    { key: 'due_date', label: 'Vencimiento', sortable: true, date: true, meta: { class: { th: 'whitespace-nowrap', td: 'whitespace-nowrap font-medium' } } }
  ])
}
