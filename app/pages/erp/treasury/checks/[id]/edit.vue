<script setup lang="ts">
definePageMeta({ middleware: ['auth'] })

import { useChecks } from '~/modulos/erp/checks/composables/useChecks'
import { useBankAccounts } from '~/modulos/erp/bank-accounts/composables/useBankAccounts'
import { useCurrencies } from '~/modulos/erp/currencies/composables/useCurrencies'
import { useBankConcepts } from '~/modulos/erp/bank-concepts/composable/useBankConcepts'
import type { CheckFormData } from '~/modulos/erp/checks/components/CheckForm.vue'
import CheckForm from '~/modulos/erp/checks/components/CheckForm.vue'
import type { BankAccountItem } from '~/modulos/erp/checks/components/CheckForm.vue'
import { useIntercompanyTreasuryService } from '~/modulos/erp/treasury/intercompany-treasury.service'
import type { Check, CheckRelatedPayment } from '~/modulos/erp/checks/types/checks.types'
import TaskFollowUpButton from '~/components/erp/tasks/TaskFollowUpButton.vue'

const route = useRoute()
const router = useRouter()
const toast = useToast()

const { getCheck, update } = useChecks()
const { selectItems: localBankAccountItems, init: initBankAccounts } = useBankAccounts()
const sharedBankAccounts = ref<BankAccountItem[]>([])
const bankAccountItems = computed(() => [...localBankAccountItems.value, ...sharedBankAccounts.value])
const { codeSelectItems: currencyItems, init: initCurrencies } = useCurrencies()
const { concepts: bankConcepts, init: initBankConcepts } = useBankConcepts()
const bankConceptItems = computed(() => bankConcepts.value
  .filter(concept => concept.is_active && concept.nature === 'CREDIT' && concept.affects_balance)
  .map(concept => ({ label: `${concept.code} - ${concept.name}`, value: concept.id })))

const check = ref<(CheckFormData & Pick<Check, 'status' | 'payment_id' | 'payment' | 'payment_allocations'>) | null>(null)
const loadingData = ref(true)
const saving = ref(false)
const associatedPayments = computed(() => {
  const payments = [check.value?.payment, ...(check.value?.payment_allocations ?? []).map(allocation => allocation.payment)]
    .filter((payment): payment is CheckRelatedPayment => Boolean(payment))
  return [...new Map(payments.map(payment => [payment.id, payment])).values()]
})
const checkParty = computed(() => associatedPayments.value.find(payment => payment.party_id || payment.party)?.party ?? null)
const checkPartyId = computed(() => associatedPayments.value.find(payment => payment.party_id || payment.party)?.party_id ?? checkParty.value?.id ?? null)
const isAssociatedToPayment = computed(() => Boolean(check.value?.payment_id) || (check.value?.payment_allocations?.length ?? 0) > 0)
const isReadOnly = computed(() => isAssociatedToPayment.value || check.value?.status === 'CLEARED')
const readOnlyReason = computed(() => {
  if (isAssociatedToPayment.value) {
    const numbers = associatedPayments.value.map(payment => payment.number).filter((number): number is number => Number.isFinite(number))
    const reference = numbers.length ? ` al pago${numbers.length > 1 ? 's' : ''} N.º ${numbers.join(', ')}` : ' a un pago'
    return `Este cheque está asociado${reference}. Sus datos y adjuntos se muestran en solo lectura.`
  }
  if (check.value?.status === 'CLEARED') {
    return 'Este cheque ya fue liquidado (cobrado o debitado). Sus datos y adjuntos se muestran en solo lectura.'
  }
  return ''
})

useBreadcrumbEntityLabel(
  computed(() => `/erp/treasury/checks/${route.params.id as string}`),
  computed(() => check.value?.check_number ? `Cheque N.º ${check.value.check_number}` : null)
)

const toInputDate = (date: string | null | undefined): string => {
  if (!date) return ''
  return date.split('T')[0] ?? ''
}

