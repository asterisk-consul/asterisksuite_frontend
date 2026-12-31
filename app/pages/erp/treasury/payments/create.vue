<script setup lang="ts">
definePageMeta({ middleware: ['auth'] })

import { usePayments } from '~/modulos/erp/payments/composables/usePayments'
import PaymentForm from '~/modulos/erp/payments/components/PaymentForm.vue'
import type { PaymentFormData } from '~/modulos/erp/payments/components/PaymentForm.vue'
import { useRoles } from '~/modulos/access-control/composables/useRoles'
import { useCompanyRole } from '~/composables/useCompanyRole'
import { useAuthStore } from '~/modulos/auth/auth.store'
import { useIntakeRecordsService } from '~/modulos/erp/intake/intake-records.service'
import { useUsersService } from '~/modulos/access-control/services/users.service'

const route = useRoute()
const { hasPermission } = useRoles()
const { isOwnerOrAdmin } = useCompanyRole()
const authStore = useAuthStore()
const canConfirmPayment = computed(() => authStore.selectedCompany?.role === 'OWNER' || hasPermission('payments.confirm'))
const canManageAdvance = computed(() => ['OWNER', 'ADMIN'].includes(String(authStore.selectedCompany?.role)) || hasPermission('payments.update'))
const canCreateCapture = computed(() => isOwnerOrAdmin.value || hasPermission('intake.create'))
const canUploadCapture = computed(() => isOwnerOrAdmin.value || hasPermission('intake.upload'))
const canProcessCapture = computed(() => isOwnerOrAdmin.value || hasPermission('intake.process'))
const canSendCapture = computed(() => isOwnerOrAdmin.value || hasPermission('intake.send'))
const canAttachToPayment = computed(() => canCreateCapture.value && canUploadCapture.value && canProcessCapture.value)
const missingAttachmentPermissions = computed(() => [
  !canCreateCapture.value && 'Crear capturas',
  !canUploadCapture.value && 'Adjuntar imágenes o PDF a capturas',
  !canProcessCapture.value && 'Procesar capturas asignadas'
].filter(Boolean).join(', '))

