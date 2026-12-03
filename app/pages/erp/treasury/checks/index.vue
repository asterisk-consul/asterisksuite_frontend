<script setup lang="ts">
definePageMeta({ middleware: ['auth'] })

import type { ButtonProps } from '@nuxt/ui'
import type { SortingState } from '@tanstack/vue-table'
import type { FilterField, SortField } from '~/components/Tablas/TableToolbar.vue'
import type { TableFilter } from '~/components/Tablas/types/tablas.types'

import { useChecks } from '~/modulos/erp/checks/composables/useChecks'
import { checkColumns, hasInactivePaymentLink } from '~/modulos/erp/checks/columns'
import type { Check } from '~/modulos/erp/checks/types/checks.types'
import { useBankAccountsService } from '~/modulos/erp/bank-accounts/service/bank-accounts.service'
import type { BankAccount } from '~/modulos/erp/bank-accounts/types/bank-accounts.types'
import { useCashBoxes } from '~/modulos/erp/cash-boxes/composables/useCashBoxes'
import { useAuthStore } from '~/modulos/auth/auth.store'
import { useRoles } from '~/modulos/access-control/composables/useRoles'
import { useCompanyRole } from '~/composables/useCompanyRole'
import { formatCheckDate, getArgentinaDateKey, getCheckDateKey } from '~/modulos/erp/checks/utils/check-dates'
import { CHECK_ALERT_DAYS_STORAGE_KEY, DEFAULT_CHECK_ALERT_DAYS, filterUpcomingChecks, normalizeCheckAlertDays, parseCheckOwnership } from '~/modulos/erp/checks/utils/check-upcoming'
import type { CheckAlertCard, CheckAlertKind } from '~/modulos/erp/checks/types/check-alerts.types'
import CheckAlertCards from '~/components/erp/CheckAlertCards.vue'
import CheckAlertDaysSettings from '~/components/erp/CheckAlertDaysSettings.vue'
import CheckStatusVisibilityPopover from '~/modulos/erp/checks/components/CheckStatusVisibilityPopover.vue'
import { sumCheckTotals } from '~/modulos/erp/checks/utils/check-totals'
import { useIntakeRecordsService } from '~/modulos/erp/intake/intake-records.service'
import { useIntercompanyTreasuryService } from '~/modulos/erp/treasury/intercompany-treasury.service'
import type { IntercompanyFundOption } from '~/modulos/erp/treasury/intercompany-treasury.service'

import AsteriskTable from '~/components/Tablas/AsteriskTable.vue'

const toast = useToast()
const intakeService = useIntakeRecordsService()
const authStore = useAuthStore()
const { hasPermission } = useRoles()
const { isOwnerOrAdmin } = useCompanyRole()
const router = useRouter()
const route = useRoute()
const intakeId = computed(() => route.query.intakeId as string | undefined)

const {
  checks,
  loading,
  init,
  remove,
  releaseInactivePaymentLink,
  bounce,
  reject,
  deposit,
  collectInCashBox,
  debitOwnCheck,
  settleOwnCheckFromCashBox,
  revert
} = useChecks()
const { cashBoxes, init: initCashBoxes } = useCashBoxes()

const bankAccountsService = useBankAccountsService()

const sorting = ref<SortingState>([])
const deleteModalOpen = ref(false)
const deletingCheck = ref<Check | null>(null)
const deleting = ref(false)
const releaseLinkModalOpen = ref(false)
const releasingLinkCheck = ref<Check | null>(null)
const releasingLink = ref(false)
const showOnlyInactivePaymentLinks = ref(false)
const checkFilterValues = ref<Record<string, string>>({})
const tableFilters = ref<TableFilter[]>([])
const hiddenCheckStatuses = ref<string[]>([])
const checkStatusOptions = [
  { value: 'PENDING', label: 'Pendiente' },
  { value: 'CONFIRMED', label: 'Confirmado' },
  { value: 'CLEARED', label: 'Acreditado / debitado', defaultHidden: true },
  { value: 'CANCELLED', label: 'Cancelado', defaultHidden: true },
  { value: 'BOUNCED', label: 'Rechazado', defaultHidden: true },
]

