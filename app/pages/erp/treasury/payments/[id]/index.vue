<script setup lang="ts">
definePageMeta({ middleware: ['auth'] })

import { usePayments } from '~/modulos/erp/payments/composables/usePayments'
import PaymentForm from '~/modulos/erp/payments/components/PaymentForm.vue'
import PaymentStatusIndicator from '~/modulos/erp/payments/components/PaymentStatusIndicator.vue'
import PaymentApplyAdvanceModal from '~/modulos/erp/payments/components/PaymentApplyAdvanceModal.vue'
import AdvanceAvailabilityNotice from '~/modulos/erp/payments/components/AdvanceAvailabilityNotice.vue'
import type { PaymentFormData } from '~/modulos/erp/payments/components/PaymentForm.vue'
import type { Payment } from '~/modulos/erp/payments/types/payments.types'
import { useAuthStore } from '~/modulos/auth/auth.store'
import { useRoles } from '~/modulos/access-control/composables/useRoles'
import { useDocumentDetailShortcuts } from '~/modulos/erp/documents/composables/useDocumentDetailShortcuts'
import TaskFollowUpButton from '~/components/erp/tasks/TaskFollowUpButton.vue'

const route = useRoute()
const router = useRouter()
const toast = useToast()
const authStore = useAuthStore()
const { hasPermission, fetchMyPermissionsIfNeeded } = useRoles()
const paymentId = route.params.id as string

const {
  current,
  fetchOne,
  update,
  updateFinalizedFinancialDetails,
  confirm: confirmPayment,
  markAsPaid,
  reject,
  reverse,
  reopenAsDraft,
  applyAdvance,
  removeAdvanceApplication,
  fetchPendingSalesDocuments,
  fetchPendingPurchaseDocuments,
  fetchAvailableChecks,
  pendingSalesDocuments,
  pendingPurchaseDocuments,
  availableOwnChecks,
  availableCustomerChecks,
  availableCollectionChecks,
  availablePaymentChecks
} = usePayments()

const paymentData = ref<PaymentFormData | null>(null)
const paymentFormRef = ref<{ openFinalizedFinancialEditor: () => void } | null>(null)
const latestFormData = ref<PaymentFormData | null>(null)
const currentPayment = ref<Payment | null>(null)
const financialEquivalent = computed(() => {
  const payment = currentPayment.value
  const rate = Number(payment?.exchange_rate ?? 0)
  if (!payment || rate <= 0 || rate === 1) return null
  const amount = Number(payment.amount ?? 0)
  return payment.currency_code?.toUpperCase() === 'ARS'
    ? { amount: amount / rate, currency: 'USD' }
    : { amount: Number(payment.converted_amount ?? amount * rate), currency: 'ARS' }
})
const formatPaymentDate = (value?: string | null) => {
  if (!value) return ''
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('es-AR')
}
const paymentChecks = computed(() => {
  const payment = currentPayment.value
  if (!payment) return []
  const checks = [
    ...(payment.checks ?? []),
    ...(payment.payment_allocations ?? []).map(allocation => allocation.check),
  ]
  return [...new Map(checks.filter(check => check && !(check as any).deleted_at).map(check => [check.id, check])).values()]
})
const isInitialLoading = ref(true)
const savedDate = ref('')
const editingDate = ref('')
const initialWithholdings = ref<any[]>([])
const isProcessing = ref(false)
const isSaving = ref(false)
const actionModalOpen = ref(false)
const advanceConfirmOpen = ref(false)
const actionType = ref<'confirm' | 'pay' | 'reject' | 'reverse' | 'reopen'>('confirm')
const checkAction = ref<'RETURN_TO_PORTFOLIO' | 'CANCEL'>('RETURN_TO_PORTFOLIO')
const unsavedChangeSections = ref<string[]>([])
const saveRevision = ref(0)

useBreadcrumbEntityLabel(
  `/erp/treasury/payments/${paymentId}`,
  computed(() => currentPayment.value?.number ? `Pago / cobro #${currentPayment.value.number}` : null)
)

const actionLabels: Record<string, { title: string; button: string; color: string; description: string }> = {
  confirm: { title: 'Confirmar pago', button: 'Confirmar', color: 'info', description: 'Se aplicarán los datos guardados: comprobantes, caja/banco y cuenta corriente.' },
  pay: { title: 'Marcar como pagado', button: 'Marcar pagado', color: 'success', description: 'El pago pasará a estado Pagado.' },
  reject: { title: 'Rechazar pago', button: 'Rechazar', color: 'warning', description: 'Se revertirán todos los efectos (documentos, caja/banco, cuenta corriente).' },
  reverse: { title: 'Anular pago', button: 'Anular', color: 'error', description: 'Se revertirán todos los efectos y el pago quedará anulado.' },
  reopen: { title: 'Volver a borrador', button: 'Volver a borrador', color: 'warning', description: 'El pago o cobro volverá a ser editable. Se conservarán las reversiones de caja, banco y cuenta corriente; los cheques asociados se liberarán para que puedas seleccionarlos de nuevo. Los cheques cancelados seguirán cancelados. No habrá nuevos efectos hasta que confirmes el borrador.' }
}

const isDraft = computed(() => currentPayment.value?.status === 'DRAFT')
const isConfirmed = computed(() => currentPayment.value?.status === 'CONFIRMED')
const isPaid = computed(() => currentPayment.value?.status === 'PAID')
const isOpeningBalanceCredit = computed(() => Boolean(currentPayment.value?.source_document_id))
const can = (permission: string) => authStore.selectedCompany?.role === 'OWNER' || hasPermission(permission)
const canConfirmPayment = computed(() => can('payments.confirm'))
const canMarkAsPaid = computed(() => !isOpeningBalanceCredit.value && can('payments.mark_as_paid'))
const canRejectPayment = computed(() => !isOpeningBalanceCredit.value && can('payments.reject'))
const canReversePayment = computed(() => !isOpeningBalanceCredit.value && can('payments.reverse'))
const canReopenAsDraft = computed(() =>
  !isOpeningBalanceCredit.value
  &&
  currentPayment.value?.status === 'CANCELLED'
  && ['PAYMENT', 'COLLECTION'].includes(String(currentPayment.value?.type))
  && (
    ['CASH', 'BANK_TRANSFER', 'CHECK'].includes(String(currentPayment.value?.payment_method))
    || currentPayment.value?.payment_method === 'MIXED'
      && currentPayment.value?.tenders?.some((tender: any) => tender.method === 'CHECK')
  )
  && can('payments.update')
)
const canEditFinalizedFinancialDetails = computed(() =>
  (isConfirmed.value || isPaid.value)
  && (['OWNER', 'ADMIN'].includes(String(authStore.selectedCompany?.role)) || hasPermission('payments.update'))
  && ['CASH', 'BANK_TRANSFER'].includes(String(currentPayment.value?.payment_method))
  && currentPayment.value?.payment_mode !== 'ADVANCE'
  && (currentPayment.value?.type === 'PAYMENT' && !currentPayment.value?.party_id || Boolean(currentPayment.value?.party_id && currentPayment.value?.documents?.length))
)
const canEditFinalizedExchangeRate = computed(() =>
  (isConfirmed.value || isPaid.value)
  && (['OWNER', 'ADMIN'].includes(String(authStore.selectedCompany?.role)) || hasPermission('payments.update'))
  && ['ARS', 'USD'].includes(currentPayment.value?.currency_code?.toUpperCase() ?? '')
  && (currentPayment.value?.payment_mode === 'ADVANCE'
    ? !currentPayment.value.source_document_id
    : Boolean(currentPayment.value?.documents?.some((row: any) => !row.deleted_at && row.document?.currency_code?.toUpperCase() === 'USD')))
)
const isAdvance = computed(() => currentPayment.value?.payment_mode === 'ADVANCE')
const isNormalPayment = computed(() => (currentPayment.value?.payment_mode ?? 'NORMAL') === 'NORMAL')
const canManageAdvance = computed(() =>
  ['OWNER', 'ADMIN'].includes(String(authStore.selectedCompany?.role))
  || hasPermission('payments.update'),
)
const activeAppliedDocuments = computed(() => currentPayment.value?.documents?.filter((row: any) => !row.deleted_at) ?? [])
const hasActiveWithholdings = computed(() => ((currentPayment.value as any)?.withholdings ?? []).some((row: any) => !row.deleted_at))
const isUnassignedNormalPayment = computed(() => Boolean(
  currentPayment.value
  && isNormalPayment.value
  && !currentPayment.value.source_document_id
  && currentPayment.value.party_id
  && ['PAYMENT', 'COLLECTION'].includes(currentPayment.value.type)
  && ['CONFIRMED', 'PAID'].includes(currentPayment.value.status)
  && activeAppliedDocuments.value.length === 0
  && availableBalance.value > 0.01
))
const canAssociateUnassignedPayment = computed(() => isUnassignedNormalPayment.value && canManageAdvance.value && !hasActiveWithholdings.value)
const removeApplicationModalOpen = ref(false)
const applicationToRemove = ref<{ documentId: string; label: string } | null>(null)
const removingApplicationId = ref<string | null>(null)
const hasUnsavedDateChange = computed(() => isDraft.value && editingDate.value !== savedDate.value)
const hasUnsavedPaymentRateOrApplications = computed(() => {
  const form = latestFormData.value
  const payment = currentPayment.value
  if (!isDraft.value || !form || !payment) return false

  const savedRate = payment.exchange_rate == null ? null : Number(payment.exchange_rate)
  const formRate = form.exchange_rate == null ? null : Number(form.exchange_rate)
  const rateChanged = savedRate == null
    ? formRate != null
    : formRate == null || Math.abs(savedRate - formRate) > 0.000001
  const savedApplications = (payment.documents ?? [])
    .filter((row: any) => !row.deleted_at)
    .map((row: any) => ({ id: row.document_id, amount: Number(row.amount_applied) }))
    .sort((left, right) => left.id.localeCompare(right.id))
  const formApplications = (form.documents ?? [])
    .map((row: any) => ({ id: row.document_id, amount: Number(row.amount_applied) }))
    .sort((left, right) => left.id.localeCompare(right.id))
  const applicationsChanged = JSON.stringify(savedApplications) !== JSON.stringify(formApplications)

  return rateChanged || applicationsChanged
})
const hasUnsavedChanges = computed(() =>
  isDraft.value && (
    unsavedChangeSections.value.length > 0
    || hasUnsavedDateChange.value
    || hasUnsavedPaymentRateOrApplications.value
  )
)
const unsavedChangesDescription = computed(() => {
  const sections = [...unsavedChangeSections.value]
  if (hasUnsavedDateChange.value && !sections.includes('Datos del pago/cobro')) sections.unshift('Fecha')
  return sections.length
    ? `Cambios pendientes: ${sections.join(', ')}. Guardá el borrador para poder confirmar.`
    : 'Hay cambios pendientes. Guardá el borrador para poder confirmar.'
})
const isCreditorLoanMovement = computed(() => Boolean(currentPayment.value?.creditor_loan_payment))
const counterpartyLabel = computed(() => isCreditorLoanMovement.value
  ? 'Acreedor'
  : currentPayment.value?.type === 'COLLECTION'
    ? 'Cliente'
    : currentPayment.value?.type === 'PAYMENT'
      ? 'Proveedor'
      : 'Tercero')
