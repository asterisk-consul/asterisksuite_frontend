<script setup lang="ts">
import { UButton } from '#components'
import AsteriskTable from '~/components/Tablas/AsteriskTable.vue'
import type { ExtendedColumn } from '~/components/Tablas/types/tablas.types'
import { useCreditorsService, creditorMoney, creditorDate as date, creditorStatus } from '~/modulos/erp/creditors/creditors.service'
import { useRoles } from '~/modulos/access-control/composables/useRoles'
import { useCompanyRole } from '~/composables/useCompanyRole'
import { useBankAccounts } from '~/modulos/erp/bank-accounts/composables/useBankAccounts'
import { useCashBoxes } from '~/modulos/erp/cash-boxes/composables/useCashBoxes'
import { usePaymentsService } from '~/modulos/erp/payments/service/payments.service'
import { useAccountsStore } from '~/modulos/contabilidad/store/accounts.store'
import CurrentAccountCurrencySwitch from '~/components/current-account/CurrentAccountCurrencySwitch.vue'
import type { CurrentAccountCurrencyView } from '~/modulos/erp/current-accounts/types/current-accounts.types'

definePageMeta({ middleware: ['auth'] })
const route = useRoute()
const router = useRouter()
const service = useCreditorsService()
const paymentsService = usePaymentsService()
const toast = useToast()
const { hasPermission } = useRoles()
const { isOwner } = useCompanyRole()
const can = (permission: string) => isOwner.value || hasPermission(permission)
const id = String(route.params.id)
const loan = ref<any>(null)
const loading = ref(true)
let loadSequence = 0
const busy = ref(false)
const error = ref('')
const money = (amount: unknown, currency = loan.value?.currency_code) => amount === null || amount === undefined || !Number.isFinite(Number(amount)) ? '—' : creditorMoney(amount, currency)
const currencyView = ref<CurrentAccountCurrencyView>('native')
const displayCurrencyCode = computed(() => currencyView.value === 'USD' ? 'USD' : loan.value?.currency_code ?? 'ARS')
const displayCapitalPending = computed(() => currencyView.value === 'USD' ? loan.value?.usd_view?.capital_pending : loan.value?.capital_pending)
const displayInterestPending = computed(() => currencyView.value === 'USD' ? loan.value?.usd_view?.interest_pending : loan.value?.interest_pending)
const displayTotalPending = computed(() => currencyView.value === 'USD' ? loan.value?.usd_view?.total_pending : loan.value?.total_pending)
const canViewUsd = computed(() => Boolean(loan.value && loan.value.currency_code.toUpperCase() !== 'USD'))
const pendingDisbursementDraft = computed(() => loan.value?.payment_links
  ?.filter((link: any) => link.purpose === 'DISBURSEMENT' && link.payment?.status === 'DRAFT' && !link.payment?.deleted_at)
  .sort((left: any, right: any) => new Date(right.created_at).getTime() - new Date(left.created_at).getTime())[0] ?? null)
const movementRows = computed(() => [...(loan.value?.payment_links ?? [])]
  .sort((left: any, right: any) => new Date(right.created_at).getTime() - new Date(left.created_at).getTime()))
const formatExchangeRate = (value: unknown) => Number(value) > 0 ? Number(value).toLocaleString('es-AR', { maximumFractionDigits: 6 }) : null
function amountWithExchangeRate(amount: unknown, currency: string, rate: unknown) {
  if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) return '—'
  const formattedRate = formatExchangeRate(rate)
  return h('div', { class: 'text-sm' }, [
    h('span', {}, creditorMoney(amount, currency)),
    formattedRate ? h('span', { class: 'ml-1 text-xs text-muted' }, `@ ${formattedRate}`) : null,
  ])
}
const today = () => new Date().toLocaleDateString('en-CA')
const interestOpen = ref(false)
const paymentOpen = ref(false)
const confirmation = ref<'activate' | 'cancel' | null>(null)
type MovementAction = { kind: 'CONFIRM' | 'REVERSE' | 'DELETE'; payment_id: string; number: number; purpose: string; reused?: boolean }
const movementAction = ref<MovementAction | null>(null)
const movementActionTitle = computed(() => movementAction.value?.kind === 'CONFIRM'
  ? 'Confirmar movimiento del préstamo'
  : movementAction.value?.kind === 'REVERSE'
    ? 'Anular movimiento del préstamo'
    : 'Eliminar borrador del préstamo')
const movementActionDescription = computed(() => movementAction.value?.kind === 'CONFIRM'
  ? `${movementAction.value.reused ? 'Este borrador ya estaba creado. ' : ''}Se registrará el movimiento en caja o banco y se actualizará el saldo del préstamo. No se aplicará a facturas ni a la cuenta corriente comercial.`
  : movementAction.value?.kind === 'REVERSE'
    ? 'Se revertirá el movimiento de caja o banco y se recalculará el saldo del préstamo. Esta acción no se puede deshacer.'
    : 'Se eliminará solo el borrador. No afecta caja, banco ni saldo del préstamo.')
type OpeningPaymentDraft = { key: string; mode: 'INSTALLMENTS' | 'AMOUNT'; date: string; installment_ids: string[]; amount: number; exchange_rate?: number }
const openingPayments = ref<OpeningPaymentDraft[]>([])
const detailTab = ref('installments')
const detailTabs = [
  { label: 'Cuotas y saldos', value: 'installments', icon: 'i-lucide-list-ordered' },
  { label: 'Movimientos', value: 'movements', icon: 'i-lucide-arrow-left-right' },
  { label: 'Ajustes', value: 'interest', icon: 'i-lucide-sliders-horizontal' }
]
const interestPreview = ref<any>(null)
const newInterestInstallment = ref(false)
const newInterestDue = ref(today())
const interestForm = reactive({ adjustment_type: 'INTEREST', request_key: '', effective_date: today(), description: '', mode: 'FIXED', value: 0, months: 1, installment_ids: [] as string[], recalculate_interest: false, interest_rate: 0, interest_frequency: 'MONTHLY', interest_periods: 1 })
const payForm = reactive({ request_key: '', purpose: 'REPAYMENT', date: today(), payment_method: 'BANK_TRANSFER', currency_code: 'ARS', bank_account_id: '', cash_box_id: '', account_id: '', exchange_rate: undefined as number | undefined })
const applications = ref<Array<{ installment_id: string; number: number; due_date: string; selected: boolean; capital: number; interest: number; capital_max: number; interest_max: number }>>([])
const applicationMonth = ref(today().slice(0, 7))
const { bankAccounts, init: initBanks } = useBankAccounts()
const { cashBoxes, init: initCash } = useCashBoxes()
const accountsStore = useAccountsStore()
const accountingAccountOptions = computed(() => accountsStore.activeItems.map(account => ({ label: `${account.code} — ${account.name}`, value: account.id })))
const selectedAccountingAccount = computed({
  get: () => accountingAccountOptions.value.find(option => option.value === payForm.account_id) ?? undefined,
  set: (option: any) => { payForm.account_id = option?.value ?? '' }
})
const paymentFunds = computed(() => payForm.payment_method === 'BANK_TRANSFER' ? bankAccounts.value : cashBoxes.value)
const paymentCurrencyItems = computed(() => [...new Set(paymentFunds.value.filter(row => row.active).map(row => String(row.currency_code).toUpperCase()))].sort().map(code => ({ label: code, value: code })))
const crossCurrency = computed(() => Boolean(loan.value && payForm.currency_code && payForm.currency_code.toUpperCase() !== loan.value.currency_code.toUpperCase()))
const supportedCurrencyPair = computed(() => Boolean(loan.value && ['ARS', 'USD'].includes(loan.value.currency_code.toUpperCase()) && ['ARS', 'USD'].includes(payForm.currency_code.toUpperCase())))
const amountInLoanCurrency = computed(() => payForm.purpose === 'DISBURSEMENT'
  ? Number(loan.value?.capital_amount ?? 0)
  : Math.round(applications.value.filter(row => row.selected).reduce((sum, row) => sum + Number(row.capital || 0) + Number(row.interest || 0), 0) * 100) / 100)