// Deposit modal state
const depositModalOpen = ref(false)
const depositingCheck = ref<Check | null>(null)
const depositBankAccountId = ref('')
const depositDestination = ref<'BANK' | 'CASH'>('BANK')
const depositCashBoxId = ref('')
const depositAmount = ref(0)
const depositDate = ref('')
const bankAccounts = ref<BankAccount[]>([])
const sharedBankAccounts = ref<IntercompanyFundOption[]>([])
const depositing = ref(false)
const depositDraftKey = computed(() => `asterisk:check-deposit-draft:${authStore.selectedCompany?.id || 'company'}:${authStore.user?.id || 'user'}:${depositingCheck.value?.id || 'none'}`)
const {
  availableDraft: depositDraft,
  restoreDraft: restoreDepositDraft,
  discardDraft: discardDepositDraft,
  completeDraft: completeDepositDraft
} = useLocalFormDraft({
  key: depositDraftKey,
  enabled: computed(() => depositModalOpen.value && Boolean(depositingCheck.value)),
  source: () => ({
    bankAccountId: depositBankAccountId.value,
    destination: depositDestination.value,
    cashBoxId: depositCashBoxId.value,
    amount: depositAmount.value,
    date: depositDate.value
  }),
  restore: draft => {
    depositBankAccountId.value = draft.bankAccountId
    depositDestination.value = draft.destination === 'CASH' ? 'CASH' : 'BANK'
    depositCashBoxId.value = draft.cashBoxId || ''
    depositAmount.value = draft.amount
    depositDate.value = draft.date
  },
  isMeaningful: draft => Boolean(draft.bankAccountId || draft.cashBoxId)
})
const resolveModalOpen = ref(false)
const resolvingCheck = ref<Check | null>(null)
const cashBoxId = ref('')
const cashCollectionDate = ref('')
const resolving = ref(false)
const debitModalOpen = ref(false)
const debitingCheck = ref<Check | null>(null)
const debitDate = ref('')
const debitSource = ref<'BANK' | 'CASH'>('BANK')
const debitCashBoxId = ref('')
const debiting = ref(false)
const revertModalOpen = ref(false)
const revertingCheck = ref<Check | null>(null)
const reverting = ref(false)
const canSettleThroughCashBox = computed(() => isOwnerOrAdmin.value || (
  hasPermission('checks.deposit') && hasPermission('cash_box_movements.create_manual')
))
const depositDestinationOptions = computed(() => [
  { label: 'Depositar en una cuenta bancaria', value: 'BANK' },
  ...(canSettleThroughCashBox.value
    ? [{ label: 'Cobrar e ingresar el efectivo en una caja', value: 'CASH' }]
    : [])
])
const debitSourceOptions = computed(() => [
  { label: 'Débito directo de la cuenta bancaria', value: 'BANK' },
  ...(canSettleThroughCashBox.value && Boolean(debitingCheck.value?.bank_account_id)
    ? [{ label: 'Efectivo de caja depositado para cubrir el cheque', value: 'CASH' }]
    : [])
])

const todayInArgentina = getArgentinaDateKey
const savedAlertDays = ref(DEFAULT_CHECK_ALERT_DAYS)
const checkSettingsOpen = ref(false)
const checkAlertDaysInput = ref(DEFAULT_CHECK_ALERT_DAYS)
const savingCheckSettings = ref(false)
const committedAlertDays = computed(() => normalizeCheckAlertDays(route.query.days ?? savedAlertDays.value))
const upcomingAlertDays = computed(() => checkSettingsOpen.value
  ? normalizeCheckAlertDays(checkAlertDaysInput.value)
  : committedAlertDays.value)
watch(checkSettingsOpen, open => {
  if (open) checkAlertDaysInput.value = committedAlertDays.value
})
function cancelCheckSettings() {
  checkSettingsOpen.value = false
  checkAlertDaysInput.value = committedAlertDays.value
}
async function saveCheckAlertDays() {
  if (savingCheckSettings.value) return
  const days = normalizeCheckAlertDays(checkAlertDaysInput.value)
  savedAlertDays.value = days
  checkAlertDaysInput.value = days
  localStorage.setItem(CHECK_ALERT_DAYS_STORAGE_KEY, String(days))
  savingCheckSettings.value = true
  try {
    await router.replace({ query: { ...route.query, days: String(days) } })
    checkSettingsOpen.value = false
  } finally {
    savingCheckSettings.value = false
  }
}

const dueThirdPartyChecks = computed(() => {
  const today = todayInArgentina()
  return checks.value.filter(check =>
    !check.is_own &&
    ['PENDING', 'CONFIRMED'].includes(check.status) &&
    getCheckDateKey(check.due_date) <= today
  )
})

const dueOwnChecks = computed(() => {
  const today = todayInArgentina()
  return checks.value.filter(check =>
    check.is_own &&
    check.status === 'CONFIRMED' &&
    getCheckDateKey(check.due_date) <= today
  )
})

const upcomingChecks = computed(() => filterUpcomingChecks(checks.value, upcomingAlertDays.value))
const parseAlertFilter = (value: unknown): CheckAlertKind | null => {
  const normalized = Array.isArray(value) ? value[0] : value
  return normalized === 'third-party' || normalized === 'own' || normalized === 'upcoming'
    ? normalized
    : null
}
const activeAlertFilter = ref<CheckAlertKind | null>(parseAlertFilter(route.query.alert))
const activeCheckOwnership = computed(() => activeAlertFilter.value === 'upcoming'
  ? parseCheckOwnership(route.query.ownership)
  : null)
watch(() => route.query.alert, value => {
  activeAlertFilter.value = parseAlertFilter(value)
})
const alertFilteredChecks = computed(() => {
  if (!activeAlertFilter.value) return checks.value
  const matchingIds = new Set(
    (activeAlertFilter.value === 'third-party'
      ? dueThirdPartyChecks.value
      : activeAlertFilter.value === 'own'
        ? dueOwnChecks.value
        : filterUpcomingChecks(checks.value, upcomingAlertDays.value, activeCheckOwnership.value))
      .map(check => check.id)
  )
  return checks.value.filter(check => matchingIds.has(check.id))
})
const statusVisibilityKey = (status: string) => status === 'REJECTED' ? 'BOUNCED' : status
const visibleAlertChecks = computed(() => alertFilteredChecks.value.filter(check =>
  !hiddenCheckStatuses.value.includes(statusVisibilityKey(check.status))
))
watch(tableFilters, (filters) => {
  const selectedStatuses = filters
    .filter(filter => filter.column === 'status')
    .flatMap(filter => Array.isArray(filter.value) ? filter.value : [filter.value])
    .map(value => statusVisibilityKey(String(value)))
  if (selectedStatuses.some(status => hiddenCheckStatuses.value.includes(status))) {
    hiddenCheckStatuses.value = hiddenCheckStatuses.value.filter(status => !selectedStatuses.includes(status))
  }
}, { deep: true })
const inactivePaymentLinkChecks = computed(() => checks.value.filter(hasInactivePaymentLink))
const textFilteredChecks = computed(() => {
  const activeFilters = Object.entries(checkFilterValues.value)
    .map(([id, value]) => [id, value.trim().toLocaleLowerCase('es-AR')] as const)
    .filter(([, value]) => value.length > 0)
  if (!activeFilters.length) return visibleAlertChecks.value

  return visibleAlertChecks.value.filter((check) => {
    const payments = [
      ...(check.payment ? [check.payment] : []),
      ...(check.payment_allocations ?? []).flatMap(allocation => allocation.payment ? [allocation.payment] : [])
    ]
    const searchableValues: Record<string, string> = {
      check_number: `${check.check_number} ${check.bank_name ?? ''}`,
      issuer_name: check.issuer_name ?? '',
      party_name: payments.map(payment => payment.party?.name ?? '').join(' '),
      related_payments: payments.map(payment => `${payment.type === 'COLLECTION' ? 'Cobro' : 'Pago'} #${payment.number} ${payment.status} ${payment.deleted_at ? 'eliminado' : ''}`).join(' ')
    }
    return activeFilters.every(([id, value]) =>
      (searchableValues[id] ?? '').toLocaleLowerCase('es-AR').includes(value)
    )
  })
})
const displayedChecks = computed(() => showOnlyInactivePaymentLinks.value
  ? textFilteredChecks.value.filter(hasInactivePaymentLink)
  : textFilteredChecks.value)