const paymentPageTitle = computed(() => {
  const purpose = currentPayment.value?.creditor_loan_payment?.purpose
  if (purpose === 'DISBURSEMENT') return 'Ingreso de préstamo'
  if (purpose === 'REPAYMENT') return 'Pago de cuota del préstamo'
  return isDraft.value ? (isAdvance.value ? 'Editar anticipo' : 'Editar pago / cobro') : (isAdvance.value ? 'Detalle del anticipo' : 'Detalle de pago / cobro')
})
const paymentPageDescription = computed(() => {
  if (isCreditorLoanMovement.value) return `${currentPayment.value?.creditor_loan_payment?.loan?.party?.name ?? 'Acreedor'} · movimiento vinculado al préstamo. Se administra desde Acreedores y no requiere asociar facturas.`
  return isDraft.value
    ? (isAdvance.value ? 'Anticipo a proveedor o cliente' : 'Modificar pago o cobro en borrador')
    : 'Solo se pueden editar operaciones en borrador. Esta operación ya no admite cambios.'
})

const availableBalance = computed(() => {
  if (!currentPayment.value) return 0
  const applied = currentPayment.value.documents?.filter((document: any) => !document.deleted_at).reduce(
    (sum: number, d: any) => sum + Number(d.amount_applied), 0
  ) ?? 0
  return Number(currentPayment.value.amount) - applied
})

const advanceModalOpen = ref(false)
const advanceRequestedFromDashboard = ref(route.query.apply === '1')
const confirmRequestedFromList = ref(route.query.confirm === '1')
watch([currentPayment, canManageAdvance, canConfirmPayment, isInitialLoading], () => {
  if (!confirmRequestedFromList.value || isInitialLoading.value || !currentPayment.value || !canConfirmPayment.value || !canManageAdvance.value) return
  confirmRequestedFromList.value = false
  if (isAdvance.value && isDraft.value) advanceConfirmOpen.value = true
})
watch([currentPayment, canManageAdvance], () => {
  if (!advanceRequestedFromDashboard.value || !currentPayment.value || !canManageAdvance.value) return
  advanceRequestedFromDashboard.value = false
  if (isAdvance.value && (isConfirmed.value || isPaid.value) && availableBalance.value > 0.01) advanceModalOpen.value = true
  else if (isUnassignedNormalPayment.value) advanceModalOpen.value = true
})