const payTotal = computed(() => {
  if (!loan.value) return 0
  if (!crossCurrency.value) return amountInLoanCurrency.value
  if (!supportedCurrencyPair.value) return 0
  const quote = Number(payForm.exchange_rate)
  if (!Number.isFinite(quote) || quote <= 0) return 0
  const loanCurrency = loan.value.currency_code.toUpperCase()
  const paymentCurrency = payForm.currency_code.toUpperCase()
  const amount = loanCurrency === 'USD' && paymentCurrency === 'ARS'
    ? amountInLoanCurrency.value * quote
    : amountInLoanCurrency.value / quote
  return Math.round((amount + Number.EPSILON) * 100) / 100
})
const banks = computed(() => bankAccounts.value.filter(row => row.active && String(row.currency_code).toUpperCase() === payForm.currency_code.toUpperCase()).map(row => ({ label: `${row.name} · ${row.bank_name}`, value: row.id })))
const cash = computed(() => cashBoxes.value.filter(row => row.active && String(row.currency_code).toUpperCase() === payForm.currency_code.toUpperCase()).map(row => ({ label: row.name, value: row.id })))
const canSubmitPayment = computed(() => payTotal.value > 0
  && (payForm.payment_method === 'BANK_TRANSFER' ? Boolean(payForm.bank_account_id) : Boolean(payForm.cash_box_id))
  && (!crossCurrency.value || (supportedCurrencyPair.value && Number(payForm.exchange_rate) > 0)))