const toggleInactivePaymentLinkFilter = () => {
  showOnlyInactivePaymentLinks.value = !showOnlyInactivePaymentLinks.value
}
const alertChecks = (id: CheckAlertKind, group: Check[]) => activeAlertFilter.value === id ? alertFilteredChecks.value : group
const alertCards = computed<CheckAlertCard[]>(() => [
  ...(dueThirdPartyChecks.value.length ? [{
    id: 'third-party' as const,
    title: 'Cheques de terceros por resolver',
    count: alertChecks('third-party', dueThirdPartyChecks.value).length,
    totals: sumCheckTotals(alertChecks('third-party', dueThirdPartyChecks.value)),
    description: 'Vencen hoy o ya vencieron. Depositá, cobrá en caja o aplicalos a un pago.',
    actionLabel: 'Ver pendientes',
    icon: 'i-lucide-calendar-clock',
    tone: 'warning' as const
  }] : []),
  ...(dueOwnChecks.value.length ? [{
    id: 'own' as const,
    title: 'Débitos de cheques propios por registrar',
    count: alertChecks('own', dueOwnChecks.value).length,
    totals: sumCheckTotals(alertChecks('own', dueOwnChecks.value)),
    description: 'El vencimiento llegó. Verificá el movimiento y registrá el débito o pago desde caja.',
    actionLabel: 'Ver débitos',
    icon: 'i-lucide-landmark',
    tone: 'primary' as const
  }] : []),
  {
    id: 'upcoming' as const,
    title: upcomingAlertDays.value === 1 ? 'Cheques que vencen mañana' : `Cheques próximos a vencer · ${upcomingAlertDays.value} días`,
    count: alertChecks('upcoming', upcomingChecks.value).length,
    totals: sumCheckTotals(alertChecks('upcoming', upcomingChecks.value)),
    description: `Prepará la gestión antes del vencimiento. Incluye cheques propios y de terceros dentro de los próximos ${upcomingAlertDays.value} día(s).`,
    actionLabel: 'Ver próximos vencimientos',
    icon: 'i-lucide-calendar-days',
    tone: 'info' as const
  }
])

function toggleAlertFilter(filter: CheckAlertKind) {
  const nextFilter = activeAlertFilter.value === filter ? null : filter
  activeAlertFilter.value = nextFilter
  const query = { ...route.query }
  delete query.ownership
  if (nextFilter) query.alert = nextFilter
  else delete query.alert
  if (nextFilter === 'upcoming') query.days = String(upcomingAlertDays.value)
  else delete query.days
  void router.replace({ query })
}

function clearAlertFilter() {
  activeAlertFilter.value = null
  const query = { ...route.query }
  delete query.alert
  delete query.days
  delete query.ownership
  void router.replace({ query })
}

const availableCashBoxes = computed(() => {
  if (!resolvingCheck.value) return []
  return cashBoxes.value.filter(box =>
    box.active &&
    box.status === 'OPEN' &&
    Boolean(box.current_session_id) &&
    box.currency_code === resolvingCheck.value?.currency_code
  )
})

const openResolveModal = async (check: Check) => {
  resolvingCheck.value = check
  cashBoxId.value = ''
  cashCollectionDate.value = todayInArgentina()
  if (check.check_format !== 'ECHEQ') await initCashBoxes()
  resolveModalOpen.value = true
}

const getEcheckAccreditationDescription = (check: Check) => {
  const accountName = [check.bank_account?.bank_name, check.bank_account?.name].filter(Boolean).join(' · ') || 'la cuenta seleccionada'
  const concept = check.bank_concept ? ` con el concepto ${check.bank_concept.code} · ${check.bank_concept.name}` : ''
  return `El ${formatCheckDate(check.due_date)} se acreditará en ${accountName}${concept}.`
}

const payWithCheck = () => {
  if (!resolvingCheck.value) return
  router.push({
    path: '/erp/treasury/payments/create',
    query: { type: 'PAYMENT', check_id: resolvingCheck.value.id }
  })
}

const depositResolvedCheck = () => {
  if (!resolvingCheck.value) return
  resolveModalOpen.value = false
  openDepositModal(resolvingCheck.value)
}