onMounted(async () => {
  void fetchMyPermissionsIfNeeded(authStore.selectedCompany?.id, authStore.user?.id).catch(() => undefined)
  try {
    const payment = await fetchOne(paymentId)

    if (payment) {
      const activeDocuments = ((payment as any).documents ?? []).filter((document: any) => !document.deleted_at)
      currentPayment.value = { ...payment, documents: activeDocuments } as Payment
      savedDate.value = payment.date?.split('T')[0] ?? ''
      editingDate.value = savedDate.value
      paymentData.value = {
        type: payment.type as 'PAYMENT' | 'COLLECTION' | 'EXPENSE',
        payment_mode: (payment.payment_mode as 'NORMAL' | 'ADVANCE') ?? 'NORMAL',
        date: payment.date?.split('T')[0] ?? today(),
        payment_method: payment.payment_method ?? 'CASH',
        tenders: ((payment as any).tenders ?? []).map((tender: any) => ({
          method: tender.method,
          amount: Number(tender.amount),
          cash_box_id: tender.cash_box_id ?? tender.cash_box?.id ?? undefined,
          bank_account_id: tender.bank_account_id ?? tender.bank_account?.id ?? undefined,
          cash_box_company_id: tender.cash_box_company_id ?? undefined,
          cash_box_external_id: tender.cash_box_external_id ?? undefined,
          bank_account_company_id: tender.bank_account_company_id ?? undefined,
          bank_account_external_id: tender.bank_account_external_id ?? undefined,
        })),
        amount: Number(payment.amount),
        currency_code: payment.currency_code ?? 'ARS',
        exchange_rate: payment.exchange_rate == null ? null : Number(payment.exchange_rate),
        rate_type: payment.rate_type ?? 'OFFICIAL',
        converted_amount: payment.converted_amount == null ? null : Number(payment.converted_amount),
        bank_charges: ((payment as any).bank_charges ?? []).map((charge: any) => ({
          bank_concept_id: charge.bank_concept_id,
          nature: charge.nature,
          base_amount: Number(charge.base_amount),
          percentage: charge.percentage_applied == null ? undefined : Number(charge.percentage_applied),
          tax_amount: Number(charge.tax_amount),
          total_amount: Number(charge.total_amount),
          reference: charge.reference ?? undefined,
          retention: {
            jurisdiction: charge.jurisdiction ?? undefined,
            tax_code: charge.tax_code ?? undefined,
            certificate_number: charge.certificate_number ?? undefined,
            period: charge.period ?? undefined,
          },
        })),
        description: payment.description ?? '',
        reference: payment.reference ?? '',
        party_id: payment.party_id ?? '',
        bank_account_id: payment.bank_account_id ?? '',
        cash_box_id: payment.cash_box_id ?? '',
        bank_account_company_id: payment.bank_account_company_id ?? undefined,
        bank_account_external_id: payment.bank_account_external_id ?? undefined,
        cash_box_company_id: payment.cash_box_company_id ?? undefined,
        cash_box_external_id: payment.cash_box_external_id ?? undefined,
        account_id: payment.account_id ?? '',
        credit_card_id: (payment as any).credit_card_transactions?.[0]?.credit_card_id ?? '',
        installments_total: (payment as any).credit_card_transactions?.[0]?.installments_total ?? 1,
        card_authorization: (payment as any).credit_card_transactions?.[0]?.authorization ?? '',
        expected_clearing_date: (payment as any).credit_card_transactions?.[0]?.expected_clearing_date?.split('T')[0] ?? '',
        check_ids: [...new Set([
          ...((payment as any).payment_allocations ?? []).map((allocation: any) => allocation.check_id ?? allocation.check?.id),
          ...((payment as any).checks ?? []).map((check: any) => check.id),
        ].filter(Boolean))],
        documents: activeDocuments.map((d: any) => ({
          document_id: d.document_id,
          amount_applied: Number(d.amount_applied),
          document: d.document,
        })) ?? [],
        obligations: (payment as any).obligations?.map((obligation: any) => ({
          obligation_id: obligation.id,
          amount_applied: Number(obligation.amount ?? obligation.estimated_amount),
          obligation,
        })) ?? [],
        bank_account: (payment as any).bank_account,
        cash_box: (payment as any).cash_box,
        account: (payment as any).account,
        payment_allocations: (payment as any).payment_allocations ?? [],
        linked_checks: (payment as any).checks ?? [],
      }

      // Solo fetchear documentos pendientes si el pago es editable (DRAFT)
      if (payment.status === 'DRAFT') {
        await Promise.all([
          fetchPendingSalesDocuments(),
          fetchPendingPurchaseDocuments(),
          fetchAvailableChecks()
        ])
      }

      // Precargar retenciones guardadas
      const rawWithholdings = (payment as any).withholdings
      if (rawWithholdings && rawWithholdings.length > 0) {
        initialWithholdings.value = rawWithholdings.map((w: any) => ({
          is_manual: !w.tax_rule_id && !w.withholding_concept_id,
          tax_type: w.tax_type,
          jurisdiction_id: w.jurisdiction_id ?? null,
          jurisdiction_name: w.jurisdiction?.name ?? w.jurisdiction_name ?? null,
          withholding_concept_id: w.withholding_concept_id ?? null,
          tax_rule_id: w.tax_rule_id ?? null,
          rule_name: w.rule_name ?? 'Guardada',
          base_amount: Number(w.base_amount),
          prorrate_percentage: w.prorrate_percentage ? Number(w.prorrate_percentage) : null,
          rate: w.rate ? Number(w.rate) : 0,
          withheld_amount: Number(w.withheld_amount),
          automatic_amount: w.automatic_amount ? Number(w.automatic_amount) : null,
          reason: w.reason ?? w.observations ?? 'Carga guardada',
          is_locked: Boolean(w.certificate_number || w.remittance_id)
        }))
      }
    }
  } catch (error: any) {
    toast.add({
      title: 'No se pudo completar la carga',
      description: error?.data?.message || error?.message || 'Revisá tus permisos y volvé a intentar.',
      color: 'error',
      icon: 'i-lucide-alert-circle'
    })
  } finally {
    isInitialLoading.value = false
  }
})

const handleSubmit = async (formData: PaymentFormData) => {
  if (isSaving.value || !isDraft.value) return false
  isSaving.value = true
  try {
    const updated = await update(paymentId, {
      date: formData.date,
      payment_method: formData.payment_method as any,
      tenders: formData.payment_method === 'MIXED' ? formData.tenders : [],
      credit_card_id:
        formData.payment_method === 'CREDIT_CARD' ? formData.credit_card_id || undefined : undefined,
      installments_total:
        formData.payment_method === 'CREDIT_CARD' ? formData.installments_total ?? 1 : undefined,
      card_authorization:
        formData.payment_method === 'CREDIT_CARD' ? formData.card_authorization || undefined : undefined,
      expected_clearing_date:
        formData.payment_method === 'CREDIT_CARD' ? formData.expected_clearing_date || undefined : undefined,
      payment_mode: formData.payment_mode as any,
      amount: formData.amount,
      currency_code: formData.currency_code,
      exchange_rate: formData.exchange_rate ?? undefined,
      rate_type: formData.rate_type ?? undefined,
      converted_amount: formData.converted_amount ?? undefined,
      description: formData.description || undefined,
      reference: formData.reference || undefined,
      party_id: formData.party_id || undefined,
      bank_account_id: formData.payment_method === 'MIXED' ? undefined : formData.bank_account_id || undefined,
      cash_box_id: formData.payment_method === 'MIXED' ? undefined : formData.cash_box_id || undefined,
      bank_account_company_id: formData.payment_method === 'MIXED' ? undefined : formData.bank_account_company_id || undefined,
      bank_account_external_id: formData.payment_method === 'MIXED' ? undefined : formData.bank_account_external_id || undefined,
      cash_box_company_id: formData.payment_method === 'MIXED' ? undefined : formData.cash_box_company_id || undefined,
      cash_box_external_id: formData.payment_method === 'MIXED' ? undefined : formData.cash_box_external_id || undefined,
      account_id: formData.account_id || undefined,
      check_ids: formData.check_ids?.length ? formData.check_ids : undefined,
      checks: formData.checks ?? [],
      documents: formData.documents ?? [],
      obligations: formData.obligations ?? [],
      withholdings: formData.withholdings ?? [],
      bank_charges: formData.payment_method === 'BANK_TRANSFER' && !formData.bank_account_company_id
        ? formData.bank_charges ?? []
        : undefined,
    })
    const activeDocuments = ((updated as any).documents ?? []).filter((document: any) => !document.deleted_at)
    currentPayment.value = { ...updated, documents: activeDocuments } as Payment
    latestFormData.value = { ...formData }
    savedDate.value = updated.date?.split('T')[0] ?? formData.date
    saveRevision.value += 1
    toast.add({ title: 'Pago actualizado', color: 'success' })
    return true
  } catch (error: any) {
    toast.add({
      title: 'Error al guardar',
      description: error?.data?.message || error?.message,
      color: 'error',
      icon: 'i-lucide-alert-circle'
    })
    return false
  } finally {
    isSaving.value = false
  }
}

const handleFinalizedDetailsSave = async (payload: { rate_only?: boolean; account_id?: string | null; party_id?: string | null; withholdings?: any[]; exchange_rate?: number | null; rate_type?: string | null }) => {
  if (isSaving.value || (!canEditFinalizedFinancialDetails.value && !canEditFinalizedExchangeRate.value)) return
  isSaving.value = true
  try {
    const updated = await updateFinalizedFinancialDetails(paymentId, payload)
    currentPayment.value = updated as Payment
    if (paymentData.value) paymentData.value = {
      ...paymentData.value,
      amount: Number(updated.amount),
      converted_amount: updated.converted_amount == null ? null : Number(updated.converted_amount),
      exchange_rate: updated.exchange_rate == null ? null : Number(updated.exchange_rate),
      rate_type: updated.rate_type ?? 'OFFICIAL',
      account_id: updated.account_id ?? '',
      account: (updated as any).account,
      party_id: updated.party_id ?? '',
    }
    const rows = (updated as any).withholdings ?? []
    initialWithholdings.value = rows.map((w: any) => ({
      is_manual: !w.tax_rule_id && !w.withholding_concept_id,
      tax_type: w.tax_type,
      jurisdiction_id: w.jurisdiction_id ?? null,
      jurisdiction_name: w.jurisdiction?.name ?? null,
      withholding_concept_id: w.withholding_concept_id ?? null,
      tax_rule_id: w.tax_rule_id ?? null,
      rule_name: w.rule_name ?? 'Guardada',
      base_amount: Number(w.base_amount),
      prorrate_percentage: w.prorrate_percentage == null ? null : Number(w.prorrate_percentage),
      rate: w.rate == null ? 0 : Number(w.rate),
      withheld_amount: Number(w.withheld_amount),
      automatic_amount: w.automatic_amount == null ? null : Number(w.automatic_amount),
      reason: w.observations ?? 'Carga guardada',
      certificate_number: w.certificate_number ?? undefined,
      certificate_date: w.certificate_date?.split('T')[0] ?? undefined,
      is_locked: Boolean(w.certificate_number || w.remittance_id),
    }))
    toast.add({
      title: payload.rate_only ? 'Cotización corregida' : 'Cambios financieros guardados',
      description: payload.rate_only
        ? 'Se guardó la cotización y se actualizaron los importes convertidos que corresponden.'
        : payload.exchange_rate != null
          ? 'La cotización actualizó los importes convertidos y, cuando corresponde, el saldo del comprobante. Las retenciones se recalcularon si fueron modificadas.'
        : 'Si modificaste retenciones, se recalcularon el movimiento y los saldos; el importe bruto aplicado a las facturas se conserva.',
      color: 'success'
    })
  } catch (error: any) {
    toast.add({ title: 'No se pudieron guardar los cambios', description: error?.data?.message || error?.message || 'Revisá las retenciones y la cuenta seleccionada.', color: 'error', icon: 'i-lucide-alert-circle' })
  } finally {
    isSaving.value = false
  }
}