const {
  create,
  confirm: confirmPayment,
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

const router = useRouter()
const toast = useToast()
const intakeService = useIntakeRecordsService()
const usersService = useUsersService()
const creatingPayment = ref(false)
const intakeId = ref<string | undefined>(route.query.intakeId as string | undefined)
const quickCaptureLoading = ref(false)
const quickCaptureActive = ref(Boolean(intakeId.value))
const hasUploadedFile = ref(Boolean(intakeId.value))
const showAssignment = ref(false)
const users = ref<Array<{ id: string; name: string; email: string }>>([])
const assignedTo = ref('')
const sendingCapture = ref(false)
const openAssignment = () => { showAssignment.value = true }
const closeAssignment = () => { showAssignment.value = false }

const partyId = computed(() => (route.query.party_id as string) || undefined)
const documentId = computed(() => (route.query.document_id as string) || undefined)
const paymentType = computed(() => (route.query.type as 'PAYMENT' | 'COLLECTION') || 'PAYMENT')
const checkId = computed(() => (route.query.check_id as string) || undefined)
const obligationId = computed(() => (route.query.obligation_id as string) || undefined)
const obligationAmount = computed(() => Number(route.query.amount || 0))
const obligationCurrency = computed(() => (route.query.currency as string) || 'ARS')
const obligationDescription = computed(() => (route.query.description as string) || '')
const obligationAccountId = computed(() => (route.query.account_id as string) || '')
const withholdingRemittanceId = computed(() => (route.query.withholding_remittance_id as string) || undefined)
const statementReconciliation = computed(() => route.query.statement_reconciliation === '1')
const statementBankAccountId = computed(() => (route.query.bank_account_id as string) || '')
const statementReference = computed(() => (route.query.reference as string) || '')
const statementPaymentMethod = computed(() => route.query.payment_method === 'CHECK' ? 'CHECK' : 'BANK_TRANSFER')
const statementPaymentMode = computed(() => route.query.payment_mode === 'ADVANCE' ? 'ADVANCE' : 'NORMAL')
const statementDate = computed(() => (route.query.date as string) || today())

const initialValues = ref<PaymentFormData | undefined>(
  paymentType.value === 'COLLECTION' || partyId.value || checkId.value || obligationId.value || withholdingRemittanceId.value || statementReconciliation.value
    ? ({
        type: paymentType.value,
        payment_mode: statementReconciliation.value ? statementPaymentMode.value : 'NORMAL',
        date: statementReconciliation.value ? statementDate.value : today(),
        payment_method: withholdingRemittanceId.value ? 'BANK_TRANSFER' : checkId.value ? 'CHECK' : statementReconciliation.value ? statementPaymentMethod.value : 'CASH',
        amount: obligationAmount.value,
        currency_code: obligationCurrency.value,
        exchange_rate: null,
        rate_type: 'OFFICIAL',
        converted_amount: null,
        description: obligationDescription.value,
        reference: statementReconciliation.value ? statementReference.value : '',
        party_id: partyId.value,
        bank_account_id: statementReconciliation.value ? statementBankAccountId.value : '',
        cash_box_id: '',
        bank_account_company_id: undefined,
        bank_account_external_id: undefined,
        cash_box_company_id: undefined,
        cash_box_external_id: undefined,
        account_id: obligationAccountId.value,
        withholding_remittance_id: withholdingRemittanceId.value,
        check_ids: checkId.value ? [checkId.value] : [],
        documents: documentId.value ? [{ document_id: documentId.value, amount_applied: 0 }] : undefined,
        obligations: obligationId.value ? [{ obligation_id: obligationId.value, amount_applied: obligationAmount.value }] : undefined
      } as PaymentFormData)
    : undefined
)
const paymentFormRef = ref<InstanceType<typeof PaymentForm> | null>(null)

onMounted(async () => {
  const [, , , companyUsers] = await Promise.all([
    fetchPendingSalesDocuments(),
    fetchPendingPurchaseDocuments(),
    fetchAvailableChecks(),
    usersService.findAll()
  ])
  users.value = companyUsers

  if (checkId.value && initialValues.value) {
    const selectedCheck = (paymentType.value === 'COLLECTION'
      ? availableCollectionChecks.value
      : availablePaymentChecks.value)
      .find(check => check.id === checkId.value)
    if (selectedCheck) {
      initialValues.value = {
        ...initialValues.value,
        payment_method: 'CHECK',
        currency_code: selectedCheck.currency_code,
        amount: selectedCheck.status === 'CLEARED'
          ? Number(selectedCheck.amount)
          : Number(selectedCheck.available_amount ?? selectedCheck.amount),
        check_ids: [selectedCheck.id]
      }
    }
  }

  // Auto-seleccionar factura con el monto correcto después de cargar pending docs
  if (documentId.value && initialValues.value) {
    const allPending = [...pendingSalesDocuments.value, ...pendingPurchaseDocuments.value]
    const doc = allPending.find(d => d.id === documentId.value)
    if (doc) {
      initialValues.value = {
        ...initialValues.value,
        type: paymentType.value,
        party_id: doc.party_id ?? partyId.value ?? '',
        party_type: doc.party_type ?? 'CUSTOMER',
        currency_code: doc.currency_code ?? 'ARS',
        // La tasa de la factura valora su saldo histórico. El pago debe
        // proponer la cotización efectiva de su propia fecha.
        exchange_rate: null,
        rate_type: 'OFFICIAL',
        amount: doc.pending_amount,
        documents: [{ document_id: documentId.value, amount_applied: doc.pending_amount }]
      }
    } else {
      toast.add({
        title: 'El documento ya no tiene saldo pendiente',
        description: 'No se pudo precargar para el cobro.',
        color: 'warning'
      })
    }
  }
})

const enableQuickCapture = async () => {
  if (intakeId.value) {
    quickCaptureActive.value = true
    return
  }
  quickCaptureLoading.value = true
  try {
    const capture = await intakeService.create({ title: 'Comprobante de pago pendiente de carga', suggested_type: 'PAYMENT' })
    intakeId.value = capture.id
    quickCaptureActive.value = true
  } catch (error: any) {
    toast.add({ title: 'No se pudo iniciar la carga rápida', description: error?.data?.message, color: 'error' })
  } finally {
    quickCaptureLoading.value = false
  }
}

const sendQuickCapture = async () => {
  if (!intakeId.value || !assignedTo.value) return
  sendingCapture.value = true
  try {
    await intakeService.send(intakeId.value, assignedTo.value)
    toast.add({ title: 'Comprobante enviado', description: 'El usuario lo encontrará en Capturas pendientes.', color: 'success' })
    await router.push('/erp/treasury/intake')
  } catch (error: any) {
    toast.add({ title: 'No se pudo enviar', description: error?.data?.message, color: 'error' })
  } finally {
    sendingCapture.value = false
  }
}

const handleSubmit = async (formData: PaymentFormData, intent: 'draft' | 'confirm' = 'draft') => {
  // Evita que doble clic o doble submit cree dos borradores iguales.
  if (creatingPayment.value) return
  if (statementReconciliation.value) {
    if (!['BANK_TRANSFER', 'CHECK'].includes(formData.payment_method)) {
      toast.add({ title: 'Medio incompatible con la conciliación', description: 'Elegí transferencia bancaria o cheque para que el pago/cobro pueda corresponder con el movimiento del extracto.', color: 'warning' })
      return
    }
    if (formData.payment_method === 'BANK_TRANSFER' && formData.bank_account_id !== statementBankAccountId.value) {
      toast.add({ title: 'Cuenta bancaria distinta', description: 'Seleccioná la misma cuenta bancaria que estás conciliando.', color: 'warning' })
      return
    }
    if (formData.payment_mode === 'NORMAL' && !formData.documents?.some(document => document.document_id)) {
      toast.add({ title: 'Falta asociar un comprobante', description: 'Asociá una factura pendiente o creá el comprobante desde el formulario. Si no corresponde una factura, cambiá explícitamente el modo a A cuenta (anticipo).', color: 'warning' })
      return
    }
  }
  creatingPayment.value = true
  try {
    const apiPayload = {
      type: formData.type as any,
      withholding_remittance_id: formData.withholding_remittance_id || undefined,
      payment_mode: formData.payment_mode as any,
      date: formData.date,
      payment_method: formData.payment_method as any,
      tenders: formData.payment_method === 'MIXED' ? formData.tenders : undefined,
      credit_card_id:
        formData.payment_method === 'CREDIT_CARD' ? formData.credit_card_id || undefined : undefined,
      installments_total:
        formData.payment_method === 'CREDIT_CARD' ? formData.installments_total ?? 1 : undefined,
      card_authorization:
        formData.payment_method === 'CREDIT_CARD' ? formData.card_authorization || undefined : undefined,
      expected_clearing_date:
        formData.payment_method === 'CREDIT_CARD' ? formData.expected_clearing_date || undefined : undefined,
      amount: formData.amount,
      currency_code: formData.currency_code,
      exchange_rate: formData.exchange_rate ?? undefined,
      rate_type: formData.rate_type ?? undefined,
      converted_amount: formData.converted_amount ?? undefined,
      description: formData.description || undefined,
      reference: formData.reference || undefined,
      party_id: formData.party_id || undefined,
      party_type: formData.party_type || undefined,
      bank_account_id: formData.payment_method === 'MIXED' ? undefined : formData.bank_account_id || undefined,
      cash_box_id: formData.payment_method === 'MIXED' ? undefined : formData.cash_box_id || undefined,
      bank_account_company_id: formData.payment_method === 'MIXED' ? undefined : formData.bank_account_company_id || undefined,
      bank_account_external_id: formData.payment_method === 'MIXED' ? undefined : formData.bank_account_external_id || undefined,
      cash_box_company_id: formData.payment_method === 'MIXED' ? undefined : formData.cash_box_company_id || undefined,
      cash_box_external_id: formData.payment_method === 'MIXED' ? undefined : formData.cash_box_external_id || undefined,
      account_id: formData.account_id || undefined,
      check_ids: formData.check_ids?.length ? formData.check_ids : undefined,
      checks: formData.checks?.length ? formData.checks : undefined,
      documents: formData.documents?.length ? formData.documents : undefined,
      obligations: formData.obligations ?? [],
      withholdings: formData.withholdings?.length ? formData.withholdings : undefined,
      bank_charges: formData.bank_charges?.length ? formData.bank_charges : undefined,
    }
    const created = await create(apiPayload)
    if (!created?.id) {
      await router.push('/erp/treasury/payments')
      return
    }

    const createdId = created.id
    paymentFormRef.value?.completeDraft()
    if (intakeId.value) {
      try {
        await intakeService.complete(intakeId.value, 'PAYMENT', createdId)
      } catch (error: any) {
        toast.add({
          title: `Se guardó el borrador #${created.number ?? createdId}`,
          description: `No se pudo vincular la captura. El pago quedó guardado y podés completar el vínculo desde el detalle. ${error?.data?.message || error?.message || ''}`.trim(),
          color: 'warning'
        })
        await router.push(`/erp/treasury/payments/${createdId}`)
        return
      }
    }

    if (intent === 'confirm' && formData.payment_mode === 'ADVANCE') {
      if (!canManageAdvance.value) {
        toast.add({ title: 'Borrador guardado', description: 'Tu permiso permite crear el pago, pero no confirmar ni aplicar el saldo a cuenta.', color: 'warning' })
        await router.push(`/erp/treasury/payments/${createdId}`)
        return
      }
      await router.push(`/erp/treasury/payments/${createdId}?confirm=1`)
      return
    }

    if (intent === 'confirm' && canConfirmPayment.value) {
      try {
        await confirmPayment(createdId)
      } catch (error: any) {
        toast.add({
          title: `Se guardó el borrador #${created.number ?? createdId}`,
          description: `No se pudo confirmar. Revisá el movimiento y volvé a intentarlo desde el detalle. ${error?.data?.message || error?.message || ''}`.trim(),
          color: 'warning'
        })
        await router.push(`/erp/treasury/payments/${createdId}`)
        return
      }
    }
    await router.push(`/erp/treasury/payments/${createdId}`)
  } catch (error: any) {
    toast.add({
      title: 'Error al crear pago',
      description: error?.data?.message || error?.message,
      color: 'error'
    })
  } finally {
    creatingPayment.value = false
  }
}
const handleConfirmSubmit = (formData: PaymentFormData) => handleSubmit(formData, 'confirm')
</script>

<template>
  <UPage class="flex w-full min-w-0 flex-col gap-4">
    <AppPageHeader
      title="Nuevo pago / cobro"
      description="Crear un nuevo pago o cobro"
    />

    <UAlert
      v-if="statementReconciliation"
      color="info"
      variant="subtle"
      icon="i-lucide-landmark"
      title="Movimiento iniciado desde la conciliación bancaria"
      description="El extracto indica el impacto neto. Asociá una factura o elegí A cuenta (anticipo); revisá retenciones y gastos porque pueden cambiar el importe que llega al banco. La transferencia impactará al confirmar el pago/cobro; con cheque, después tendrás que depositarlo o debitarlo para registrar el movimiento bancario."
    />

    <div class="mx-auto w-full min-w-0 max-w-[1120px]">
      <PaymentForm
        ref="paymentFormRef"
        :allow-creditor-creation="!statementReconciliation && !intakeId"
        :model-value="initialValues"
        :pending-sales-documents="pendingSalesDocuments"
        :pending-purchase-documents="pendingPurchaseDocuments"
        :available-own-checks="availableOwnChecks"
        :available-customer-checks="availableCustomerChecks"
        :available-collection-checks="availableCollectionChecks"
        :available-payment-checks="availablePaymentChecks"
        :loading="creatingPayment"
        @submit="handleSubmit"
        @confirm="handleConfirmSubmit"
        @cancel="router.push('/erp/treasury/payments')"
      >
        <template #wizard-review-actions>
          <UButton aria-label="Guardar borrador" icon="i-lucide-save" color="success" size="sm" :loading="creatingPayment" :disabled="creatingPayment" @click="() => { void paymentFormRef?.saveDraft() }"><span class="hidden sm:inline">Guardar borrador</span><span class="sm:hidden">Guardar</span></UButton>
          <UButton v-if="canConfirmPayment" aria-label="Guardar y confirmar" icon="i-lucide-check" size="sm" :loading="creatingPayment" :disabled="creatingPayment" @click="() => { void paymentFormRef?.confirmDraft() }"><span class="hidden sm:inline">Guardar y confirmar</span><span class="sm:hidden">Confirmar</span></UButton>
        </template>
      </PaymentForm>
    </div>

    <UCard class="mx-auto w-full min-w-0 max-w-[1120px]">
      <div v-if="!quickCaptureActive" class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p class="font-medium">Adjuntos del pago (opcional)</p>
          <p class="text-sm text-muted">Podés agregar una foto o PDF para que quede guardado junto con este pago/cobro.</p>
        </div>
        <UButton label="Adjuntar archivo" icon="i-lucide-paperclip" variant="outline" :loading="quickCaptureLoading" :disabled="!canAttachToPayment" @click="enableQuickCapture" />
      </div>
      <UAlert
        v-if="!quickCaptureActive && !canAttachToPayment"
        class="mt-4"
        color="warning"
        variant="soft"
        title="No tenés permisos para adjuntar comprobantes"
        :description="`Un administrador debe habilitar en Capturas y adjuntos: ${missingAttachmentPermissions}.`"
      />
      <div v-else-if="intakeId" class="space-y-4">
        <div>
          <p class="font-medium">Adjuntos del pago</p>
          <p class="text-sm text-muted">Estos archivos acompañarán al pago cuando lo guardes.</p>
        </div>
        <UiAttachmentManager entity-type="intake" :entity-id="intakeId" :allow-upload="canUploadCapture" @uploaded="hasUploadedFile = true" />
        <div v-if="!showAssignment" class="flex justify-end border-t border-default pt-4">
          <UButton label="Enviar a otro usuario para completar" icon="i-lucide-send" variant="outline" :disabled="!hasUploadedFile || !canSendCapture" @click="openAssignment" />
        </div>
        <div v-else class="space-y-3 rounded-lg border border-default p-4">
          <div>
            <p class="text-sm font-medium">Enviar para completar</p>
            <p class="text-xs text-muted">El pago no se creará todavía. El usuario elegido recibirá el archivo y completará los datos.</p>
          </div>
          <div class="flex flex-col gap-2 sm:flex-row">
            <USelect v-model="assignedTo" :items="users.map(user => ({ label: `${user.name} · ${user.email}`, value: user.id }))" placeholder="Seleccionar responsable" class="flex-1" />
            <UButton label="Enviar para completar" icon="i-lucide-send" :disabled="!assignedTo" :loading="sendingCapture" @click="sendQuickCapture" />
            <UButton label="Cancelar envío" variant="ghost" @click="closeAssignment" />
          </div>
        </div>
      </div>
    </UCard>
  </UPage>
</template>