const collectResolvedCheck = async () => {
  if (resolving.value || !resolvingCheck.value || !cashBoxId.value) return
  resolving.value = true
  try {
    await collectInCashBox(resolvingCheck.value.id, cashBoxId.value, cashCollectionDate.value)
    toast.add({ title: 'Cheque cobrado e ingresado en caja', color: 'success' })
    resolveModalOpen.value = false
    await init()
  } catch (error: any) {
    toast.add({ title: error?.data?.message || 'No se pudo cobrar el cheque', color: 'error' })
  } finally {
    resolving.value = false
  }
}

const rejectResolvedCheck = async () => {
  if (resolving.value || !resolvingCheck.value) return
  resolving.value = true
  try {
    await bounce(resolvingCheck.value.id)
    toast.add({ title: 'Cheque marcado como rechazado', color: 'warning' })
    resolveModalOpen.value = false
    await init()
  } catch (error: any) {
    toast.add({ title: error?.data?.message || 'No se pudo rechazar el cheque', color: 'error' })
  } finally {
    resolving.value = false
  }
}

function onSortFieldSelect(columnId: string) {
  const current = sorting.value[0]
  sorting.value = [
    {
      id: columnId,
      desc: current?.id === columnId ? !current.desc : false
    }
  ]
}

const goToCreate = () => {
  router.push('/erp/treasury/checks/create')
}

const goToEdit = (row: Check) => {
  router.push(`/erp/treasury/checks/${row.id}/edit`)
}

const confirmDelete = (check: Check) => {
  deletingCheck.value = check
  deleteModalOpen.value = true
}

const requestReleaseInactivePaymentLink = (check: Check) => {
  releasingLinkCheck.value = check
  releaseLinkModalOpen.value = true
}

const cancelReleaseInactivePaymentLink = () => {
  releaseLinkModalOpen.value = false
}

const handleReleaseInactivePaymentLink = async () => {
  if (releasingLink.value || !releasingLinkCheck.value) return
  try {
    releasingLink.value = true
    await releaseInactivePaymentLink(releasingLinkCheck.value.id)
    toast.add({ title: `Se desvinculó el cheque N° ${releasingLinkCheck.value.check_number}`, color: 'success' })
    releaseLinkModalOpen.value = false
    releasingLinkCheck.value = null
    await init()
  } catch (error: any) {
    toast.add({ title: 'No se pudo liberar el cheque', description: error?.data?.message || error?.message, color: 'error' })
  } finally {
    releasingLink.value = false
  }
}

const handleDelete = async () => {
  if (deleting.value || !deletingCheck.value) return
  deleting.value = true
  try {
    await remove(deletingCheck.value.id)
    deleteModalOpen.value = false
  } finally {
    deleting.value = false
  }
}

const openDepositModal = async (check: Check) => {
  depositingCheck.value = check
  depositDestination.value = 'BANK'
  depositCashBoxId.value = ''
  depositAmount.value = Number(check.available_amount ?? check.amount)
  depositBankAccountId.value = check.bank_account_company_id && check.bank_account_external_id
    ? `shared:${check.bank_account_company_id}:${check.bank_account_external_id}`
    : check.bank_account_id ?? ''
  depositDate.value = todayInArgentina()

  if (bankAccounts.value.length === 0) {
    try {
      bankAccounts.value = await bankAccountsService.findAll()
    } catch {
      bankAccounts.value = []
    }
  }
  try {
    sharedBankAccounts.value = (await useIntercompanyTreasuryService().findAvailable('COLLECTION', check.currency_code))
      .filter(fund => fund.fund_type === 'BANK_ACCOUNT')
  } catch { sharedBankAccounts.value = [] }
  await initCashBoxes()

  depositModalOpen.value = true
}

const filteredBankAccounts = computed(() => {
  if (!depositingCheck.value) return []
  return bankAccounts.value.filter(ba => ba.currency_code === depositingCheck.value!.currency_code && ba.active)
})
const depositBankAccountItems = computed(() => [
  ...filteredBankAccounts.value.map(ba => ({ label: `${ba.bank_name} - ${ba.name} ($${ba.balance})`, value: ba.id })),
  ...sharedBankAccounts.value.map(fund => ({
    label: `${fund.bank_name || fund.name} - ${fund.name} · ${fund.company_name} (${fund.currency_code})`,
    value: `shared:${fund.company_id}:${fund.fund_id}`,
  })),
])

const availableDepositCashBoxes = computed(() => {
  if (!depositingCheck.value) return []
  return cashBoxes.value.filter(box =>
    box.active &&
    box.status === 'OPEN' &&
    Boolean(box.current_session_id) &&
    box.currency_code === depositingCheck.value?.currency_code
  )
})