const interestAddedEstimate = computed(() => {
  if (interestForm.adjustment_type !== 'DEBT' || !interestForm.recalculate_interest) return 0
  const capital = Number(interestForm.value)
  const rate = Number(interestForm.interest_rate)
  const periods = Number(interestForm.interest_periods)
  if (![capital, rate, periods].every(Number.isFinite) || capital <= 0 || rate <= 0 || periods < 1) return 0
  return Math.round((capital * rate / 100 * periods + Number.EPSILON) * 100) / 100
})
const interestFrequencyItems = [
  { label: 'Mensual', value: 'MONTHLY' },
  { label: 'Bimestral (cada 2 meses)', value: 'BIMONTHLY' },
  { label: 'Anual', value: 'ANNUAL' },
]
const applicationMonthItems = computed(() => {
  const months = new Set(applications.value.map(row => String(row.due_date).slice(0, 7)).filter(value => /^\d{4}-\d{2}$/.test(value)))
  months.add(today().slice(0, 7))
  return [
    { label: 'Todos los meses', value: 'ALL' },
    ...[...months].sort().map(value => {
      const label = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}-01T00:00:00Z`))
      return { label: label.charAt(0).toLocaleUpperCase('es-AR') + label.slice(1), value }
    }),
  ]
})
const monthApplications = computed(() => applicationMonth.value === 'ALL'
  ? applications.value
  : applications.value.filter(row => String(row.due_date).slice(0, 7) === applicationMonth.value))
function ensurePaymentCurrency() {
  if (!paymentCurrencyItems.value.some(item => item.value === payForm.currency_code.toUpperCase())) {
    payForm.currency_code = paymentCurrencyItems.value[0]?.value ?? ''
  }
}
function scrollToMovements() {
  detailTab.value = 'movements'
  void nextTick(() => document.getElementById('creditor-movements')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
}
function requestMovementAction(kind: MovementAction['kind'], link: any) {
  const paymentId = link.payment_id ?? link.payment?.id ?? link.id
  if (!paymentId) {
    toast.add({ title: 'No se pudo identificar el movimiento', description: 'Actualizá el préstamo e intentá de nuevo.', color: 'error' })
    return
  }
  movementAction.value = { kind, payment_id: paymentId, number: Number(link.payment?.number ?? link.number), purpose: link.purpose, reused: Boolean(link.reused_existing_draft) }
}
async function applyMovementAction() {
  const action = movementAction.value
  if (!action || busy.value) return
  busy.value = true
  try {
    if (action.kind === 'CONFIRM') {
      await paymentsService.confirm(action.payment_id)
      toast.add({ title: 'Movimiento confirmado', description: 'Caja o banco y saldo del préstamo quedaron actualizados.', color: 'success' })
    } else if (action.kind === 'REVERSE') {
      await paymentsService.reverse(action.payment_id)
      toast.add({ title: 'Movimiento anulado', description: 'Se revirtió caja o banco y se recalculó el saldo del préstamo.', color: 'success' })
    } else {
      await paymentsService.remove(action.payment_id)
      toast.add({ title: 'Borrador eliminado', color: 'success' })
    }
    movementAction.value = null
    await load()
    scrollToMovements()
  } catch (e: any) {
    toast.add({ title: 'No se pudo completar la acción', description: e?.data?.message ?? e?.message, color: 'error' })
  } finally { busy.value = false }
}
watch(() => payForm.payment_method, () => {
  payForm.bank_account_id = ''
  payForm.cash_box_id = ''
  ensurePaymentCurrency()
})
watch(() => payForm.currency_code, () => {
  payForm.bank_account_id = ''
  payForm.cash_box_id = ''
})
async function load() {
  const sequence = ++loadSequence
  loading.value = true
  error.value = ''
  try {
    const result = await service.get(id, currencyView.value)
    if (sequence === loadSequence) loan.value = result
  } catch (e: any) {
    if (sequence === loadSequence) {
      error.value = e?.data?.message ?? 'No se pudo cargar el préstamo'
      if (currencyView.value === 'USD') currencyView.value = 'native'
    }
  } finally {
    if (sequence === loadSequence) loading.value = false
  }
}
watch(currencyView, () => { if (canViewUsd.value) void load() })
async function action() {
  if (busy.value || !confirmation.value) return
  busy.value = true
  try {
    if (confirmation.value === 'activate') {
      loan.value = await service.activate(id, {
        opening_payments: openingPayments.value.map(({ mode, date, installment_ids, amount, exchange_rate }) => ({
          mode, date,
          installment_ids: mode === 'INSTALLMENTS' ? installment_ids : undefined,
          amount: mode === 'AMOUNT' ? Number(amount) : undefined,
          exchange_rate: loan.value?.currency_code === 'ARS' && Number(exchange_rate) > 0 ? Number(exchange_rate) : undefined
        }))
      })
    } else {
      loan.value = await service.cancel(id)
    }
    confirmation.value = null
  }
  catch (e: any) { toast.add({ title: 'No se pudo completar la acción', description: e?.data?.message, color: 'error' }) }
  finally { busy.value = false }
}
function openInterest() {
  Object.assign(interestForm, { adjustment_type: 'INTEREST', request_key: crypto.randomUUID(), effective_date: today(), description: '', mode: 'FIXED', value: 0, months: 1, installment_ids: loan.value.installments.filter((row: any) => row.pending > 0).map((row: any) => row.id), recalculate_interest: false, interest_rate: 0, interest_frequency: 'MONTHLY', interest_periods: 1 })
  interestPreview.value = null
  newInterestDue.value = today()
  newInterestInstallment.value = loan.value.total_pending === 0
  interestOpen.value = true
}
function openDebtAdjustment() {
  Object.assign(interestForm, { adjustment_type: 'DEBT', request_key: crypto.randomUUID(), effective_date: today(), description: '', mode: 'FIXED', value: 0, months: 1, installment_ids: loan.value.installments.filter((row: any) => row.pending > 0).map((row: any) => row.id), recalculate_interest: false, interest_rate: 0, interest_frequency: 'MONTHLY', interest_periods: 1 })
  interestPreview.value = null
  newInterestDue.value = today()
  newInterestInstallment.value = loan.value.total_pending === 0
  interestOpen.value = true
}
watch(interestForm, () => { interestPreview.value = null }, { deep: true })
watch([newInterestInstallment, newInterestDue], () => { interestPreview.value = null })
async function interest(preview: boolean) {
  if (busy.value) return
  busy.value = true
  try {
    const payload = { ...interestForm,
      installment_ids: newInterestInstallment.value ? [] : interestForm.installment_ids,
      new_due_date: newInterestInstallment.value ? newInterestDue.value : undefined,
      expected_before: preview ? undefined : interestPreview.value?.before,
      expected_amount: preview ? undefined : interestPreview.value?.amount
    }
    const result = interestForm.adjustment_type === 'DEBT'
      ? await service.adjustment(id, payload, preview)
      : await service.interest(id, payload, preview)
    if (preview) interestPreview.value = result
    else { loan.value = result; interestOpen.value = false; toast.add({ title: interestForm.adjustment_type === 'DEBT' ? 'Deuda actualizada' : 'Intereses actualizados', color: 'success' }) }
  } catch (e: any) { toast.add({ title: interestForm.adjustment_type === 'DEBT' ? 'Revisá la deuda adicional' : 'Revisá el ajuste de intereses', description: e?.data?.message, color: 'error' }) }
  finally { busy.value = false }
}
async function openPayment(purpose: string, installmentId?: string) {
  Object.assign(payForm, { request_key: crypto.randomUUID(), purpose, date: today(), currency_code: loan.value.currency_code, bank_account_id: '', cash_box_id: '', account_id: '', exchange_rate: undefined })
  applications.value = loan.value.installments.filter((row: any) => row.pending > 0).map((row: any) => ({ installment_id: row.id, number: row.number, due_date: row.due_date, selected: row.id === installmentId, capital: row.capital_pending, interest: row.interest_pending, capital_max: row.capital_pending, interest_max: row.interest_pending }))
  applicationMonth.value = installmentId
    ? String(applications.value.find(row => row.installment_id === installmentId)?.due_date ?? today()).slice(0, 7)
    : today().slice(0, 7)
  paymentOpen.value = true
  try {
    await Promise.all([initBanks(), initCash(), accountsStore.fetchAll()])
    ensurePaymentCurrency()
  } catch (e: any) { toast.add({ title: 'No se pudieron cargar los datos del movimiento', description: e?.data?.message, color: 'error' }) }
}
function toggleAllApplications() {
  const selectAll = monthApplications.value.some(row => !row.selected)
  for (const row of monthApplications.value) row.selected = selectAll
}
async function payment() {
  if (busy.value || !canSubmitPayment.value) return
  busy.value = true
  try {
    const result = await service.payment(id, { ...payForm,
      exchange_rate: crossCurrency.value ? Number(payForm.exchange_rate) : undefined,
      bank_account_id: payForm.payment_method === 'BANK_TRANSFER' ? payForm.bank_account_id || undefined : undefined,
      cash_box_id: payForm.payment_method === 'CASH' ? payForm.cash_box_id || undefined : undefined,
      account_id: payForm.account_id || undefined,
      allocations: payForm.purpose === 'DISBURSEMENT' ? [] : applications.value.filter(row => row.selected).map(row => ({ installment_id: row.installment_id, capital: Number(row.capital), interest: Number(row.interest) }))
    })
    paymentOpen.value = false
    await load()
    scrollToMovements()
    if (result.reused_existing_draft) {
      toast.add({ title: 'Ya existía un movimiento pendiente', description: 'Lo mostramos en Movimientos para que puedas confirmarlo o eliminarlo sin duplicarlo.', color: 'info' })
      if (can('creditors.pay') && can('payments.confirm') && !loan.value?.funded) requestMovementAction('CONFIRM', { ...result, payment: result, purpose: payForm.purpose, reused_existing_draft: true })
    } else if (can('payments.confirm')) {
      requestMovementAction('CONFIRM', { payment_id: result.id, payment: result, purpose: payForm.purpose })
    } else {
      toast.add({ title: 'Borrador creado', description: 'Quedó asociado al acreedor. Un usuario con permiso para confirmar puede finalizarlo desde Movimientos.', color: 'info' })
    }
  } catch (e: any) { toast.add({ title: 'No se pudo crear el movimiento', description: e?.data?.message, color: 'error' }) }
  finally { busy.value = false }
}
const canPayInstallment = (row: any) => loan.value?.status === 'ACTIVE'
  && loan.value?.funded
  && Number(row.pending) > 0
  && can('creditors.pay')
  && can('payments.create')
const columns: ExtendedColumn<any>[] = [
  { accessorKey: 'number', header: 'Cuota', meta: { label: 'Cuota', filter: { type: 'number' } } },
  { accessorKey: 'due_date', header: 'Vencimiento', cell: ({ row }) => date(row.original.due_date), meta: { label: 'Vencimiento', filter: { type: 'date-range' } } },
  ...['capital_amount', 'interest_amount', 'capital_paid', 'interest_paid', 'pending'].map((key, index) => ({ id: key, accessorFn: (original: any) => original[currencyView.value === 'USD' ? `${key}_usd` : key], header: ['Capital', 'Interés acordado', 'Capital pagado', 'Interés pagado', 'Pendiente'][index], cell: ({ row }: any) => money(row.original[currencyView.value === 'USD' ? `${key}_usd` : key], displayCurrencyCode.value), meta: { label: ['Capital', 'Interés', 'Capital pagado', 'Interés pagado', 'Pendiente'][index], filter: { type: 'number' as const } } })),
  { id: 'actions', header: 'Acciones', enableHiding: false, cell: ({ row }) => canPayInstallment(row.original)
    ? h(UButton, { label: 'Pagar', icon: 'i-lucide-hand-coins', size: 'xs', variant: 'outline', onClick: () => { void openPayment('REPAYMENT', row.original.id) } })
    : '—', meta: { label: 'Acciones', filter: false, disableColumnVisibility: true, class: { th: 'text-right', td: 'text-right' } } }
]
const linksColumns: ExtendedColumn<any>[] = [
  { id: 'date', header: 'Fecha', accessorFn: row => row.payment.date, cell: ({ row }) => date(row.original.payment.date), meta: { label: 'Fecha', filter: { type: 'date-range' } } },
  { accessorKey: 'purpose', header: 'Operación', cell: ({ row }) => row.original.purpose === 'DISBURSEMENT' ? 'Ingreso de fondos' : 'Devolución', meta: { label: 'Operación', filter: { type: 'text' } } },
  { id: 'amount', header: 'Importe', accessorFn: row => currencyView.value === 'USD' ? row.movement_amount_usd : Number(row.payment.amount), cell: ({ row }) => amountWithExchangeRate(currencyView.value === 'USD' ? row.original.movement_amount_usd : row.original.payment.amount, currencyView.value === 'USD' ? 'USD' : row.original.payment.currency_code, row.original.exchange_rate_used), meta: { label: 'Importe', filter: { type: 'number' } } },
  { id: 'status', header: 'Estado del movimiento', accessorFn: row => row.payment.deleted_at ? 'Eliminado' : ({ DRAFT: 'Borrador', CONFIRMED: 'Confirmado', PAID: 'Pagado', CANCELLED: 'Anulado', REVERSED: 'Revertido' }[row.payment.status as string] ?? row.payment.status), meta: { label: 'Estado', filter: { type: 'text' } } },
  { id: 'action', header: 'Acciones', cell: ({ row }) => {
    const link = row.original
    const status = link.payment.status
    const actions: any[] = []
    const isActive = !link.payment.deleted_at
    const canConfirm = link.purpose !== 'DISBURSEMENT' || !loan.value?.funded
    if (isActive && status === 'DRAFT' && canConfirm && can('creditors.pay') && can('payments.confirm')) actions.push(h(UButton, { label: 'Confirmar', icon: 'i-lucide-circle-check', size: 'xs', variant: 'outline', onClick: () => requestMovementAction('CONFIRM', link) }))
    if (isActive && status === 'DRAFT' && can('payments.delete')) actions.push(h(UButton, { icon: 'i-lucide-trash-2', 'aria-label': 'Eliminar borrador', title: 'Eliminar borrador', size: 'xs', color: 'error', variant: 'ghost', onClick: () => requestMovementAction('DELETE', link) }))
    if (isActive && ['CONFIRMED', 'PAID'].includes(status) && can('creditors.pay') && can('payments.reverse')) actions.push(h(UButton, { label: 'Anular', icon: 'i-lucide-undo-2', size: 'xs', color: 'error', variant: 'ghost', onClick: () => requestMovementAction('REVERSE', link) }))
    actions.push(h(UButton, { label: `Ver #${link.payment.number}`, icon: 'i-lucide-eye', size: 'xs', variant: 'link', to: `/erp/treasury/payments/${link.payment_id}` }))
    return h('div', { class: 'flex flex-wrap justify-end gap-1' }, actions)
  }, meta: { label: 'Acciones', filter: false, class: { th: 'text-right', td: 'text-right' } } }
]
const eventsColumns: ExtendedColumn<any>[] = [
  { accessorKey: 'effective_date', header: 'Fecha de aplicación', cell: ({ row }) => date(row.original.effective_date), meta: { label: 'Fecha', filter: { type: 'date-range' } } },
  { accessorKey: 'description', header: 'Motivo', meta: { label: 'Motivo', filter: { type: 'text' } } },
  { id: 'amount', header: 'Ajuste', accessorFn: row => currencyView.value === 'USD' ? row.amount_usd : row.amount, cell: ({ row }) => amountWithExchangeRate(currencyView.value === 'USD' ? row.original.amount_usd : row.original.amount, displayCurrencyCode.value, row.original.exchange_rate_used), meta: { label: 'Ajuste', filter: { type: 'number' } } },
  { id: 'method', header: 'Cálculo', accessorFn: row => row.calculation.kind === 'DEBT'
    ? row.calculation.recalculate_interest
      ? `Deuda adicional · intereses ${row.calculation.interest_rate}% ${row.calculation.interest_frequency === 'ANNUAL' ? 'anual' : row.calculation.interest_frequency === 'BIMONTHLY' ? 'bimestral' : 'mensual'} × ${row.calculation.interest_periods ?? row.calculation.interest_months} período(s)`
      : 'Deuda adicional · sin intereses nuevos'
    : row.calculation.mode === 'FIXED' ? 'Interés pactado' : `${row.calculation.value}% mensual × ${row.calculation.months} mes(es) · base ${money(row.calculation.capital_base)}`, meta: { label: 'Cálculo' } }
]
const activationInstallments = computed(() => loan.value?.installments ?? [])
const recordedOpeningPayments = computed(() => loan.value?.simulation_settings?.opening_settlements ?? [])
const recordedOpeningTotal = computed(() => recordedOpeningPayments.value.reduce((sum: number, row: any) => sum + Number(row.amount ?? 0), 0))
const openingActionPreviews = computed(() => {
  const remaining = new Map<string, { capital: number; interest: number }>(activationInstallments.value.map((row: any): [string, { capital: number; interest: number }] => [row.id, { capital: Number(row.capital_amount), interest: Number(row.interest_amount) }]))
  return openingPayments.value.map(draft => {
    const allocations: Array<{ installment_id: string; number: number; capital: number; interest: number }> = []
    const availableBefore = Math.round([...remaining.values()].reduce((sum, row) => sum + row.capital + row.interest, 0) * 100) / 100
    if (draft.mode === 'INSTALLMENTS') {
      for (const row of activationInstallments.value.filter((item: any) => draft.installment_ids.includes(item.id))) {
        const balance = remaining.get(row.id)!
        if (balance.capital + balance.interest > 0) allocations.push({ installment_id: row.id, number: row.number, capital: balance.capital, interest: balance.interest })
      }
    } else {
      let amountLeft = Math.max(0, Number(draft.amount) || 0)
      for (const row of activationInstallments.value) {
        if (amountLeft <= 0) break
        const balance = remaining.get(row.id)!
        const interest = Math.min(balance.interest, amountLeft)
        amountLeft = Math.round((amountLeft - interest) * 100) / 100
        const capital = Math.min(balance.capital, amountLeft)
        amountLeft = Math.round((amountLeft - capital) * 100) / 100
        if (interest || capital) allocations.push({ installment_id: row.id, number: row.number, capital, interest })
      }
    }
    const amount = Math.round(allocations.reduce((sum, row) => sum + row.capital + row.interest, 0) * 100) / 100
    for (const allocation of allocations) {
      const balance = remaining.get(allocation.installment_id)!
      balance.capital = Math.round((balance.capital - allocation.capital) * 100) / 100
      balance.interest = Math.round((balance.interest - allocation.interest) * 100) / 100
    }
    return { key: draft.key, amount, availableBefore, allocations }
  })
})
const openingPaidTotal = computed(() => Math.round(openingActionPreviews.value.reduce((sum, row) => sum + row.amount, 0) * 100) / 100)
const activationValid = computed(() => openingPayments.value.every((draft, index) => {
  const preview = openingActionPreviews.value[index]
  const dateValid = Boolean(draft.date) && draft.date >= String(loan.value?.start_date).slice(0, 10)
  const modeValid = draft.mode === 'INSTALLMENTS'
    ? draft.installment_ids.length > 0 && preview.allocations.length === new Set(draft.installment_ids).size
    : Number(draft.amount) > 0 && Number(draft.amount) <= preview.availableBefore && Math.abs(Number(draft.amount) - preview.amount) < 0.001
  return dateValid && modeValid && (!draft.exchange_rate || draft.exchange_rate > 0)
}))
function openActivation() {
  openingPayments.value = []
  confirmation.value = 'activate'
}
function addOpeningPayment() {
  openingPayments.value.push({ key: crypto.randomUUID(), mode: 'AMOUNT', date: today(), installment_ids: [], amount: 0, exchange_rate: undefined })
}
function openingInstallmentItems(actionIndex: number) {
  const paid = new Map<string, { capital: number; interest: number }>()
  for (const preview of openingActionPreviews.value.slice(0, actionIndex)) for (const allocation of preview.allocations) {
    const current = paid.get(allocation.installment_id) ?? { capital: 0, interest: 0 }
    paid.set(allocation.installment_id, { capital: current.capital + allocation.capital, interest: current.interest + allocation.interest })
  }
  return activationInstallments.value.flatMap((row: any) => {
    const applied = paid.get(row.id) ?? { capital: 0, interest: 0 }
    const balance = Math.max(0, Number(row.capital_amount) - applied.capital) + Math.max(0, Number(row.interest_amount) - applied.interest)
    return balance > 0 ? [{ label: `Cuota ${row.number} · saldo ${money(balance)}`, value: row.id }] : []
  })
}
onMounted(async () => {
  await load()
  const requestedAction = String(route.query.action ?? '')
  if (!requestedAction) return
  await router.replace({ query: { ...route.query, action: undefined } })
  if (!loan.value) return

  if (requestedAction === 'activate' && loan.value.status === 'SIMULATION' && can('creditors.confirm')) {
    openActivation()
  } else if (requestedAction === 'debt' && loan.value.status === 'ACTIVE' && can('creditors.interest')) {
    openDebtAdjustment()
  } else if (requestedAction === 'interest' && loan.value.status === 'ACTIVE' && can('creditors.interest')) {
    openInterest()
  } else if (requestedAction === 'pay' && loan.value.status === 'ACTIVE' && can('creditors.pay') && can('payments.create')) {
    if (!loan.value.funded && loan.value.origin === 'NEW_FUNDS') openPayment('DISBURSEMENT')
    else if (loan.value.funded && loan.value.total_pending > 0) openPayment('REPAYMENT')
    else toast.add({ title: 'No hay pagos pendientes', description: 'El préstamo ya no tiene saldo por devolver.', color: 'info' })
  }
})
</script>

<template>
  <div class="flex flex-col gap-6">
    <UButton to="/erp/treasury/creditors" label="Volver a acreedores" icon="i-lucide-arrow-left" variant="link" class="self-start" />
    <UAlert v-if="error" :title="error" color="error" />
    <p v-if="loading">Cargando préstamo…</p>
    <template v-if="loan">
      <div class="flex flex-wrap items-start justify-between gap-4">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2"><div><h1 class="text-2xl font-semibold">{{ loan.name }}</h1><NuxtLink :to="{ path: '/erp/treasury/creditors', query: { party_id: loan.party_id } }" class="text-primary">{{ loan.party.name }} · Ver su cuenta</NuxtLink></div><UBadge variant="subtle">{{ creditorStatus[loan.display_status] }}</UBadge><UPopover :ui="{ content: 'w-80' }"><UButton label="Condiciones" icon="i-lucide-info" color="neutral" variant="ghost" size="sm" /><template #content><div class="flex flex-col gap-3 p-3 text-sm"><div><p class="font-medium">Origen e inicio</p><p class="text-muted">{{ loan.origin === 'EXISTING_DEBT' ? 'Deuda previa, sin mover caja o banco' : 'Fondos nuevos' }} · {{ date(loan.start_date) }}</p></div><div><p class="font-medium">Plan de devolución</p><p class="text-muted">Capital amortizado en partes iguales, cada {{ loan.interval_months }} mes(es).</p></div><div><p class="font-medium">Intereses iniciales</p><p class="text-muted">{{ loan.simulation_settings.interest_mode === 'NONE' ? 'Sin intereses / a definir' : loan.simulation_settings.interest_mode === 'FIXED' ? money(loan.simulation_settings.interest_value) : `${loan.simulation_settings.interest_value}% ${loan.simulation_settings.interest_frequency === 'ANNUAL' ? 'anual' : loan.simulation_settings.interest_frequency === 'BIMONTHLY' ? 'bimestral' : 'mensual'}` }}</p></div><div v-if="loan.notes" class="border-t border-default pt-2"><p class="font-medium">Notas</p><p class="whitespace-pre-wrap text-muted">{{ loan.notes }}</p></div></div></template></UPopover></div>
        <div class="flex flex-wrap gap-2">
          <UButton v-if="loan.status === 'SIMULATION' && can('creditors.confirm')" label="Registrar deuda" icon="i-lucide-check" @click="openActivation" />
          <template v-if="loan.status === 'ACTIVE'">
            <UButton v-if="can('creditors.interest')" label="Agregar deuda" icon="i-lucide-circle-plus" variant="outline" @click="openDebtAdjustment" />
            <UButton v-if="can('creditors.interest')" label="Ajustar intereses" icon="i-lucide-percent" variant="outline" @click="openInterest" />
            <UButton v-if="can('creditors.pay') && can('payments.confirm') && !loan.funded && pendingDisbursementDraft" label="Confirmar ingreso pendiente" icon="i-lucide-circle-check" @click="requestMovementAction('CONFIRM', pendingDisbursementDraft)" />
            <UButton v-else-if="can('creditors.pay') && can('payments.create') && !loan.funded" label="Registrar ingreso del préstamo" @click="openPayment('DISBURSEMENT')" />
            <UButton v-if="can('creditors.pay') && can('payments.create') && loan.funded && loan.total_pending > 0" label="Pagar cuotas" icon="i-lucide-hand-coins" @click="openPayment('REPAYMENT')" />
          </template>
          <UButton v-if="loan.status !== 'CANCELLED' && can('creditors.cancel')" label="Anular" color="error" variant="ghost" @click="() => { confirmation = 'cancel' }" />
        </div>
      </div>
      <UAlert v-if="loan.status === 'SIMULATION'" title="Esta propuesta todavía no genera deuda" description="Registrala cuando las condiciones estén acordadas. Los intereses pueden quedar en cero y cargarse después." color="info" variant="soft" />
      <UAlert v-else-if="!loan.funded && loan.status === 'ACTIVE'" title="Ingreso de fondos pendiente" description="Creá y confirmá el ingreso desde este préstamo. Hasta entonces no se incluye en la deuda consolidada ni permite devoluciones." color="warning" variant="soft" />
      <div v-if="loan.funded && pendingDisbursementDraft" class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning/5 p-3">
        <UAlert class="min-w-0 flex-1" color="warning" variant="soft" title="Quedó un borrador de ingreso además del movimiento confirmado" description="Este borrador antiguo no se puede confirmar porque el préstamo ya recibió los fondos. Podés eliminarlo desde Movimientos; no afecta el saldo." />
        <UButton label="Revisar movimientos" icon="i-lucide-arrow-down" size="sm" variant="outline" @click="scrollToMovements" />
      </div>
      <UAlert v-if="recordedOpeningPayments.length" color="info" variant="soft" title="Pagos previos registrados" :description="`${money(recordedOpeningTotal)} en ${recordedOpeningPayments.length} acción(es) antes de usar Acreedores. Reducen el saldo y conservan fecha y cotización sin crear movimientos de caja o banco.`" />
      <div class="flex flex-wrap items-center justify-between gap-2"><div class="flex items-center gap-1"><p class="text-xs text-muted">Saldos del préstamo · {{ displayCurrencyCode }}</p><UPopover :ui="{ content: 'w-80' }"><UButton icon="i-lucide-circle-help" color="neutral" variant="ghost" size="xs" aria-label="Cómo se calculan las cotizaciones" /><template #content><div class="flex flex-col gap-2 p-3 text-sm"><p><strong>Moneda nativa:</strong> muestra la moneda original del préstamo y de cada movimiento.</p><p><strong>Dólares:</strong> convierte cada importe con la cotización guardada en esa acción, si existe. Si no, usa la última cotización histórica cargada con fecha igual o anterior a la acción, del mismo tipo o la oficial.</p><p>No usa la cotización de hoy. Cuando hay cotización aplicada, se muestra junto al importe como <strong>@ tipo de cambio</strong>. Si no hay una cotización histórica disponible, el importe convertido aparece como —.</p></div></template></UPopover></div><CurrentAccountCurrencySwitch v-if="canViewUsd" v-model="currencyView" native-label="Moneda nativa" :native-code="loan.currency_code" /></div>
      <UAlert v-if="currencyView === 'USD' && Number(loan.usd_view?.missing_rates) > 0" color="warning" variant="soft" title="Faltan cotizaciones históricas" description="Algunos importes no pueden convertirse para su fecha y aparecen como —. Revisá las cotizaciones cargadas para esos días." />
      <div class="grid gap-2 sm:grid-cols-3">
        <div class="rounded-lg border border-primary/25 bg-primary/5 px-3 py-2.5">
          <div class="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted"><span>Capital pendiente</span><UTooltip text="Capital original y deuda adicional, menos el capital aplicado en pagos previos y devoluciones confirmadas o pagadas."><UButton icon="i-lucide-circle-help" color="neutral" variant="ghost" size="xs" aria-label="Cómo se calcula el capital pendiente" /></UTooltip></div>
          <p class="mt-1 text-2xl font-semibold text-primary">{{ money(displayCapitalPending, displayCurrencyCode) }}</p>
        </div>
        <div class="rounded-lg border border-warning/25 bg-warning/5 px-3 py-2.5">
          <div class="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted"><span>Intereses pendientes</span><UTooltip text="Intereses acordados y ajustes registrados, menos los intereses aplicados en pagos previos y devoluciones confirmadas o pagadas."><UButton icon="i-lucide-circle-help" color="neutral" variant="ghost" size="xs" aria-label="Cómo se calculan los intereses pendientes" /></UTooltip></div>
          <p class="mt-1 text-2xl font-semibold text-warning">{{ money(displayInterestPending, displayCurrencyCode) }}</p>
        </div>
        <div class="rounded-lg border border-success/30 bg-success/5 px-3 py-2.5">
          <div class="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted"><span>Total {{ loan.status === 'SIMULATION' ? 'proyectado' : 'pendiente' }}</span><UTooltip text="Suma del capital pendiente y los intereses pendientes en la moneda del préstamo."><UButton icon="i-lucide-circle-help" color="neutral" variant="ghost" size="xs" aria-label="Cómo se calcula el total pendiente" /></UTooltip></div>
          <p class="mt-1 text-3xl font-bold text-success">{{ money(displayTotalPending, displayCurrencyCode) }}</p>
        </div>
      </div>
      <UTabs v-model="detailTab" :items="detailTabs" :content="false" variant="link" class="w-full" />
      <section v-if="detailTab === 'installments'" class="flex flex-col gap-3"><div><h2 class="text-lg font-semibold">Cuotas y saldos</h2><p class="text-xs text-muted">Revisá capital, intereses, pagos aplicados y saldo de cada vencimiento.</p></div><AsteriskTable :data="loan.installments" :columns="columns" storage-key="creditor-installments" :page-size="12" /></section>
      <section v-else-if="detailTab === 'movements'" id="creditor-movements" class="flex flex-col gap-3 scroll-mt-6"><div><h2 class="text-lg font-semibold">Movimientos de Tesorería</h2><p class="text-xs text-muted">{{ currencyView === 'USD' ? 'Importes convertidos según la cotización histórica del movimiento.' : 'Se muestra la moneda real de cada movimiento.' }} Desde acá podés confirmar borradores o anular movimientos; caja/banco y saldo del préstamo se actualizan juntos.</p></div><AsteriskTable :data="movementRows" :columns="linksColumns" storage-key="creditor-payments" :page-size="12" /></section>
      <section v-else class="flex flex-col gap-3"><div><h2 class="text-lg font-semibold">Historial de ajustes</h2><p class="text-xs text-muted">{{ currencyView === 'USD' ? 'Importes convertidos a la cotización histórica de cada ajuste.' : 'Importes en la moneda del préstamo.' }} Últimos 100 ajustes de deuda e intereses. Los intereses iniciales se muestran en las cuotas y en las condiciones originales.</p></div><AsteriskTable :data="loan.interest_events" :columns="eventsColumns" storage-key="creditor-interest-events" :page-size="12" /></section>
    </template>

    <UModal :open="confirmation !== null" :title="confirmation === 'activate' ? 'Registrar deuda' : 'Anular préstamo'" :ui="{ content: 'sm:max-w-2xl' }" @update:open="value => { if (!value) confirmation = null }">
      <template #body><div v-if="confirmation === 'activate' && loan?.origin === 'EXISTING_DEBT'" class="flex flex-col gap-4">
        <p class="text-sm text-muted">Ingresá el capital original. Si ya hubo varios pagos, cargá una acción por cada pago para conservar su fecha y cotización. Cada importe se aplica a las cuotas más antiguas.</p>
        <div v-for="(draft, index) in openingPayments" :key="draft.key" class="flex flex-col gap-3 rounded-lg border border-default p-3">
          <div class="flex items-center justify-between gap-2"><p class="font-medium">Pago previo {{ index + 1 }}</p><UButton icon="i-lucide-trash-2" color="error" variant="ghost" size="xs" aria-label="Quitar pago previo" @click="openingPayments.splice(index, 1)" /></div>
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField label="Cómo registrarlo"><USelect v-model="draft.mode" :items="[{ label: 'Cuotas completas', value: 'INSTALLMENTS' }, { label: 'Importe pagado', value: 'AMOUNT' }]" value-key="value" class="w-full" /></UFormField>
            <UFormField label="Fecha del pago"><UInput v-model="draft.date" type="date" :min="String(loan.start_date).slice(0, 10)" class="w-full" /></UFormField>
            <UFormField v-if="draft.mode === 'INSTALLMENTS'" label="Cuotas cubiertas" class="sm:col-span-2"><USelectMenu v-model="draft.installment_ids" multiple :items="openingInstallmentItems(index)" value-key="value" class="w-full" /></UFormField>
            <UFormField v-else label="Importe pagado"><UInput v-model.number="draft.amount" type="number" min="0.01" :max="openingActionPreviews[index]?.availableBefore" step="0.01" class="w-full" /></UFormField>
            <UFormField v-if="loan.currency_code === 'ARS'" label="Cotización ARS por USD (opcional)"><UInput v-model.number="draft.exchange_rate" type="number" min="0.000001" step="0.000001" class="w-full" /><p class="mt-1 text-xs text-muted">Si queda vacía, se buscará la cotización histórica de esa fecha.</p></UFormField>
          </div>
          <div v-if="openingActionPreviews[index]?.amount > 0" class="rounded-md bg-elevated/40 p-2 text-sm"><p>Aplicado: <strong>{{ money(openingActionPreviews[index].amount) }}</strong> · Saldo luego de esta acción: <strong>{{ money(openingActionPreviews[index].availableBefore - openingActionPreviews[index].amount) }}</strong></p><div class="mt-1 flex max-h-20 flex-col gap-1 overflow-y-auto text-xs text-muted"><p v-for="row in openingActionPreviews[index].allocations" :key="row.installment_id">Cuota {{ row.number }} · Capital {{ money(row.capital) }} · Interés {{ money(row.interest) }}</p></div></div>
        </div>
        <UButton label="Agregar otro pago previo" icon="i-lucide-plus" variant="outline" class="self-start" :disabled="openingPayments.length >= 360" @click="addOpeningPayment" />
        <div v-if="openingPayments.length" class="rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm"><p>Pagado antes de usar Acreedores: <strong>{{ money(openingPaidTotal) }}</strong></p><p>Saldo estimado de la deuda: <strong>{{ money(Number(loan.total_pending) - openingPaidTotal) }}</strong></p><p class="mt-1 text-xs text-muted">El importe se distribuye en orden: primero intereses y después capital. Estas acciones no generan movimientos de caja, banco ni Tesorería.</p></div>
      </div><p v-else>{{ confirmation === 'activate' ? 'Se registrará el acuerdo y quedará pendiente de confirmar el ingreso del capital en caja o banco.' : 'Se conservará el historial y se retirará esta operación de la deuda activa. Si tiene movimientos de Tesorería vigentes, primero deberás anularlos.' }}</p></template>
      <template #footer><UButton label="Volver" variant="ghost" @click="() => { confirmation = null }" /><UButton :label="confirmation === 'activate' ? 'Registrar deuda' : 'Confirmar anulación'" :disabled="confirmation === 'activate' && !activationValid" :color="confirmation === 'activate' ? 'primary' : 'error'" :loading="busy" @click="action" /></template>
    </UModal>
    <UModal v-model:open="interestOpen" :title="interestForm.adjustment_type === 'DEBT' ? 'Agregar deuda al préstamo' : 'Agregar o ajustar intereses'" :description="interestForm.adjustment_type === 'DEBT' ? 'Sumá capital pendiente al préstamo y revisá el saldo actualizado antes de confirmar. No mueve caja ni banco.' : 'El ajuste se aplica al saldo pendiente y conserva los pagos realizados.'" :ui="{ content: 'sm:max-w-2xl' }">
      <template #body><div class="flex flex-col gap-4">
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField label="Fecha de aplicación"><UInput v-model="interestForm.effective_date" type="date" class="w-full" /></UFormField>
          <UFormField :label="interestForm.adjustment_type === 'DEBT' ? 'Deuda adicional' : 'Forma de cálculo'">
            <UInput v-if="interestForm.adjustment_type === 'DEBT'" v-model.number="interestForm.value" type="number" min="0.01" step="0.01" class="w-full" />
            <USelect v-else v-model="interestForm.mode" :items="[{ label: 'Importe fijo (+ agregar / − reducir)', value: 'FIXED' }, { label: 'Tasa mensual sobre capital pendiente actual', value: 'OUTSTANDING_CAPITAL' }, { label: 'Tasa mensual sobre capital original', value: 'ORIGINAL_CAPITAL' }]" value-key="value" class="w-full" />
          </UFormField>
          <UFormField v-if="interestForm.adjustment_type === 'INTEREST'" :label="interestForm.mode === 'FIXED' ? 'Importe del ajuste' : 'Tasa mensual (%)'"><UInput v-model.number="interestForm.value" type="number" step="0.01" class="w-full" /></UFormField>
          <UFormField v-if="interestForm.adjustment_type === 'INTEREST' && interestForm.mode !== 'FIXED'" label="Meses del período"><UInput v-model.number="interestForm.months" type="number" min="1" max="120" class="w-full" /></UFormField>
          <UFormField label="Motivo" required class="sm:col-span-2"><UInput v-model="interestForm.description" maxlength="500" class="w-full" /></UFormField>
        </div>
        <template v-if="interestForm.adjustment_type === 'DEBT'">
          <USwitch v-model="interestForm.recalculate_interest" label="Calcular intereses sobre la deuda agregada" />
          <div v-if="interestForm.recalculate_interest" class="flex flex-col gap-3">
            <div class="flex items-center gap-1">
              <span class="text-sm font-medium">Intereses</span>
              <UPopover :ui="{ content: 'w-80' }">
                <UButton icon="i-lucide-circle-help" color="neutral" variant="ghost" size="xs" aria-label="Cómo se calculan los intereses" />
                <template #content><div class="flex flex-col gap-2 p-3 text-sm"><p>Se usa interés simple, sin capitalización: <strong>capital agregado × tasa por período ÷ 100 × cantidad de períodos</strong>.</p><p>Mensual equivale a 1 mes, bimestral a 2 meses y anual a 12 meses. La tasa que ingreses corresponde a la frecuencia elegida.</p><p>Ejemplo: $100.000 al 10% anual durante 1 período suma $10.000 de interés. Si creás una cuota con vencimiento dentro de un año, esa cuota reúne el capital y sus intereses.</p></div></template>
              </UPopover>
            </div>
            <div class="grid gap-4 sm:grid-cols-3">
              <UFormField label="Tasa por período (%)"><UInput v-model.number="interestForm.interest_rate" type="number" min="0.01" step="0.01" class="w-full" /></UFormField>
              <UFormField label="Frecuencia"><USelect v-model="interestForm.interest_frequency" :items="interestFrequencyItems" value-key="value" class="w-full" /></UFormField>
              <UFormField label="Cantidad de períodos"><UInput v-model.number="interestForm.interest_periods" type="number" min="1" max="120" step="1" class="w-full" /></UFormField>
            </div>
            <div v-if="interestAddedEstimate > 0" class="rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm">
              <p>Interés calculado: <strong>{{ money(interestAddedEstimate) }}</strong></p>
              <p>Capital más interés para distribuir: <strong>{{ money(Number(interestForm.value) + interestAddedEstimate) }}</strong></p>
              <p class="mt-1 text-xs text-muted">{{ money(interestForm.value) }} × {{ interestForm.interest_rate }}% × {{ interestForm.interest_periods }} período(s)</p>
            </div>
            <p class="text-xs text-muted">Los pagos anteriores y los intereses ya acordados se conservan.</p>
          </div>
        </template>
        <USwitch v-model="newInterestInstallment" :label="interestForm.adjustment_type === 'DEBT' ? 'Crear una cuota nueva para esta deuda' : 'Crear una cuota nueva solo por intereses'" />
        <UFormField v-if="newInterestInstallment" :label="interestForm.adjustment_type === 'DEBT' ? 'Vencimiento de la cuota' : 'Vencimiento de los intereses'"><UInput v-model="newInterestDue" type="date" :min="interestForm.effective_date" class="w-full" /></UFormField>
        <UFormField v-else :label="interestForm.adjustment_type === 'DEBT' ? 'Distribuir la deuda entre estas cuotas' : 'Distribuir entre estas cuotas'"><USelectMenu v-model="interestForm.installment_ids" multiple :items="loan?.installments.filter((row: any) => row.pending > 0).map((row: any) => ({ label: `Cuota ${row.number} · pendiente ${money(row.pending)}`, value: row.id })) ?? []" value-key="value" class="w-full" /></UFormField>
        <p v-if="interestForm.adjustment_type === 'INTEREST'" class="text-xs text-muted">La tasa usa la base indicada al momento del ajuste y los meses ingresados. La fecha registra a qué día corresponde; no reconstruye saldos históricos. Los intereses no se capitalizan.</p>
        <UButton label="Ver deuda recalculada" variant="outline" :loading="busy" @click="interest(true)" />
        <UAlert v-if="interestPreview" :title="`${money(interestPreview.before)} → ${money(interestPreview.after)}`" :description="interestForm.adjustment_type === 'DEBT' ? `Se agrega ${money(interestPreview.capital_added)} de capital y ${money(interestPreview.interest_added)} de intereses.` : `Ajuste de intereses: ${money(interestPreview.amount)}`" color="info" />
        <div v-if="interestPreview" class="flex max-h-48 flex-col gap-2 overflow-y-auto text-sm"><div v-for="row in interestPreview.distribution" :key="row.installment_id" class="flex flex-wrap justify-between gap-2 rounded border border-default p-2"><span>Cuota {{ row.number }}</span><span v-if="interestForm.adjustment_type === 'DEBT'">Capital {{ money(row.capital_before) }} → {{ money(row.capital_after) }} · Interés {{ money(row.before) }} → {{ money(row.after) }}</span><span v-else>Interés {{ money(row.before) }} → {{ money(row.after) }}</span></div></div>
      </div></template>
      <template #footer><UButton label="Cancelar" variant="ghost" @click="() => { interestOpen = false }" /><UButton :label="interestForm.adjustment_type === 'DEBT' ? 'Confirmar deuda' : 'Confirmar ajuste'" :disabled="!interestPreview" :loading="busy" @click="interest(false)" /></template>
    </UModal>
    <UModal v-model:open="paymentOpen" :title="payForm.purpose === 'DISBURSEMENT' ? 'Ingreso del préstamo' : 'Pagar cuotas'" description="El movimiento queda asociado al acreedor y al préstamo. No necesitás seleccionar ni asociar una factura." :ui="{ content: 'sm:max-w-3xl' }">
      <template #body><div class="flex flex-col gap-4">
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField label="Fecha"><UInput v-model="payForm.date" type="date" class="w-full" /></UFormField>
          <UFormField label="Medio"><USelect v-model="payForm.payment_method" :items="[{ label: 'Transferencia bancaria', value: 'BANK_TRANSFER' }, { label: 'Efectivo', value: 'CASH' }]" value-key="value" class="w-full" /></UFormField>
          <UFormField label="Moneda del fondo"><USelect v-model="payForm.currency_code" :items="paymentCurrencyItems" value-key="value" class="w-full" /></UFormField>
          <UFormField v-if="payForm.payment_method === 'BANK_TRANSFER'" label="Cuenta bancaria"><USelectMenu v-model="payForm.bank_account_id" :items="banks" value-key="value" class="w-full" /></UFormField>
          <UFormField v-else label="Caja"><USelectMenu v-model="payForm.cash_box_id" :items="cash" value-key="value" class="w-full" /></UFormField>
          <UFormField label="Cuenta contable (opcional)" name="account_id">
            <USelectMenu v-model="selectedAccountingAccount" :items="accountingAccountOptions" placeholder="Sin asignar" searchable clearable class="w-full" />
          </UFormField>
          <UFormField v-if="crossCurrency && supportedCurrencyPair" label="Cotización ARS por USD" required>
            <UInput v-model.number="payForm.exchange_rate" type="number" min="0.000001" step="0.000001" class="w-full" />
            <p class="mt-1 text-xs text-muted">Se usa para la fecha del movimiento y recalcula el importe del fondo sin cambiar las cuotas seleccionadas.</p>
          </UFormField>
        </div>
        <UAlert v-if="crossCurrency && !supportedCurrencyPair" color="warning" variant="soft" title="Conversión no disponible" description="La conversión entre monedas diferentes está disponible para ARS y USD. Para otras monedas, elegí un fondo en la moneda del préstamo." />
        <div v-if="payForm.purpose === 'REPAYMENT'" class="flex flex-col gap-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div><p class="font-medium">Aplicación por cuota</p><p class="text-xs text-muted">Se muestran primero las cuotas del mes actual; podés elegir otro mes o todos los vencimientos. {{ applications.filter(row => row.selected).length }} seleccionadas.</p></div>
            <div class="flex flex-wrap items-center gap-2">
              <USelect v-model="applicationMonth" :items="applicationMonthItems" value-key="value" size="sm" class="min-w-44" aria-label="Mes de vencimiento" />
              <UButton :label="monthApplications.some(row => !row.selected) ? 'Seleccionar visibles' : 'Limpiar visibles'" size="xs" variant="outline" :disabled="monthApplications.length === 0" @click="toggleAllApplications" />
            </div>
          </div>
          <div v-if="monthApplications.length" class="flex max-h-80 flex-col gap-3 overflow-y-auto">
            <div v-for="row in monthApplications" :key="row.installment_id" class="grid grid-cols-1 gap-3 rounded-lg border border-default p-3 sm:grid-cols-3">
              <div><UCheckbox v-model="row.selected" :label="`Cuota ${row.number}`" /><p class="mt-1 text-xs text-muted">Vence {{ date(row.due_date) }} · Saldo {{ money(row.capital_max + row.interest_max) }}</p></div>
              <UFormField :label="`Capital a pagar (${loan.currency_code})`"><UInput v-model.number="row.capital" :disabled="!row.selected" type="number" min="0" :max="row.capital_max" step="0.01" class="w-full" /></UFormField>
              <UFormField :label="`Interés a pagar (${loan.currency_code})`"><UInput v-model.number="row.interest" :disabled="!row.selected" type="number" min="0" :max="row.interest_max" step="0.01" class="w-full" /></UFormField>
            </div>
          </div>
          <p v-else class="rounded border border-dashed border-default p-4 text-center text-sm text-muted">{{ applications.length ? 'No hay cuotas pendientes en este mes. Elegí otro mes o Todos los meses.' : 'No hay cuotas pendientes para aplicar.' }}</p>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-default bg-elevated/30 p-3 text-sm">
          <div><p class="text-muted">Aplicado a la deuda · {{ loan.currency_code }}</p><strong>{{ money(amountInLoanCurrency, loan.currency_code) }}</strong></div>
          <div class="text-right"><p class="text-muted">Movimiento del fondo · {{ payForm.currency_code || '—' }}</p><strong class="text-lg">{{ money(payTotal, payForm.currency_code || loan.currency_code) }}</strong></div>
        </div>
      </div></template>
      <template #footer><UButton label="Cancelar" variant="ghost" @click="() => { paymentOpen = false }" /><UButton label="Crear movimiento" icon="i-lucide-landmark" :disabled="!canSubmitPayment" :loading="busy" @click="payment" /></template>
    </UModal>
    <UModal :open="movementAction !== null" :title="movementActionTitle" :description="movementActionDescription" :ui="{ content: 'sm:max-w-lg' }" @update:open="value => { if (!value) movementAction = null }">
      <template #footer>
        <UButton label="Volver" variant="ghost" @click="movementAction = null" />
        <UButton
          :label="movementAction?.kind === 'CONFIRM' ? 'Confirmar movimiento' : movementAction?.kind === 'REVERSE' ? 'Anular movimiento' : 'Eliminar borrador'"
          :color="movementAction?.kind === 'REVERSE' || movementAction?.kind === 'DELETE' ? 'error' : 'primary'"
          :icon="movementAction?.kind === 'CONFIRM' ? 'i-lucide-circle-check' : movementAction?.kind === 'REVERSE' ? 'i-lucide-undo-2' : 'i-lucide-trash-2'"
          :loading="busy"
          @click="applyMovementAction"
        />
      </template>
    </UModal>
  </div>
</template>