const openAction = (type: typeof actionType.value) => {
  if (type === 'confirm' && hasUnsavedChanges.value) {
    toast.add({ title: 'Guardá el borrador antes de confirmar', description: unsavedChangesDescription.value, color: 'warning' })
    return
  }
  if (type === 'confirm' && isSaving.value) {
    toast.add({
      title: 'Guardado en curso',
      description: 'Esperá a que termine de guardarse el borrador antes de confirmar.',
      color: 'warning',
      icon: 'i-lucide-save'
    })
    return
  }
  actionType.value = type
  if (type === 'confirm' && isAdvance.value && canManageAdvance.value) {
    advanceConfirmOpen.value = true
    return
  }
  checkAction.value = 'RETURN_TO_PORTFOLIO'
  actionModalOpen.value = true
}

const paymentShortcutActions = computed(() => {
  const actions: Array<{ label: string; disabled?: boolean; onClick: () => void }> = []
  if (isDraft.value && canConfirmPayment.value && !hasUnsavedChanges.value) {
    actions.push({
      label: 'Confirmar',
      disabled: isProcessing.value || isSaving.value,
      onClick: () => openAction('confirm'),
    })
  }
  if (isConfirmed.value && canMarkAsPaid.value) {
    actions.push({ label: 'Marcar pagado', disabled: isProcessing.value, onClick: () => openAction('pay') })
  }
  if (isConfirmed.value && canRejectPayment.value) {
    actions.push({ label: 'Rechazar', disabled: isProcessing.value, onClick: () => openAction('reject') })
  }
  if ((isConfirmed.value || isPaid.value) && canReversePayment.value) {
    actions.push({ label: 'Anular', disabled: isProcessing.value, onClick: () => openAction('reverse') })
  }
  return actions
})

const { shortcutKeys: paymentShortcutKeys } = useDocumentDetailShortcuts(paymentShortcutActions, [actionModalOpen, advanceModalOpen, advanceConfirmOpen])

const handleFormModelUpdate = (value: PaymentFormData) => {
  latestFormData.value = value
  editingDate.value = value.date ?? ''
}

const handleDraftDirtyChange = (sections: string[]) => {
  unsavedChangeSections.value = sections
}

const handleAction = async () => {
  if (isProcessing.value) return
  if (!currentPayment.value) return
  if (actionType.value === 'confirm' && hasUnsavedChanges.value) {
    toast.add({ title: 'Guardá el borrador antes de confirmar', description: unsavedChangesDescription.value, color: 'warning' })
    return
  }
  if (actionType.value === 'confirm' && isSaving.value) {
    toast.add({
      title: 'Guardado en curso',
      description: 'Esperá a que termine de guardarse el borrador antes de confirmar.',
      color: 'warning',
      icon: 'i-lucide-save'
    })
    return
  }

  isProcessing.value = true
  try {
    switch (actionType.value) {
      case 'confirm':
        await confirmPayment(paymentId)
        break
      case 'pay':
        await markAsPaid(paymentId)
        break
      case 'reject':
        await reject(paymentId)
        break
      case 'reverse':
        await reverse(paymentId, currentPayment.value.payment_method === 'CHECK' ? checkAction.value : undefined)
        break
      case 'reopen':
        await reopenAsDraft(paymentId)
        await Promise.all([
          fetchPendingSalesDocuments(),
          fetchPendingPurchaseDocuments(),
          fetchAvailableChecks()
        ])
        break
    }

    const updated = await fetchOne(paymentId)
    if (updated) {
      currentPayment.value = updated as Payment
      if (actionType.value === 'reopen' && paymentData.value) {
        paymentData.value = {
          ...paymentData.value,
          date: updated.date?.split('T')[0] ?? paymentData.value.date,
          amount: Number(updated.amount),
          currency_code: updated.currency_code ?? paymentData.value.currency_code,
          check_ids: [],
          checks: [],
          payment_allocations: [],
          documents: (updated as any).documents?.map((document: any) => ({
            document_id: document.document_id,
            amount_applied: Number(document.amount_applied),
            document: document.document,
          })) ?? [],
        }
        const rows = (updated as any).withholdings ?? []
        initialWithholdings.value = rows.map((withholding: any) => ({
          is_manual: !withholding.tax_rule_id && !withholding.withholding_concept_id,
          tax_type: withholding.tax_type,
          jurisdiction_id: withholding.jurisdiction_id ?? null,
          jurisdiction_name: withholding.jurisdiction?.name ?? null,
          withholding_concept_id: withholding.withholding_concept_id ?? null,
          tax_rule_id: withholding.tax_rule_id ?? null,
          rule_name: withholding.rule_name ?? 'Guardada',
          base_amount: Number(withholding.base_amount),
          prorrate_percentage: withholding.prorrate_percentage == null ? null : Number(withholding.prorrate_percentage),
          rate: withholding.rate == null ? 0 : Number(withholding.rate),
          withheld_amount: Number(withholding.withheld_amount),
          automatic_amount: withholding.automatic_amount == null ? null : Number(withholding.automatic_amount),
          reason: withholding.observations ?? 'Carga guardada',
          certificate_number: withholding.certificate_number ?? undefined,
          certificate_date: withholding.certificate_date?.split('T')[0] ?? undefined,
          is_locked: Boolean(withholding.certificate_number || withholding.remittance_id),
        }))
      }
    }
    actionModalOpen.value = false

    toast.add({
      title: actionType.value === 'reopen' ? 'Pago o cobro recuperado como borrador' : actionLabels[actionType.value]?.title ?? 'Acción completada',
      ...(actionType.value === 'reopen' ? { description: 'Revisá los comprobantes y las retenciones, y volvé a seleccionar los cheques que correspondan antes de confirmar.' } : {}),
      color: 'success'
    })
  } catch (e: any) {
    toast.add({
      title: 'Error',
      description: e?.data?.message || e?.message,
      color: 'error',
      icon: 'i-lucide-alert-circle'
    })
  } finally {
    isProcessing.value = false
  }
}

const handleAdvanceSuccess = async () => {
  const updated = await fetchOne(paymentId)
  if (updated) {
    const activeDocuments = (updated.documents ?? []).filter((row: any) => !row.deleted_at)
    currentPayment.value = { ...updated, documents: activeDocuments } as Payment
    if (paymentData.value) {
      paymentData.value = {
        ...paymentData.value,
        documents: activeDocuments.map(document => ({
          document_id: document.document_id,
          amount_applied: Number(document.amount_applied),
          document: document.document,
        })),
      }
    }
  }
  toast.add({
    title: isAdvance.value ? 'Anticipo actualizado' : 'Asociación actualizada',
    description: isAdvance.value
      ? undefined
      : 'Los comprobantes quedaron vinculados al movimiento. Caja y banco no recibieron un segundo impacto.',
    color: 'success',
  })
}

const requestRemoveApplication = (application: NonNullable<Payment['documents']>[number]) => {
  if (!canManageAdvance.value || !application.document) return
  applicationToRemove.value = {
    documentId: application.document_id,
    label: `${application.document.document_types?.description ?? 'Factura'} #${application.document.number}`,
  }
  removeApplicationModalOpen.value = true
}

const applicationDocumentRoute = (application: NonNullable<Payment['documents']>[number]) => {
  const documentId = application.document_id
  if (currentPayment.value?.type === 'COLLECTION') return `/erp/sales/${documentId}`
  return `/erp/purchases/purchases-documents/${documentId}`
}