const handleDeposit = async () => {
  if (depositing.value || !depositingCheck.value) return
  if (depositDestination.value === 'BANK' && !depositBankAccountId.value) {
    toast.add({ title: 'Seleccioná una cuenta bancaria', color: 'error' })
    return
  }
  if (depositDestination.value === 'BANK' && !depositBankAccountItems.value.some(item => item.value === depositBankAccountId.value)) {
    toast.add({ title: 'La cuenta seleccionada ya no está disponible', color: 'error' })
    return
  }
  if (depositDestination.value === 'CASH' && !depositCashBoxId.value) {
    toast.add({ title: 'Seleccioná una caja abierta', color: 'error' })
    return
  }
  if (depositAmount.value <= 0) {
    toast.add({ title: 'El monto debe ser mayor a 0', color: 'error' })
    return
  }

  try {
    depositing.value = true
    if (depositDestination.value === 'CASH') {
      await collectInCashBox(depositingCheck.value.id, depositCashBoxId.value, depositDate.value)
    } else {
      const selectedShared = sharedBankAccounts.value.find(fund =>
        depositBankAccountId.value === `shared:${fund.company_id}:${fund.fund_id}`)
      await deposit(depositingCheck.value.id, {
        bank_account_id: selectedShared ? undefined : depositBankAccountId.value,
        bank_account_company_id: selectedShared?.company_id,
        bank_account_external_id: selectedShared?.fund_id,
        amount: depositAmount.value,
        date: depositDate.value
      })
    }
    completeDepositDraft()
    if (intakeId.value) {
      await intakeService.complete(intakeId.value, 'CHECK_DEPOSIT', depositingCheck.value.id)
    }
    toast.add({
      title: depositDestination.value === 'CASH'
        ? `Cheque #${depositingCheck.value.check_number} cobrado e ingresado en caja`
        : `Cheque #${depositingCheck.value.check_number} depositado correctamente`,
      color: 'success'
    })
    depositModalOpen.value = false
    await init()
  } catch (e: any) {
    toast.add({ title: e?.data?.message || 'Error al depositar el cheque', color: 'error' })
  } finally {
    depositing.value = false
  }
}

const openRevertModal = (check: Check) => {
  revertingCheck.value = check
  revertModalOpen.value = true
}

const handleRevert = async () => {
  if (reverting.value || !revertingCheck.value) return
  try {
    reverting.value = true
    await revert(revertingCheck.value.id)
    toast.add({ title: `Cheque #${revertingCheck.value.check_number} revertido correctamente`, color: 'success' })
    revertModalOpen.value = false
    revertingCheck.value = null
    await init()
  } catch (e: any) {
    toast.add({ title: e?.data?.message || 'Error al revertir el cheque', color: 'error' })
  } finally {
    reverting.value = false
  }
}

const availableDebitCashBoxes = computed(() => {
  if (!debitingCheck.value) return []
  return cashBoxes.value.filter(box =>
    box.active &&
    box.status === 'OPEN' &&
    Boolean(box.current_session_id) &&
    box.currency_code === debitingCheck.value?.currency_code
  )
})

const openDebitModal = async (check: Check) => {
  debitingCheck.value = check
  debitDate.value = getCheckDateKey(check.due_date) || todayInArgentina()
  debitSource.value = 'BANK'
  debitCashBoxId.value = ''
  await initCashBoxes()
  debitModalOpen.value = true
}

const processOwnCheck = async () => {
  if (debiting.value || !debitingCheck.value || !debitDate.value) return
  try {
    debiting.value = true
    if (debitSource.value === 'CASH') {
      if (!debitCashBoxId.value) {
        toast.add({ title: 'Seleccioná una caja abierta', color: 'error' })
        return
      }
      await settleOwnCheckFromCashBox(debitingCheck.value.id, debitCashBoxId.value, debitDate.value)
    } else {
      await debitOwnCheck(debitingCheck.value.id, debitDate.value)
    }
    toast.add({
      title: debitSource.value === 'CASH'
        ? `Cheque #${debitingCheck.value.check_number} pagado con efectivo de caja`
        : `Débito del cheque #${debitingCheck.value.check_number} registrado`,
      color: 'success'
    })
    debitModalOpen.value = false
    await init()
  } catch (error: any) {
    toast.add({
      title: 'No se pudo procesar el débito',
      description: error?.data?.message || error?.message,
      color: 'error'
    })
  } finally {
    debiting.value = false
  }
}

onMounted(() => {
  savedAlertDays.value = normalizeCheckAlertDays(localStorage.getItem(CHECK_ALERT_DAYS_STORAGE_KEY))
  return init()
})

const columns = computed(() => checkColumns({
  canViewPayments: isOwnerOrAdmin.value || hasPermission('payments.read'),
  canDeposit: isOwnerOrAdmin.value || hasPermission('checks.deposit'),
  canReject: isOwnerOrAdmin.value || hasPermission('checks.reject'),
  canReleasePaymentLink: isOwnerOrAdmin.value || hasPermission('checks.update'),
  onDetail: goToEdit,
  onEdit: goToEdit,
  onDelete: confirmDelete,
  onReleasePaymentLink: requestReleaseInactivePaymentLink,
  onDeposit: openDepositModal,
  onResolve: openResolveModal,
  onProcess: openDebitModal,
  onRevert: openRevertModal,
  onSortFieldSelect,
  onStatusChange: async (row, newStatus) => {
    if (newStatus === 'CONFIRMED') return
    if (newStatus === 'CLEARED') {
      openDepositModal(row)
      return
    }
    const prev = row.status
    try {
      row.status = newStatus as Check['status']
      if (newStatus === 'BOUNCED') {
        await bounce(row.id)
      } else if (newStatus === 'CANCELLED') {
        await reject(row.id)
      }
      await init()
    } catch (e: any) {
      row.status = prev
      toast.add({
        title: 'No se pudo cambiar el estado',
        description: e?.data?.message || e?.message,
        color: 'error'
      })
    }
  }
}))

const links: ButtonProps[] = [
  {
    label: 'Nuevo cheque',
    icon: 'i-heroicons-plus',
    color: 'primary',
    variant: 'solid',
    onClick: goToCreate
  }
]

const filterFields: FilterField[] = [
  { id: 'check_number', label: 'Buscar por cheque o banco...', class: 'w-56' },
  { id: 'issuer_name', label: 'Filtrar por emisor...', class: 'w-40' },
  { id: 'party_name', label: 'Filtrar por cliente/proveedor...', class: 'w-48' },
  { id: 'related_payments', label: 'Filtrar por pago/cobro...', class: 'w-44' }
]