onMounted(async () => {
  try {
    const id = route.params.id as string
    const data = await getCheck(id)
    if (!data) {
      toast.add({ title: 'Cheque no encontrado', color: 'error', icon: 'i-lucide-alert-circle' })
      router.push('/erp/treasury/checks')
      return
    }
    check.value = {
      id: data.id,
      status: data.status,
      payment_id: data.payment_id,
      payment: data.payment,
      payment_allocations: data.payment_allocations,
      check_format: data.check_format ?? 'PAPER',
      bank_concept_id: data.bank_concept_id ?? data.bank_concept_external_id ?? '',
      check_number: data.check_number,
      bank_name: data.bank_name,
      bank_branch: data.bank_branch ?? '',
      account_number: data.account_number ?? '',
      bank_account_id: data.bank_account_id ?? '',
      bank_account_company_id: data.bank_account_company_id ?? '',
      bank_account_external_id: data.bank_account_external_id ?? '',
      issuer_name: data.issuer_name,
      issuer_id: data.issuer_id ?? '',
      amount: data.amount,
      currency_code: data.currency_code,
      issue_date: toInputDate(data.issue_date),
      due_date: toInputDate(data.due_date),
      is_own: data.is_own,
      notes: data.notes ?? '',
    }
  } catch (error: any) {
    toast.add({ title: 'Error al cargar cheque', description: error?.data?.message, color: 'error', icon: 'i-lucide-alert-circle' })
    router.push('/erp/treasury/checks')
  } finally {
    loadingData.value = false
    await initBankAccounts()
    await initCurrencies()
    await initBankConcepts().catch(() => undefined)
    try {
      const [paymentFunds, collectionFunds] = await Promise.all([
        useIntercompanyTreasuryService().findAvailable('PAYMENT'),
        useIntercompanyTreasuryService().findAvailable('COLLECTION'),
      ])
      const funds = [...paymentFunds, ...collectionFunds]
      const uniqueFunds = [...new Map(funds.filter(fund => fund.fund_type === 'BANK_ACCOUNT').map(fund => [`${fund.company_id}:${fund.fund_id}`, fund])).values()]
      sharedBankAccounts.value = uniqueFunds.map(fund => ({
        label: `${fund.bank_name || fund.name} - ${fund.name} · ${fund.company_name} (${fund.currency_code})`,
        value: `shared:${fund.company_id}:${fund.fund_id}`,
        companyId: fund.company_id,
        externalId: fund.fund_id,
        bankName: fund.bank_name || fund.name,
        currencyCode: fund.currency_code,
      }))
    } catch { sharedBankAccounts.value = [] }
  }
})

const handleSubmit = async (formData: CheckFormData) => {
  if (isReadOnly.value) return
  if (saving.value) return
  if (!formData.id) return
  saving.value = true
  try {
    await update(formData.id, {
      check_number: formData.check_number,
      amount: Number(formData.amount),
      currency_code: formData.currency_code,
      issue_date: formData.issue_date || undefined,
      bank_name: formData.bank_name,
      bank_account_id: formData.bank_account_id || null,
      bank_account_company_id: formData.bank_account_company_id || null,
      bank_account_external_id: formData.bank_account_external_id || null,
      bank_concept_id: formData.bank_account_company_id ? null : formData.bank_concept_id || null,
      bank_concept_external_id: formData.bank_account_company_id ? formData.bank_concept_id || null : null,
      check_format: formData.check_format,
      bank_branch: formData.bank_branch || undefined,
      account_number: formData.account_number || undefined,
      issuer_name: formData.issuer_name,
      issuer_id: formData.issuer_id,
      notes: formData.notes || undefined,
      due_date: formData.due_date || undefined,
    })
    toast.add({ title: 'Cheque actualizado', color: 'success' })
    router.push('/erp/treasury/checks')
  } catch (error: any) {
    const message = error?.data?.message
    toast.add({
      title: 'Error al actualizar cheque',
      description: Array.isArray(message)
        ? message.join(', ')
        : typeof message === 'string' && message.trim()
          ? message
          : 'No se pudo actualizar el cheque. Revisá los datos e intentá nuevamente.',
      color: 'error',
      icon: 'i-lucide-alert-circle'
    })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UPage class="w-full min-w-0 space-y-4">
    <AppPageHeader
      :title="isReadOnly ? 'Consultar cheque' : 'Editar cheque'"
      :description="isReadOnly ? 'Datos registrados del cheque' : 'Revisá la identificación bancaria, el importe, el emisor y el vencimiento'"
    >
      <template #links>
        <TaskFollowUpButton
          v-if="check"
          type="CHECK"
          :record-id="check.id"
          :record-title="`Cheque N.º ${check.check_number} · ${check.bank_name}`"
          :party-id="checkPartyId"
          :party-name="checkParty?.name ?? check.issuer_name"
          :record-date="check.due_date"
        />
      </template>
    </AppPageHeader>

    <div v-if="loadingData" class="flex justify-center py-12">
      <ULoader />
    </div>

    <UPageCard v-else-if="check" class="max-w-5xl">
      <CheckForm
        :model-value="check"
        :read-only="isReadOnly"
        :read-only-reason="readOnlyReason"
        :loading="saving"
        :bank-account-items="bankAccountItems"
        :bank-concept-items="bankConceptItems"
        :currency-items="currencyItems"
        @submit="handleSubmit"
        @cancel="router.push('/erp/treasury/checks')"
      />
    </UPageCard>
    <UiAttachmentManager
      v-if="check"
      entity-type="check"
      :entity-id="route.params.id as string"
      :readonly="isReadOnly"
      :allow-upload="!isReadOnly"
    />
  </UPage>
</template>