const confirmRemoveApplication = async () => {
  const target = applicationToRemove.value
  if (!target || !canManageAdvance.value || removingApplicationId.value) return
  removingApplicationId.value = target.documentId
  try {
    await removeAdvanceApplication(paymentId, target.documentId)
    const updated = await fetchOne(paymentId)
    if (updated) {
      const activeDocuments = (updated.documents ?? []).filter((row: any) => !row.deleted_at)
      currentPayment.value = { ...updated, documents: activeDocuments } as Payment
      if (paymentData.value) {
        paymentData.value = {
          ...paymentData.value,
          documents: activeDocuments.map((row: any) => ({
            document_id: row.document_id,
            amount_applied: Number(row.amount_applied),
            document: row.document,
          })),
        }
      }
    }
    toast.add({ title: 'Aplicación retirada', description: 'El crédito volvió a quedar disponible y la factura recuperó su saldo pendiente.', color: 'success' })
    removeApplicationModalOpen.value = false
    applicationToRemove.value = null
  } catch (error: any) {
    toast.add({ title: 'No se pudo retirar la aplicación', description: error?.data?.message ?? error?.message ?? 'Revisá el estado del pago y de la factura.', color: 'error' })
  } finally {
    removingApplicationId.value = null
  }
}
</script>

<template>
  <UPage class="flex w-full min-w-0 flex-col gap-3">
    <UAlert v-if="currentPayment?.creditor_loan_payment" color="info" variant="soft" title="Movimiento de financiación" :description="`${currentPayment.creditor_loan_payment.loan.party.name} · ${currentPayment.creditor_loan_payment.loan.name}. El acreedor está asociado; no genera cuenta corriente comercial ni requiere factura.`" :actions="[{ label: 'Ver préstamo', to: `/erp/treasury/creditors/${currentPayment.creditor_loan_payment.loan_id}`, variant: 'link' }]" />
    <AppPageHeader
      :title="paymentPageTitle"
      :description="paymentPageDescription"
    >
      <template #links>
        <TaskFollowUpButton
          v-if="currentPayment"
          type="PAYMENT"
          :record-id="currentPayment.id"
          :record-title="`${currentPayment.type === 'COLLECTION' ? 'Cobro' : String(currentPayment.type) === 'EXPENSE' ? 'Egreso' : 'Pago'} N.º ${currentPayment.number}`"
          :party-id="currentPayment.party_id"
          :party-name="currentPayment.party?.name"
          :record-date="currentPayment.date"
        />
        <PaymentStatusIndicator
          v-if="currentPayment"
          :status="currentPayment.status"
          :confirmed-at="currentPayment.confirmed_at"
          :payment-date="currentPayment.payment_date"
          stacked
        />
      </template>
      <template #footer>
        <div v-if="isDraft" id="payment-form-actions" class="w-full pt-5 pb-3" />
        <div v-else-if="currentPayment" class="flex w-full flex-col gap-3 pt-5 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex flex-wrap items-center gap-2">
            <UBadge v-if="isAdvance && availableBalance > 0 && (isConfirmed || isPaid)" label="Pendiente de asociar documento" color="warning" variant="subtle" />
            <UBadge
              v-if="isAdvance && canManageAdvance && availableBalance > 0 && (isConfirmed || isPaid)"
              :label="`Disponible: ${new Intl.NumberFormat('es-AR', { style: 'currency', currency: currentPayment.currency_code || 'ARS' }).format(availableBalance)}`"
              color="info"
              variant="subtle"
            />
            <UBadge v-if="isAdvance && availableBalance <= 0 && (isConfirmed || isPaid)" label="Saldado" color="success" variant="subtle" />
            <UButton
              v-if="isAdvance && canManageAdvance && availableBalance > 0 && (isConfirmed || isPaid)"
              label="Aplicar anticipo"
              icon="i-lucide-link"
              size="sm"
              color="info"
              variant="outline"
              @click="() => { advanceModalOpen = true }"
            />
            <UButton
              v-if="canAssociateUnassignedPayment"
              label="Asociar comprobantes"
              icon="i-lucide-link"
              size="sm"
              color="info"
              variant="outline"
              @click="() => { advanceModalOpen = true }"
            />
            <UButton
              v-if="(isConfirmed || isPaid) && currentPayment.party_id"
              label="Cuenta corriente"
              icon="i-lucide-arrow-right-circle"
              size="sm"
              color="primary"
              variant="outline"
              @click="() => { void (router.push(`/erp/treasury/current-accounts/${currentPayment!.party_id}?currency=${currentPayment!.currency_code ?? 'ARS'}`)) }"
            />
          </div>
          <div class="flex flex-wrap items-center gap-2 sm:justify-end">
            <UButton
              v-if="canReopenAsDraft"
              label="Volver a borrador"
              icon="i-lucide-file-pen-line"
              size="sm"
              color="warning"
              variant="outline"
              :loading="isProcessing"
              :disabled="isProcessing"
              @click="openAction('reopen')"
            />
            <ShortcutButton
              v-if="isConfirmed && canMarkAsPaid"
              label="Marcar pagado"
              :shortcut-keys="paymentShortcutKeys('Marcar pagado') ?? []"
              icon="i-lucide-check"
              size="sm"
              color="success"
              :loading="isProcessing"
              :disabled="isProcessing"
              @click="openAction('pay')"
            />
            <ShortcutButton
              v-if="isConfirmed && canRejectPayment"
              label="Rechazar"
              :shortcut-keys="paymentShortcutKeys('Rechazar') ?? []"
              icon="i-lucide-x-circle"
              size="sm"
              color="warning"
              variant="soft"
              :loading="isProcessing"
              :disabled="isProcessing"
              @click="openAction('reject')"
            />
            <ShortcutButton
              v-if="(isConfirmed || isPaid) && canReversePayment"
              label="Anular"
              :shortcut-keys="paymentShortcutKeys('Anular') ?? []"
              icon="i-lucide-undo-2"
              size="sm"
              color="error"
              variant="outline"
              :loading="isProcessing"
              :disabled="isProcessing"
              @click="openAction('reverse')"
            />
          </div>
        </div>
      </template>
    </AppPageHeader>

    <div v-if="currentPayment && isDraft" class="flex min-w-0 items-center gap-3 rounded-xl border border-default bg-elevated/40 px-4 py-3">
      <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <UIcon :name="isCreditorLoanMovement ? 'i-lucide-hand-coins' : currentPayment.type === 'COLLECTION' ? 'i-lucide-user-round' : 'i-lucide-building-2'" class="size-5" />
      </div>
      <div class="min-w-0">
        <p class="text-xs font-medium uppercase tracking-wide text-muted">{{ counterpartyLabel }}</p>
        <p class="break-words font-semibold">{{ currentPayment.party?.name || 'Sin tercero asignado' }}</p>
      </div>
    </div>

    <div v-if="isInitialLoading" class="flex justify-center py-8">
      <ULoader />
    </div>

    <template v-else-if="paymentData && currentPayment">
    <div class="flex w-full min-w-0 flex-col gap-4">
        <section v-if="!isDraft" class="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-12" aria-label="Resumen del movimiento">
          <article class="rounded-xl border border-default bg-elevated/40 p-4 lg:col-span-8">
            <div class="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p class="text-sm text-muted">{{ currentPayment.type === 'COLLECTION' ? 'Importe cobrado' : String(currentPayment.type) === 'EXPENSE' ? 'Importe del egreso' : 'Importe pagado' }}</p>
                <p class="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">
                  {{ new Intl.NumberFormat('es-AR', { style: 'currency', currency: currentPayment.currency_code || 'ARS' }).format(Number(currentPayment.amount ?? 0)) }}
                </p>
              </div>
              <div class="flex flex-wrap gap-2">
                <UBadge :label="currentPayment.payment_mode === 'ADVANCE' ? 'A cuenta' : 'Normal'" color="neutral" variant="subtle" />
                <UBadge v-if="currentPayment.exchange_rate && Number(currentPayment.exchange_rate) !== 1" :label="`Cotización ${currentPayment.exchange_rate}`" color="info" variant="subtle" />
              </div>
            </div>
            <div class="mt-4 grid grid-cols-2 gap-3 border-t border-default pt-3 sm:grid-cols-3">
              <div><p class="text-xs text-muted">Fecha</p><p class="mt-1 font-medium">{{ formatPaymentDate(currentPayment.date) || '—' }}</p></div>
              <div><p class="text-xs text-muted">Movimiento</p><p class="mt-1 font-medium">{{ currentPayment.type === 'COLLECTION' ? 'Cobro' : String(currentPayment.type) === 'EXPENSE' ? 'Egreso' : 'Pago' }} #{{ currentPayment.number }}</p></div>
              <div><p class="text-xs text-muted">Moneda</p><p class="mt-1 font-medium">{{ currentPayment.currency_code || 'ARS' }}</p></div>
            </div>
          </article>

          <article class="rounded-2xl border border-default bg-elevated/40 p-4 lg:col-span-4">
            <p class="text-xs font-medium uppercase tracking-wide text-muted">{{ counterpartyLabel }}</p>
            <p class="mt-1.5 break-words font-semibold">{{ currentPayment.party?.name || (isCreditorLoanMovement ? 'Acreedor' : 'Sin tercero asignado') }}</p>
            <NuxtLink
              v-if="currentPayment.party_id && !isCreditorLoanMovement"
              :to="`/erp/treasury/current-accounts/${currentPayment.party_id}?currency=${currentPayment.currency_code || 'ARS'}`"
              class="mt-3 inline-flex items-center gap-1 text-sm text-primary hover:underline"
            >Ver cuenta corriente <UIcon name="i-lucide-arrow-up-right" class="size-4" />
            </NuxtLink>
            <NuxtLink
              v-else-if="isCreditorLoanMovement && currentPayment.creditor_loan_payment?.loan_id"
              :to="`/erp/treasury/creditors/${currentPayment.creditor_loan_payment.loan_id}`"
              class="mt-3 inline-flex items-center gap-1 text-sm text-primary hover:underline"
            >Ver préstamo <UIcon name="i-lucide-arrow-up-right" class="size-4" />
            </NuxtLink>
          </article>

          <article v-if="currentPayment.description" class="rounded-xl border border-primary/20 bg-primary/5 p-3.5 lg:col-span-8 lg:col-start-1 lg:row-start-2">
            <div class="mb-1 flex items-center gap-2"><UIcon name="i-lucide-text" class="size-4 text-primary" /><h2 class="font-semibold">Descripción</h2></div>
            <p class="break-words text-sm leading-relaxed">{{ currentPayment.description }}</p>
          </article>

          <article class="rounded-xl border border-default bg-elevated/40 p-4 lg:col-span-8 lg:col-start-1" :class="currentPayment.description ? 'lg:row-start-3' : 'lg:row-start-2'">
            <div class="mb-3 flex items-center justify-between gap-3">
              <div><h2 class="font-semibold">Documentos asociados</h2><p class="text-sm text-muted">Abrí cada comprobante para consultar su detalle.</p></div>
              <UBadge :label="`${activeAppliedDocuments.length} documento${activeAppliedDocuments.length === 1 ? '' : 's'}`" color="info" variant="subtle" />
            </div>
            <div v-if="activeAppliedDocuments.length" class="divide-y divide-default">
              <div v-for="application in activeAppliedDocuments" :key="application.id" class="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <div class="min-w-0">
                  <NuxtLink v-if="application.document" :to="applicationDocumentRoute(application)" class="font-medium text-primary hover:underline">
                    {{ application.document.document_types?.description ?? 'Comprobante' }} #{{ application.document.number }}
                  </NuxtLink>
                  <p v-else class="font-medium">Documento asociado</p>
                  <p v-if="formatPaymentDate(application.document?.date)" class="text-xs text-muted">{{ formatPaymentDate(application.document?.date) }}</p>
                </div>
                <p class="shrink-0 font-semibold tabular-nums">{{ new Intl.NumberFormat('es-AR', { style: 'currency', currency: currentPayment.currency_code || 'ARS' }).format(Number(application.amount_applied ?? 0)) }}</p>
              </div>
            </div>
            <p v-else class="rounded-xl border border-dashed border-default px-4 py-5 text-sm text-muted">{{ isAdvance ? 'Movimiento a cuenta sin aplicaciones pendientes.' : 'Este movimiento no tiene documentos asociados.' }}</p>
          </article>

          <article class="rounded-xl border border-default bg-elevated/40 p-4 lg:col-span-4 lg:col-start-9 lg:row-start-2" :class="currentPayment.description ? 'lg:row-span-2' : ''">
            <div class="mb-2 flex items-center gap-2"><UIcon name="i-lucide-landmark" class="size-4 text-primary" /><h2 class="font-semibold">Medio de {{ currentPayment.type === 'COLLECTION' ? 'cobro' : 'pago' }}</h2></div>
            <p class="text-sm text-muted">{{ currentPayment.payment_method === 'CASH' ? 'Efectivo' : currentPayment.payment_method === 'BANK_TRANSFER' ? 'Transferencia bancaria' : currentPayment.payment_method === 'CHECK' ? 'Cheque' : currentPayment.payment_method === 'MIXED' ? 'Medios combinados' : currentPayment.payment_method || 'No especificado' }}</p>
            <div v-if="currentPayment.tenders?.length" class="mt-3 space-y-2">
              <component
                :is="tender.method === 'CASH' ? 'NuxtLink' : tender.method === 'BANK_TRANSFER' ? 'NuxtLink' : 'div'"
                v-for="(tender, index) in currentPayment.tenders"
                :key="`${tender.method}-${index}`"
                :to="tender.method === 'CASH' && tender.cash_box_id ? `/erp/treasury/cash-boxes/${tender.cash_box_id}` : tender.method === 'BANK_TRANSFER' && tender.bank_account_id ? `/erp/treasury/bank-accounts/${tender.bank_account_id}` : undefined"
                class="block rounded-lg border border-default bg-default/40 p-2.5 transition-colors hover:border-primary/40 hover:bg-elevated/60"
              >
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0">
                    <p class="font-semibold">{{ tender.method === 'CASH' ? tender.cash_box?.name || currentPayment.cash_box?.name || 'Caja' : tender.method === 'BANK_TRANSFER' ? tender.bank_account?.bank_name || currentPayment.bank_account?.bank_name || 'Cuenta bancaria' : 'Cheque' }}<span v-if="tender.method === 'BANK_TRANSFER' && tender.bank_account?.account_number"> — {{ tender.bank_account.account_number }}</span></p>
                    <p class="mt-1 text-sm text-muted">{{ tender.method === 'CASH' ? `Caja · ${tender.cash_box?.currency_code || currentPayment.currency_code}` : tender.method === 'BANK_TRANSFER' ? `Cuenta bancaria · ${tender.bank_account?.currency_code || currentPayment.currency_code}` : 'Instrumento' }}</p>
                    <p v-if="tender.method === 'BANK_TRANSFER' && tender.bank_account?.name" class="mt-1 text-xs text-muted">{{ tender.bank_account.name }}</p>
                  </div>
                  <p class="shrink-0 text-right font-semibold tabular-nums">{{ new Intl.NumberFormat('es-AR', { style: 'currency', currency: currentPayment.currency_code || 'ARS' }).format(Number(tender.amount ?? 0)) }}</p>
                </div>
              </component>
            </div>
            <NuxtLink v-else-if="currentPayment.bank_account" :to="`/erp/treasury/bank-accounts/${currentPayment.bank_account.id}`" class="mt-3 block rounded-xl border border-default bg-default/40 p-3 transition-colors hover:border-primary/40 hover:bg-elevated/60">
              <p class="font-semibold">{{ currentPayment.bank_account.bank_name }}<span v-if="currentPayment.bank_account.account_number"> — {{ currentPayment.bank_account.account_number }}</span></p>
              <p class="mt-1 text-sm text-muted">{{ currentPayment.bank_account.name }} · {{ currentPayment.bank_account.currency_code }}</p>
              <p v-if="currentPayment.bank_account.alias" class="mt-1 text-sm">Alias {{ currentPayment.bank_account.alias }}</p>
              <p v-if="currentPayment.bank_account.cbu" class="mt-1 break-all text-xs text-muted">CBU {{ currentPayment.bank_account.cbu }}</p>
            </NuxtLink>
            <NuxtLink v-else-if="currentPayment.cash_box" :to="`/erp/treasury/cash-boxes/${currentPayment.cash_box.id}`" class="mt-3 block rounded-xl border border-default bg-default/40 p-3 transition-colors hover:border-primary/40 hover:bg-elevated/60">
              <p class="font-semibold">{{ currentPayment.cash_box.name }}</p><p class="text-sm text-muted">Caja · {{ currentPayment.cash_box.currency_code || currentPayment.currency_code }}</p>
            </NuxtLink>
            <div v-if="paymentChecks.length" class="mt-2 space-y-1.5">
              <NuxtLink v-for="check in paymentChecks" :key="check.id" :to="`/erp/treasury/checks/${check.id}/edit`" class="block rounded-lg border border-default bg-default/40 p-2.5 transition-colors hover:border-primary/40 hover:bg-elevated/60">
                <div class="flex items-start justify-between gap-3"><div><p class="font-semibold">Cheque #{{ check.check_number }}</p><p class="text-sm text-muted">{{ check.is_own ? 'Propio' : 'De tercero' }}<span v-if="check.bank_name"> · {{ check.bank_name }}</span></p></div><p class="shrink-0 text-right font-semibold tabular-nums">{{ new Intl.NumberFormat('es-AR', { style: 'currency', currency: check.currency_code || currentPayment.currency_code || 'ARS' }).format(Number(check.amount)) }}</p></div>
                <div class="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted"><span v-if="check.issuer_name">Emisor {{ check.issuer_name }}</span><span v-if="check.due_date">Vence {{ new Date(`${check.due_date}T00:00:00`).toLocaleDateString('es-AR') }}</span><span v-if="check.status">{{ check.status }}</span></div>
              </NuxtLink>
            </div>
            <p v-if="currentPayment.reference" class="mt-3 border-t border-default pt-3 text-sm"><span class="text-muted">Referencia </span>{{ currentPayment.reference }}</p>
          </article>

          <article class="rounded-xl border border-default bg-elevated/40 p-4 lg:col-span-4">
            <div class="flex items-center justify-between gap-3"><h2 class="font-semibold">Datos financieros</h2><UBadge :label="currentPayment.currency_code || 'ARS'" color="neutral" variant="subtle" /></div>
            <dl class="mt-3 space-y-2 text-sm">
              <div class="flex justify-between gap-3"><dt class="text-muted">Importe del movimiento</dt><dd class="text-right font-medium tabular-nums">{{ new Intl.NumberFormat('es-AR', { style: 'currency', currency: currentPayment.currency_code || 'ARS' }).format(Number(currentPayment.amount ?? 0)) }}</dd></div>
              <div v-if="currentPayment.exchange_rate && Number(currentPayment.exchange_rate) !== 1" class="flex justify-between gap-3"><dt class="text-muted">Cotización</dt><dd class="font-medium tabular-nums">{{ currentPayment.exchange_rate }}</dd></div>
              <div v-if="financialEquivalent" class="flex justify-between gap-3"><dt class="text-muted">Equivalente</dt><dd class="font-medium tabular-nums">{{ new Intl.NumberFormat('es-AR', { style: 'currency', currency: financialEquivalent.currency }).format(financialEquivalent.amount) }}</dd></div>
              <div class="flex justify-between gap-3"><dt class="text-muted">Cuenta contable</dt><dd class="text-right font-medium">{{ currentPayment.account?.name || 'Sin asignar' }}</dd></div>
            </dl>
            <UButton v-if="canEditFinalizedFinancialDetails || canEditFinalizedExchangeRate" class="mt-4" label="Editar" icon="i-lucide-pencil" size="sm" variant="outline" @click="paymentFormRef?.openFinalizedFinancialEditor()" />
          </article>

          <article class="rounded-xl border border-default bg-elevated/40 p-4 lg:col-span-4">
            <h2 class="font-semibold">Registro</h2>
            <dl class="mt-3 space-y-2 text-sm">
              <div class="flex justify-between gap-3"><dt class="text-muted">Estado</dt><dd class="font-medium">{{ currentPayment.status === 'PAID' ? 'Pagado' : currentPayment.status === 'CONFIRMED' ? 'Confirmado' : currentPayment.status }}</dd></div>
              <div v-if="currentPayment.confirmed_at" class="flex justify-between gap-3"><dt class="text-muted">Confirmado</dt><dd class="text-right">{{ new Date(currentPayment.confirmed_at).toLocaleString('es-AR') }}</dd></div>
              <div v-if="currentPayment.payment_date" class="flex justify-between gap-3"><dt class="text-muted">Fecha de pago</dt><dd>{{ new Date(currentPayment.payment_date).toLocaleDateString('es-AR') }}</dd></div>
            </dl>
          </article>
          <div class="min-h-44 lg:col-span-4">
            <UiAttachmentManager class="h-full" entity-type="payment" :entity-id="paymentId" :readonly="true" :allow-upload="true" :allow-upload-when-readonly="true" heading="Adjuntos" hint="Podés adjuntar archivos a este movimiento." prominent-heading />
          </div>
        </section>
        <UAlert
          v-if="isUnassignedNormalPayment"
          color="info"
          variant="subtle"
          icon="i-lucide-link"
          :title="currentPayment.type === 'COLLECTION' ? 'Este cobro todavía no tiene documentos asociados' : 'Este pago todavía no tiene documentos asociados'"
          :description="hasActiveWithholdings
            ? 'Este movimiento tiene retenciones activas. Revisá su imputación antes de asociarlo para evitar diferencias entre el importe aplicado y el neto ingresado o pagado.'
            : !canManageAdvance
              ? 'El movimiento ya impactó los fondos. Para vincularlo a documentos necesitás el permiso payments.update.'
              : currentPayment.type === 'COLLECTION'
              ? 'Podés imputarlo a facturas, órdenes de venta o saldos iniciales pendientes del cliente, según el circuito comercial.'
                + ' Esto solo completa la aplicación en cuenta corriente: no vuelve a cobrar ni mueve caja o banco.'
              : 'Podés imputarlo a facturas o saldos iniciales pendientes del proveedor. La asociación no vuelve a mover caja, banco ni cuenta corriente.'"
        />
        <UAlert
          v-if="isOpeningBalanceCredit"
          color="info"
          variant="subtle"
          icon="i-lucide-hand-coins"
          title="Crédito originado en un saldo inicial a favor"
          description="No representa una salida de dinero: no afecta caja ni banco. Al aplicarlo, reduce el crédito disponible y salda facturas del mismo proveedor sin duplicar el movimiento de cuenta corriente."
        >
          <template #actions>
            <UButton
              v-if="currentPayment.source_document"
              label="Ver saldo inicial"
              size="xs"
              color="info"
              variant="outline"
              :to="`/erp/purchases/purchases-documents/${currentPayment.source_document.id}`"
            />
          </template>
        </UAlert>
        <section v-if="isDraft && (isOpeningBalanceCredit || currentPayment.payment_mode === 'NORMAL') && activeAppliedDocuments.length" class="rounded-lg border border-default bg-elevated/30 p-4">
          <div class="mb-3 flex items-center justify-between gap-3">
            <div>
              <h2 class="font-semibold">Documentos asociados</h2>
              <p class="text-sm text-muted">Podés retirar una asociación; el documento recuperará el saldo correspondiente.</p>
            </div>
            <UBadge :label="`${activeAppliedDocuments.length} documento${activeAppliedDocuments.length === 1 ? '' : 's'}`" color="info" variant="subtle" />
          </div>
          <div class="flex flex-col divide-y divide-default">
            <div v-for="application in activeAppliedDocuments" :key="application.id" class="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div class="min-w-0">
                <NuxtLink
                  v-if="application.document"
                  :to="applicationDocumentRoute(application)"
                  class="font-medium text-primary hover:underline"
                >
                  {{ application.document.document_types?.description ?? 'Factura' }} #{{ application.document.number }}
                </NuxtLink>
                <p class="text-sm text-muted">
                  Aplicado {{ new Intl.NumberFormat('es-AR', { style: 'currency', currency: currentPayment.currency_code || 'ARS' }).format(Number(application.amount_applied)) }}
                </p>
              </div>
              <UButton
                v-if="canManageAdvance && (isAdvance || !hasActiveWithholdings)"
                label="Quitar asociación"
                icon="i-lucide-unlink"
                size="xs"
                color="error"
                variant="ghost"
                :loading="removingApplicationId === application.document_id"
                :disabled="Boolean(removingApplicationId)"
                @click="requestRemoveApplication(application)"
              />
            </div>
          </div>
        </section>
        <UAlert
          v-if="isDraft && hasUnsavedChanges"
          color="warning"
          variant="subtle"
          icon="i-lucide-save"
          title="Hay cambios sin guardar"
          :description="unsavedChangesDescription"
        />

        <!-- FORM (readonly when not DRAFT) -->
        <div v-if="!isDraft" class="hidden" aria-hidden="true">
          <PaymentForm
            ref="paymentFormRef"
            :model-value="paymentData"
            :creditor-loan-payment="currentPayment?.creditor_loan_payment ?? undefined"
            :save-draft="handleSubmit"
            action-bar-target="#payment-form-actions"
            :readonly="!isDraft"
            :pending-sales-documents="pendingSalesDocuments"
            :pending-purchase-documents="pendingPurchaseDocuments"
            :available-own-checks="availableOwnChecks"
            :available-customer-checks="availableCustomerChecks"
            :available-collection-checks="availableCollectionChecks"
            :available-payment-checks="availablePaymentChecks"
            :initial-withholdings="initialWithholdings"
            :allow-finalized-financial-edit="canEditFinalizedFinancialDetails"
            :allow-finalized-rate-edit="canEditFinalizedExchangeRate"
            :advance-available-balance="isAdvance ? availableBalance : undefined"
            :saving-financial-details="isSaving"
            :local-draft-enabled="false"
            :save-only-when-dirty="true"
            :has-pending-changes="hasUnsavedChanges"
            :save-revision="saveRevision"
            :loading="isSaving"
            submit-label="Guardar borrador"
            @update:model-value="handleFormModelUpdate"
            @dirty-change="handleDraftDirtyChange"
            @submit="handleSubmit"
            @save-finalized-details="handleFinalizedDetailsSave"
            @cancel="router.push('/erp/treasury/payments')"
          >
            <template #wizard-review-actions>
              <ShortcutButton
                v-if="isDraft && canConfirmPayment && !hasUnsavedChanges"
                label="Confirmar"
                :shortcut-keys="paymentShortcutKeys('Confirmar') ?? []"
                icon="i-lucide-check-circle"
                size="sm"
                color="info"
                :loading="isProcessing"
                :disabled="isProcessing || isSaving"
                @click="openAction('confirm')"
              />
            </template>
          </PaymentForm>
        </div>
        <div v-else id="payment-editor" class="flex w-full min-w-0 flex-col gap-4 scroll-mt-28">
          <PaymentForm
            :model-value="paymentData"
            :creditor-loan-payment="currentPayment?.creditor_loan_payment ?? undefined"
            :save-draft="handleSubmit"
            action-bar-target="#payment-form-actions"
            :readonly="false"
            :pending-sales-documents="pendingSalesDocuments"
            :pending-purchase-documents="pendingPurchaseDocuments"
            :available-own-checks="availableOwnChecks"
            :available-customer-checks="availableCustomerChecks"
            :available-collection-checks="availableCollectionChecks"
            :available-payment-checks="availablePaymentChecks"
            :initial-withholdings="initialWithholdings"
            :allow-finalized-financial-edit="false"
            :allow-finalized-rate-edit="false"
            :advance-available-balance="isAdvance ? availableBalance : undefined"
            :saving-financial-details="isSaving"
            :local-draft-enabled="false"
            :save-only-when-dirty="true"
            :has-pending-changes="hasUnsavedChanges"
            :save-revision="saveRevision"
            :loading="isSaving"
            submit-label="Guardar borrador"
            @update:model-value="handleFormModelUpdate"
            @dirty-change="handleDraftDirtyChange"
            @submit="handleSubmit"
            @save-finalized-details="handleFinalizedDetailsSave"
            @cancel="router.push('/erp/treasury/payments')"
          >
            <template #wizard-review-actions>
              <ShortcutButton
                v-if="canConfirmPayment && !hasUnsavedChanges"
                label="Confirmar"
                :shortcut-keys="paymentShortcutKeys('Confirmar') ?? []"
                icon="i-lucide-check-circle"
                size="sm"
                color="info"
                :loading="isProcessing"
                :disabled="isProcessing || isSaving"
                @click="openAction('confirm')"
              />
            </template>
          </PaymentForm>
        </div>
        <UiAttachmentManager v-if="isDraft" entity-type="payment" :entity-id="paymentId" :readonly="false" />
      </div>
    </template>

    <AdvanceAvailabilityNotice v-if="isAdvance && currentPayment?.party_id" :party-id="currentPayment.party_id" :type="currentPayment.type" :payment-draft="isDraft" :preview-only="isDraft" @resolved="handleAdvanceSuccess" />

    <PaymentApplyAdvanceModal v-if="isAdvance && isDraft && currentPayment" v-model:open="advanceConfirmOpen" confirming :payment-id="paymentId" :payment-type="currentPayment.type" :available-balance="Number(currentPayment.amount)" :currency-code="currentPayment.currency_code || 'ARS'" :exchange-rate="currentPayment.exchange_rate" :party-id="currentPayment.party_id || undefined" :party-name="currentPayment.party?.name" @success="handleAdvanceSuccess" />

    <!-- ACTION MODAL -->
    <UModal v-model:open="actionModalOpen" :title="actionLabels[actionType]?.title">
      <template #body>
        <p>
          {{ actionLabels[actionType]?.description }}
        </p>
        <UAlert
          v-if="actionType === 'confirm' && hasUnsavedChanges"
          class="mt-3"
          color="warning"
          variant="subtle"
          icon="i-lucide-save"
          title="Hay cambios sin guardar"
          :description="unsavedChangesDescription"
        />
        <div v-if="actionType === 'reverse' && currentPayment?.payment_method === 'CHECK'" class="mt-4 space-y-2">
          <p class="text-sm font-medium">¿Qué debe ocurrir con el cheque?</p>
          <URadioGroup
            v-model="checkAction"
            :items="[
              { label: 'Devolverlo a cartera', description: 'El cheque vuelve a quedar pendiente y disponible para utilizarse.', value: 'RETURN_TO_PORTFOLIO' },
              { label: 'Cancelar también el cheque', description: 'El cheque queda cancelado y no podrá volver a utilizarse.', value: 'CANCEL' }
            ]"
            variant="card"
          />
        </div>
        <div class="flex justify-end gap-2 pt-4">
          <UButton label="Cancelar" variant="ghost" @click="() => { actionModalOpen = false }" />
          <UButton
            :label="actionLabels[actionType]?.button"
            :color="(actionLabels[actionType]?.color as any)"
            :loading="isProcessing"
            :disabled="isProcessing || isSaving || (actionType === 'confirm' && hasUnsavedChanges)"
            @click="handleAction"
          />
        </div>
      </template>
    </UModal>

    <UModal v-model:open="removeApplicationModalOpen" title="Retirar asociación del documento">
      <template #body>
        <p>
          Se va a desasociar {{ applicationToRemove?.label }}. El importe quedará disponible otra vez y el documento recuperará el saldo pendiente. No se crea ni se revierte ningún movimiento de caja o banco.
        </p>
        <div class="flex justify-end gap-2 pt-4">
          <UButton label="Conservar asociación" variant="ghost" :disabled="Boolean(removingApplicationId)" @click="() => { removeApplicationModalOpen = false }" />
          <UButton label="Retirar asociación" color="error" icon="i-lucide-unlink" :loading="Boolean(removingApplicationId)" :disabled="!applicationToRemove || !canManageAdvance" @click="confirmRemoveApplication" />
        </div>
      </template>
    </UModal>

    <!-- ADVANCE APPLICATION MODAL -->
    <PaymentApplyAdvanceModal
      v-if="(isAdvance || isUnassignedNormalPayment) && currentPayment"
      v-model:open="advanceModalOpen"
      :payment-id="paymentId"
      :payment-type="currentPayment.type"
      :payment-mode="currentPayment.payment_mode"
      :available-balance="availableBalance"
      :currency-code="currentPayment.currency_code || 'ARS'"
      :exchange-rate="currentPayment.exchange_rate"
      :party-id="currentPayment.party_id || undefined"
      :party-name="currentPayment.party?.name"
      @success="handleAdvanceSuccess"
    />
  </UPage>
</template>