const sortFields: SortField[] = [
  { label: 'N° Cheque', value: 'check_number' },
  { label: 'Banco', value: 'bank_name' },
  { label: 'Emisor', value: 'issuer_name' },
  { label: 'Monto', value: 'amount' },
  { label: 'Emisión', value: 'issue_date' },
  { label: 'Vencimiento', value: 'due_date' },
  { label: 'Estado', value: 'status' }
]
</script>

<template>
  <UPage>
    <div class="flex flex-col gap-5">
      <UCard v-if="intakeId">
        <template #header>
          <div>
            <p class="font-medium">Comprobante recibido para depositar</p>
            <p class="text-sm text-muted">Revisá el archivo y elegí en la tabla el cheque correspondiente para depositarlo.</p>
          </div>
        </template>
        <UiAttachmentManager entity-type="intake" :entity-id="intakeId" readonly :allow-upload="false" />
      </UCard>
      <AppPageHeader
        title="Cheques"
        description="Gestión de cheques propios y de terceros"
        :links="links"
      />

      <CheckAlertCards :alerts="alertCards" :active-filter="activeAlertFilter" @select="toggleAlertFilter">
        <template #details="{ alert }">
          <CheckAlertDaysSettings
            v-if="alert.id === 'upcoming'"
            v-model="checkAlertDaysInput"
            v-model:open="checkSettingsOpen"
            :loading="savingCheckSettings"
            @save="saveCheckAlertDays"
            @cancel="cancelCheckSettings"
          />
        </template>
      </CheckAlertCards>

      <div v-if="inactivePaymentLinkChecks.length" class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning/5 px-3 py-2">
        <p class="text-sm text-muted">
          {{ inactivePaymentLinkChecks.length }} cheque(s) siguen vinculados a pagos anulados o eliminados.
        </p>
        <UButton
          :label="showOnlyInactivePaymentLinks ? 'Mostrar todos los cheques' : `Ver vínculos a desvincular (${inactivePaymentLinkChecks.length})`"
          :icon="showOnlyInactivePaymentLinks ? 'i-lucide-list' : 'i-lucide-unlink'"
          size="sm"
          :color="showOnlyInactivePaymentLinks ? 'neutral' : 'warning'"
          variant="soft"
          @click="toggleInactivePaymentLinkFilter"
        />
      </div>

      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div v-if="activeAlertFilter" class="flex min-w-0 flex-wrap items-center gap-2">
          <span class="flex items-center gap-2 text-sm text-muted">
            <UIcon name="i-lucide-filter" class="size-4 shrink-0" />
            Mostrando {{ activeAlertFilter === 'third-party' ? 'cheques de terceros por resolver' : activeAlertFilter === 'own' ? 'débitos propios por registrar' : `cheques ${activeCheckOwnership === 'own' ? 'propios a pagar' : activeCheckOwnership === 'third-party' ? 'de terceros a cobrar' : 'próximos a vencer'} en ${upcomingAlertDays} día(s)` }}
            <span class="font-medium text-highlighted">({{ visibleAlertChecks.length }})</span>
          </span>
          <UButton label="Quitar filtro" icon="i-lucide-x" size="xs" variant="ghost" @click="clearAlertFilter" />
        </div>
        <CheckStatusVisibilityPopover v-model:hidden-statuses="hiddenCheckStatuses" :options="checkStatusOptions" class="ms-auto" />
      </div>

      <AsteriskTable
        storage-key="treasury-checks"
        :loading="loading"
        :data="displayedChecks"
        :columns="columns"
        :on-row-click="goToEdit"
        :filter-fields="filterFields"
        :sort-fields="sortFields"
        v-model:filter-values="checkFilterValues"
      v-model:filters="tableFilters"
        v-model:sorting="sorting"
      />
    </div>

    <UModal v-model:open="releaseLinkModalOpen" title="Desvincular cheque de un pago inactivo">
      <template #body>
        <div class="space-y-4">
          <p>
            El cheque N° <strong>{{ releasingLinkCheck?.check_number }}</strong> está vinculado a un pago anulado o eliminado.
            Se quitará la asociación vigente y se conservará el historial del pago. Si el cheque estaba confirmado, vuelve a pendiente.
          </p>
          <div class="flex justify-end gap-2">
            <UButton label="Cancelar" variant="ghost" :disabled="releasingLink" @click="cancelReleaseInactivePaymentLink" />
            <UButton label="Desvincular" icon="i-lucide-unlink" color="warning" :loading="releasingLink" :disabled="releasingLink" @click="handleReleaseInactivePaymentLink" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- DELETE MODAL -->
    <UModal v-model:open="deleteModalOpen" title="Eliminar cheque">
      <template #body>
        <p>¿Estás seguro de que deseas eliminar el cheque N° <strong>{{ deletingCheck?.check_number }}</strong>?</p>
        <div class="flex justify-end gap-2 pt-4">
          <UButton label="Cancelar" variant="ghost" :disabled="deleting" @click="() => { deleteModalOpen = false }" />
          <UButton label="Eliminar" color="error" :loading="deleting" :disabled="deleting" @click="handleDelete" />
        </div>
      </template>
    </UModal>

    <!-- DEPOSIT MODAL -->
    <UModal v-model:open="depositModalOpen" title="Cobrar o depositar cheque" :ui="{ content: 'sm:max-w-xl' }">
      <template #body>
        <div v-if="depositingCheck" class="space-y-4">
          <UAlert v-if="depositDraft" color="warning" variant="subtle" title="Hay un depósito sin terminar" description="Podés recuperar la cuenta, fecha e importe seleccionados.">
            <template #actions><div class="flex gap-2"><UButton label="Recuperar" size="xs" @click="restoreDepositDraft" /><UButton label="Descartar" size="xs" color="neutral" variant="outline" @click="discardDepositDraft" /></div></template>
          </UAlert>
          <div class="rounded-lg bg-muted/50 p-3 space-y-1">
            <p class="text-sm font-medium">Cheque N° {{ depositingCheck.check_number }}</p>
            <p class="text-xs text-muted">{{ depositingCheck.bank_name }} — Emisor: {{ depositingCheck.issuer_name }}</p>
            <p class="text-sm font-semibold">{{ new Intl.NumberFormat('es-AR', { style: 'currency', currency: depositingCheck.currency_code || 'ARS' }).format(Number(depositingCheck.available_amount ?? depositingCheck.amount)) }}</p>
          </div>

          <UFormField label="Destino del cheque" required>
            <USelect
              v-model="depositDestination"
              :items="depositDestinationOptions"
              class="w-full"
            />
          </UFormField>

          <div v-if="depositDestination === 'BANK'" class="space-y-2">
            <label class="text-sm font-medium">Cuenta bancaria destino</label>
            <USelect
              v-model="depositBankAccountId"
              :items="depositBankAccountItems"
              class="w-full"
              placeholder="Seleccionar cuenta..."
            />
            <p v-if="depositBankAccountItems.length === 0" class="text-xs text-muted">
              No hay cuentas bancarias con la moneda {{ depositingCheck?.currency_code }}
            </p>
          </div>

          <div v-else class="space-y-2">
            <label class="text-sm font-medium">Caja destino</label>
            <USelect
              v-model="depositCashBoxId"
              :items="availableDepositCashBoxes.map(box => ({ label: box.name, value: box.id }))"
              class="w-full"
              placeholder="Seleccionar caja abierta..."
            />
            <p v-if="availableDepositCashBoxes.length === 0" class="text-xs text-warning">
              No hay cajas abiertas compatibles con la moneda {{ depositingCheck?.currency_code }}.
            </p>
          </div>

          <UFormField label="Fecha efectiva del depósito" required>
            <UInput v-model="depositDate" type="date" class="w-full" />
          </UFormField>

          <UAlert
            color="info"
            variant="subtle"
            :title="depositDestination === 'BANK' ? 'Depósito por el valor completo' : 'Cobro por caja'"
            :description="depositDestination === 'BANK'
              ? 'El cheque saldrá de cartera y se acreditará íntegramente en la cuenta seleccionada.'
              : 'El cheque quedará cobrado y el efectivo ingresará en la caja y su sesión actual.'"
          />

          <UiAttachmentManager
            entity-type="check_deposit"
            :entity-id="depositingCheck.id"
            :max-files="5"
          />

          <div class="flex justify-end gap-2 pt-2">
            <UButton label="Cancelar" variant="ghost" :disabled="depositing" @click="() => { depositModalOpen = false }" />
            <UButton
              :label="depositDestination === 'BANK' ? 'Depositar' : 'Cobrar e ingresar'"
              :icon="depositDestination === 'BANK' ? 'i-lucide-building-2' : 'i-lucide-banknote'"
              color="success"
              :loading="depositing"
              :disabled="depositing || depositAmount <= 0 || !depositDate || (depositDestination === 'BANK' ? !depositBankAccountId : !depositCashBoxId)"
              @click="handleDeposit"
            />
          </div>
        </div>
      </template>
    </UModal>

    <UModal v-model:open="resolveModalOpen" title="Resolver cheque de terceros" description="Elegí qué destino tendrá el cheque.">
      <template #body>
        <div v-if="resolvingCheck" class="space-y-4">
          <div class="rounded-xl border border-default bg-elevated/40 p-4">
            <div class="flex items-start justify-between gap-3">
              <div>
                <p class="font-semibold">Cheque #{{ resolvingCheck.check_number }}</p>
                <p class="text-sm text-muted">{{ resolvingCheck.bank_name }} · {{ resolvingCheck.issuer_name }}</p>
                <p class="mt-1 text-xs text-muted">Vence: {{ formatCheckDate(resolvingCheck.due_date) }}</p>
              </div>
              <p class="font-semibold">{{ new Intl.NumberFormat('es-AR', { style: 'currency', currency: resolvingCheck.currency_code }).format(Number(resolvingCheck.available_amount ?? resolvingCheck.amount)) }}</p>
            </div>
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <UButton v-if="resolvingCheck.check_format !== 'ECHEQ'" label="Depositar en banco" icon="i-lucide-building-2" variant="outline" block @click="depositResolvedCheck" />
            <UButton label="Usar para pagar" icon="i-lucide-hand-coins" variant="outline" block @click="payWithCheck" />
          </div>

          <UAlert
            v-if="resolvingCheck.check_format === 'ECHEQ'"
            color="info"
            variant="subtle"
            icon="i-lucide-calendar-check"
            title="Acreditación automática al vencimiento"
            :description="getEcheckAccreditationDescription(resolvingCheck)"
          />

          <div v-else class="rounded-xl border border-default p-4 space-y-3">
            <div>
              <p class="text-sm font-medium">Cobrar e ingresar en caja</p>
              <p class="text-xs text-muted">La caja debe estar abierta y operar en {{ resolvingCheck.currency_code }}.</p>
            </div>
            <div class="flex gap-2">
              <USelect
                v-model="cashBoxId"
                class="flex-1"
                :items="availableCashBoxes.map(box => ({ label: box.name, value: box.id }))"
                placeholder="Seleccionar caja abierta"
              />
              <UButton label="Cobrar" icon="i-lucide-banknote" color="success" :loading="resolving" :disabled="resolving || !cashBoxId || !cashCollectionDate" @click="collectResolvedCheck" />
            </div>
            <UFormField label="Fecha efectiva del cobro" required>
              <UInput v-model="cashCollectionDate" type="date" class="w-full" />
            </UFormField>
            <p v-if="availableCashBoxes.length === 0" class="text-xs text-warning">
              No hay cajas abiertas compatibles con la moneda del cheque.
            </p>
          </div>

          <div class="flex flex-wrap justify-between gap-2 border-t border-default pt-4">
            <UButton label="Marcar rechazado" icon="i-lucide-ban" color="error" variant="ghost" :loading="resolving" :disabled="resolving" @click="rejectResolvedCheck" />
            <UButton label="Mantener en cartera" variant="ghost" :disabled="resolving" @click="() => { resolveModalOpen = false }" />
          </div>
        </div>
      </template>
    </UModal>

    <UModal
      v-model:open="debitModalOpen"
      title="Procesar cheque propio"
      description="Elegí si el cheque se debitó de la cuenta o si primero se depositó efectivo desde una caja."
    >
      <template #body>
        <div v-if="debitingCheck" class="space-y-4">
          <div class="rounded-xl border border-default bg-elevated/40 p-4">
            <p class="font-semibold">Cheque #{{ debitingCheck.check_number }}</p>
            <p class="text-sm text-muted">{{ debitingCheck.bank_name }} · vence {{ formatCheckDate(debitingCheck.due_date) }}</p>
            <p class="mt-2 text-lg font-semibold">
              {{ new Intl.NumberFormat('es-AR', { style: 'currency', currency: debitingCheck.currency_code }).format(Number(debitingCheck.amount)) }}
            </p>
          </div>

          <UFormField label="Origen del pago" required>
            <USelect
              v-model="debitSource"
              :items="debitSourceOptions"
              class="w-full"
            />
          </UFormField>

          <UAlert
            v-if="debitSource === 'BANK'"
            color="info"
            variant="soft"
            title="Cuenta bancaria del cheque"
            :description="`${debitingCheck.bank_account_external_id ? 'Cuenta compartida de otra empresa' : debitingCheck.bank_name}. Se registrará el débito cuando ya figure en el banco.`"
          />

          <div v-else class="space-y-2">
            <UFormField label="Caja de origen" required>
              <USelect
                v-model="debitCashBoxId"
                :items="availableDebitCashBoxes.map(box => ({ label: box.name, value: box.id }))"
                class="w-full"
                placeholder="Seleccionar caja abierta..."
              />
            </UFormField>
            <UAlert
              color="warning"
              variant="soft"
              title="Depósito y débito vinculados"
              description="El efectivo saldrá de la caja. En la cuenta bancaria se registrarán el depósito y el débito del cheque dentro de la misma operación."
            />
            <p v-if="availableDebitCashBoxes.length === 0" class="text-xs text-warning">
              No hay cajas abiertas compatibles con la moneda del cheque.
            </p>
          </div>

          <UFormField :label="debitSource === 'BANK' ? 'Fecha efectiva del débito' : 'Fecha del depósito y pago'" required>
            <UInput v-model="debitDate" type="date" class="w-full" />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton label="Cancelar" variant="ghost" :disabled="debiting" @click="() => { debitModalOpen = false }" />
            <UButton
              :label="debitSource === 'BANK' ? 'Registrar débito' : 'Depositar y pagar'"
              :icon="debitSource === 'BANK' ? 'i-lucide-landmark' : 'i-lucide-banknote'"
              color="primary"
              :loading="debiting"
              :disabled="debiting || !debitDate || (debitSource === 'CASH' && !debitCashBoxId)"
              @click="processOwnCheck"
            />
          </div>
        </div>
      </template>
    </UModal>

    <UModal
      v-model:open="revertModalOpen"
      title="Revertir movimiento del cheque"
      description="Esta acción modifica nuevamente el saldo de la cuenta bancaria."
    >
      <template #body>
        <div v-if="revertingCheck" class="space-y-4">
          <UAlert
            color="warning"
            variant="subtle"
            icon="i-lucide-triangle-alert"
            title="Confirmá la reversión"
            description="El cheque volverá al estado anterior y se eliminará el impacto bancario generado por su depósito o débito."
          />

          <div class="rounded-xl border border-default bg-elevated/40 p-4">
            <div class="flex items-start justify-between gap-4">
              <div>
                <p class="font-semibold">Cheque N° {{ revertingCheck.check_number }}</p>
                <p class="text-sm text-muted">{{ revertingCheck.bank_name }} · {{ revertingCheck.issuer_name }}</p>
              </div>
              <p class="whitespace-nowrap font-semibold">
                {{ new Intl.NumberFormat('es-AR', { style: 'currency', currency: revertingCheck.currency_code || 'ARS' }).format(Number(revertingCheck.amount)) }}
              </p>
            </div>
          </div>

          <div class="flex justify-end gap-2">
            <UButton label="Cancelar" variant="ghost" :disabled="reverting" @click="() => { revertModalOpen = false }" />
            <UButton
              label="Sí, revertir"
              icon="i-lucide-undo-2"
              color="warning"
              :loading="reverting"
              :disabled="reverting"
              @click="handleRevert"
            />
          </div>
        </div>
      </template>
    </UModal>
  </UPage>
</template>
