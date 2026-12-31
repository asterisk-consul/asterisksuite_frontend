<script setup lang="ts">
import { useCashBoxes } from '~/modulos/erp/cash-boxes/composables/useCashBoxes'
import { useBankAccounts } from '~/modulos/erp/bank-accounts/composables/useBankAccounts'
import { useAccountsStore } from '~/modulos/contabilidad/store/accounts.store'
import { usePayments } from '~/modulos/erp/payments/composables/usePayments'
import { useCurrencies } from '~/modulos/erp/currencies/composables/useCurrencies'
import { useExchangeRate } from '~/modulos/erp/currencies/composables/useExchangeRate'
import { useBusinessPartiesService } from '~/modulos/logistica/master-data/bussiness-parties/bussines-parties.service'
import DataPicker from '~/components/ui/DataPicker.vue'
import type { PendingDocument, AvailableCheck } from '~/modulos/erp/payments/service/payments.service'
import type { CheckFormData } from '~/modulos/erp/checks/components/CheckForm.vue'
import CheckForm from '~/modulos/erp/checks/components/CheckForm.vue'
import CheckModal from '~/modulos/erp/checks/components/CheckModal.vue'
import PendingDocumentsList from '~/modulos/erp/payments/components/PendingDocumentsList.vue'
import CreditorTreasuryFlow from '~/modulos/erp/creditors/components/CreditorTreasuryFlow.vue'
import CreateInvoiceModal from '~/modulos/erp/payments/components/CreateInvoiceModal.vue'
import CreateValeModal from '~/modulos/erp/hr/components/CreateValeModal.vue'
import { useFiscalService } from '~/modulos/erp/fiscal/service/fiscal.service'
import { useCreditCardsService } from '~/modulos/erp/credit-cards/credit-cards.service'
import { useRoles } from '~/modulos/access-control/composables/useRoles'
import { useBankConcepts } from '~/modulos/erp/bank-concepts/composable/useBankConcepts'
import { useCompanyRole } from '~/composables/useCompanyRole'
import type { WithholdingProposal, PaymentWithholdingPayload } from '~/modulos/erp/fiscal/types/fiscal.types'
import { useBankAccountsService } from '~/modulos/erp/bank-accounts/service/bank-accounts.service'
import { useAuthStore } from '~/modulos/auth/auth.store'
import { usePlatformModulesStore } from '~/modulos/platform-modules/platform-modules.store'
import { useIntercompanyTreasuryService, type IntercompanyFundOption } from '~/modulos/erp/treasury/intercompany-treasury.service'
import AdvanceAvailabilityNotice from './AdvanceAvailabilityNotice.vue'

export interface PaymentFormData {
  type: 'PAYMENT' | 'COLLECTION' | 'EXPENSE'
  payment_mode: 'NORMAL' | 'ADVANCE'
  date: string
  payment_method: string
  tenders?: Array<{
    method: 'CASH' | 'BANK_TRANSFER' | 'CHECK'
    amount: number
    cash_box_id?: string
    bank_account_id?: string
    cash_box_company_id?: string
    cash_box_external_id?: string
    bank_account_company_id?: string
    bank_account_external_id?: string
  }>
  amount: number
  withholding_remittance_id?: string
  currency_code: string
  exchange_rate?: number | null
  rate_type?: string
  converted_amount?: number | null
  description: string
  reference: string
  party_id: string
  party?: { id: string; name: string } | null
  party_type?: string
  bank_account_id: string
  cash_box_id: string
  bank_account_company_id?: string
  bank_account_external_id?: string
  cash_box_company_id?: string
  cash_box_external_id?: string
  account_id: string
  credit_card_id: string
  installments_total?: number
  card_authorization?: string
  expected_clearing_date?: string
  check_ids: string[]
  checks?: Array<{ check_id: string; amount_applied: number }>
  documents?: Array<{
    document_id: string
    amount_applied: number
    document?: any
  }>
  obligations?: Array<{
    obligation_id: string
    amount_applied: number
    obligation?: any
  }>
  withholdings?: PaymentWithholdingPayload[]
  bank_account?: any
  cash_box?: any
  account?: any
  payment_allocations?: any[]
  linked_checks?: any[]
  bank_charges?: Array<{
    bank_concept_id: string
    nature: 'DEBIT' | 'CREDIT'
    base_amount: number
    percentage?: number
    tax_amount?: number
    total_amount: number
    reference?: string
    retention?: any
  }>
}

const props = defineProps<{
  modelValue?: PaymentFormData
  allowCreditorCreation?: boolean
  creditorLoanPayment?: { purpose: string; loan?: { name?: string } }
  saveDraft?: (data: PaymentFormData) => Promise<boolean>
  pendingSalesDocuments?: PendingDocument[]
  pendingPurchaseDocuments?: PendingDocument[]
  availableOwnChecks?: AvailableCheck[]
  availableCustomerChecks?: AvailableCheck[]
  availableCollectionChecks?: AvailableCheck[]
  availablePaymentChecks?: AvailableCheck[]
  initialWithholdings?: WithholdingProposal[]
  loading?: boolean
  readonly?: boolean
  allowFinalizedFinancialEdit?: boolean
  allowFinalizedRateEdit?: boolean
  advanceAvailableBalance?: number
  savingFinancialDetails?: boolean
  localDraftEnabled?: boolean
  submitLabel?: string
  actionBarTarget?: string
  saveOnlyWhenDirty?: boolean
  hasPendingChanges?: boolean
  saveRevision?: number
}>()

const emit = defineEmits<{
  'update:modelValue': [PaymentFormData]
  submit: [PaymentFormData]
  confirm: [PaymentFormData]
  'dirty-change': [string[]]
  'save-finalized-details': [{ rate_only?: boolean; account_id?: string | null; party_id?: string | null; withholdings?: PaymentWithholdingPayload[]; exchange_rate?: number | null; rate_type?: string | null }]
  cancel: []
}>()
const { cashBoxes, loading: cashBoxesLoading, init: initCashBoxes, openSession, getSessions } = useCashBoxes()
const { bankAccounts, selectItems: bankAccountItems, init: initBankAccounts } = useBankAccounts()
const accountsStore = useAccountsStore()
const { createLightCheck, fetchAvailableChecks, fetchPendingSalesDocuments, fetchPendingPurchaseDocuments } = usePayments()
const { init: initCurrencies, codeSelectItems: currencyOptions, baseCurrency } = useCurrencies()
const {
  exchangeRate: resolvedRate,
  isBaseCurrency,
  autoResolve,
  setManualRate,
  convertAmount,
} = useExchangeRate()
const partiesService = useBusinessPartiesService()
const fiscalService = useFiscalService()
const toast = useToast()
const authStore = useAuthStore()
const intercompanyTreasuryService = useIntercompanyTreasuryService()
const cardService = useCreditCardsService()
const { hasPermission, fetchMyPermissionsIfNeeded } = useRoles()
const { isOwnerOrAdmin, isOwner } = useCompanyRole()
const platformModules = usePlatformModulesStore()
const isCreditorLoanMovement = computed(() => ['DISBURSEMENT', 'REPAYMENT'].includes(props.creditorLoanPayment?.purpose ?? ''))
const cardOptions = ref<any[]>([])
const intercompanyFunds = ref<IntercompanyFundOption[]>([])
const checkBankAccountItems = computed(() => [
  ...bankAccountItems.value,
  ...intercompanyFunds.value.filter(fund => fund.fund_type === 'BANK_ACCOUNT').map(fund => ({
    label: `${fund.bank_name || fund.name} - ${fund.name} · ${fund.company_name} (${fund.currency_code})`,
    value: `shared:${fund.company_id}:${fund.fund_id}`,
    companyId: fund.company_id,
    externalId: fund.fund_id,
    bankName: fund.bank_name || fund.name,
    currencyCode: fund.currency_code,
  })),
])
const intercompanyFundsLoading = ref(false)
let intercompanyFundsRequest = 0

// ═══ Retenciones (motor fiscal) ═══
type PaymentWithholdingForm = WithholdingProposal & {
  base_amount_is_auto?: boolean
  calculation_mode?: 'RATE' | 'AMOUNT'
}

const withholdings = ref<PaymentWithholdingForm[]>([])
const withholdingSkipped = ref<{ tax_type: string; reason: string }[]>([])
const retentionLoading = ref(false)

const totalWithheld = computed(() =>
  withholdings.value.reduce((s, w) => s + (Number(w.withheld_amount) || 0), 0)
)
const canEditFinalizedRetentions = computed(() =>
  props.allowFinalizedFinancialEdit && !props.initialWithholdings?.some((item: any) => item.is_locked)
)

const removeWithholding = (index: number) => {
  withholdings.value.splice(index, 1)
}

const recalculateManualWithholding = (withholding: WithholdingProposal) => {
  if (!withholding.is_manual) return

  const base = Number(withholding.base_amount) || 0
  const rate = Number(withholding.rate) || 0
  withholding.withheld_amount = Math.round((base * rate / 100 + Number.EPSILON) * 100) / 100
}

const updateManualWithholdingBase = (withholding: PaymentWithholdingForm) => {
  if (!withholding.is_manual) return
  withholding.base_amount_is_auto = false
  if (withholding.calculation_mode !== 'AMOUNT') recalculateManualWithholding(withholding)
}

const updateManualWithholdingRate = (withholding: PaymentWithholdingForm) => {
  if (!withholding.is_manual) return
  withholding.calculation_mode = 'RATE'
  recalculateManualWithholding(withholding)
}

const updateManualWithholdingAmount = (withholding: PaymentWithholdingForm) => {
  if (withholding.is_manual) withholding.calculation_mode = 'AMOUNT'
}

// ═══ Gastos y descuentos bancarios ═══
interface PaymentBankChargeForm {
  rule_id?: string
  rule_name?: string
  suggested?: boolean
  editable?: boolean
  bank_concept_id: string
  nature: 'DEBIT' | 'CREDIT'
  base_amount: number | null
  percentage: number | null
  tax_amount: number | null
  total_amount: number
  reference?: string
  retention?: {
    jurisdiction?: string
    tax_code?: string
    certificate_number?: string
    period?: string
  }
}

const bankCharges = ref<PaymentBankChargeForm[]>([])
const bankConcepts = useBankConcepts()
const bankConceptsLoadFailed = ref(false)
const bankChargesOpen = ref(false)
const bankChargeSuggestionsLoading = ref(false)
const bankAccountService = useBankAccountsService()

const paymentBankConcepts = computed(() =>
  bankConcepts.activeConcepts.value
    .filter(c => c.available_payments === true)
    .map(c => ({ label: `${c.code} - ${c.name}`, value: c.id }))
)
const checkAccreditationConcepts = computed(() =>
  bankConcepts.activeConcepts.value
    .filter(c => c.nature === 'CREDIT' && c.affects_balance === true)
    .map(c => ({ label: `${c.code} - ${c.name}`, value: c.id }))
)

const reloadBankConcepts = async () => {
  bankConceptsLoadFailed.value = false
  try {
    await bankConcepts.init()
  } catch {
    bankConceptsLoadFailed.value = true
  }
}

const findBankConcept = (id: string) => bankConcepts.activeConcepts.value.find(c => c.id === id)

const computeChargeTotal = (charge: PaymentBankChargeForm) => {
  const concept = findBankConcept(charge.bank_concept_id)
  const base = Number(charge.base_amount ?? 0)
  let tax = charge.tax_amount
  if ((tax == null || tax === 0) && concept?.calculates_iva && base) {
    tax = Number(((base * Number(concept.iva_rate ?? 0)) / 100).toFixed(2))
  }
  charge.tax_amount = tax ?? 0
  charge.total_amount = Number((base + (tax ?? 0)).toFixed(2))
  charge.percentage = charge.percentage ?? (concept?.default_percentage != null ? Number(concept.default_percentage) : null)
  return charge.total_amount
}

const addBankCharge = () => {
  bankCharges.value.push({
    bank_concept_id: '',
    nature: 'DEBIT',
    base_amount: null,
    percentage: null,
    tax_amount: null,
    total_amount: 0
  })
  bankChargesOpen.value = true
}

const removeBankCharge = (index: number) => {
  bankCharges.value.splice(index, 1)
}

const bankChargesTotal = computed(() =>
  bankCharges.value.reduce((sum, c) => {
    const total = Number(c.total_amount ?? 0)
    return sum + (c.nature === 'DEBIT' ? total : -total)
  }, 0)
)

const serializeBankCharges = () => bankCharges.value
  .filter(charge => charge.bank_concept_id)
  .map(charge => ({
    bank_concept_id: charge.bank_concept_id,
    nature: charge.nature,
    base_amount: Number(charge.base_amount ?? 0),
    percentage: charge.percentage ?? undefined,
    tax_amount: charge.tax_amount ?? undefined,
    total_amount: Number(charge.total_amount ?? 0),
    reference: charge.reference,
    retention: charge.retention,
  }))

const loadSuggestedBankCharges = async () => {
  if (form.payment_method !== 'BANK_TRANSFER' || !form.bank_account_id) return
  const amount = Number(totalApplied.value > 0 ? totalApplied.value : form.amount)
  if (amount <= 0) return
  bankChargeSuggestionsLoading.value = true
  try {
    const suggestions = await bankAccountService.getSuggestedCharges(form.bank_account_id, {
      trigger: form.type === 'COLLECTION' ? 'BANK_COLLECTION' : 'BANK_PAYMENT',
      amount,
      date: form.date,
      currency_code: form.currency_code
    })
    const manual = bankCharges.value.filter(charge => !charge.suggested)
    bankCharges.value = [
      ...manual,
      ...suggestions.map(suggestion => ({
        rule_id: suggestion.rule_id,
        rule_name: suggestion.rule_name,
        suggested: true,
        editable: suggestion.editable,
        bank_concept_id: suggestion.bank_concept_id,
        nature: suggestion.nature,
        base_amount: suggestion.base_amount,
        percentage: suggestion.percentage,
        tax_amount: suggestion.tax_amount,
        total_amount: suggestion.total_amount
      }))
    ]
    if (suggestions.length) {
      bankChargesOpen.value = true
      toast.add({ title: `${suggestions.length} cargo(s) bancario(s) sugerido(s)`, description: 'Revisalos antes de confirmar el movimiento.', color: 'info' })
    }
  } catch (e: any) {
    toast.add({ title: 'No se pudieron calcular las comisiones sugeridas', description: e?.data?.message || e?.message, color: 'warning' })
  } finally { bankChargeSuggestionsLoading.value = false }
}

const calculateSuggestedWithholdings = async (baseAmount: number) => {
  if (!form.party_id || baseAmount <= 0) return
  retentionLoading.value = true
  try {
    const preview = await fiscalService.previewWithholdings({
      party_id: form.party_id,
      base_amount: baseAmount,
      date: form.date,
      operation_type: form.type === 'PAYMENT' ? 'PURCHASE' : 'SALE'
    })
    withholdings.value = preview.proposals
    withholdingSkipped.value = preview.skipped
    if (preview.proposals.length > 0) {
      toast.add({
        title: `Se sugirieron ${preview.proposals.length} retención(es) por ${formatCurrency(preview.total_withheld, form.currency_code)}`,
        color: 'info',
        duration: 4000
      })
    }
  } catch (e: any) {
    console.error('Error calculando retenciones:', e)
    toast.add({
      title: 'No se pudieron calcular retenciones',
      description: e?.data?.message ?? 'Verifique la configuración fiscal',
      color: 'warning',
      duration: 4000
    })
  } finally {
    retentionLoading.value = false
  }
}

// Parties for ADVANCE mode selector
const allParties = ref<Array<{
  id: string
  name: string
  business_names?: string | null
  tax_id?: string
  email?: string | null
  type: string
  active?: boolean
  roles?: Array<{ role: string; active: boolean }>
}>>([])
const partySearch = ref('')
const partySearching = ref(false)
const remoteParties = ref<typeof allParties.value>([])
let partySearchTimer: ReturnType<typeof setTimeout> | undefined
let partySearchController: AbortController | undefined
let partySearchRequestId = 0
const cashBoxSearch = ref('')
const bankAccountSearch = ref('')
const payablePartyTypes = new Set(['SUPPLIER', 'SERVICE_PROVIDER', 'UTILITY', 'TAX_AUTHORITY', 'FINANCIAL'])
const partyTypeLabels: Record<string, string> = {
  SUPPLIER: 'Proveedor',
  SERVICE_PROVIDER: 'Prestador de servicios',
  UTILITY: 'Servicio público',
  TAX_AUTHORITY: 'Ente impositivo',
  FINANCIAL: 'Entidad financiera',
  CUSTOMER: 'Cliente'
}

const isCustomerParty = (party: { type: string; roles?: Array<{ role: string; active: boolean }> }) =>
  party.type === 'CUSTOMER' || Boolean(party.roles?.some(role => role.role === 'CUSTOMER' && role.active))

const isPayableParty = (party: { type: string; roles?: Array<{ role: string; active: boolean }> }) =>
  payablePartyTypes.has(party.type) || Boolean(party.roles?.some(role => payablePartyTypes.has(role.role) && role.active))

const formatPartyLabel = (party: { name: string; tax_id?: string; type: string }) => {
  const typeLabel = partyTypeLabels[party.type] ?? party.type
  const taxId = party.tax_id ? ` · ${party.tax_id}` : ''
  return isPayment.value
    ? `${party.name} · ${typeLabel}${taxId}`
    : `${party.name}${party.type === 'EMPLOYEE' ? ' · Empleado · Cliente interno' : ''}${taxId}`
}

const normalizePartySearch = (value: string) =>
  value.toLocaleLowerCase('es-AR').normalize('NFD').replace(/[\u0300-\u036f]/g, '')

const filteredParties = computed(() => {
  const q = normalizePartySearch(partySearch.value.trim())
  // La lista cargada evita perder resultados cuando la búsqueda remota limita
  // o no devuelve una ficha que ya está disponible en el formulario.
  const source = q.length >= 2
    ? [...allParties.value, ...remoteParties.value]
    : allParties.value
  const seen = new Set<string>()
  let filtered = source.filter(p => {
    if (seen.has(p.id)) return false
    seen.add(p.id)
    return isPayment.value ? isPayableParty(p) : isCustomerParty(p)
  })
  if (q) {
    filtered = filtered.filter(p => [p.name, p.business_names, p.tax_id, p.email]
      .some(value => normalizePartySearch(String(value ?? '')).includes(q)))
  }
  return filtered.slice(0, q ? 30 : 100).map(p => ({
    label: formatPartyLabel(p),
    value: p.id
  }))
})

const selectedParty = computed({
  get: () => {
    const party = [...remoteParties.value, ...allParties.value].find(p => p.id === form.party_id)
    if (!party) return undefined
    return {
      label: formatPartyLabel(party),
      value: party.id
    }
  },
  set: (val: any) => {
    form.party_id = val?.value ?? ''
    form.party_type = [...remoteParties.value, ...allParties.value].find(p => p.id === form.party_id)?.type
      ?? (isPayment.value ? 'SUPPLIER' : 'CUSTOMER')
  }
})

watch(partySearch, (value) => {
  const requestId = ++partySearchRequestId
  if (partySearchTimer) clearTimeout(partySearchTimer)
  partySearchController?.abort()
  const query = value.trim()
  if (query.length < 2) {
    remoteParties.value = []
    partySearching.value = false
    return
  }
  partySearching.value = true
  partySearchTimer = setTimeout(async () => {
    const controller = new AbortController()
    partySearchController = controller
    try {
      const results = await partiesService.search(
        query,
        isPayment.value ? [...payablePartyTypes] : ['CUSTOMER'],
        controller.signal
      )
      if (requestId === partySearchRequestId) remoteParties.value = results
    } catch (error: any) {
      if (requestId === partySearchRequestId && error?.name !== 'AbortError') remoteParties.value = []
    } finally {
      if (requestId === partySearchRequestId) partySearching.value = false
    }
  }, 160)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handlePaymentFormShortcut, true)
  if (partySearchTimer) clearTimeout(partySearchTimer)
  partySearchRequestId++
  partySearchController?.abort()
})

const defaultForm: PaymentFormData = {
  type: 'PAYMENT',
  payment_mode: 'NORMAL',
  date: today(),
  payment_method: 'CASH',
  amount: 0,
  currency_code: 'ARS',
  exchange_rate: null,
  rate_type: 'OFFICIAL',
  description: '',
  reference: '',
  party_id: '',
  party_type: undefined,
  bank_account_id: '',
  cash_box_id: '',
  bank_account_company_id: undefined,
  bank_account_external_id: undefined,
  cash_box_company_id: undefined,
  cash_box_external_id: undefined,
  account_id: '',
  credit_card_id: '',
  installments_total: 1,
  card_authorization: '',
  expected_clearing_date: '',
  check_ids: [],
  tenders: [],
}

const form = reactive<PaymentFormData>({ ...defaultForm })

const pendingTabs = [
  { label: 'Documentos', value: 'documents', icon: 'i-lucide-files' },
  { label: 'Acreedores', value: 'creditors', icon: 'i-lucide-landmark' }
]
const pendingTab = ref('documents')
const creditorModule = computed(() => {
  const companyId = authStore.selectedCompany?.id
  if (!companyId || platformModules.loadedCompanyId !== companyId || platformModules.error) return
  return platformModules.modules.find(item => item.code === 'CREDITORS' && item.enabled)
})
const showPendingTabs = computed(() => props.allowCreditorCreation && Boolean(creditorModule.value)
  && (isOwner.value || hasPermission('creditors.read'))
  && !props.readonly && !isCreditorLoanMovement.value && !form.withholding_remittance_id
  && form.payment_mode === 'NORMAL' && (form.type === 'PAYMENT' || form.type === 'COLLECTION'))
const viewingCreditors = computed(() => showPendingTabs.value && pendingTab.value === 'creditors')
type PaymentWizardStep = 'movement' | 'documents' | 'method' | 'review' | 'creditors'
const paymentWizardStep = ref<PaymentWizardStep>('movement')
const paymentWizardSteps = computed(() => {
  const steps: Array<{ key: PaymentWizardStep; label: string }> = [
    { key: 'movement', label: 'Movimiento' }
  ]
  if (viewingCreditors.value) {
    steps.push({ key: 'creditors', label: 'Acreedores' })
    return steps
  }
  if (!form.withholding_remittance_id && form.payment_mode !== 'ADVANCE' && form.type !== 'EXPENSE') {
    steps.push({ key: 'documents', label: 'Documentos' })
  }
  steps.push({ key: 'method', label: isCollection.value ? 'Medio de cobro' : 'Medio de pago' })
  steps.push({ key: 'review', label: 'Revisión' })
  return steps
})
const paymentWizardCurrentIndex = computed(() => Math.max(0, paymentWizardSteps.value.findIndex(step => step.key === paymentWizardStep.value)))
const paymentWizardCurrent = computed(() => paymentWizardSteps.value[paymentWizardCurrentIndex.value] ?? paymentWizardSteps.value[0])
const paymentWizardIsLast = computed(() => paymentWizardCurrent.value?.key === 'review')
const paymentWizardHasNext = computed(() => paymentWizardCurrentIndex.value < paymentWizardSteps.value.length - 1 && paymentWizardStep.value !== 'creditors')
const paymentWizardNextLabel = computed(() => {
  if (paymentWizardIsLast.value) return ''
  const next = paymentWizardSteps.value[paymentWizardCurrentIndex.value + 1]
  if (next?.key === 'documents') return 'Elegir documentos'
  if (next?.key === 'creditors') return 'Ver acreedores'
  if (next?.key === 'method') return isCollection.value ? 'Elegir medio de cobro' : 'Elegir medio de pago'
  return 'Revisar movimiento'
})
const paymentWizardTitle = computed(() => {
  if (paymentWizardStep.value === 'movement') return '¿Qué vas a registrar?'
  if (paymentWizardStep.value === 'documents') return isCollection.value ? '¿Qué vas a cobrar?' : '¿Qué vas a pagar?'
  if (paymentWizardStep.value === 'method') return isCollection.value ? '¿Cómo recibís el dinero?' : '¿Cómo vas a pagar?'
  if (paymentWizardStep.value === 'creditors') return 'Acreedores y préstamos'
  return isCollection.value ? 'Revisá el cobro' : form.type === 'EXPENSE' ? 'Revisá el gasto' : 'Revisá el pago'
})
const paymentWizardSummaryRows = computed(() => {
  const rows: Array<{ label: string; value: string }> = [
    { label: 'Movimiento', value: form.type === 'COLLECTION' ? (form.payment_mode === 'ADVANCE' ? 'Cobro · A cuenta' : 'Cobro · Documentos') : form.type === 'EXPENSE' ? 'Gasto' : (form.payment_mode === 'ADVANCE' ? 'Pago · A cuenta' : 'Pago · Documentos') },
    { label: form.type === 'EXPENSE' ? 'Proveedor o entidad' : isCollection.value ? 'Cliente' : 'Proveedor', value: allParties.value.find(party => party.id === form.party_id)?.name ?? form.party?.name ?? (form.type === 'EXPENSE' ? 'Sin asociar (opcional)' : 'Sin elegir') },
    { label: 'Documentos', value: selectedDocs.value.size ? `${selectedDocs.value.size} seleccionado${selectedDocs.value.size === 1 ? '' : 's'}` : form.payment_mode === 'ADVANCE' ? 'A cuenta' : form.type === 'EXPENSE' ? 'Gasto' : 'Por seleccionar' },
    { label: isCollection.value ? 'Medio de cobro' : 'Medio de pago', value: isMixedPayment.value ? 'Medios combinados' : paymentMethods.value.find(method => method.value === form.payment_method)?.label ?? 'Por elegir' }
  ]
  return rows
})
const paymentWizardInstrumentDetail = computed(() => {
  if (isMixedPayment.value) return (form.tenders ?? []).map(tender => {
    const name = tender.method === 'CASH'
      ? cashBoxes.value.find(box => box.id === tender.cash_box_id)?.name
      : tender.method === 'BANK_TRANSFER'
        ? bankAccounts.value.find(account => account.id === tender.bank_account_id)?.name
        : `${selectedChecks.value.size} cheque${selectedChecks.value.size === 1 ? '' : 's'}`
    return `${tender.method === 'CASH' ? 'Efectivo' : tender.method === 'BANK_TRANSFER' ? 'Transferencia' : 'Cheques'}${name ? ` · ${name}` : ''}${tender.method === 'CHECK' ? '' : ` · ${formatCurrency(tender.amount, form.currency_code)}`}`
  }).join(' · ')
  if (form.payment_method === 'CHECK') return [...selectedChecks.value.values()].map(check => `Cheque ${check.check_number} · ${check.bank_name}`).join(' · ') || 'Sin cheque seleccionado'
  if (form.payment_method === 'BANK_TRANSFER') return bankAccounts.value.find(account => account.id === form.bank_account_id)?.name ?? 'Cuenta bancaria sin elegir'
  if (form.payment_method === 'CASH') return cashBoxes.value.find(box => box.id === form.cash_box_id)?.name ?? 'Caja sin elegir'
  if (form.payment_method === 'CREDIT_CARD') return availableCardOptions.value.find(card => card.value === form.credit_card_id)?.label ?? 'Tarjeta o canal sin elegir'
  return paymentMethods.value.find(method => method.value === form.payment_method)?.label ?? 'Medio sin elegir'
})
const paymentWizardAmount = computed(() => formatCurrency(displayedPaymentAmount.value, form.currency_code))
const goToPaymentWizardStep = (step: PaymentWizardStep) => {
  const index = paymentWizardSteps.value.findIndex(item => item.key === step)
  if (index < 0 || index > paymentWizardCurrentIndex.value) return
  paymentWizardStep.value = step
}
const continuePaymentWizard = () => {
  if (paymentWizardStep.value === 'movement') {
    if (form.payment_mode === 'ADVANCE' && (!form.party_id || Number(form.amount) <= 0)) {
      toast.add({ title: 'Completá el tercero y el importe', description: 'Necesitamos esos datos para continuar con el movimiento a cuenta.', color: 'warning' })
      return
    }
    if (form.type === 'EXPENSE' && Number(form.amount) <= 0) {
      toast.add({ title: 'Ingresá el importe del gasto', description: 'Necesitamos un importe mayor a cero para continuar.', color: 'warning' })
      return
    }
    if (form.type === 'EXPENSE' && !form.description.trim()) {
      toast.add({ title: 'Agregá una descripción', description: 'La descripción del gasto es obligatoria.', color: 'warning' })
      return
    }
  }
  if (paymentWizardStep.value === 'documents' && selectedDocs.value.size > 0 && totalApplied.value <= 0) {
    toast.add({ title: 'Revisá los importes aplicados', description: 'Cada documento seleccionado debe tener un importe mayor a cero.', color: 'warning' })
    return
  }
  if (paymentWizardStep.value === 'method') {
    if (invalidDraftExchangeRate.value) {
      void focusExchangeRateField()
      toast.add({ title: 'Falta ingresar la cotización', description: 'Revisá la cotización antes de continuar.', color: 'warning' })
      return
    }
    if (Number(displayedPaymentAmount.value) <= 0 || !hasInstrumentSelection.value) {
      toast.add({ title: 'Completá el medio y el importe', description: instrumentValidationMessage.value || 'Ingresá un importe mayor a cero para continuar.', color: 'warning' })
      return
    }
  }
  const next = paymentWizardSteps.value[paymentWizardCurrentIndex.value + 1]
  if (next) paymentWizardStep.value = next.key
}
const goBackPaymentWizard = () => {
  const previous = paymentWizardSteps.value[paymentWizardCurrentIndex.value - 1]
  if (previous) paymentWizardStep.value = previous.key
}
const handlePaymentWizardSubmit = () => {
  if (paymentWizardIsLast.value) void handleSubmit()
  else continuePaymentWizard()
}
watch([() => form.payment_mode, () => form.type, viewingCreditors], () => {
  if (viewingCreditors.value) paymentWizardStep.value = 'creditors'
  else if (paymentWizardStep.value === 'creditors' || !paymentWizardSteps.value.some(step => step.key === paymentWizardStep.value)) {
    paymentWizardStep.value = paymentWizardSteps.value.find(step => step.key === 'documents')?.key ?? 'method'
  }
})
watch(() => props.modelValue, (value, previousValue) => {
  if (!value || previousValue) return
  // Wait for the model hydration watcher to populate document and check
  // selections before choosing the most useful first step.
  void nextTick(() => {
    if (props.saveOnlyWhenDirty) {
      if ((form.type !== 'EXPENSE' && !form.party_id) || (form.type === 'EXPENSE' && !form.description.trim())) {
        paymentWizardStep.value = 'movement'
      } else if (Number(displayedPaymentAmount.value) > 0 && hasInstrumentSelection.value) {
        paymentWizardStep.value = 'review'
      } else {
        paymentWizardStep.value = 'method'
      }
      return
    }

    if (value.withholding_remittance_id || value.check_ids?.length || value.documents?.some(document => document.document_id) || value.obligations?.some(obligation => obligation.obligation_id)) {
      paymentWizardStep.value = 'method'
    } else if (form.party_id && form.payment_mode === 'NORMAL' && form.type !== 'EXPENSE') {
      paymentWizardStep.value = 'documents'
    } else if (form.party_id) {
      paymentWizardStep.value = 'method'
    } else {
      paymentWizardStep.value = 'movement'
    }
  })
}, { immediate: true })
const canCreateLoanMovement = computed(() => creditorModule.value?.state === 'ENABLED'
  && platformModules.moduleState('TREASURY') === 'ENABLED'
  && (isOwner.value || (hasPermission('creditors.pay') && hasPermission('payments.create'))))
watch([showPendingTabs, () => authStore.selectedCompany?.id], () => {
  pendingTab.value = 'documents'
})

async function loadIntercompanyFunds() {
  const request = ++intercompanyFundsRequest
  const use = form.type === 'COLLECTION' ? 'COLLECTION' : 'PAYMENT'
  intercompanyFundsLoading.value = true
  try {
    const funds = await intercompanyTreasuryService.findAvailable(use, form.currency_code)
    if (request === intercompanyFundsRequest) intercompanyFunds.value = funds
  } catch {
    if (request === intercompanyFundsRequest) intercompanyFunds.value = []
  } finally {
    if (request === intercompanyFundsRequest) intercompanyFundsLoading.value = false
  }
}

const selectedDocs = ref<Map<string, { doc: PendingDocument; amount: number }>>(new Map())
const focusMissingUsdRateAfterSelection = ref(false)
const selectedChecks = ref<Map<string, AvailableCheck>>(new Map())
const checkSearch = ref('')
const checkStatusTab = ref<'UNACCREDITED' | 'ACCREDITED'>('UNACCREDITED')
const setCheckStatusTab = (value: 'UNACCREDITED' | 'ACCREDITED') => {
  checkStatusTab.value = value
}

type PaymentDraftSnapshot = {
  details: string
  documents: string
  method: string
  withholdings: string
  bankCharges: string
}

const buildPaymentDraftSnapshot = (): PaymentDraftSnapshot => ({
  details: JSON.stringify({
    type: form.type,
    payment_mode: form.payment_mode,
    date: form.date,
    amount: selectedDocs.value.size > 0 ? null : Number(form.amount || 0),
    currency_code: form.currency_code,
    exchange_rate: form.exchange_rate == null ? null : Number(form.exchange_rate),
    rate_type: form.rate_type,
    description: form.description,
    reference: form.reference,
    party_id: form.party_id,
    account_id: form.account_id,
    withholding_remittance_id: form.withholding_remittance_id,
  }),
  documents: JSON.stringify(Array.from(selectedDocs.value.entries())
    .map(([id, entry]) => ({ id, amount: Number(entry.amount || 0) }))
    .sort((left, right) => left.id.localeCompare(right.id))),
  method: JSON.stringify({
    payment_method: form.payment_method,
    cash_box_id: form.cash_box_id,
    bank_account_id: form.bank_account_id,
    cash_box_company_id: form.cash_box_company_id,
    cash_box_external_id: form.cash_box_external_id,
    bank_account_company_id: form.bank_account_company_id,
    bank_account_external_id: form.bank_account_external_id,
    credit_card_id: form.credit_card_id,
    installments_total: form.installments_total,
    card_authorization: form.card_authorization,
    expected_clearing_date: form.expected_clearing_date,
    tenders: form.tenders ?? [],
    check_ids: Array.from(selectedChecks.value.keys()).sort(),
    form_check_ids: [...(form.check_ids ?? [])].sort(),
    checks: form.checks ?? [],
  }),
  withholdings: JSON.stringify(withholdings.value.map((item) => ({
    is_manual: item.is_manual,
    tax_type: item.tax_type,
    jurisdiction_id: item.jurisdiction_id,
    withholding_concept_id: item.withholding_concept_id,
    tax_rule_id: item.tax_rule_id,
    base_amount: Number(item.base_amount || 0),
    prorrate_percentage: item.prorrate_percentage == null ? null : Number(item.prorrate_percentage),
    rate: item.rate == null ? null : Number(item.rate),
    withheld_amount: Number(item.withheld_amount || 0),
    automatic_amount: item.automatic_amount == null ? null : Number(item.automatic_amount),
    reason: item.reason,
    certificate_number: (item as any).certificate_number,
    certificate_date: (item as any).certificate_date,
  }))),
  bankCharges: JSON.stringify(bankCharges.value.map((charge) => ({
    rule_id: charge.rule_id,
    bank_concept_id: charge.bank_concept_id,
    nature: charge.nature,
    base_amount: charge.base_amount == null ? null : Number(charge.base_amount),
    percentage: charge.percentage == null ? null : Number(charge.percentage),
    tax_amount: charge.tax_amount == null ? null : Number(charge.tax_amount),
    total_amount: Number(charge.total_amount || 0),
    reference: charge.reference,
    retention: charge.retention,
  }))),
})

const savedPaymentDraftSnapshot = ref<PaymentDraftSnapshot | null>(null)
const dirtySectionLabels: Array<[keyof PaymentDraftSnapshot, string]> = [
  ['details', 'Datos del pago/cobro'],
  ['documents', 'Comprobantes aplicados'],
  ['method', 'Medio de pago'],
  ['withholdings', 'Retenciones'],
  ['bankCharges', 'Gastos bancarios'],
]
const dirtySections = computed(() => {
  if (!savedPaymentDraftSnapshot.value) return []
  const current = buildPaymentDraftSnapshot()
  return dirtySectionLabels
    .filter(([key]) => current[key] !== savedPaymentDraftSnapshot.value?.[key])
    .map(([, label]) => label)
})
const hasDraftChanges = computed(() => props.hasPendingChanges ?? dirtySections.value.length > 0)

const resetPaymentDraftSnapshot = () => {
  savedPaymentDraftSnapshot.value = buildPaymentDraftSnapshot()
  emit('dirty-change', [])
}

watch(dirtySections, (sections) => emit('dirty-change', sections), { immediate: true })

watch(() => props.saveRevision, (revision, previousRevision) => {
  if (revision !== previousRevision) void nextTick(resetPaymentDraftSnapshot)
})

type PaymentDraft = {
  form: PaymentFormData
  selectedDocs: Array<[string, { doc: PendingDocument; amount: number }]>
  selectedChecks: Array<[string, AvailableCheck]>
  withholdings: PaymentWithholdingForm[]
  bankCharges: PaymentBankChargeForm[]
}

const paymentDraftKey = computed(() => {
  const companyId = authStore.selectedCompany?.id || 'company'
  const userId = authStore.user?.id || 'user'
  return `asterisk:payment-draft:${companyId}:${userId}:new`
})

const {
  availableDraft: paymentDraft,
  status: paymentDraftStatus,
  lastSavedAt: paymentDraftSavedAt,
  restoreDraft: restorePaymentDraft,
  discardDraft: discardPaymentDraft,
  completeDraft: completePaymentDraft
} = useLocalFormDraft<PaymentDraft>({
  key: paymentDraftKey,
  enabled: computed(() => props.localDraftEnabled !== false && !props.readonly),
  source: () => ({
    form: { ...form },
    selectedDocs: Array.from(selectedDocs.value.entries()),
    selectedChecks: Array.from(selectedChecks.value.entries()),
    withholdings: withholdings.value,
    bankCharges: bankCharges.value
  }),
  restore: (draft) => {
    Object.assign(form, draft.form)
    selectedDocs.value = new Map(draft.selectedDocs)
    selectedChecks.value = new Map(draft.selectedChecks)
    withholdings.value = draft.withholdings.map(item => ({ ...item }))
    bankCharges.value = draft.bankCharges.map(item => ({ ...item }))
    toast.add({ title: 'Borrador recuperado', description: 'Se restauraron también los documentos, cheques y retenciones.', color: 'success' })
  },
  isMeaningful: draft => Boolean(
    draft.form.party_id
    || draft.form.description
    || draft.form.reference
    || Number(draft.form.amount) > 0
    || draft.selectedDocs.length
    || draft.selectedChecks.length
    || draft.withholdings.length
    || draft.bankCharges.length
  )
})

const paymentDraftSavedLabel = computed(() => paymentDraftSavedAt.value
  ? new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' }).format(paymentDraftSavedAt.value)
  : '')

const sameStringArray = (left: string[] = [], right: string[] = []) =>
  left.length === right.length && left.every((value, index) => value === right[index])
const docSearch = ref('')
const checkModalOpen = ref(false)
const checkSaving = ref(false)

// Session open modal
const openSessionModalOpen = ref(false)
const openingBox = ref<any>(null)
const openingBalance = ref(0)
const openingSaving = ref(false)

// Create invoice modal
const invoiceModalOpen = ref(false)
const invoiceModuleCode = ref<'SALES' | 'PURCHASES'>('SALES')

const openInvoiceModal = (moduleCode: 'SALES' | 'PURCHASES') => {
  invoiceModuleCode.value = moduleCode
  invoiceModalOpen.value = true
}

const handleInvoiceCreated = async () => {
  await Promise.all([
    fetchPendingSalesDocuments(),
    fetchPendingPurchaseDocuments()
  ])
}

// Create vale modal
const valeModalOpen = ref(false)
const finalizedFinancialModalOpen = ref(false)

const openValeModal = () => {
  valeModalOpen.value = true
}

const handleValeCreated = async () => {
  await Promise.all([
    fetchPendingSalesDocuments(),
    fetchPendingPurchaseDocuments()
  ])
}

onMounted(async () => {
  // Capture the shortcut so controls that stop keydown propagation cannot swallow Escape.
  window.addEventListener('keydown', handlePaymentFormShortcut, true)
  initCurrencies()
  accountsStore.fetchAll()
  void reloadBankConcepts()
  // Efectivo es el medio inicial en pagos nuevos. Cargar las cajas al montar
  // evita depender de que el usuario cambie de medio y vuelva a seleccionarlo.
  void initCashBoxes().catch((error) => {
    console.error('Error loading cash boxes:', error)
  })
  void loadIntercompanyFunds()
  await fetchMyPermissionsIfNeeded(authStore.selectedCompany?.id, authStore.user?.id)
  try { cardOptions.value = await cardService.findAll() } catch {}
  try {
    allParties.value = await partiesService.findAll()
    if (form.party_id) {
      form.party_type = allParties.value.find(p => p.id === form.party_id)?.type ?? form.party_type
    }
  } catch (e) {
    console.error('Error loading parties:', e)
  }
})

watch(
  [() => props.modelValue, () => props.pendingPurchaseDocuments, () => props.pendingSalesDocuments, () => props.initialWithholdings],
  ([val], oldValues) => {
    const pendingDocumentsChanged = props.pendingPurchaseDocuments !== oldValues?.[1]
      || props.pendingSalesDocuments !== oldValues?.[2]
    const shouldResetSnapshot = val !== oldValues?.[0] || props.initialWithholdings !== oldValues?.[3]
    const shouldResetAfterDocumentHydration = props.saveOnlyWhenDirty
      && pendingDocumentsChanged
      && dirtySections.value.length === 0
    if (!val) {
      // En alta el modelo puede seguir ausente mientras llegan los catálogos.
      // Reiniciar solo si el padre quitó un modelo anterior, no por esas cargas:
      // de lo contrario se pierde la fecha y el anticipo vuelve a los valores iniciales.
      if (val !== oldValues?.[0]) {
        Object.assign(form, { ...defaultForm })
        selectedDocs.value.clear()
      }
      if (props.saveOnlyWhenDirty && shouldResetSnapshot) void nextTick(resetPaymentDraftSnapshot)
      return
    }

    // Los documentos pendientes llegan después del pago. Al cambiar esas listas,
    // solo hay que rehidratar las asociaciones; volver a copiar el modelo inicial
    // podía pisar cambios hechos por el usuario, incluida la fecha.
    if (val !== oldValues?.[0]) {
      Object.assign(form, val)
      bankCharges.value = (val.bank_charges ?? []).map((charge: any) => ({
        bank_concept_id: charge.bank_concept_id,
        nature: charge.nature ?? 'DEBIT',
        base_amount: charge.base_amount == null ? null : Number(charge.base_amount),
        percentage: charge.percentage == null && charge.percentage_applied == null
          ? null
          : Number(charge.percentage ?? charge.percentage_applied),
        tax_amount: charge.tax_amount == null ? null : Number(charge.tax_amount),
        total_amount: Number(charge.total_amount ?? 0),
        reference: charge.reference ?? undefined,
        retention: charge.retention ?? {
          jurisdiction: charge.jurisdiction ?? undefined,
          tax_code: charge.tax_code ?? undefined,
          certificate_number: charge.certificate_number ?? undefined,
          period: charge.period ?? undefined,
        },
      }))
      if (val.payment_method === 'MIXED' && val.tenders?.length) {
        form.tenders = val.tenders.map((tender: any) => ({
          method: tender.method,
          amount: Number(tender.amount),
          cash_box_id: tender.cash_box_id ?? tender.cash_box?.id ?? undefined,
          bank_account_id: tender.bank_account_id ?? tender.bank_account?.id ?? undefined,
          cash_box_company_id: tender.cash_box_company_id ?? undefined,
          cash_box_external_id: tender.cash_box_external_id ?? undefined,
          bank_account_company_id: tender.bank_account_company_id ?? undefined,
          bank_account_external_id: tender.bank_account_external_id ?? undefined,
        }))
        form.payment_method = form.tenders[0]?.method ?? 'CASH'
        form.cash_box_id = form.tenders.find(tender => tender.method === 'CASH')?.cash_box_id ?? ''
        form.bank_account_id = form.tenders.find(tender => tender.method === 'BANK_TRANSFER')?.bank_account_id ?? ''
        form.cash_box_company_id = form.tenders.find(tender => tender.method === 'CASH')?.cash_box_company_id
        form.cash_box_external_id = form.tenders.find(tender => tender.method === 'CASH')?.cash_box_external_id
        form.bank_account_company_id = form.tenders.find(tender => tender.method === 'BANK_TRANSFER')?.bank_account_company_id
        form.bank_account_external_id = form.tenders.find(tender => tender.method === 'BANK_TRANSFER')?.bank_account_external_id
      } else {
        form.tenders = []
      }
    }

    // Poblar selectedDocs desde comprobantes y obligaciones de Tesorería.
    if ((val.documents?.length || val.obligations?.length)
      && (val !== oldValues?.[0] || pendingDocumentsChanged || !props.saveOnlyWhenDirty)) {
      const allPending = [...(props.pendingPurchaseDocuments ?? []), ...(props.pendingSalesDocuments ?? [])]
      selectedDocs.value.clear()
      for (const docData of val.documents ?? []) {
        const saved = docData.document
        // Una factura guardada puede haber sido saldada por otro pago mientras
        // este movimiento estaba anulado. Conservá el vínculo en el borrador.
        const pendingDoc = allPending.find(d => d.id === docData.document_id) ?? (saved ? {
          id: docData.document_id,
          number: saved.number,
          date: saved.date,
          total: Number(saved.total ?? 0),
          paid_amount: Number(saved.paid_amount ?? 0),
          pending_amount: 0,
          currency_code: saved.currency_code ?? form.currency_code,
          exchange_rate: saved.exchange_rate == null ? null : Number(saved.exchange_rate),
          rate_type: saved.rate_type ?? null,
          party_id: saved.party_id ?? null,
          party_name: saved.business_parties?.name ?? null,
          reference: saved.ref ?? null,
          party_type: null,
          document_type_code: saved.document_types?.code ?? null,
          document_type_description: saved.document_types?.description ?? null,
          document_type_category: saved.document_types?.category ?? null,
          source_type: 'DOCUMENT' as const,
          saved_unavailable: true,
        } satisfies PendingDocument : undefined)
        if (pendingDoc) {
          selectedDocs.value.set(docData.document_id, {
            doc: pendingDoc,
            amount: docData.amount_applied ?? pendingDoc.pending_amount
          })
        }
      }
      for (const obligationData of val.obligations ?? []) {
        const obligation = obligationData.obligation
        const pendingDoc = allPending.find(d => d.id === obligationData.obligation_id) ?? (obligation ? {
          id: obligation.id,
          obligation_id: obligation.id,
          source_type: 'TREASURY_OBLIGATION' as const,
          number: obligation.period_key,
          date: obligation.issue_date ?? obligation.due_date,
          total: Number(obligation.amount ?? obligation.estimated_amount),
          paid_amount: 0,
          pending_amount: Number(obligation.amount ?? obligation.estimated_amount),
          currency_code: obligation.currency_code,
          exchange_rate: obligation.exchange_rate == null ? null : Number(obligation.exchange_rate),
          party_id: obligation.party_id,
          party_name: '-',
          party_type: 'SUPPLIER',
          document_type_code: 'SERVICIO_IMPUESTO',
          document_type_description: obligation.description,
          document_type_category: 'TREASURY_OBLIGATION'
        } : undefined)
        if (pendingDoc) {
          selectedDocs.value.set(obligationData.obligation_id, {
            doc: pendingDoc,
            amount: obligationData.amount_applied ?? pendingDoc.pending_amount
          })
        }
      }
      selectedDocs.value = new Map(selectedDocs.value)
      // En solo lectura los documentos saldados ya no aparecen entre los pendientes.
      // Conservar el monto persistido del pago en lugar de recalcularlo como cero.
      if (!props.readonly && !props.saveOnlyWhenDirty) {
        form.amount = Array.from(selectedDocs.value.values()).reduce((sum, entry) => sum + entry.amount, 0)
      }
    }

    // Precargar retenciones guardadas (modo edición)
    if (shouldResetSnapshot) {
      withholdings.value = [...(props.initialWithholdings ?? [])]
      if (props.saveOnlyWhenDirty) void nextTick(resetPaymentDraftSnapshot)
    } else if (shouldResetAfterDocumentHydration) {
      void nextTick(resetPaymentDraftSnapshot)
    }
  },
  { immediate: true }
)

watch(
  [
    () => props.modelValue?.check_ids,
    () => props.availableOwnChecks,
    () => props.availableCustomerChecks,
    () => props.availableCollectionChecks,
    () => props.availablePaymentChecks
  ],
  ([checkIds]) => {
    const requestedIds = checkIds ?? []
    const currentIds = Array.from(selectedChecks.value.keys())
    // El v-model devuelve al formulario cada cambio local. Si la selección ya
    // coincide, no reconstruir el Map ni reasignar check_ids: eso generaba un
    // ciclo de emisiones y re-renderizados proporcional al tamaño de la cartera.
    if (sameStringArray(requestedIds, currentIds)) return

    if (requestedIds.length === 0) {
      if (selectedChecks.value.size > 0) selectedChecks.value = new Map()
      return
    }

    const savedChecks = [
      ...((props.modelValue?.payment_allocations ?? []).map((allocation: any) => allocation.check).filter(Boolean)),
      ...(props.modelValue?.linked_checks ?? [])
    ]
    const available = [
      ...(props.availableOwnChecks ?? []),
      ...(props.availableCustomerChecks ?? []),
      ...(props.availableCollectionChecks ?? []),
      ...(props.availablePaymentChecks ?? []),
      ...savedChecks
    ]
    const availableById = new Map(available.map(check => [check.id, check]))
    const nextSelection = new Map<string, AvailableCheck>()
    for (const id of requestedIds) {
      const check = availableById.get(id)
      if (check) nextSelection.set(id, check)
    }
    selectedChecks.value = nextSelection

    if (selectedChecks.value.size > 0) {
      const normalizedIds = Array.from(selectedChecks.value.keys())
      if (!sameStringArray(form.check_ids, normalizedIds)) form.check_ids = normalizedIds
      const nextAmount = selectedDocs.value.size > 0
        ? Array.from(selectedDocs.value.values()).reduce((sum, entry) => sum + Number(entry.amount), 0)
        : Array.from(selectedChecks.value.values()).reduce(
            (sum, check) => sum + Number(check.available_amount ?? check.amount),
            0
          )
      if (Number(form.amount) !== nextAmount) form.amount = nextAmount
    }
  },
  { immediate: true }
)

watch(
  [form, bankCharges],
  ([val]) => {
    emit('update:modelValue', {
      ...val,
      bank_charges: !isMixedPayment.value && form.payment_method === 'BANK_TRANSFER' && !form.bank_account_company_id
        ? serializeBankCharges()
        : [],
    })
  },
  { deep: true }
)

const payrollDeductionEligible = computed(() => {
  const party = allParties.value.find(item => item.id === form.party_id)
  return party?.type === 'EMPLOYEE'
    && Boolean(party.roles?.some(role => role.role === 'CUSTOMER' && role.active))
})

const paymentMethods = computed(() => [
  { label: 'Efectivo', value: 'CASH' },
  { label: 'Cheque', value: 'CHECK' },
  { label: 'Transferencia bancaria', value: 'BANK_TRANSFER' },
  ...((isOwnerOrAdmin.value || (isCollection.value ? hasPermission('card_collections.create') : hasPermission('credit_cards.company.use')))
    ? [{ label: isCollection.value ? 'Tarjeta / POS / app' : 'Tarjeta corporativa', value: 'CREDIT_CARD' }]
    : []),
  ...(isCollection.value && (payrollDeductionEligible.value || form.payment_method === 'PAYROLL_DEDUCTION')
    ? [{ label: 'Descuento de haberes', value: 'PAYROLL_DEDUCTION' }]
    : []),
  // { label: 'Tarjeta de débito', value: 'DEBIT_CARD' },
  // { label: 'Billetera virtual', value: 'VIRTUAL_WALLET' },
  // { label: 'Cuenta corriente', value: 'CURRENT_ACCOUNT' }
])

const typeOptions = [
  { label: 'Pago (a proveedor)', value: 'PAYMENT' },
  { label: 'Cobro (de cliente)', value: 'COLLECTION' },
  { label: 'Gasto varios', value: 'EXPENSE' }
]

const paymentModeOptions = [
  { label: 'Normal', value: 'NORMAL' },
  { label: 'A cuenta (anticipo)', value: 'ADVANCE' }
]

const movementChangeOpen = ref(false)
const pendingMovementChange = ref<{ type?: PaymentFormData['type']; mode?: PaymentFormData['payment_mode'] } | null>(null)
const movementChangeHasDetails = () => Boolean(form.party_id || form.reference || form.description || selectedDocs.value.size > 0 || selectedChecks.value.size > 0 || Number(form.amount) > 0 || withholdings.value.length > 0 || bankCharges.value.length > 0)
const applyMovementChange = () => {
  const change = pendingMovementChange.value
  if (!change) return
  selectedDocs.value = new Map()
  selectedChecks.value = new Map()
  form.check_ids = []
  form.checks = []
  form.documents = []
  form.obligations = []
  form.tenders = []
  form.amount = 0
  if (form.payment_method === 'MIXED') form.payment_method = 'CASH'
  withholdings.value = []
  bankCharges.value = []
  if (change.type) {
    form.type = change.type
    form.payment_mode = change.type === 'EXPENSE' ? 'NORMAL' : form.payment_mode
    form.party_id = ''
    form.party_type = undefined
    form.cash_box_id = ''
    form.bank_account_id = ''
    form.credit_card_id = ''
    form.description = ''
    form.reference = ''
    form.payment_method = 'CASH'
    if (change.type !== 'COLLECTION' && form.payment_method === 'PAYROLL_DEDUCTION') form.payment_method = 'CASH'
  } else if (change.mode) {
    form.payment_mode = change.mode
  }
  pendingMovementChange.value = null
  movementChangeOpen.value = false
}
const requestMovementChange = (change: { type?: PaymentFormData['type']; mode?: PaymentFormData['payment_mode'] }) => {
  if ((change.type && change.type === form.type) || (change.mode && change.mode === form.payment_mode)) return
  pendingMovementChange.value = change
  if (movementChangeHasDetails()) movementChangeOpen.value = true
  else applyMovementChange()
}

const selectedType = computed({
  get: () => typeOptions.find(o => o.value === form.type) ?? typeOptions[0],
  set: (val: any) => requestMovementChange({ type: val?.value ?? 'PAYMENT' })
})

const selectedPaymentMode = computed({
  get: () => paymentModeOptions.find(o => o.value === form.payment_mode) ?? paymentModeOptions[0],
  set: (val: any) => requestMovementChange({ mode: val?.value ?? 'NORMAL' })
})

const selectedPaymentMethod = computed({
  get: () => paymentMethods.value.find(o => o.value === form.payment_method) ?? paymentMethods.value[0],
  set: (val: any) => {
    form.payment_method = val?.value ?? 'CASH'
    form.tenders = []
    form.cash_box_id = ''
    form.cash_box_company_id = undefined
    form.cash_box_external_id = undefined
    form.bank_account_id = ''
    form.bank_account_company_id = undefined
    form.bank_account_external_id = undefined
  }
})

type MixedTenderMethod = 'CASH' | 'BANK_TRANSFER' | 'CHECK'
const mixedTenderMethods = computed(() => (form.tenders ?? []).map(tender => tender.method))
const isMixedPayment = computed(() => mixedTenderMethods.value.length > 1)
const hasTenderMethod = (method: string) => isMixedPayment.value
  ? mixedTenderMethods.value.includes(method as MixedTenderMethod)
  : form.payment_method === method
const additionalTenderMethod = ref<MixedTenderMethod | undefined>()
const additionalTenderOptions = computed(() => ([
  { label: 'Efectivo', value: 'CASH' as const },
  { label: 'Transferencia bancaria', value: 'BANK_TRANSFER' as const },
  { label: 'Cheque', value: 'CHECK' as const },
]).filter(option => !mixedTenderMethods.value.includes(option.value)
  && (isMixedPayment.value || option.value !== form.payment_method)))
const selectedAdditionalTender = computed({
  get: () => additionalTenderOptions.value.find(option => option.value === additionalTenderMethod.value),
  set: (option: any) => { additionalTenderMethod.value = option?.value }
})

const addMixedTender = async () => {
  const method = additionalTenderMethod.value
  if (!method || !additionalTenderOptions.value.some(option => option.value === method)) return
  if (bankCharges.value.length) {
    toast.add({ title: 'Quitá primero los gastos bancarios', description: 'Los gastos bancarios detallados todavía no se pueden repartir entre varios medios.', color: 'warning' })
    return
  }
  const currentRows = [...(form.tenders ?? [])]
  if (!currentRows.length) {
    if (!['CASH', 'BANK_TRANSFER', 'CHECK'].includes(form.payment_method)) {
      toast.add({ title: 'Este medio no se puede combinar todavía', description: 'La primera etapa permite combinar efectivo, transferencias y cheques.', color: 'warning' })
      return
    }
    currentRows.push({
      method: form.payment_method as MixedTenderMethod,
      amount: form.payment_method === 'CHECK' ? totalChecksAmount.value : Math.max(0, Number((displayedPaymentAmount.value - totalWithheld.value).toFixed(2))),
      cash_box_id: form.cash_box_id || undefined,
      bank_account_id: form.bank_account_id || undefined,
      cash_box_company_id: form.cash_box_company_id,
      cash_box_external_id: form.cash_box_external_id,
      bank_account_company_id: form.bank_account_company_id,
      bank_account_external_id: form.bank_account_external_id,
    })
  }
  currentRows.push({ method, amount: 0 })
  form.tenders = currentRows
  additionalTenderMethod.value = undefined
  instrumentValidationAttempted.value = false
  if (method === 'CHECK') await fetchAvailableChecks()
  if (method === 'CASH') await initCashBoxes()
  if (method === 'BANK_TRANSFER') await initBankAccounts()
}

const removeMixedTender = (method: MixedTenderMethod) => {
  const remaining = (form.tenders ?? []).filter(tender => tender.method !== method)
  if (method === 'CASH') {
    form.cash_box_id = ''
    form.cash_box_company_id = undefined
    form.cash_box_external_id = undefined
  }
  if (method === 'BANK_TRANSFER') {
    form.bank_account_id = ''
    form.bank_account_company_id = undefined
    form.bank_account_external_id = undefined
    bankCharges.value = []
  }
  if (method === 'CHECK') {
    selectedChecks.value = new Map()
    form.check_ids = []
  }
  if (remaining.length <= 1) {
    const remainingTender = remaining[0]
    preserveInstrumentOnMethodChange.value = true
    form.payment_method = remainingTender?.method ?? 'CASH'
    form.amount = remainingTender?.method === 'CHECK' ? totalChecksAmount.value : Number(remainingTender?.amount ?? form.amount)
    form.cash_box_id = remainingTender?.method === 'CASH' ? remainingTender.cash_box_id ?? '' : ''
    form.bank_account_id = remainingTender?.method === 'BANK_TRANSFER' ? remainingTender.bank_account_id ?? '' : ''
    form.cash_box_company_id = remainingTender?.method === 'CASH' ? remainingTender.cash_box_company_id : undefined
    form.cash_box_external_id = remainingTender?.method === 'CASH' ? remainingTender.cash_box_external_id : undefined
    form.bank_account_company_id = remainingTender?.method === 'BANK_TRANSFER' ? remainingTender.bank_account_company_id : undefined
    form.bank_account_external_id = remainingTender?.method === 'BANK_TRANSFER' ? remainingTender.bank_account_external_id : undefined
    form.tenders = []
    nextTick(() => { preserveInstrumentOnMethodChange.value = false })
  } else {
    form.tenders = remaining
  }
  instrumentValidationAttempted.value = false
}

const mixedTenderAmount = (method: MixedTenderMethod) => method === 'CHECK'
  ? totalChecksAmount.value
  : Number(form.tenders?.find(tender => tender.method === method)?.amount ?? 0)
const mixedTenderTotal = computed(() => mixedTenderMethods.value.reduce(
  (sum, method) => sum + mixedTenderAmount(method),
  0,
))
const mixedTenderTarget = computed(() => Math.max(0,
  Number(((totalApplied.value > 0 ? totalApplied.value : Number(form.amount || 0)) - totalWithheld.value).toFixed(2)),
))
const mixedTenderDifference = computed(() => Math.round((mixedTenderTarget.value - mixedTenderTotal.value) * 100) / 100)

const selectedCurrency = computed({
  get: () => currencyOptions.value.find(o => o.value === form.currency_code) ?? currencyOptions.value[0],
  set: (val: any) => { form.currency_code = val?.value ?? 'ARS' }
})

const exchangeRateInput = computed(() => form.exchange_rate ?? undefined)

const accountOptions = computed(() =>
  accountsStore.activeItems.map(a => ({
    label: `${a.code} — ${a.name}`,
    value: a.id
  }))
)
const finalizedPartyOptions = computed(() => allParties.value
  .filter(party => party.active !== false && (
    ['SUPPLIER', 'SERVICE_PROVIDER', 'UTILITY', 'FINANCIAL', 'TAX_AUTHORITY'].includes(party.type)
    || party.roles?.some(role => ['SUPPLIER', 'SERVICE_PROVIDER', 'UTILITY', 'FINANCIAL', 'TAX_AUTHORITY'].includes(role.role))
  ))
  .map(party => ({ label: party.name, value: party.id, description: party.tax_id || party.type }))
)
const finalizedParty = computed({
  get: () => finalizedPartyOptions.value.find(option => option.value === form.party_id) ?? undefined,
  set: (option: any) => { form.party_id = option?.value ?? '' }
})
const currentPaymentAccountLabel = computed(() => {
  if (!form.account_id) return ''
  return accountOptions.value.find(option => option.value === form.account_id)?.label
    ?? (props.modelValue?.account?.id === form.account_id ? `${props.modelValue.account.code} — ${props.modelValue.account.name}` : '')
})
const finalizedGrossApplied = computed(() =>
  (props.modelValue?.documents ?? []).length
    ? (props.modelValue?.documents ?? []).reduce((sum, document) => sum + Number(document.amount_applied || 0), 0)
    : props.modelValue?.type === 'EXPENSE'
      ? Number(props.modelValue.amount || 0) + (props.initialWithholdings ?? []).reduce((sum, item: any) => sum + Number(item.withheld_amount || 0), 0)
      : 0
)

const selectedAccount = computed({
  get: () => accountOptions.value.find(o => o.value === form.account_id) ?? undefined,
  set: (val: any) => { form.account_id = val?.value ?? '' }
})

const suggestedWithheld = (wh: any) => {
  if (wh.rate > 0 && wh.base_amount > 0 && (!wh.withheld_amount || wh.withheld_amount <= 0)) {
    return formatCurrency(wh.base_amount * wh.rate / 100, form.currency_code)
  }
  return null
}

const isCollection = computed(() => form.type === 'COLLECTION')
const isPayment = computed(() => form.type === 'PAYMENT' || form.type === 'EXPENSE')
watch([() => form.type, () => form.currency_code], () => {
  void loadIntercompanyFunds()
})
const isCheck = computed(() => hasTenderMethod('CHECK'))
const isCreditCard = computed(() => form.payment_method === 'CREDIT_CARD')
const availableCardOptions = computed(() => cardOptions.value
  .filter(card => card.active && card.type === (isCollection.value ? 'CUSTOMER' : 'COMPANY') && card.currency_code === form.currency_code)
  .map(card => ({ label: card.type === 'COMPANY'
    ? `${card.name} · ${card.brand} · •••• ${card.last_four}`
    : `${card.name} · ${({ POS: 'POS', APP: 'App', QR: 'QR', PAYMENT_LINK: 'Link de pago', ECOMMERCE: 'E-commerce', OTHER: 'Otro' } as Record<string, string>)[card.channel_type] || 'Canal'} · ${card.bank_name}`,
  value: card.id })))
const isCollectingCheck = computed(() => isCollection.value && isCheck.value)
const isPayingWithCheck = computed(() => isPayment.value && isCheck.value)
const instrumentValidationAttempted = ref(false)
const preserveInstrumentOnMethodChange = ref(false)
const instrumentValidationMessage = computed(() => {
  if (isMixedPayment.value) {
    if (hasTenderMethod('CASH') && !form.cash_box_id && !(form.cash_box_company_id && form.cash_box_external_id)) return 'Seleccioná la caja para el importe en efectivo.'
    if (hasTenderMethod('BANK_TRANSFER') && !form.bank_account_id && !(form.bank_account_company_id && form.bank_account_external_id)) return 'Seleccioná la cuenta para el importe por transferencia.'
    if (hasTenderMethod('CHECK') && selectedChecks.value.size === 0) return 'Seleccioná al menos un cheque.'
    if (mixedTenderMethods.value.some(method => method !== 'CHECK' && mixedTenderAmount(method) <= 0)) {
      return 'Ingresá un importe mayor a cero para cada medio.'
    }
    if (Math.abs(mixedTenderDifference.value) > 0.01) {
      return mixedTenderDifference.value > 0
        ? `Faltan asignar ${formatCurrency(mixedTenderDifference.value, form.currency_code)} entre los medios.`
        : `Los medios superan el importe a pagar por ${formatCurrency(Math.abs(mixedTenderDifference.value), form.currency_code)}.`
    }
    return ''
  }
  if (form.payment_method === 'CASH' && !form.cash_box_id && !(form.cash_box_company_id && form.cash_box_external_id)) return 'Seleccioná una caja para continuar.'
  if (form.payment_method === 'BANK_TRANSFER' && !form.bank_account_id && !(form.bank_account_company_id && form.bank_account_external_id)) return 'Seleccioná una cuenta bancaria para continuar.'
  if (form.payment_method === 'CHECK' && form.check_ids.length === 0) return 'Seleccioná al menos un cheque para continuar.'
  if (form.payment_method === 'CREDIT_CARD' && !form.credit_card_id) return isCollection.value ? 'Seleccioná un canal de cobro para continuar.' : 'Seleccioná una tarjeta corporativa para continuar.'
  return ''
})
const hasInstrumentSelection = computed(() => instrumentValidationMessage.value === '')

// ═══════════════════════════════════════════
// LABELS SOLO LECTURA
// ═══════════════════════════════════════════

const readonlyTypeLabel = computed(() => {
  if (props.creditorLoanPayment?.purpose === 'DISBURSEMENT') return 'Ingreso de préstamo'
  if (props.creditorLoanPayment?.purpose === 'REPAYMENT') return 'Pago de cuota del préstamo'
  if (form.type === 'COLLECTION') return 'Cobro (de cliente)'
  if (form.type === 'EXPENSE') return 'Gasto varios'
  return 'Pago (a proveedor)'
})

const readonlyModeLabel = computed(() =>
  form.payment_mode === 'ADVANCE' ? 'A cuenta (anticipo)' : 'Normal'
)

const readonlyMethodLabel = computed(() => isMixedPayment.value
  ? `Mixto · ${mixedTenderMethods.value.map(method => ({ CASH: 'Efectivo', BANK_TRANSFER: 'Transferencia', CHECK: 'Cheques' }[method])).join(' + ')}`
  : form.payment_method === 'ACCOUNT_CREDIT'
    ? 'Saldo inicial a favor (sin movimiento de caja o banco)'
    : paymentMethods.value.find(m => m.value === form.payment_method)?.label ?? form.payment_method
)
const readonlyTenders = computed(() => props.modelValue?.tenders ?? form.tenders ?? [])
const readonlyTenderFundLabel = (tender: any) => {
  if (tender.method === 'CASH') {
    if (tender.cash_box_company_id && tender.cash_box_external_id) {
      const shared = intercompanyFunds.value.find(item => item.company_id === tender.cash_box_company_id && item.fund_id === tender.cash_box_external_id && item.fund_type === 'CASH_BOX')
      return shared ? `${shared.name} · ${shared.company_name}` : 'Caja compartida'
    }
    return tender.cash_box?.name ?? 'Caja'
  }
  if (tender.method === 'BANK_TRANSFER') {
    if (tender.bank_account_company_id && tender.bank_account_external_id) {
      const shared = intercompanyFunds.value.find(item => item.company_id === tender.bank_account_company_id && item.fund_id === tender.bank_account_external_id && item.fund_type === 'BANK_ACCOUNT')
      return shared ? `${shared.bank_name ?? shared.name} · ${shared.company_name}` : 'Cuenta bancaria compartida'
    }
    return tender.bank_account?.bank_name
      ? `${tender.bank_account.bank_name} · ${tender.bank_account.account_number || tender.bank_account.name || ''}`
      : 'Cuenta bancaria'
  }
  return 'Cartera de cheques'
}

const readonlyCashBoxLabel = computed(() => {
  if (form.cash_box_company_id && form.cash_box_external_id) {
    const shared = intercompanyFunds.value.find(item => item.company_id === form.cash_box_company_id && item.fund_id === form.cash_box_external_id && item.fund_type === 'CASH_BOX')
    return shared ? `${shared.name} · ${shared.company_name}` : 'Caja de otra empresa'
  }
  if (!form.cash_box_id) return null
  const persisted = props.modelValue?.cash_box
  if (persisted?.name) return persisted.name
  const cb = cashBoxes.value.find((c: any) => c.id === form.cash_box_id)
  return cb?.name ?? 'Caja no disponible'
})

const readonlyBankLabel = computed(() => {
  if (form.bank_account_company_id && form.bank_account_external_id) {
    const shared = intercompanyFunds.value.find(item => item.company_id === form.bank_account_company_id && item.fund_id === form.bank_account_external_id && item.fund_type === 'BANK_ACCOUNT')
    return shared ? `${shared.bank_name ?? shared.name} · ${shared.company_name}` : 'Cuenta bancaria de otra empresa'
  }
  if (!form.bank_account_id) return null
  const persisted = props.modelValue?.bank_account
  if (persisted) {
    const account = persisted.account_number || persisted.alias || persisted.name
    return [persisted.bank_name, account].filter(Boolean).join(' — ')
  }
  const ba = bankAccounts.value.find((b: any) => b.id === form.bank_account_id)
  return ba ? `${ba.bank_name} — ${ba.account_number || ba.name}` : 'Cuenta bancaria no disponible'
})

const readonlyChecks = computed(() => {
  const checksById = new Map<string, any>()
  for (const allocation of props.modelValue?.payment_allocations ?? []) {
    const check = allocation.check
    if (!check?.id) continue
    checksById.set(check.id, { ...check, amount_applied: Number(allocation.amount_applied) })
  }
  for (const check of props.modelValue?.linked_checks ?? []) {
    if (!check?.id || checksById.has(check.id)) continue
    checksById.set(check.id, { ...check, amount_applied: Number(check.amount) })
  }
  return [...checksById.values()]
})
const checkTraceabilityMissing = computed(() => props.readonly
  && isCheck.value
  && readonlyChecks.value.length === 0)

const readonlyDocsList = computed(() => {
  if (!props.modelValue?.documents?.length) return []
  return props.modelValue.documents.map(d => {
    const doc = (d as any).document
    const moduleCode = doc?.document_types?.system_modules?.code
    return {
      document_id: d.document_id,
      number: doc?.number ?? d.document_id.slice(0, 8),
      party_name: doc?.business_parties?.name ?? '-',
      type_code: doc?.document_types?.code ?? '-',
      type_description: doc?.document_types?.description ?? '',
      date: doc?.date?.split('T')[0] ?? '-',
      amount_applied: d.amount_applied,
      path: moduleCode === 'SALES'
        ? `/erp/sales/${doc.id}`
        : moduleCode === 'PURCHASES'
          ? `/erp/purchases/purchases-documents/${doc.id}`
          : null,
    }
  })
})

const filteredDocs = computed(() => {
  const pending = isCollection.value
    ? (props.pendingSalesDocuments ?? [])
    : (props.pendingPurchaseDocuments ?? [])
  const pendingIds = new Set(pending.map(doc => doc.id))
  const saved = Array.from(selectedDocs.value.values())
    .map(entry => entry.doc)
    .filter(doc => doc.saved_unavailable && !pendingIds.has(doc.id))
  const docs = [...pending, ...saved]
  const q = docSearch.value.toLowerCase().trim()
  if (!q) return docs
  return docs.filter(
    (d) =>
      d.number?.toString().includes(q) ||
      d.reference?.toLowerCase().includes(q) ||
      d.party_name?.toLowerCase().includes(q) ||
      d.document_type_code?.toLowerCase().includes(q) ||
      d.document_type_description?.toLowerCase().includes(q)
  )
})

// Cheques disponibles para asociar, más los que ya estaban seleccionados en la edición.
// En cobros solo se muestran cheques de terceros.
const checksInCartera = computed(() => {
  const checksById = new Map<string, AvailableCheck>()
  const candidates = isCollection.value
    ? (props.availableCollectionChecks ?? props.availableCustomerChecks ?? [])
    : (props.availablePaymentChecks ?? [
        ...(props.availableOwnChecks ?? []),
        ...(props.availableCustomerChecks ?? [])
      ])
  for (const check of candidates) checksById.set(check.id, check)
  for (const check of selectedChecks.value.values()) {
    if (!checksById.has(check.id)) checksById.set(check.id, check)
  }
  return [...checksById.values()].sort((a, b) => a.due_date.localeCompare(b.due_date))
})

const availableChecks = computed(() => {
  let checks = isCollection.value
    ? checksInCartera.value.filter(c => !c.is_own)
    : checksInCartera.value
  if (!form.currency_code) return checks
  return checks.filter(c => c.currency_code === form.currency_code)
})

const unaccreditedChecks = computed(() => availableChecks.value.filter(check => check.status !== 'CLEARED'))
const accreditedChecks = computed(() => availableChecks.value.filter(check => check.status === 'CLEARED'))
const checksForActiveTab = computed(() => checkStatusTab.value === 'ACCREDITED'
  ? accreditedChecks.value
  : unaccreditedChecks.value)
const selectedChecksInOtherTab = computed(() => Array.from(selectedChecks.value.values()).filter(check =>
  (check.status === 'CLEARED') !== (checkStatusTab.value === 'ACCREDITED')
).length)

const visibleChecks = computed(() => {
  const query = checkSearch.value.trim().toLowerCase()
  const matchesQuery = (check: AvailableCheck) => !query
    || check.check_number?.toLowerCase().includes(query)
    || check.bank_name?.toLowerCase().includes(query)
    || check.issuer_name?.toLowerCase().includes(query)

  // Mantener el orden natural por vencimiento: promover los seleccionados al
  // inicio hacía que cambiaran de lugar y parecía que el clic no funcionaba.
  const matchingChecks = query
    ? checksForActiveTab.value.filter(matchesQuery)
    : checksForActiveTab.value
  const visible = matchingChecks.slice(0, 100)
  const visibleIds = new Set(visible.map(check => check.id))
  // Si se eligió un cheque desde una búsqueda y luego se limpia, mantenerlo
  // accesible sin reordenar las primeras opciones de la cartera.
  const selectedOutsideWindow = Array.from(selectedChecks.value.values())
    .filter(check => (check.status === 'CLEARED') === (checkStatusTab.value === 'ACCREDITED')
      && !visibleIds.has(check.id)
      && matchesQuery(check))
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
  return visible.concat(selectedOutsideWindow)
})

const cashBoxSelectionKey = (box: any) => box.is_intercompany
  ? `shared:${box.company_id}:CASH_BOX:${box.fund_id}`
  : `local:${box.id}`
const bankAccountSelectionKey = (account: any) => account.is_intercompany
  ? `shared:${account.company_id}:BANK_ACCOUNT:${account.fund_id}`
  : `local:${account.id}`
const selectedCashBoxKey = computed(() => form.cash_box_company_id && form.cash_box_external_id
  ? `shared:${form.cash_box_company_id}:CASH_BOX:${form.cash_box_external_id}`
  : form.cash_box_id ? `local:${form.cash_box_id}` : '')
const selectedBankAccountKey = computed(() => form.bank_account_company_id && form.bank_account_external_id
  ? `shared:${form.bank_account_company_id}:BANK_ACCOUNT:${form.bank_account_external_id}`
  : form.bank_account_id ? `local:${form.bank_account_id}` : '')

const filteredCashBoxes = computed(() => {
  const local: any[] = cashBoxes.value
    .filter(cb => cb.active)
    .map(cb => ({ ...cb, is_intercompany: false, selection_key: cashBoxSelectionKey(cb) }))
  const shared: any[] = intercompanyFunds.value
    .filter(fund => fund.fund_type === 'CASH_BOX' && fund.status === 'OPEN' && fund.current_session_id)
    .map(fund => ({ ...fund, is_intercompany: true, selection_key: cashBoxSelectionKey(fund) }))
  let list = [...local, ...shared]
  if (form.currency_code) {
    list = list.filter(cb => cb.currency_code === form.currency_code || cb.balances?.some((b: any) => b.currency_code === form.currency_code))
  }
  if (isPayment.value) {
    list = list.filter(cb => {
      const balance = cb.balances?.find((b: any) => b.currency_code === form.currency_code)
      const available = Number(balance?.balance ?? 0)
      const required = isMixedPayment.value
        ? mixedTenderAmount('CASH')
        : Math.max(0, Number((totalApplied.value || Number(form.amount || 0)) - totalWithheld.value))
      return available > 0 && available >= required
    })
  }
  const q = cashBoxSearch.value.toLowerCase().trim()
  if (q) list = list.filter(cb => `${cb.name} ${cb.company_name ?? ''}`.toLowerCase().includes(q))
  return list
})

const filteredBankAccounts = computed(() => {
  const local: any[] = bankAccounts.value
    .filter(ba => ba.active)
    .map(ba => ({ ...ba, is_intercompany: false, selection_key: bankAccountSelectionKey(ba) }))
  const shared: any[] = intercompanyFunds.value
    .filter(fund => fund.fund_type === 'BANK_ACCOUNT')
    .map(fund => ({ ...fund, is_intercompany: true, selection_key: bankAccountSelectionKey(fund) }))
  let list = [...local, ...shared]
  if (form.currency_code) list = list.filter(ba => ba.currency_code === form.currency_code)
  if (isPayment.value) {
    list = list.filter(ba => {
      const required = isMixedPayment.value
        ? mixedTenderAmount('BANK_TRANSFER')
        : Math.max(0, Number((totalApplied.value || Number(form.amount || 0)) - totalWithheld.value))
      return Number(ba.balance ?? 0) > 0 && Number(ba.balance ?? 0) >= required
    })
  }
  const q = bankAccountSearch.value.toLowerCase().trim()
  if (q) list = list.filter(ba => `${ba.bank_name ?? ''} ${ba.name ?? ''} ${ba.account_number ?? ''} ${ba.company_name ?? ''}`.toLowerCase().includes(q))
  return list
})

const totalApplied = computed(() => {
  let total = 0
  for (const entry of selectedDocs.value.values()) {
    total += entry.amount
  }
  return Math.round(total * 100) / 100
})

const usdDocumentForPayment = computed(() => {
  const selected = Array.from(selectedDocs.value.values()).find(entry => entry.doc.currency_code?.toUpperCase() === 'USD')?.doc
  if (selected) return selected
  const linked = (props.modelValue?.documents ?? []).map((row: any) => row.document).find((document: any) => document?.currency_code?.toUpperCase() === 'USD')
  return linked ?? null
})

const syncDocumentAllocationsToForm = () => {
  const entries = Array.from(selectedDocs.value.values())
  form.documents = entries
    .filter(entry => entry.doc.source_type !== 'TREASURY_OBLIGATION')
    .map(entry => ({ document_id: entry.doc.id, amount_applied: entry.amount }))
  form.obligations = entries
    .filter(entry => entry.doc.source_type === 'TREASURY_OBLIGATION')
    .map(entry => ({ obligation_id: entry.doc.id, amount_applied: entry.amount }))
  form.amount = totalApplied.value
}

watch([() => form.bank_account_id, () => form.type], ([accountId], [previousAccountId]) => {
  if (accountId && accountId !== previousAccountId && form.payment_method === 'BANK_TRANSFER' && !isMixedPayment.value) {
    loadSuggestedBankCharges()
  }
})

const checkAvailableAmount = (check: AvailableCheck) =>
  check.status === 'CLEARED'
    ? Number(check.amount)
    : check.available_amount != null ? Number(check.available_amount) : Number(check.amount)

const totalChecksAmount = computed(() => {
  let total = 0
  for (const check of selectedChecks.value.values()) {
    total += checkAvailableAmount(check)
  }
  return Math.round(total * 100) / 100
})

const displayedPaymentAmount = computed(() => {
  if (totalApplied.value > 0) return totalApplied.value
  if (isMixedPayment.value) return Number(form.amount || 0)
  if (isCheck.value && totalChecksAmount.value > 0) return totalChecksAmount.value
  return Number(form.amount || 0)
})

const netAppliedAmount = computed(() =>
  Math.max(0, Math.round((displayedPaymentAmount.value - totalWithheld.value) * 100) / 100)
)

// El cheque representa el importe neto efectivamente recibido/entregado.
// La retención cubre la diferencia hasta el bruto aplicado al comprobante.
const checkCreditBalance = computed(() => {
  if (!isCheck.value || isMixedPayment.value || selectedDocs.value.size === 0) return 0
  return Math.max(0, Math.round((totalChecksAmount.value - netAppliedAmount.value) * 100) / 100)
})

const checkCoverageGap = computed(() => {
  if (!isCheck.value || isMixedPayment.value || selectedDocs.value.size === 0) return 0
  return Math.max(0, Math.round((netAppliedAmount.value - totalChecksAmount.value) * 100) / 100)
})

const checkCreditPartyLabel = computed(() => isCollection.value ? 'cliente' : 'proveedor')

watch(() => form.payment_method, async (method) => {
  if (props.readonly) return
  instrumentValidationAttempted.value = false
  if (isMixedPayment.value) {
    if (hasTenderMethod('CHECK')) await fetchAvailableChecks()
    if (hasTenderMethod('CASH')) await initCashBoxes()
    if (hasTenderMethod('BANK_TRANSFER')) await initBankAccounts()
    return
  }
  if (method === 'CHECK') {
    await fetchAvailableChecks()
  } else {
    selectedChecks.value.clear()
    form.check_ids = []
  }
  if (method === 'CASH') {
    await initCashBoxes()
  }
  if (method === 'BANK_TRANSFER') {
    await initBankAccounts()
  }
  if (method !== 'CREDIT_CARD') form.credit_card_id = ''
  if (!preserveInstrumentOnMethodChange.value) {
    form.cash_box_id = ''
    form.bank_account_id = ''
    form.cash_box_company_id = undefined
    form.cash_box_external_id = undefined
    form.bank_account_company_id = undefined
    form.bank_account_external_id = undefined
  }
})

watch(() => form.currency_code, () => {
  form.cash_box_id = ''
  form.bank_account_id = ''
  form.cash_box_company_id = undefined
  form.cash_box_external_id = undefined
  form.bank_account_company_id = undefined
  form.bank_account_external_id = undefined
  selectedChecks.value.clear()
  form.check_ids = []
  form.credit_card_id = ''
})

// ═══ Exchange Rate: auto-resolve on currency change ═══
const isForeignCurrency = computed(() => {
  return form.currency_code.toUpperCase() !== (baseCurrency.value?.code ?? 'ARS').toUpperCase()
})
const requiresUsdConversion = computed(() =>
  form.currency_code?.toUpperCase() === 'ARS' && Boolean(usdDocumentForPayment.value)
)
const canQuoteArsAdvance = computed(() =>
  form.payment_mode === 'ADVANCE' && form.currency_code?.toUpperCase() === 'ARS' && !isForeignCurrency.value
)
const hasValidExchangeRate = computed(() => Number.isFinite(Number(form.exchange_rate)) && Number(form.exchange_rate) > 0)
const usdRateIsMissing = computed(() => requiresUsdConversion.value && (!form.exchange_rate || Number(form.exchange_rate) <= 0))
const usdRatePromptDescription = computed(() => usdRateIsMissing.value
  ? 'El comprobante está en USD y el pago en ARS. Ingresá la cotización ARS por USD para completar la conversión.'
  : `Cotización efectiva para ${formatDateLabel(form.date)}: ${formatCurrency(Number(form.exchange_rate), 'ARS')} por USD. Podés corregirla si corresponde.`)
const canEditFinalizedRate = computed(() =>
  props.allowFinalizedRateEdit
  && (form.payment_mode === 'ADVANCE' || Boolean(usdDocumentForPayment.value))
  && ['ARS', 'USD'].includes(form.currency_code?.toUpperCase() ?? '')
)
const requiresExchangeRate = computed(() => isForeignCurrency.value || requiresUsdConversion.value)
const showFinalizedExchangeRate = computed(() =>
  requiresExchangeRate.value || canEditFinalizedRate.value || (canQuoteArsAdvance.value && hasValidExchangeRate.value)
)
const invalidDraftExchangeRate = computed(() =>
  (requiresExchangeRate.value || (canQuoteArsAdvance.value && form.exchange_rate != null)) && !hasValidExchangeRate.value
)
const exchangeRateLabel = computed(() => requiresUsdConversion.value || canQuoteArsAdvance.value ? 'Cotización ARS por USD' : 'Tipo de cambio')
const exchangeRateHint = computed(() => requiresUsdConversion.value
  ? `La conversión usa la cotización del pago del ${formatDateLabel(form.date)}.`
  : canQuoteArsAdvance.value
    ? 'Se usa al aplicar el anticipo a comprobantes en USD.'
    : `Se usa la cotización efectiva de la fecha del movimiento (${formatDateLabel(form.date)}) para expresarlo en moneda base.`)
const conversionPreview = computed(() => {
  if (!hasValidExchangeRate.value || !form.exchange_rate) return null
  if (requiresUsdConversion.value || canQuoteArsAdvance.value) {
    const appliedAmount = (props.readonly ? finalizedGrossApplied.value : totalApplied.value) || Number(form.amount || 0)
    const available = props.readonly && props.advanceAvailableBalance != null
      ? Number((Math.max(0, props.advanceAvailableBalance) / form.exchange_rate).toFixed(2))
      : null
    return { amount: Number((appliedAmount / form.exchange_rate).toFixed(2)), currency: 'USD', available }
  }
  const converted = convertAmount(props.readonly ? Number(form.amount || 0) : Number(form.amount || 0))
  return converted == null ? null : { amount: converted, currency: baseCurrency.value?.code ?? 'ARS', available: null }
})
const manualRateOverride = ref(Boolean(props.saveOnlyWhenDirty && Number(props.modelValue?.exchange_rate) > 0))
const lastDocumentAllocationRate = ref<number | null>(Number(props.modelValue?.exchange_rate) > 0 ? Number(props.modelValue?.exchange_rate) : null)
const exchangeRateSectionRef = ref<HTMLElement | null>(null)
const ratiosWaitingForExchangeRate = new Map<string, number>()

const getPaymentRateForDocument = (document: PendingDocument) => {
  const candidates = manualRateOverride.value || requiresUsdConversion.value
    ? [form.exchange_rate, document.exchange_rate, resolvedRate.value]
    : [document.exchange_rate, form.exchange_rate, resolvedRate.value]
  const rate = candidates.map(Number).find(candidate => Number.isFinite(candidate) && candidate > 0)
  return rate ?? null
}

const getDocumentAmountFactor = (document: PendingDocument, currencyCode: string, rateOverride?: number | null) => {
  const documentCurrency = document.currency_code?.toUpperCase()
  const targetCurrency = currencyCode?.toUpperCase()
  if (!documentCurrency || !targetCurrency) return null
  if (documentCurrency === targetCurrency) return 1

  const rateValue = rateOverride ?? getPaymentRateForDocument(document)
  const rate = Number(rateValue)
  if (!Number.isFinite(rate) || rate <= 0) return null
  if (targetCurrency === 'ARS') return rate
  if (documentCurrency === 'ARS') return 1 / rate
  return null
}

const remainingDocumentAmount = (selection: { doc: PendingDocument; amount: number }) => {
  const factor = getDocumentAmountFactor(selection.doc, form.currency_code)
  if (!factor || factor <= 0) return Number(selection.doc.pending_amount)
  return Math.max(0, Number((Number(selection.doc.pending_amount) - selection.amount / factor).toFixed(2)))
}

const manualWithholdingBase = computed(() => {
  const selectedInvoices = Array.from(selectedDocs.value.values())
    .filter(entry => entry.doc.source_type !== 'TREASURY_OBLIGATION')
  const linkedInvoices = selectedInvoices.length > 0
    ? selectedInvoices.map(entry => entry.doc)
    : (props.modelValue?.documents ?? [])
        .map(row => row.document as PendingDocument | undefined)
        .filter((document): document is PendingDocument => Boolean(document?.total != null))

  if (linkedInvoices.length > 0) {
    let total = 0
    for (const document of linkedInvoices) {
      const factor = getDocumentAmountFactor(document, form.currency_code)
      if (factor == null) return 0
      total += Number(document.total || 0) * factor
    }
    return Math.round((total + Number.EPSILON) * 100) / 100
  }

  // Si no hay facturas asociadas, conservar una base útil para pagos por cheque
  // u obligaciones; en esos casos no existe un total de factura que precargar.
  if (totalApplied.value > 0) return totalApplied.value
  if (totalChecksAmount.value > 0) return totalChecksAmount.value
  return Number(form.amount || 0)
})

watch(manualWithholdingBase, (baseAmount) => {
  for (const withholding of withholdings.value) {
    if (!withholding.is_manual || !withholding.base_amount_is_auto) continue
    withholding.base_amount = baseAmount
    if (withholding.calculation_mode === 'RATE') recalculateManualWithholding(withholding)
  }
})

const addManualWithholding = () => {
  withholdings.value.push({
    is_manual: true,
    tax_type: 'GANANCIAS',
    jurisdiction_id: null,
    jurisdiction_name: null,
    withholding_concept_id: null,
    tax_rule_id: null,
    rule_name: 'Manual',
    base_amount: manualWithholdingBase.value,
    base_amount_is_auto: true,
    prorrate_percentage: null,
    rate: 0,
    withheld_amount: 0,
    automatic_amount: 0,
    reason: 'Carga manual'
  })
}

const repriceSelectedDocumentsForCurrencyChange = (previousCurrency: string, nextCurrency: string, previousRate?: number | null) => {
  const from = previousCurrency.toUpperCase()
  const to = nextCurrency.toUpperCase()
  if (!((from === 'USD' && to === 'ARS') || (from === 'ARS' && to === 'USD'))) return

  for (const [documentId, entry] of selectedDocs.value.entries()) {
    const pending = Number(entry.doc.pending_amount)
    const oldFactor = getDocumentAmountFactor(entry.doc, previousCurrency, previousRate ?? Number(entry.doc.exchange_rate))
    const oldMaximum = oldFactor == null ? null : pending * oldFactor
    const ratio = oldMaximum && oldMaximum > 0
      ? Math.min(1, Math.max(0, entry.amount / oldMaximum))
      : (ratiosWaitingForExchangeRate.get(documentId) ?? 1)
    const nextFactor = getDocumentAmountFactor(entry.doc, nextCurrency)

    if (nextFactor == null) {
      ratiosWaitingForExchangeRate.set(documentId, ratio)
      entry.amount = 0
      continue
    }

    entry.amount = Number((pending * nextFactor * ratio).toFixed(2))
    ratiosWaitingForExchangeRate.delete(documentId)
  }
  selectedDocs.value = new Map(selectedDocs.value)
  syncDocumentAllocationsToForm()
}

const repriceSelectedDocumentsForManualRate = (previousRate?: number | null) => {
  const targetCurrency = form.currency_code?.toUpperCase()
  const rate = Number(form.exchange_rate)
  if (!targetCurrency || !Number.isFinite(rate) || rate <= 0) return

  for (const [documentId, entry] of selectedDocs.value.entries()) {
    const documentCurrency = entry.doc.currency_code?.toUpperCase()
    if (documentCurrency === targetCurrency) continue
    if (documentCurrency !== 'USD' && documentCurrency !== 'ARS' && targetCurrency !== 'ARS') continue
    if (documentCurrency !== 'ARS' && targetCurrency !== 'USD' && targetCurrency !== 'ARS') continue
    const pending = Number(entry.doc.pending_amount)
    const allocationRate = previousRate ?? lastDocumentAllocationRate.value
    const baseRate = Number(allocationRate ?? entry.doc.exchange_rate ?? resolvedRate.value)
    const baseFactor = getDocumentAmountFactor(entry.doc, targetCurrency, baseRate)
    const baseMaximum = baseFactor == null ? null : pending * baseFactor
    const ratio = ratiosWaitingForExchangeRate.get(documentId)
      ?? (baseMaximum && baseMaximum > 0 ? Math.min(1, Math.max(0, entry.amount / baseMaximum)) : 1)
    const nextFactor = getDocumentAmountFactor(entry.doc, targetCurrency, rate)
    if (nextFactor == null) continue
    entry.amount = Number((pending * nextFactor * ratio).toFixed(2))
    ratiosWaitingForExchangeRate.delete(documentId)
  }
  selectedDocs.value = new Map(selectedDocs.value)
  lastDocumentAllocationRate.value = rate
  syncDocumentAllocationsToForm()
}

const focusExchangeRateField = async () => {
  await nextTick()
  const section = exchangeRateSectionRef.value
  if (!section) return
  section.scrollIntoView({ behavior: 'smooth', block: 'center' })
  window.setTimeout(() => section.querySelector<HTMLInputElement>('input[type="number"]')?.focus({ preventScroll: true }), 350)
}

const suggestUsdDocumentRate = async () => {
  if (!requiresUsdConversion.value || manualRateOverride.value) return
  const previousRate = Number(form.exchange_rate) > 0 ? Number(form.exchange_rate) : null
  await resolveCurrentPaymentRate(previousRate)
}

const formatDateLabel = (value?: string | null) => {
  if (!value) return 'la fecha seleccionada'
  const [year, month, day] = value.slice(0, 10).split('-')
  return year && month && day ? `${day}/${month}/${year}` : value
}

let paymentRateRequest = 0
const resolveCurrentPaymentRate = async (previousRate?: number | null, reprice = true) => {
  if ((props.readonly && !props.allowFinalizedRateEdit) || !form.date) return
  const request = ++paymentRateRequest
  // Un anticipo en pesos solo toma una cotización propia si se carga explícitamente.
  if (canQuoteArsAdvance.value && !requiresUsdConversion.value) return
  const usdApplication = requiresUsdConversion.value
  const from = usdApplication ? 'USD' : form.currency_code
  const to = usdApplication ? 'ARS' : (baseCurrency.value?.code ?? 'ARS')
  if (!from || from.toUpperCase() === to.toUpperCase()) {
    form.exchange_rate = null
    form.converted_amount = null
    return
  }

  form.exchange_rate = null
  form.converted_amount = null
  await autoResolve(from, to, form.rate_type, form.date)
  if (request !== paymentRateRequest || manualRateOverride.value || !resolvedRate.value) return
  form.exchange_rate = resolvedRate.value
  if (isForeignCurrency.value && form.amount) form.converted_amount = convertAmount(form.amount)
  if (reprice && selectedDocs.value.size) repriceSelectedDocumentsForManualRate(previousRate)
}

const handleExchangeRateInput = (value: string | number | null | undefined) => {
  const previousRate = Number(form.exchange_rate) > 0 ? Number(form.exchange_rate) : lastDocumentAllocationRate.value
  form.exchange_rate = value == null || value === '' ? null : Number(value)
  manualRateOverride.value = true
  if (form.exchange_rate && Number.isFinite(form.exchange_rate) && form.exchange_rate > 0) setManualRate(form.exchange_rate)
  repriceSelectedDocumentsForManualRate(previousRate)
}

watch(
  () => form.currency_code,
  async (newCode, previousCode) => {
    // Abrir un pago guardado no es un cambio de moneda ni de cotización.
    if (previousCode === undefined && props.saveOnlyWhenDirty) {
      if (Number(form.exchange_rate) > 0) setManualRate(Number(form.exchange_rate))
      return
    }
    const previousRate = Number(form.exchange_rate) > 0 ? Number(form.exchange_rate) : null
    manualRateOverride.value = false
    await nextTick()
    if (!newCode) return
    if (previousCode && previousCode.toUpperCase() !== newCode.toUpperCase() && canQuoteArsAdvance.value) {
      form.exchange_rate = null
    }
    await resolveCurrentPaymentRate(previousRate, false)
    if (previousCode && previousCode.toUpperCase() !== newCode.toUpperCase() && selectedDocs.value.size > 0) {
      repriceSelectedDocumentsForCurrencyChange(previousCode, newCode, previousRate)
    }
    if (!isForeignCurrency.value) form.converted_amount = null
    if (usdRateIsMissing.value) await focusExchangeRateField()
  },
  { immediate: true },
)

watch(usdDocumentForPayment, async () => {
  if (requiresUsdConversion.value) {
    await suggestUsdDocumentRate()
    if (focusMissingUsdRateAfterSelection.value) {
      focusMissingUsdRateAfterSelection.value = false
      if (usdRateIsMissing.value) await focusExchangeRateField()
    }
  } else if (!isForeignCurrency.value && !canQuoteArsAdvance.value) {
    form.exchange_rate = null
    form.converted_amount = null
    manualRateOverride.value = false
  }
})

watch(() => form.date, async (date, previousDate) => {
  if (!date || !previousDate || date === previousDate || props.readonly) return
  const previousRate = Number(form.exchange_rate) > 0 ? Number(form.exchange_rate) : null
  manualRateOverride.value = false
  await resolveCurrentPaymentRate(previousRate)
})

watch(() => form.rate_type, async (rateType, previousRateType) => {
  if (!rateType || !previousRateType || rateType === previousRateType || (props.readonly && !props.allowFinalizedRateEdit)) return
  const previousRate = Number(form.exchange_rate) > 0 ? Number(form.exchange_rate) : null
  manualRateOverride.value = false
  await resolveCurrentPaymentRate(previousRate)
})

watch(resolvedRate, (rate) => {
  if (rate && isForeignCurrency.value && !manualRateOverride.value) {
    form.exchange_rate = rate
    if (form.amount) {
      form.converted_amount = convertAmount(form.amount)
    }
  }
})

watch(() => form.amount, (amount) => {
  if (form.exchange_rate && amount) {
    form.converted_amount = isForeignCurrency.value ? convertAmount(amount) : null
  }
})

watch(selectedType, async (val) => {
  selectedDocs.value.clear()
  docSearch.value = ''
  form.amount = 0
  selectedChecks.value.clear()
  form.check_ids = []
  form.credit_card_id = ''
  form.tenders = []

  if (isCheck.value) {
    await fetchAvailableChecks()
  }
})

const selectCheck = (check: AvailableCheck) => {
  const nextSelection = new Map(selectedChecks.value)
  if (nextSelection.has(check.id)) {
    nextSelection.delete(check.id)
  } else {
    nextSelection.set(check.id, check)
  }
  selectedChecks.value = nextSelection
  const nextIds = Array.from(nextSelection.keys())
  if (!sameStringArray(form.check_ids, nextIds)) form.check_ids = nextIds
  instrumentValidationAttempted.value = false
  form.amount = selectedDocs.value.size > 0 ? totalApplied.value : totalChecksAmount.value
}

const isCheckSelected = (id: string) => selectedChecks.value.has(id)

const syncTenderInstrument = (method: MixedTenderMethod, option: any) => {
  const tender = form.tenders?.find(item => item.method === method)
  if (!tender) return
  if (method === 'CASH') {
    tender.cash_box_id = option.is_intercompany ? undefined : option.id
    tender.cash_box_company_id = option.is_intercompany ? option.company_id : undefined
    tender.cash_box_external_id = option.is_intercompany ? option.fund_id : undefined
  }
  if (method === 'BANK_TRANSFER') {
    tender.bank_account_id = option.is_intercompany ? undefined : option.id
    tender.bank_account_company_id = option.is_intercompany ? option.company_id : undefined
    tender.bank_account_external_id = option.is_intercompany ? option.fund_id : undefined
  }
}

const selectCashBox = (box: any) => {
  if (box.status === 'CLOSED') {
    toast.add({
      title: 'La caja está cerrada',
      description: 'Abrí una sesión de caja antes de seleccionarla para el pago o cobro.',
      color: 'warning',
      icon: 'i-lucide-lock'
    })
    return
  }
  form.cash_box_id = box.is_intercompany ? '' : box.id
  form.cash_box_company_id = box.is_intercompany ? box.company_id : undefined
  form.cash_box_external_id = box.is_intercompany ? box.fund_id : undefined
  syncTenderInstrument('CASH', box)
  instrumentValidationAttempted.value = false
}

const openBoxSession = async (box: any) => {
  openingBox.value = box
  try {
    const sessions = await getSessions(box.id)
    const lastSession = sessions.length > 0 ? sessions[0] : null
    openingBalance.value = lastSession?.closing_balance ?? 0
  } catch {
    openingBalance.value = 0
  }
  openSessionModalOpen.value = true
}

const handleOpenSession = async () => {
  if (openingSaving.value || !openingBox.value) return
  openingSaving.value = true
  try {
    await openSession(openingBox.value.id, { opening_balance: openingBalance.value })
    toast.add({ title: 'Sesión abierta', color: 'success' })
    await initCashBoxes()
    openSessionModalOpen.value = false
    selectCashBox(openingBox.value)
  } catch (e: any) {
    toast.add({
      title: 'Error al abrir sesión',
      description: e?.data?.message || e?.message,
      color: 'error',
      icon: 'i-lucide-alert-circle'
    })
  } finally {
    openingSaving.value = false
  }
}

const getCashBoxBalances = (cb: any): { currency_code: string; balance: number }[] => {
  if (!cb.balances || cb.balances.length === 0) return []
  return cb.balances.map((b: any) => ({
    currency_code: b.currency_code,
    balance: Number(b.balance)
  }))
}

const getCurrencySymbol = (code: string): string => {
  const symbols: Record<string, string> = {
    ARS: '$', USD: 'US$', EUR: '€', BRL: 'R$', CLP: '$', UYU: '$U'
  }
  return symbols[code] ?? code
}

const selectBankAccount = (account: any) => {
  if (account.is_intercompany) {
    bankCharges.value = []
    bankChargesOpen.value = false
  }
  form.bank_account_id = account.is_intercompany ? '' : account.id
  form.bank_account_company_id = account.is_intercompany ? account.company_id : undefined
  form.bank_account_external_id = account.is_intercompany ? account.fund_id : undefined
  syncTenderInstrument('BANK_TRANSFER', account)
  instrumentValidationAttempted.value = false
}

const toggleDoc = (doc: PendingDocument) => {
  const previousUsdDocumentId = usdDocumentForPayment.value?.id ?? null
  if (selectedDocs.value.has(doc.id)) {
    selectedDocs.value.delete(doc.id)
    ratiosWaitingForExchangeRate.delete(doc.id)
  } else {
    // Validar: no mezclar documentos de diferentes partes
    if (selectedDocs.value.size > 0) {
      const firstDoc = selectedDocs.value.values().next().value?.doc
      if (firstDoc?.party_id && doc.party_id && firstDoc.party_id !== doc.party_id) {
        return
      }
    }
    const docCurrency = doc.currency_code?.toUpperCase()
    const payCurrency = form.currency_code?.toUpperCase()
    let amountToApply = doc.pending_amount

    if (docCurrency !== payCurrency) {
      // El importe se expresa en la moneda elegida para el pago. Priorizamos
      // la cotización guardada en el comprobante y usamos la del sistema como respaldo.
      const factor = getDocumentAmountFactor(doc, payCurrency ?? '')
      if (factor != null) amountToApply = Number((doc.pending_amount * factor).toFixed(2))
      else {
        amountToApply = 0
        ratiosWaitingForExchangeRate.set(doc.id, 1)
      }
    }

    selectedDocs.value.set(doc.id, { doc, amount: amountToApply })
  }

  // Map conserva su identidad al usar set/delete. Crear una nueva referencia
  // permite que PendingDocumentsList actualice el checkbox, el borde y el monto.
  selectedDocs.value = new Map(selectedDocs.value)
  const nextUsdDocument = usdDocumentForPayment.value
  if (
    nextUsdDocument
    && nextUsdDocument.id !== previousUsdDocumentId
    && nextUsdDocument.currency_code?.toUpperCase() === 'USD'
    && form.currency_code?.toUpperCase() === 'ARS'
  ) {
    focusMissingUsdRateAfterSelection.value = true
  }

  // Auto-set party_id del primer documento seleccionado
  if (selectedDocs.value.size > 0) {
    const firstDoc = selectedDocs.value.values().next().value?.doc
    if (firstDoc?.party_id) {
      form.party_id = firstDoc.party_id
      form.party_type = firstDoc.party_type
        ?? allParties.value.find(p => p.id === firstDoc.party_id)?.type
        ?? (isPayment.value ? 'SUPPLIER' : 'CUSTOMER')
    }
  } else {
    form.party_id = ''
  }

  syncDocumentAllocationsToForm()
}

const updateDocAmount = (docId: string, amount: number) => {
  const entry = selectedDocs.value.get(docId)
  if (entry) {
    const factor = getDocumentAmountFactor(entry.doc, form.currency_code)
      ?? 0
    const maximum = Number(entry.doc.pending_amount) * Number(factor)
    const normalizedAmount = Math.min(maximum, Math.max(0, Number(amount) || 0))
    selectedDocs.value.set(docId, { ...entry, amount: Math.round(normalizedAmount * 100) / 100 })
    selectedDocs.value = new Map(selectedDocs.value)
    syncDocumentAllocationsToForm()
  }
}

const applyAvailableCheckAmount = () => {
  if (!selectedDocs.value.size || totalChecksAmount.value <= 0 || isMixedPayment.value) return
  let remaining = Math.round((totalChecksAmount.value + totalWithheld.value) * 100) / 100
  const next = new Map<string, { doc: PendingDocument; amount: number }>()
  for (const [docId, entry] of selectedDocs.value) {
    const amount = Math.min(Math.max(0, Number(entry.amount) || 0), remaining)
    if (amount > 0.005) next.set(docId, { ...entry, amount: Math.round(amount * 100) / 100 })
    remaining = Math.max(0, Math.round((remaining - amount) * 100) / 100)
  }
  selectedDocs.value = next
  syncDocumentAllocationsToForm()
  toast.add({ title: 'Importe ajustado al cheque', description: 'La aplicación se limitó al importe disponible y el saldo restante sigue pendiente.', color: 'success' })
}

const handleCheckCreated = async (checkData: CheckFormData) => {
  if (checkSaving.value) return
  checkSaving.value = true
  const isOwn = isPayment.value
  try {
    await createLightCheck({
      check_number: checkData.check_number,
      bank_name: checkData.bank_name,
      bank_branch: checkData.bank_branch || undefined,
      account_number: checkData.account_number || undefined,
      bank_account_id: checkData.bank_account_id || undefined,
      bank_account_company_id: checkData.bank_account_company_id || undefined,
      bank_account_external_id: checkData.bank_account_external_id || undefined,
      bank_concept_id: checkData.bank_account_company_id ? undefined : checkData.bank_concept_id || undefined,
      bank_concept_external_id: checkData.bank_account_company_id ? checkData.bank_concept_id || undefined : undefined,
      issuer_name: checkData.issuer_name,
      issuer_id: checkData.issuer_id || undefined,
      amount: checkData.amount,
      currency_code: checkData.currency_code,
      issue_date: checkData.issue_date,
      due_date: checkData.due_date,
      is_own: isOwn,
      check_format: checkData.check_format,
      notes: checkData.notes || undefined,
    })
    checkModalOpen.value = false
    await fetchAvailableChecks()
    toast.add({ title: 'Cheque creado', color: 'success' })
  } catch (error: any) {
    toast.add({ title: 'No se pudo crear el cheque', description: error?.data?.message || error?.message, color: 'error' })
  } finally {
    checkSaving.value = false
  }
}

function handlePaymentFormShortcut(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.repeat || props.readonly || props.loading) return

  const target = event.target instanceof HTMLElement ? event.target : null
  const activeElement = document.activeElement instanceof HTMLElement ? document.activeElement : null
  if (target?.closest('[role="dialog"], [role="alertdialog"]') || activeElement?.closest('[role="dialog"], [role="alertdialog"]')) return

  const isWizardNavigationShortcut = event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
  if (isWizardNavigationShortcut && event.key === 'ArrowLeft' && paymentWizardCurrentIndex.value > 0) {
    event.preventDefault()
    event.stopPropagation()
    goBackPaymentWizard()
    return
  }
  if (isWizardNavigationShortcut && event.key === 'ArrowRight' && paymentWizardHasNext.value) {
    event.preventDefault()
    event.stopPropagation()
    continuePaymentWizard()
    return
  }

  const isSaveShortcut = (event.ctrlKey || event.metaKey)
    && event.key.toLowerCase() === 's'
    && !event.altKey
    && !event.shiftKey
  if (isSaveShortcut) {
    event.preventDefault()
    event.stopPropagation()
    if (props.saveOnlyWhenDirty && !hasDraftChanges.value) return
    void handleSubmit()
    return
  }

  if (event.key !== 'Escape' || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return

  const openOverlay = document.querySelector(
    '[role="alertdialog"][data-state="open"], [role="alertdialog"][aria-modal="true"], [role="dialog"][data-state="open"], [role="dialog"][aria-modal="true"], [role="menu"][data-state="open"], [role="listbox"][data-state="open"], [role="combobox"][aria-expanded="true"], [aria-haspopup="listbox"][aria-expanded="true"]'
  )
  if (openOverlay) return

  event.preventDefault()
  event.stopPropagation()
  emit('cancel')
}

const handleSubmit = async (intent: 'draft' | 'confirm' = 'draft'): Promise<boolean> => {
  if (viewingCreditors.value) return false
  instrumentValidationAttempted.value = true
  if (invalidDraftExchangeRate.value) {
    await focusExchangeRateField()
    toast.add({
      title: 'Falta ingresar la cotización',
      description: requiresUsdConversion.value
        ? 'El pago en pesos aplicado a un comprobante en USD necesita una cotización ARS por USD.'
        : 'Ingresá un tipo de cambio mayor a cero para convertir el importe.',
      color: 'warning',
      icon: 'i-lucide-circle-alert'
    })
    return false
  }
  if (!hasInstrumentSelection.value) {
    toast.add({
      title: 'Falta seleccionar dónde registrar el movimiento',
      description: instrumentValidationMessage.value,
      color: 'warning',
      icon: 'i-lucide-circle-alert'
    })
    return false
  }

  const grossAppliedAmount = totalApplied.value > 0
    ? totalApplied.value
    : displayedPaymentAmount.value

  // Retenciones: usar las cargadas/confirmadas en el formulario
  const validWithholdings = withholdings.value.filter(w => Number(w.withheld_amount) > 0)
  const totalRetentions = validWithholdings.reduce((s, w) => s + Number(w.withheld_amount), 0)
  // El cheque seleccionado ya representa el neto; no se vuelve a descontar
  // la retención. En caja/banco el movimiento sí es bruto menos retenciones.
  const cashAmount = isMixedPayment.value
    ? mixedTenderTotal.value
    : isCheck.value && totalChecksAmount.value > 0
      ? totalChecksAmount.value
      : Math.max(0, Math.round((grossAppliedAmount - totalRetentions) * 100) / 100)
  const convertedPaymentAmount = isForeignCurrency.value && form.exchange_rate && Number(form.exchange_rate) > 0
    ? convertAmount(cashAmount)
    : null

  const documentsData = Array.from(selectedDocs.value.values())
    .filter(d => d.doc.source_type !== 'TREASURY_OBLIGATION')
    .map(d => ({
    document_id: d.doc.id,
    amount_applied: d.amount
  }))
  const obligationsData = Array.from(selectedDocs.value.values())
    .filter(d => d.doc.source_type === 'TREASURY_OBLIGATION')
    .map(d => ({ obligation_id: d.doc.id, amount_applied: d.amount }))

  // El cheque se registra por su valor completo (neto); documentos y retenciones
  // conservan por separado el bruto aplicado y la parte cubierta por retención.
  const buildCheckAllocations = () => {
    if (!isCheck.value || selectedChecks.value.size === 0) return undefined
    return Array.from(selectedChecks.value.entries()).map(([id, check]) => ({
      check_id: id,
      amount_applied: Math.round(checkAvailableAmount(check) * 100) / 100
    }))
  }

  // Distribuir retenciones proporcionalmente entre documentos aplicados
  const withholdingsPayload: PaymentWithholdingPayload[] = validWithholdings.map(w => {
    let allocations: { document_id: string; allocated_amount: number }[] | undefined
    const documentsGrossTotal = documentsData.reduce((sum, document) => sum + Number(document.amount_applied), 0)
    if (documentsData.length > 0 && documentsGrossTotal > 0) {
      const shares = documentsData.map(d =>
        Math.round(((Number(w.withheld_amount) * d.amount_applied) / documentsGrossTotal) * 100) / 100
      )
      // Ajustar la última para que la suma dé exactamente el importe retenido
      const allocated = shares.slice(0, -1).reduce((s, v) => s + v, 0)
      shares[shares.length - 1] = Math.round((Number(w.withheld_amount) - allocated) * 100) / 100
      allocations = documentsData
        .map((d, i) => ({ document_id: d.document_id, allocated_amount: shares[i] ?? 0 }))
        .filter(a => a.allocated_amount !== 0)
    }
    return {
      tax_type: w.tax_type,
      jurisdiction_id: w.jurisdiction_id ?? undefined,
      withholding_concept_id: w.withholding_concept_id ?? undefined,
      tax_rule_id: w.tax_rule_id ?? undefined,
      base_amount: w.base_amount,
      rate: w.rate ?? undefined,
      withheld_amount: Number(w.withheld_amount),
      observations: w.reason,
      allocations
    }
  })

  const payload = {
    ...form,
    payment_method: isMixedPayment.value ? 'MIXED' : form.payment_method,
    tenders: isMixedPayment.value
      ? form.tenders?.map(tender => ({
          method: tender.method,
          amount: tender.method === 'CHECK' ? totalChecksAmount.value : Number(tender.amount),
          cash_box_id: tender.method === 'CASH' ? form.cash_box_id || undefined : undefined,
          bank_account_id: tender.method === 'BANK_TRANSFER' ? form.bank_account_id || undefined : undefined,
          cash_box_company_id: tender.method === 'CASH' ? form.cash_box_company_id : undefined,
          cash_box_external_id: tender.method === 'CASH' ? form.cash_box_external_id : undefined,
          bank_account_company_id: tender.method === 'BANK_TRANSFER' ? form.bank_account_company_id : undefined,
          bank_account_external_id: tender.method === 'BANK_TRANSFER' ? form.bank_account_external_id : undefined,
        }))
      : [],
    cash_box_id: isMixedPayment.value ? '' : form.cash_box_id,
    bank_account_id: isMixedPayment.value ? '' : form.bank_account_id,
    cash_box_company_id: isMixedPayment.value ? undefined : form.cash_box_company_id,
    cash_box_external_id: isMixedPayment.value ? undefined : form.cash_box_external_id,
    bank_account_company_id: isMixedPayment.value ? undefined : form.bank_account_company_id,
    bank_account_external_id: isMixedPayment.value ? undefined : form.bank_account_external_id,
    amount: cashAmount,
    converted_amount: convertedPaymentAmount,
    account_id: form.account_id || undefined,
    check_ids: undefined,
    checks: buildCheckAllocations(),
    withholdings: withholdingsPayload.length > 0 ? withholdingsPayload : undefined,
    bank_charges: !isMixedPayment.value && form.payment_method === 'BANK_TRANSFER' && !form.bank_account_company_id
      ? serializeBankCharges()
      : undefined,
    documents: documentsData.length > 0 ? documentsData : undefined,
    obligations: obligationsData
  }

  if (props.saveDraft) return await props.saveDraft(payload as unknown as PaymentFormData)
  if (intent === 'confirm') emit('confirm', payload as unknown as PaymentFormData)
  else emit('submit', payload as unknown as PaymentFormData)
  return true
}

const formatCurrency = (amount: number, currency: string | null | undefined = 'ARS') => {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: currency || 'ARS',
    maximumFractionDigits: 2
  }).format(amount)
}

const submitFinalizedDetails = async () => {
  if ((requiresExchangeRate.value || canEditFinalizedRate.value) && !hasValidExchangeRate.value) {
    await focusExchangeRateField()
    toast.add({ title: 'Falta ingresar la cotización', description: 'Ingresá una cotización mayor a cero para la fecha del movimiento.', color: 'warning' })
    return
  }
  if (canEditFinalizedRate.value && !props.allowFinalizedFinancialEdit) {
    emit('save-finalized-details', {
      rate_only: true,
      exchange_rate: Number(form.exchange_rate),
      rate_type: form.rate_type ?? 'OFFICIAL',
    })
    return
  }
  const documents = props.modelValue?.documents ?? []
  const grossApplied = finalizedGrossApplied.value
  const valid = withholdings.value.filter(item => Number(item.withheld_amount) > 0)
  const total = valid.reduce((sum, item) => sum + Number(item.withheld_amount), 0)
  if (total > grossApplied + 0.01) {
    toast.add({ title: 'Retenciones superiores al importe bruto', description: 'Reducí las retenciones para que no superen el importe bruto del pago o gasto.', color: 'warning' })
    return
  }
  const withholdingsPayload: PaymentWithholdingPayload[] = valid.map(item => {
    let allocations: { document_id: string; allocated_amount: number }[] | undefined
    if (documents.length && grossApplied > 0) {
      const shares = documents.map(document => Math.round((Number(item.withheld_amount) * Number(document.amount_applied) / grossApplied + Number.EPSILON) * 100) / 100)
      shares[shares.length - 1] = Math.round((Number(item.withheld_amount) - shares.slice(0, -1).reduce((sum, value) => sum + value, 0) + Number.EPSILON) * 100) / 100
      allocations = documents.map((document, index) => ({ document_id: document.document_id, allocated_amount: shares[index] ?? 0 })).filter(row => row.allocated_amount > 0)
    }
    return {
      tax_type: item.tax_type,
      jurisdiction_id: item.jurisdiction_id ?? undefined,
      withholding_concept_id: item.withholding_concept_id ?? undefined,
      tax_rule_id: item.tax_rule_id ?? undefined,
      base_amount: Number(item.base_amount || 0),
      rate: item.rate == null ? undefined : Number(item.rate),
      withheld_amount: Number(item.withheld_amount),
      observations: item.reason,
      allocations,
    }
  })
  emit('save-finalized-details', {
    account_id: form.account_id || null,
    ...(form.type === 'EXPENSE' ? { party_id: form.party_id || null } : {}),
    withholdings: withholdingsPayload,
    ...(requiresExchangeRate.value ? { exchange_rate: Number(form.exchange_rate), rate_type: form.rate_type ?? 'OFFICIAL' } : {})
  })
}

defineExpose({
  completeDraft: completePaymentDraft,
  saveDraft: () => handleSubmit('draft'),
  confirmDraft: () => handleSubmit('confirm'),
  openFinalizedFinancialEditor: () => { finalizedFinancialModalOpen.value = true }
})
</script>

<template>
  <!-- ═══════════════════════════════════════════════════════ -->
  <!-- MODO SOLO LECTURA (pago confirmado/pagado/anulado)    -->
  <!-- ═══════════════════════════════════════════════════════ -->
  <div v-if="readonly" class="space-y-4">
    <!-- Resumen general -->
    <UCard>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
        <div>
          <p class="text-xs text-muted font-medium uppercase">Tipo</p>
          <p class="font-medium">{{ readonlyTypeLabel }}</p>
        </div>
        <div>
          <p class="text-xs text-muted font-medium uppercase">Modo</p>
          <p class="font-medium">{{ readonlyModeLabel }}</p>
        </div>
        <div>
          <p class="text-xs text-muted font-medium uppercase">Método de pago</p>
          <p class="font-medium">{{ readonlyMethodLabel }}</p>
        </div>
        <div>
          <p class="text-xs text-muted font-medium uppercase">Moneda</p>
          <p class="font-medium">{{ form.currency_code }}</p>
        </div>
        <div>
          <p class="text-xs text-muted font-medium uppercase">Fecha</p>
          <p class="font-medium">{{ form.date }}</p>
        </div>
        <div>
          <p class="text-xs text-muted font-medium uppercase">Monto total</p>
          <p class="text-lg font-bold text-primary">{{ formatCurrency(form.amount, form.currency_code) }}</p>
        </div>
      </div>
    </UCard>

    <!-- Medio de pago utilizado -->
    <UCard v-if="isMixedPayment || readonlyCashBoxLabel || readonlyBankLabel || readonlyChecks.length || isCheck">
      <template #header>
        <p class="text-sm font-medium">Medio de pago utilizado</p>
      </template>
      <div v-if="isMixedPayment" class="flex flex-col gap-2">
        <div v-for="tender in readonlyTenders" :key="tender.method" class="flex items-center justify-between gap-4 rounded-lg border border-default p-3">
          <div class="flex min-w-0 items-center gap-3">
            <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
              <UIcon :name="tender.method === 'CASH' ? 'i-lucide-wallet' : tender.method === 'BANK_TRANSFER' ? 'i-lucide-building-2' : 'i-lucide-receipt-text'" class="size-5 text-primary" />
            </div>
            <div class="min-w-0">
              <p class="font-medium">{{ tender.method === 'CASH' ? 'Efectivo' : tender.method === 'BANK_TRANSFER' ? 'Transferencia' : 'Cheques' }}</p>
              <p class="truncate text-xs text-muted">
                {{ readonlyTenderFundLabel(tender) }}
              </p>
            </div>
          </div>
          <p class="shrink-0 font-semibold">{{ formatCurrency(Number(tender.amount), form.currency_code) }}</p>
        </div>
      </div>
      <div v-else-if="readonlyCashBoxLabel || readonlyBankLabel" class="flex items-center gap-3">
        <div class="size-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
          <UIcon :name="form.payment_method === 'CASH' ? 'i-lucide-wallet' : 'i-lucide-building-2'" class="size-5 text-primary" />
        </div>
        <div>
          <p class="font-medium">{{ readonlyCashBoxLabel || readonlyBankLabel }}</p>
          <p class="text-xs text-muted">
            {{ form.payment_method === 'CASH' ? 'Caja' : 'Cuenta bancaria' }} · {{ form.currency_code }}
          </p>
        </div>
      </div>
      <div v-if="readonlyChecks.length" class="space-y-3">
        <div v-for="check in readonlyChecks" :key="check.id" class="flex items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <div class="size-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <UIcon name="i-lucide-receipt-text" class="size-5 text-primary" />
            </div>
            <div>
              <p class="font-medium">Cheque N.º {{ check.check_number }}</p>
              <p class="text-xs text-muted">
                {{ check.bank_name || (check.is_own ? 'Cheque propio' : 'Cheque de tercero') }}
                <span v-if="check.issuer_name"> · {{ check.issuer_name }}</span>
              </p>
            </div>
          </div>
          <p class="font-semibold">{{ formatCurrency(check.amount_applied, check.currency_code || form.currency_code) }}</p>
        </div>
      </div>
      <UAlert
        v-if="checkTraceabilityMissing"
        color="warning"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="El pago figura con cheque, pero no tiene un cheque asociado"
        description="No se encontró una aplicación de cheque vinculada a este pago. Revisá la trazabilidad antes de asumir qué cheque se utilizó."
      />
    </UCard>

    <!-- Documentos aplicados -->
    <UCard v-if="readonlyDocsList.length > 0">
      <template #header>
        <p class="text-sm font-medium">Documentos aplicados</p>
      </template>
      <div class="border border-default rounded-lg overflow-hidden">
        <table class="w-full text-sm">
          <thead>
            <tr class="bg-muted/30">
              <th class="text-left px-4 py-2 font-medium">Tipo</th>
              <th class="text-left px-4 py-2 font-medium">Documento</th>
              <th class="text-left px-4 py-2 font-medium">Fecha</th>
              <th class="text-left px-4 py-2 font-medium">Tercero</th>
              <th class="text-right px-4 py-2 font-medium">Monto aplicado</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="doc in readonlyDocsList" :key="doc.document_id" class="border-t border-default">
              <td class="px-4 py-2">
                <span class="text-xs font-medium text-muted" :title="doc.type_description">{{ doc.type_description || doc.type_code }}</span>
              </td>
              <td class="px-4 py-2 font-mono text-xs">
                <UButton
                  v-if="doc.path"
                  :to="doc.path"
                  :label="String(doc.number).padStart(8, '0')"
                  color="primary"
                  variant="link"
                  size="xs"
                  class="px-0 font-mono"
                  trailing-icon="i-lucide-arrow-up-right"
                />
                <span v-else>{{ String(doc.number).padStart(8, '0') }}</span>
              </td>
              <td class="px-4 py-2 text-xs">{{ doc.date }}</td>
              <td class="px-4 py-2">{{ doc.party_name }}</td>
              <td class="px-4 py-2 text-right font-medium">{{ formatCurrency(doc.amount_applied, form.currency_code) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </UCard>

    <!-- Descripción / Referencia -->
    <UCard v-if="form.description || form.reference">
      <div class="grid grid-cols-2 gap-4 text-sm">
        <div v-if="form.reference">
          <p class="text-xs text-muted font-medium uppercase">Referencia</p>
          <p class="font-medium">{{ form.reference }}</p>
        </div>
        <div v-if="form.description">
          <p class="text-xs text-muted font-medium uppercase">Descripción</p>
          <p class="font-medium">{{ form.description }}</p>
        </div>
      </div>
    </UCard>

    <UModal v-model:open="finalizedFinancialModalOpen" :title="canEditFinalizedRate && !allowFinalizedFinancialEdit ? 'Editar cotización' : 'Editar datos financieros'" :ui="{ content: 'max-w-3xl' }">
      <template #body>
    <UCard v-if="allowFinalizedFinancialEdit || showFinalizedExchangeRate || withholdings.length || form.account_id || form.type === 'EXPENSE'" class="overflow-hidden rounded-2xl">
      <template #header>
        <div class="flex items-center justify-between gap-3">
          <div>
            <p class="font-medium">{{ canEditFinalizedRate && !allowFinalizedFinancialEdit ? 'Cotización del pago' : 'Datos financieros' }}</p>
            <p class="text-xs text-muted">La cotización actualiza la valuación del movimiento y las aplicaciones entre monedas.</p>
          </div>
          <UBadge v-if="!allowFinalizedFinancialEdit && !canEditFinalizedRate" label="Solo lectura" variant="subtle" />
        </div>
      </template>
      <div class="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12">
        <div v-if="showFinalizedExchangeRate" ref="exchangeRateSectionRef" class="grid items-end gap-3 rounded-xl border border-default bg-elevated/30 p-4 sm:grid-cols-[minmax(0,1fr)_auto] lg:col-span-7">
          <UFormField :label="exchangeRateLabel" name="exchange_rate" :description="exchangeRateHint" :error="usdRateIsMissing ? 'Ingresá una cotización mayor a cero para completar la conversión.' : undefined" required>
            <UInput
              v-if="allowFinalizedFinancialEdit || canEditFinalizedRate"
              :model-value="exchangeRateInput"
              type="number"
              min="0.000001"
              step="0.000001"
              placeholder="Ej.: 1490"
              @update:model-value="handleExchangeRateInput"
            />
            <p v-else class="font-medium">
              {{ form.exchange_rate ? `${formatCurrency(Number(form.exchange_rate), 'ARS')} por USD` : 'Sin cotización' }}
            </p>
          </UFormField>
        </div>
        <div v-if="conversionPreview && (requiresUsdConversion || canQuoteArsAdvance)" class="flex items-center justify-between gap-3 rounded-xl border border-default bg-elevated/30 p-4 lg:col-span-5">
          <div><p class="text-xs font-medium text-muted">Conversión estimada</p><p class="mt-1 text-sm">Según la cotización indicada</p></div>
          <div class="text-right"><p class="text-xs text-muted">{{ conversionPreview.available == null ? 'Equivalente bruto' : 'Disponible' }}</p><p class="text-lg font-semibold tabular-nums">{{ formatCurrency(conversionPreview.available == null ? conversionPreview.amount : conversionPreview.available, 'USD') }}</p></div>
        </div>
        <UFormField v-if="form.type === 'EXPENSE' && !form.party_id && allowFinalizedFinancialEdit" class="rounded-xl border border-default bg-elevated/30 p-4 lg:col-span-6" label="Proveedor o entidad" name="party_id" hint="Necesario para registrar retenciones y reflejarlas en su cuenta corriente.">
          <USelectMenu
            v-model="finalizedParty"
            :items="finalizedPartyOptions"
            placeholder="Seleccioná un proveedor o entidad"
            searchable
            class="w-full"
          />
        </UFormField>
        <UAlert v-else-if="form.type === 'EXPENSE' && !form.party_id && !allowFinalizedFinancialEdit" class="lg:col-span-6" color="info" variant="subtle" title="Gasto sin proveedor o entidad" description="Para registrar retenciones debe asociarse a una parte interesada. La cuenta contable se puede editar con el permiso correspondiente." />
        <UFormField v-else-if="form.type === 'EXPENSE' && form.party_id" class="rounded-xl border border-default bg-elevated/30 p-4 lg:col-span-6" label="Proveedor o entidad">
          <p class="text-sm">{{ allParties.find(party => party.id === form.party_id)?.name ?? props.modelValue?.party?.name ?? 'Tercero asociado' }}</p>
        </UFormField>
        <UFormField class="rounded-xl border border-default bg-elevated/30 p-4 lg:col-span-6" label="Cuenta contable" name="account_id">
          <USelectMenu
            v-if="allowFinalizedFinancialEdit"
            v-model="selectedAccount"
            :items="accountOptions"
            placeholder="Sin asignar"
            searchable
            clearable
            class="w-full"
          />
          <p v-else class="text-sm">{{ currentPaymentAccountLabel || 'Sin asignar' }}</p>
        </UFormField>
        <div v-if="form.party_id" class="space-y-3 rounded-xl border border-default bg-elevated/30 p-4 lg:col-span-12">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p class="text-sm font-medium">Retenciones aplicadas</p>
              <p class="text-xs text-muted">{{ form.type === 'EXPENSE' ? 'Importe bruto del gasto' : 'Importe bruto aplicado' }}: {{ formatCurrency(finalizedGrossApplied, form.currency_code) }}</p>
            </div>
            <div v-if="canEditFinalizedRetentions" class="flex gap-2">
              <UButton label="Calcular sugeridas" size="xs" variant="outline" icon="i-lucide-calculator" :loading="retentionLoading" :disabled="finalizedGrossApplied <= 0" @click="calculateSuggestedWithholdings(finalizedGrossApplied)" />
              <UButton label="Agregar manual" size="xs" variant="ghost" icon="i-lucide-plus" @click="addManualWithholding" />
            </div>
          </div>
          <div v-if="withholdings.length" class="space-y-2">
            <div v-for="(wh, index) in withholdings" :key="index" class="grid grid-cols-1 gap-2 rounded-lg border border-default p-3 sm:grid-cols-12 sm:items-end">
              <UFormField label="Impuesto" class="sm:col-span-3">
                <USelectMenu v-if="canEditFinalizedRetentions" v-model="wh.tax_type" :items="['GANANCIAS', 'IIBB', 'SUSS', 'IVA']" class="w-full" />
                <p v-else class="text-sm">{{ wh.tax_type }}</p>
              </UFormField>
              <UFormField label="Base" class="sm:col-span-2">
                <UInput v-if="canEditFinalizedRetentions" v-model.number="wh.base_amount" type="number" min="0" class="w-full" title="La base inicial toma el total de los comprobantes seleccionados; podés modificarla." @update:model-value="updateManualWithholdingBase(wh)" />
                <p v-else>{{ formatCurrency(Number(wh.base_amount), form.currency_code) }}</p>
              </UFormField>
              <UFormField label="Alícuota %" class="sm:col-span-2">
                <UInput v-if="canEditFinalizedRetentions" v-model.number="wh.rate" type="number" min="0" class="w-full" @update:model-value="updateManualWithholdingRate(wh)" />
                <p v-else>{{ wh.rate ?? '—' }}</p>
              </UFormField>
              <UFormField label="Importe retenido" class="sm:col-span-3">
                <UInput v-if="canEditFinalizedRetentions" v-model.number="wh.withheld_amount" type="number" min="0" step="0.01" class="w-full" @update:model-value="updateManualWithholdingAmount(wh)" />
                <p v-else class="font-medium">{{ formatCurrency(Number(wh.withheld_amount), form.currency_code) }}</p>
              </UFormField>
              <div class="sm:col-span-2 flex items-center justify-between gap-2">
                <UBadge v-if="wh.jurisdiction_name" :label="wh.jurisdiction_name" variant="soft" />
                <UButton v-if="canEditFinalizedRetentions" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" aria-label="Quitar retención" @click="removeWithholding(index)" />
              </div>
            </div>
          </div>
          <p v-else class="text-sm text-muted">Sin retenciones.</p>
          <div class="flex flex-wrap justify-between gap-2 rounded-lg border border-default bg-default/40 px-3 py-3 text-sm">
            <span>Retenciones: <strong>{{ formatCurrency(totalWithheld, form.currency_code) }}</strong></span>
            <span>{{ form.payment_method === 'BANK_TRANSFER' ? 'Neto bancario' : 'Neto de caja' }}: <strong>{{ formatCurrency(Math.max(0, finalizedGrossApplied - totalWithheld), form.currency_code) }}</strong></span>
          </div>
        </div>
        <UAlert v-else-if="form.type === 'EXPENSE'" class="lg:col-span-12" color="warning" variant="subtle" title="Falta asociar un proveedor o entidad" description="Las retenciones deben quedar vinculadas a una parte interesada. Seleccionala arriba para habilitar su carga; la cuenta contable puede editarse sin ese dato." />
        <UAlert v-if="canEditFinalizedRetentions" class="lg:col-span-12" color="info" variant="subtle" title="Se actualizará el pago" description="El importe neto y el saldo de caja o banco se recalcularán sobre el movimiento original; el importe aplicado al comprobante se conserva." />
        <UAlert v-else-if="allowFinalizedFinancialEdit && initialWithholdings?.some((item: any) => item.is_locked)" class="lg:col-span-12" color="warning" variant="subtle" title="Retenciones protegidas" description="Hay retenciones con certificado o remesa asociada. Podés cambiar la cuenta contable, pero primero debés resolver esa trazabilidad para editar las retenciones." />
        <div v-if="allowFinalizedFinancialEdit || canEditFinalizedRate" class="flex justify-end lg:col-span-12">
          <UButton :label="canEditFinalizedRate && !allowFinalizedFinancialEdit ? 'Guardar cotización' : 'Guardar cambios financieros'" icon="i-lucide-save" :loading="savingFinancialDetails" :disabled="savingFinancialDetails" @click="submitFinalizedDetails" />
        </div>
      </div>
    </UCard>
      </template>
    </UModal>
  </div>

  <!-- ═══════════════════════════════════════════════════════ -->
  <!-- MODO EDITABLE (borrador)                              -->
  <!-- ═══════════════════════════════════════════════════════ -->
  <form v-else class="space-y-5" @submit.prevent="handlePaymentWizardSubmit">
    <Teleport v-if="props.actionBarTarget" :to="props.actionBarTarget">
      <section
        class="flex flex-col"
        :class="props.actionBarTarget
          ? 'gap-2 py-1 sm:flex-row sm:items-center sm:justify-between'
          : 'gap-3 rounded-xl border border-primary/20 bg-elevated/30 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between'"
      >
        <div v-if="viewingCreditors" class="text-sm font-medium">
          {{ isCollection ? 'Ingreso de préstamo' : 'Pago de cuotas a un acreedor' }}
        </div>
        <div v-else class="space-y-0.5 text-sm">
          <p class="text-xs font-medium uppercase text-muted">Total de la operación</p>
          <p class="text-xl font-bold text-highlighted">
            {{ formatCurrency(displayedPaymentAmount, form.currency_code) }}
          </p>
          <p v-if="!isMixedPayment && isCheck && selectedChecks.size > 0 && totalApplied > 0" class="text-xs text-muted">
            Cheques: {{ formatCurrency(totalChecksAmount, form.currency_code) }} ·
            Retenciones: {{ formatCurrency(totalWithheld, form.currency_code) }}
          </p>
          <p v-if="checkCreditBalance > 0" class="text-xs text-info">
            Saldo a favor del {{ checkCreditPartyLabel }}: {{ formatCurrency(checkCreditBalance, form.currency_code) }}
          </p>
          <p v-if="checkCoverageGap > 0" class="text-xs text-warning">
            Falta cubrir {{ formatCurrency(checkCoverageGap, form.currency_code) }} del neto con cheques.
          </p>
          <p v-if="isMixedPayment" class="text-xs text-muted">
            Medios combinados: {{ formatCurrency(mixedTenderTotal, form.currency_code) }}
            <span v-if="totalWithheld > 0"> · Retenciones: {{ formatCurrency(totalWithheld, form.currency_code) }}</span>
          </p>
          <p v-else-if="totalWithheld > 0 && !isCheck" class="text-xs text-muted">
            Retenciones: {{ formatCurrency(totalWithheld, form.currency_code) }} ·
            {{ form.payment_method === 'BANK_TRANSFER' ? 'Neto bancario' : 'Neto de caja' }}:
            {{ formatCurrency(netAppliedAmount, form.currency_code) }}
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2 sm:justify-end">
          <ShortcutButton
            label="Cancelar"
            :shortcut-keys="props.actionBarTarget ? ['Esc'] : []"
            variant="ghost"
            :disabled="props.loading"
            @click="emit('cancel')"
          />
          <ShortcutButton
            v-if="!viewingCreditors && (!paymentWizardIsLast || (props.saveOnlyWhenDirty && hasDraftChanges))"
            :label="props.loading ? 'Guardando…' : (props.submitLabel ?? (props.saveOnlyWhenDirty ? 'Guardar cambios' : 'Guardar borrador'))"
            :shortcut-keys="props.actionBarTarget ? ['Ctrl', 'S'] : []"
            type="button"
            :loading="props.loading"
            :disabled="props.loading || (selectedDocs.size > 0 && totalApplied <= 0) || !hasInstrumentSelection"
            @click="handleSubmit"
          />
          <slot v-if="props.actionBarTarget" name="action-bar-actions" />
          <slot v-if="props.actionBarTarget" name="action-bar-status" />
        </div>
      </section>
    </Teleport>

    <div class="sticky top-16 z-30 flex items-center justify-between gap-3 rounded-xl border border-default bg-default/95 px-3 py-2 shadow-md backdrop-blur sm:px-4">
      <div class="flex min-w-0 items-center gap-1.5">
        <ShortcutButton v-if="paymentWizardCurrentIndex > 0" label="Atrás" icon="i-lucide-arrow-left" :shortcut-keys="['Alt', '←']" variant="ghost" :disabled="props.loading" @click="goBackPaymentWizard" />
        <ShortcutButton v-else label="Salir" icon="i-lucide-x" :shortcut-keys="['Esc']" variant="ghost" :disabled="props.loading" @click="emit('cancel')" />
      </div>
      <div class="min-w-0 flex-1 text-center">
        <p aria-current="step" aria-live="polite" class="truncate text-xs font-medium text-muted sm:text-sm">Paso {{ paymentWizardCurrentIndex + 1 }} de {{ paymentWizardSteps.length }} · {{ paymentWizardCurrent?.label }}</p>
      </div>
      <div class="flex shrink-0 items-center gap-2">
        <ShortcutButton v-if="paymentWizardHasNext" :label="paymentWizardNextLabel" icon="i-lucide-arrow-right" :shortcut-keys="['Alt', '→']" color="primary" :disabled="props.loading" @click="continuePaymentWizard" />
        <ShortcutButton v-if="paymentWizardIsLast && props.saveOnlyWhenDirty && hasDraftChanges" label="Guardar cambios" icon="i-lucide-save" :shortcut-keys="['Ctrl', 'S']" :loading="props.loading" :disabled="props.loading" @click="handleSubmit" />
        <slot v-if="paymentWizardIsLast" name="wizard-review-actions" />
      </div>
    </div>

    <UAlert
      v-if="paymentDraft"
      color="warning"
      variant="subtle"
      icon="i-lucide-file-clock"
      title="Encontramos un pago o cobro sin terminar"
      :description="`Guardado en este dispositivo el ${new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' }).format(paymentDraft.savedAt)}.`"
    >
      <template #actions>
        <div class="flex flex-wrap gap-2">
          <UButton label="Recuperar borrador" size="sm" icon="i-lucide-rotate-ccw" @click="restorePaymentDraft" />
          <UButton label="Descartar" size="sm" icon="i-lucide-trash-2" color="neutral" variant="outline" @click="discardPaymentDraft" />
        </div>
      </template>
    </UAlert>
    <div v-else-if="paymentDraftStatus !== 'idle'" class="flex items-center justify-end gap-1.5 text-xs text-muted" aria-live="polite">
      <UIcon :name="paymentDraftStatus === 'saving' ? 'i-lucide-loader-circle' : 'i-lucide-check-circle-2'" :class="{ 'animate-spin': paymentDraftStatus === 'saving' }" />
      <span>{{ paymentDraftStatus === 'saving' ? 'Guardando borrador…' : `Borrador guardado en este dispositivo${paymentDraftSavedLabel ? ` · ${paymentDraftSavedLabel}` : ''}` }}</span>
    </div>
    <div class="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_20.875rem] xl:items-start">
      <div class="min-w-0 flex flex-col gap-4">
        <details class="rounded-xl border border-default bg-elevated/20 p-3 xl:hidden">
          <summary class="flex cursor-pointer list-none items-center justify-between gap-3"><span class="text-sm font-medium">Resumen · {{ paymentWizardAmount }} {{ form.currency_code }}</span><UIcon name="i-lucide-chevron-down" class="size-4 text-muted" /></summary>
          <div class="mt-3 space-y-2 border-t border-default pt-3 text-sm"><div v-for="row in paymentWizardSummaryRows" :key="row.label" class="flex justify-between gap-3"><span class="text-muted">{{ row.label }}</span><span class="max-w-48 truncate text-right font-medium">{{ row.value }}</span></div><div class="grid grid-cols-1 gap-2 pt-2"><UFormField label="Fecha"><DataPicker v-model="form.date" /></UFormField><UFormField label="Moneda"><USelectMenu v-model="selectedCurrency" :items="currencyOptions" :search-input="{ placeholder: 'Buscar moneda...', icon: 'i-lucide-search' }" class="w-full min-w-0" /></UFormField></div></div>
        </details>
    <section v-show="paymentWizardStep === 'movement'" class="rounded-xl border border-default bg-elevated/20 p-4 space-y-4 sm:p-5">
      <div class="flex items-start gap-3">
        <div>
          <h2 class="text-lg font-semibold">¿Qué vas a registrar?</h2>
          <p class="text-sm text-muted">Elegí el movimiento para ver los datos que necesitás completar.</p>
        </div>
      </div>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button v-for="option in typeOptions" :key="option.value" type="button" class="flex min-h-24 items-start gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" :class="form.type === option.value ? option.value === 'COLLECTION' ? 'border-success bg-success/10' : option.value === 'EXPENSE' ? 'border-warning bg-warning/10' : 'border-info bg-info/10' : 'border-default bg-default/40 hover:bg-elevated'" :aria-pressed="form.type === option.value" :disabled="props.loading || props.saveOnlyWhenDirty" @click="selectedType = option">
          <UIcon :name="option.value === 'COLLECTION' ? 'i-lucide-banknote-arrow-down' : option.value === 'EXPENSE' ? 'i-lucide-receipt-text' : 'i-lucide-banknote-arrow-up'" class="mt-0.5 size-5 shrink-0" :class="option.value === 'COLLECTION' ? 'text-success' : option.value === 'EXPENSE' ? 'text-warning' : 'text-info'" />
          <span class="min-w-0"><span class="block font-semibold">{{ option.value === 'PAYMENT' ? 'Pago' : option.value === 'COLLECTION' ? 'Cobro' : 'Gasto' }}</span><span class="mt-1 block text-xs text-muted">{{ option.value === 'PAYMENT' ? 'Pagar a terceros' : option.value === 'COLLECTION' ? 'Recibir dinero' : 'Registrar un gasto' }}</span></span>
          <UIcon v-if="form.type === option.value" name="i-lucide-circle-check" class="ml-auto size-5 shrink-0" />
        </button>
      </div>
      <div v-if="String(form.type) !== 'EXPENSE'" class="space-y-2">
        <p class="text-sm font-medium">{{ isCollection ? '¿Qué vas a cobrar?' : '¿Qué vas a pagar?' }}</p>
        <div class="grid grid-cols-2 gap-2 rounded-lg border border-default bg-default/40 p-1"><button v-for="mode in paymentModeOptions" :key="mode.value" type="button" class="min-h-10 rounded-md px-3 text-sm font-medium transition-colors" :class="form.payment_mode === mode.value ? 'bg-elevated text-highlighted shadow-sm' : 'text-muted hover:text-highlighted'" :aria-pressed="form.payment_mode === mode.value" :disabled="props.loading || props.saveOnlyWhenDirty" @click="selectedPaymentMode = mode">{{ mode.value === 'ADVANCE' ? 'A cuenta' : 'Documentos' }}</button></div>
      </div>
      <div class="grid grid-cols-1 gap-4">
        <UFormField label="Cuenta contable (opcional)" name="account_id">
          <USelectMenu
            v-model="selectedAccount"
            :items="accountOptions"
            placeholder="Sin asignar"
            searchable
            clearable
            class="w-full"
          />
        </UFormField>
      </div>

      <div v-if="form.payment_mode === 'ADVANCE' || form.type === 'EXPENSE'" class="grid grid-cols-1 gap-4 rounded-lg border border-default bg-default/40 p-3 sm:grid-cols-2">
        <UFormField :label="form.type === 'EXPENSE' ? 'Proveedor o entidad (opcional)' : isPayment ? 'Proveedor o entidad' : 'Cliente'" name="party_id" :required="form.payment_mode === 'ADVANCE'"><USelectMenu v-model="selectedParty" :items="filteredParties" :placeholder="isPayment ? 'Buscar proveedor, impuesto o servicio...' : 'Buscar cliente...'" searchable ignore-filter :loading="partySearching" class="w-full" v-model:search-term="partySearch" /></UFormField>
        <UFormField label="Importe" name="amount" required><UInput v-model.number="form.amount" type="number" min="0" step="0.01" size="lg" class="w-full" :disabled="!!form.withholding_remittance_id" placeholder="0,00" /></UFormField>
        <UFormField v-if="form.type === 'EXPENSE'" label="Descripción del gasto" name="description" required class="sm:col-span-2"><UTextarea v-model="form.description" placeholder="Describí el motivo y detalle del gasto" :rows="3" autoresize class="w-full" /></UFormField>
        <p v-if="form.payment_mode === 'ADVANCE'" class="text-xs text-muted sm:col-span-2">Podés asociar las facturas más adelante. La fecha original del pago se conserva.</p>
      </div>

      <!-- Cotización del movimiento o del pago en ARS aplicado a comprobantes USD -->
      <div v-if="requiresExchangeRate || canQuoteArsAdvance" ref="exchangeRateSectionRef" class="grid grid-cols-1 gap-4 rounded-lg border border-default bg-default/50 p-3 sm:grid-cols-3">
        <UFormField v-if="requiresExchangeRate" label="Tipo de cambio" name="rate_type">
          <USelect
            v-model="form.rate_type"
            :items="[
              { label: 'Oficial (AFIP)', value: 'OFFICIAL' },
              { label: 'Blue', value: 'BLUE' },
              { label: 'MEP', value: 'MEP' },
              { label: 'CCL', value: 'CCL' },
            ]"
            placeholder="Tipo"
            class="w-full"
          />
        </UFormField>
        <UFormField :label="exchangeRateLabel" name="exchange_rate" :description="exchangeRateHint" :error="invalidDraftExchangeRate ? 'Ingresá una cotización mayor a cero para continuar.' : undefined" :required="requiresExchangeRate">
          <UInput
            :model-value="exchangeRateInput"
            type="number"
            step="0.000001"
            min="0.000001"
            placeholder="1.000000"
            @update:model-value="handleExchangeRateInput"
          />
        </UFormField>
        <UFormField v-if="conversionPreview" :label="`Equivalente ${conversionPreview.currency}`">
          <div class="h-10 flex items-center text-lg font-semibold text-primary">
            {{ formatCurrency(conversionPreview.amount, conversionPreview.currency) }}
          </div>
        </UFormField>
      </div>
    </section>

    <section v-show="paymentWizardStep === 'documents' || paymentWizardStep === 'creditors'" class="rounded-xl border border-default bg-elevated/20 p-4 space-y-4 sm:p-5">
      <div class="flex items-start gap-3">
        <div>
          <h2 class="text-lg font-semibold">{{ isCreditorLoanMovement ? (props.creditorLoanPayment?.purpose === 'DISBURSEMENT' ? 'Ingreso del préstamo' : 'Devolución del préstamo') : viewingCreditors ? 'Acreedores y préstamos' : paymentWizardTitle }}</h2>
          <p v-if="!showPendingTabs" class="text-sm text-muted">{{ isCreditorLoanMovement ? 'El movimiento se aplica al préstamo desde Acreedores; no requiere asociar facturas ni comprobantes comerciales.' : 'Elegí el tercero y los comprobantes, o ingresá el importe del movimiento.' }}</p>
        </div>
      </div>

      <div v-if="!viewingCreditors && form.payment_mode !== 'ADVANCE' && form.type !== 'EXPENSE'" class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <UFormField :label="isPayment ? 'Proveedor o entidad' : 'Cliente'" name="party_id" required>
          <USelectMenu
            v-model="selectedParty"
            :items="filteredParties"
            :placeholder="isPayment ? 'Buscar proveedor, impuesto o servicio...' : 'Buscar cliente...'"
            searchable
            ignore-filter
            :loading="partySearching"
            class="w-full"
            v-model:search-term="partySearch"
          />
        </UFormField>
      </div>

      <AdvanceAvailabilityNotice v-if="form.payment_mode === 'ADVANCE' && form.party_id" :party-id="form.party_id" :type="form.type === 'COLLECTION' ? 'COLLECTION' : 'PAYMENT'" payment-draft preview-only />

      <UTabs
        v-if="showPendingTabs"
        v-model="pendingTab"
        :items="pendingTabs"
        :content="false"
        variant="link"
        class="w-full"
      />

      <UAlert
        v-if="!viewingCreditors && requiresUsdConversion"
        :color="usdRateIsMissing ? 'warning' : 'info'"
        variant="subtle"
        :icon="usdRateIsMissing ? 'i-lucide-circle-alert' : 'i-lucide-refresh-cw'"
        :title="usdRateIsMissing ? 'Falta la cotización de este pago' : 'Pago en pesos aplicado a un comprobante en USD'"
        :description="usdRatePromptDescription"
      >
        <template #actions>
          <UButton label="Ir a la cotización" size="xs" variant="outline" :color="usdRateIsMissing ? 'warning' : 'info'" icon="i-lucide-arrow-up" @click="focusExchangeRateField" />
        </template>
      </UAlert>

      <UAlert
        v-if="isCreditorLoanMovement"
        color="info"
        variant="soft"
        icon="i-lucide-landmark"
        title="Movimiento vinculado al préstamo"
        description="Dejá los comprobantes comerciales vacíos. Al confirmar, el ingreso o la devolución quedará aplicado al préstamo y se registrará en caja o banco."
      />

      <PendingDocumentsList
        v-else-if="form.payment_mode !== 'ADVANCE' && form.type !== 'EXPENSE'"
        v-show="!viewingCreditors"
        :documents="filteredDocs"
        :selected-docs="selectedDocs"
        :currency-code="form.currency_code"
        :exchange-rate="form.exchange_rate"
        :resolved-rate="resolvedRate"
        :format-currency="formatCurrency"
        :actions-disabled="props.loading || checkSaving || openingSaving"
        @toggle="toggleDoc"
        @update-amount="updateDocAmount"
        @create-invoice="openInvoiceModal"
        @create-vale="openValeModal"
      />
      <CreditorTreasuryFlow
        v-if="viewingCreditors"
        :key="form.type"
        :operation-type="isCollection ? 'COLLECTION' : 'PAYMENT'"
        :can-create-movement="canCreateLoanMovement && !props.loading"
        :date="form.date"
        :currency-code="form.currency_code"
        :account-id="form.account_id"
        :exchange-rate="form.exchange_rate"
      />

      <div v-if="!viewingCreditors && form.payment_mode !== 'ADVANCE' && form.type !== 'EXPENSE'" class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <UFormField v-if="selectedDocs.size === 0 && selectedChecks.size === 0" label="Monto" name="amount" required>
          <UInput
            v-model.number="form.amount"
            type="number"
            min="0"
            step="0.01"
            size="lg"
            class="w-full"
            :disabled="!!form.withholding_remittance_id"
            placeholder="0,00"
          />
        </UFormField>
        <UFormField label="Referencia" name="reference" :class="selectedDocs.size > 0 || selectedChecks.size > 0 ? 'md:col-span-2' : ''">
          <UInput v-model="form.reference" placeholder="Número de operación, recibo o referencia interna" size="lg" class="w-full" />
        </UFormField>
      </div>
      <UFormField v-if="!viewingCreditors && form.payment_mode !== 'ADVANCE' && form.type !== 'EXPENSE'" label="Descripción" name="description">
        <UTextarea
          v-model="form.description"
          placeholder="Agregá una observación opcional"
          :rows="3"
          autoresize
          size="lg"
          class="w-full"
        />
      </UFormField>
    </section>

    <section v-show="paymentWizardStep === 'method'" v-if="!viewingCreditors" class="rounded-xl border border-default bg-elevated/20 p-4 space-y-4 sm:p-5">
      <div class="flex items-start gap-3">
        <div>
          <h2 class="text-lg font-semibold">{{ paymentWizardTitle }}</h2>
          <p class="text-sm text-muted">Seleccioná el medio y la caja, cuenta, cheque o tarjeta que vas a utilizar.</p>
        </div>
      </div>

      <div class="flex flex-col gap-3">
        <UFormField v-if="!isMixedPayment" label="Medio de pago o cobro" name="payment_method" required>
          <USelectMenu v-model="selectedPaymentMethod" :items="paymentMethods" class="w-full" />
        </UFormField>
        <div v-else class="flex flex-col gap-3">
          <div
            v-for="tender in form.tenders"
            :key="tender.method"
            class="grid min-w-0 gap-3 rounded-lg border border-default bg-default/30 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,14rem)_auto] sm:items-end"
          >
            <div class="min-w-0">
              <p class="font-medium">
                {{ tender.method === 'CASH' ? 'Efectivo' : tender.method === 'BANK_TRANSFER' ? 'Transferencia bancaria' : 'Cheques' }}
              </p>
              <p class="text-xs text-muted">
                {{ tender.method === 'CASH' ? 'Se registrará en la caja seleccionada.' : tender.method === 'BANK_TRANSFER' ? 'Se registrará en la cuenta bancaria seleccionada.' : 'Se registrarán por su valor disponible completo.' }}
              </p>
            </div>
            <UFormField label="Importe de este medio">
              <UInput
                v-if="tender.method !== 'CHECK'"
                v-model.number="tender.amount"
                type="number"
                min="0"
                step="0.01"
                class="w-full"
              />
              <UInput
                v-else
                :model-value="formatCurrency(totalChecksAmount, form.currency_code)"
                disabled
                class="w-full"
              />
            </UFormField>
            <UButton
              icon="i-lucide-trash-2"
              label="Quitar"
              color="error"
              variant="soft"
              class="sm:mb-0.5"
              :disabled="props.loading"
              @click="removeMixedTender(tender.method)"
            />
          </div>
          <div class="flex flex-col gap-3 rounded-lg border border-primary/20 bg-primary/5 p-3 sm:flex-row sm:items-end sm:justify-between">
            <div class="grid min-w-0 flex-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <UFormField label="Agregar otro medio">
                <USelectMenu
                  v-model="selectedAdditionalTender"
                  :items="additionalTenderOptions"
                  placeholder="Elegir medio"
                  class="w-full"
                />
              </UFormField>
              <UButton
                label="Agregar medio"
                icon="i-lucide-plus"
                color="primary"
                :disabled="!additionalTenderMethod || props.loading"
                @click="addMixedTender"
              />
            </div>
            <div class="text-sm sm:min-w-52 sm:text-right">
              <p class="text-muted">Distribuido / objetivo</p>
              <p class="font-semibold">{{ formatCurrency(mixedTenderTotal, form.currency_code) }} / {{ formatCurrency(mixedTenderTarget, form.currency_code) }}</p>
              <p :class="Math.abs(mixedTenderDifference) <= 0.01 ? 'text-success' : 'text-warning'" class="text-xs">
                {{ Math.abs(mixedTenderDifference) <= 0.01 ? 'Importe completo' : mixedTenderDifference > 0 ? `Faltan ${formatCurrency(mixedTenderDifference, form.currency_code)}` : `Sobran ${formatCurrency(Math.abs(mixedTenderDifference), form.currency_code)}` }}
              </p>
            </div>
          </div>
        </div>
        <div v-if="!isMixedPayment && ['CASH', 'BANK_TRANSFER', 'CHECK'].includes(form.payment_method)" class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <UFormField label="Agregar otro medio">
            <USelectMenu
              v-model="selectedAdditionalTender"
              :items="additionalTenderOptions"
              placeholder="Elegir efectivo, transferencia o cheque"
              class="w-full"
            />
          </UFormField>
          <UButton
            label="Agregar medio"
            icon="i-lucide-plus"
            variant="outline"
            :disabled="!additionalTenderMethod || bankCharges.length > 0 || props.loading"
            @click="addMixedTender"
          />
        </div>
        <p v-if="!isMixedPayment && bankCharges.length > 0" class="text-xs text-muted">
          Para combinar medios, primero quitá los gastos bancarios detallados.
        </p>
      </div>

      <UAlert
        v-if="instrumentValidationMessage"
        color="warning"
        variant="soft"
        icon="i-lucide-circle-alert"
        title="Selección obligatoria"
        :description="instrumentValidationMessage"
      />
      <UAlert
        v-if="form.payment_method === 'PAYROLL_DEDUCTION'"
        color="info"
        variant="soft"
        icon="i-lucide-badge-dollar-sign"
        title="Cobro mediante descuento de haberes"
        description="Cancela la deuda comercial y registra el importe pendiente de descontar en la cuenta de RR. HH. del empleado. No mueve caja ni banco."
      />

    <!-- SELECTOR DE CAJA (EFECTIVO) -->
    <div v-if="hasTenderMethod('CASH')" class="border border-default rounded-lg p-4 space-y-3">
      <div class="flex items-center justify-between">
        <h4 class="text-sm font-medium">Seleccionar caja</h4>
        <div v-if="selectedCashBoxKey" class="text-sm font-semibold text-primary">
          Seleccionada
        </div>
      </div>
      <UInput
        v-model="cashBoxSearch"
        placeholder="Buscar caja..."
        icon="i-lucide-search"
        size="sm"
      />
      <div v-if="cashBoxesLoading" class="text-center py-4 text-muted text-sm">
        Cargando cajas disponibles...
      </div>
      <div v-else-if="filteredCashBoxes.length === 0" class="text-center py-4 text-muted text-sm">
        {{ intercompanyFundsLoading ? 'Buscando cajas compartidas…' : isPayment ? `No hay cajas con saldo suficiente en ${form.currency_code}` : `No hay cajas activas en ${form.currency_code}` }}
      </div>
      <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[180px] overflow-y-auto">
        <UTooltip
          v-for="cb in filteredCashBoxes"
          :key="cb.selection_key"
          :disabled="cb.status !== 'CLOSED'"
          text="Caja cerrada: abrí una sesión antes de seleccionarla"
          :content="{ side: 'top' }"
        >
          <div
            class="relative flex h-full flex-col rounded-lg border p-3 transition-colors"
            :class="[
              selectedCashBoxKey === cb.selection_key
                ? 'border-primary bg-primary/5 ring-1 ring-primary'
                : 'border-default',
              cb.status === 'CLOSED'
                ? 'cursor-not-allowed bg-muted/30 opacity-80'
                : 'cursor-pointer hover:border-muted'
            ]"
            @click="selectCashBox(cb)"
          >
            <div class="flex items-center gap-2 mb-2">
              <span class="text-sm font-medium truncate">{{ cb.name }}</span>
              <UBadge v-if="cb.is_intercompany" :label="cb.company_name" color="info" variant="soft" size="xs" />
              <UBadge
                :label="cb.is_main ? 'Ppal' : 'Sec'"
                :color="cb.is_main ? 'primary' : 'neutral'"
                size="xs"
              />
            </div>
            <UBadge
              :label="cb.status === 'OPEN' ? 'Abierta' : 'Cerrada'"
              :color="cb.status === 'OPEN' ? 'success' : 'warning'"
              size="xs"
              class="self-start mb-2"
            />
            <div class="text-xs text-muted">
              <div v-if="getCashBoxBalances(cb).length === 0" class="font-semibold text-primary">
                Sin saldo
              </div>
              <div v-else class="flex flex-col gap-0.5">
                <span v-for="bal in getCashBoxBalances(cb)" :key="bal.currency_code" class="inline-flex items-center gap-1.5 font-semibold text-primary">
                  <UBadge :label="bal.currency_code" size="xs" variant="soft" color="info" />
                  {{ formatCurrency(bal.balance, bal.currency_code) }}
                </span>
              </div>
            </div>
            <div v-if="cb.status === 'CLOSED'" class="mt-auto pt-3">
              <UButton
                label="Abrir sesión"
                icon="i-lucide-lock-open"
                color="success"
                variant="outline"
                size="xs"
                class="w-full"
                :disabled="props.loading || openingSaving"
                @click.stop="openBoxSession(cb)"
              />
            </div>
            <div v-if="selectedCashBoxKey === cb.selection_key" class="absolute top-2 right-2 text-primary">
              <span class="i-heroicons-check-circle text-lg"></span>
            </div>
          </div>
        </UTooltip>
      </div>
    </div>

    <!-- SELECTOR DE CHEQUES (PAGO y COBRO), agrupados por estado bancario -->
    <div v-if="isCheck" class="border border-default rounded-lg p-4 space-y-3">
      <div class="flex items-center justify-between">
        <h4 class="text-sm font-medium">
          {{ isCollection ? 'Seleccionar cheques de terceros' : 'Seleccionar cheques (propios y de terceros)' }}
        </h4>
        <div class="flex items-center gap-2">
          <UButton label="Crear cheque" size="xs" variant="outline" :disabled="props.loading || checkSaving" @click="() => { checkModalOpen = true }" />
          <div v-if="selectedChecks.size > 0" class="text-sm font-semibold text-primary">
            Cheques (neto): {{ formatCurrency(totalChecksAmount, form.currency_code) }}
          </div>
        </div>
      </div>
      <div v-if="availableChecks.length === 0" class="text-center py-4 text-muted text-sm space-y-1">
        <p v-if="checksInCartera.length > 0 && form.currency_code">
          Hay {{ checksInCartera.length }} cheque(s) en cartera, pero ninguno en {{ form.currency_code }}.
        </p>
        <p v-else>
          No hay cheques que puedan asociarse a este tipo de movimiento.
        </p>
        <p class="text-xs">Creá uno nuevo con el botón de arriba.</p>
      </div>
      <div v-else class="space-y-2">
        <UInput
          v-model="checkSearch"
          icon="i-lucide-search"
          placeholder="Buscar por número, banco o emisor..."
          class="w-full"
        />
        <div class="flex flex-wrap gap-2" role="group" aria-label="Estado de los cheques">
          <UButton
            :label="`Sin acreditar (${unaccreditedChecks.length})`"
            :color="checkStatusTab === 'UNACCREDITED' ? 'primary' : 'neutral'"
            :variant="checkStatusTab === 'UNACCREDITED' ? 'soft' : 'outline'"
            size="sm"
            :aria-pressed="checkStatusTab === 'UNACCREDITED'"
            @click="setCheckStatusTab('UNACCREDITED')"
          />
          <UButton
            :label="`Acreditados (${accreditedChecks.length})`"
            :color="checkStatusTab === 'ACCREDITED' ? 'primary' : 'neutral'"
            :variant="checkStatusTab === 'ACCREDITED' ? 'soft' : 'outline'"
            size="sm"
            :aria-pressed="checkStatusTab === 'ACCREDITED'"
            @click="setCheckStatusTab('ACCREDITED')"
          />
        </div>
        <p v-if="selectedChecksInOtherTab > 0" class="text-xs text-muted">
          Hay {{ selectedChecksInOtherTab }} cheque(s) seleccionado(s) en la otra pestaña; su importe también cuenta en el total.
        </p>
        <p v-if="visibleChecks.length < checksForActiveTab.length" class="text-xs text-muted">
          Mostrando {{ visibleChecks.length }} de {{ checksForActiveTab.length }} cheques de esta pestaña. Usá el buscador para encontrar el resto.
        </p>
      </div>
      <div v-if="availableChecks.length > 0" class="max-h-64 overflow-y-auto space-y-2">
        <div v-if="visibleChecks.length === 0" class="py-6 text-center text-sm text-muted">
          {{ checksForActiveTab.length === 0
            ? (checkStatusTab === 'ACCREDITED' ? 'No hay cheques acreditados disponibles.' : 'No hay cheques sin acreditar disponibles.')
            : 'No se encontraron cheques con esa búsqueda.' }}
        </div>
        <div
          v-for="check in visibleChecks"
          :key="check.id"
          class="flex items-center gap-3 p-3 rounded-lg border transition-colors"
          :class="isCheckSelected(check.id) ? 'border-primary bg-primary/5' : 'border-default'"
          @click="selectCheck(check)"
        >
          <div class="shrink-0" @click.stop>
            <UCheckbox
              :model-value="isCheckSelected(check.id)"
              @update:model-value="selectCheck(check)"
            />
          </div>
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2">
              <span class="text-sm font-medium">Cheque #{{ check.check_number }}</span>
              <span class="text-xs text-muted">{{ check.bank_name }}</span>
              <UBadge :label="check.is_own ? 'Propio' : 'Tercero'" color="neutral" variant="outline" size="xs" />
              <UBadge
                :label="check.status === 'CLEARED' ? 'Acreditado' : check.status === 'CONFIRMED' ? 'Confirmado' : 'Pendiente'"
                :color="check.status === 'CLEARED' ? 'success' : check.status === 'CONFIRMED' ? 'info' : 'warning'"
                size="xs"
              />
              <UBadge v-if="isCheckSelected(check.id)" label="Seleccionado" color="primary" size="xs" />
            </div>
            <div class="flex items-center gap-4 text-xs text-muted mt-1">
              <span>Emisor: {{ check.issuer_name }}</span>
              <span>Monto: {{ formatCurrency(Number(check.amount), check.currency_code) }}</span>
              <span v-if="isCollection && check.status === 'CLEARED'" class="text-success-500 font-medium">
                Se registra por su valor original; no vuelve a cartera ni repite el movimiento bancario.
              </span>
              <span v-else-if="!isCollection && check.status === 'CLEARED'" class="text-success-500 font-medium">
                Se asocia por su valor original; conserva el movimiento del cheque.
              </span>
              <span v-else-if="check.available_amount != null && Number(check.available_amount) < Number(check.amount)" class="text-warning-500 font-medium">
                Disponible: {{ formatCurrency(Number(check.available_amount), check.currency_code) }}
              </span>
              <span>Vence: {{ check.due_date }}</span>
            </div>
          </div>
        </div>
      </div>
      <UAlert
        v-if="checkCoverageGap > 0"
        color="warning"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="El neto aplicado todavía no está cubierto"
        :description="`Faltan ${formatCurrency(checkCoverageGap, form.currency_code)} en cheques para cubrir el neto requerido después de retenciones.`"
      />
      <UAlert
        v-else-if="checkCreditBalance > 0"
        color="info"
        variant="subtle"
        icon="i-lucide-circle-dollar-sign"
        title="El cheque supera el neto del comprobante"
        :description="`El cheque se registrará por su valor completo. ${formatCurrency(checkCreditBalance, form.currency_code)} quedarán como saldo a favor del ${checkCreditPartyLabel}.`"
      />
    </div>

    <!-- SELECTOR DE CUENTA BANCARIA (TRANSFERENCIA) -->
    <div v-if="hasTenderMethod('BANK_TRANSFER')" class="border border-default rounded-lg p-4 space-y-3">
      <div class="flex items-center justify-between">
        <h4 class="text-sm font-medium">Seleccionar cuenta bancaria</h4>
        <div v-if="selectedBankAccountKey" class="text-sm font-semibold text-primary">
          Seleccionada
        </div>
      </div>
      <UInput
        v-model="bankAccountSearch"
        placeholder="Buscar banco, cuenta o alias..."
        icon="i-lucide-search"
        size="sm"
      />
      <div v-if="filteredBankAccounts.length === 0" class="text-center py-4 text-muted text-sm">
        {{ intercompanyFundsLoading ? 'Buscando cuentas compartidas…' : isPayment ? `No hay cuentas bancarias con saldo suficiente en ${form.currency_code}` : `No hay cuentas bancarias activas en ${form.currency_code}` }}
      </div>
      <div v-else class="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[130px] overflow-y-auto">
        <div
          v-for="ba in filteredBankAccounts"
          :key="ba.selection_key"
          class="relative flex flex-col p-3 rounded-lg border cursor-pointer transition-colors"
          :class="selectedBankAccountKey === ba.selection_key ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-default hover:border-muted'"
          @click="selectBankAccount(ba)"
        >
          <div class="flex items-center gap-2 mb-1">
            <span class="text-sm font-medium truncate">{{ ba.bank_name }}</span>
            <UBadge v-if="ba.is_intercompany" :label="ba.company_name" color="info" variant="soft" size="xs" />
          </div>
          <span class="text-xs text-muted truncate">{{ ba.account_number || ba.name }}</span>
          <div class="text-xs text-muted mt-1">
            <span>{{ ba.currency_code }} · {{ ba.account_type }}</span>
          </div>
          <div class="text-xs font-semibold text-primary mt-1">
            {{ formatCurrency(Number(ba.balance), ba.currency_code) }}
          </div>
          <div v-if="selectedBankAccountKey === ba.selection_key" class="absolute top-2 right-2 text-primary">
            <span class="i-heroicons-check-circle text-lg"></span>
          </div>
        </div>
      </div>
    </div>

    <!-- GASTOS Y DESCUENTOS BANCARIOS -->
    <UAlert
      v-if="form.payment_method === 'BANK_TRANSFER' && form.bank_account_company_id"
      color="info"
      variant="soft"
      icon="i-lucide-building-2"
      title="Cuenta bancaria compartida"
      description="El movimiento se registrará en la empresa titular. Las comisiones o cargos propios del extracto se cargan desde esa empresa."
    />
    <div v-if="form.payment_method === 'BANK_TRANSFER' && !isMixedPayment && !form.bank_account_company_id" class="rounded-xl border border-default p-4 space-y-4 sm:p-5">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h4 class="font-medium">Gastos y descuentos bancarios</h4>
          <p class="text-sm text-muted">Agregá comisiones, impuestos o retenciones que modifican el importe neto del banco.</p>
        </div>
        <UButton
          label="Recalcular sugerencias"
          size="sm"
          color="neutral"
          variant="soft"
          icon="i-lucide-sparkles"
          :loading="bankChargeSuggestionsLoading"
          :disabled="!form.bank_account_id || Number(totalApplied > 0 ? totalApplied : form.amount) <= 0"
          class="shrink-0 self-start sm:ml-auto sm:self-auto"
          @click="loadSuggestedBankCharges"
        />
        <UButton
          label="Agregar manual"
          size="sm"
          variant="outline"
          icon="i-lucide-plus"
          class="shrink-0 self-start sm:self-auto"
          :disabled="bankConcepts.loading.value || paymentBankConcepts.length === 0"
          @click="addBankCharge"
        />
      </div>
      <div v-if="!bankConcepts.loading.value && paymentBankConcepts.length === 0" class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning/5 p-3 text-sm">
        <p class="min-w-0 flex-1 text-muted">
          {{ bankConceptsLoadFailed ? 'No se pudieron cargar los conceptos bancarios.' : 'No hay conceptos bancarios activos habilitados para pagos y cobros. En Conceptos bancarios, activá “Pagos y cobros” en los que quieras usar.' }}
          <span v-if="!isOwnerOrAdmin && !bankConceptsLoadFailed">Pedile a un administrador que los habilite.</span>
        </p>
        <div class="flex flex-wrap gap-2">
          <UButton v-if="isOwnerOrAdmin" label="Configurar conceptos" icon="i-lucide-external-link" size="xs" variant="outline" to="/erp/treasury/bank-concepts" target="_blank" />
          <UButton label="Actualizar lista" icon="i-lucide-refresh-cw" size="xs" variant="soft" @click="reloadBankConcepts" />
        </div>
      </div>
      <p v-else-if="bankConcepts.loading.value" class="text-xs text-muted">Cargando conceptos bancarios…</p>
      <div v-if="bankCharges.length === 0" class="rounded-lg border border-dashed border-default bg-elevated/40 p-4 text-sm text-muted">
        Este {{ isCollection ? 'cobro' : 'pago' }} no tiene gastos bancarios asociados.
      </div>
      <div v-for="(charge, index) in bankCharges" :key="index" class="min-w-0 space-y-4 rounded-lg border border-default bg-elevated/30 p-4">
        <div v-if="charge.suggested" class="flex items-center justify-between gap-2">
          <UBadge color="info" variant="subtle" icon="i-lucide-sparkles">Sugerido · {{ charge.rule_name }}</UBadge>
          <span class="text-xs text-muted">Podés revisarlo o quitarlo antes de confirmar.</span>
        </div>
        <div class="flex min-w-0 items-start gap-3">
          <UFormField :label="`Concepto bancario ${index + 1}`" class="min-w-0 flex-1">
            <USelectMenu
              v-model="charge.bank_concept_id"
              :items="paymentBankConcepts"
              value-key="value"
              searchable
              placeholder="Buscar y seleccionar concepto"
              class="w-full min-w-0"
              :ui="{ content: 'w-[min(38rem,calc(100vw-2rem))]' }"
              :disabled="charge.suggested && charge.editable === false"
              @update:model-value="computeChargeTotal(charge)"
            />
          </UFormField>
          <UButton class="mt-6 shrink-0" icon="i-lucide-trash-2" color="error" variant="ghost" aria-label="Eliminar concepto" @click="removeBankCharge(index)" />
        </div>
        <div class="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <UFormField label="Impacto">
            <USelectMenu
              v-model="charge.nature"
              :items="[{ label: 'Débito · resta del banco', value: 'DEBIT' }, { label: 'Crédito · suma al banco', value: 'CREDIT' }]"
              value-key="value"
              class="w-full min-w-0"
              :disabled="charge.suggested && charge.editable === false"
            />
          </UFormField>
          <UFormField label="Importe base">
            <UInput v-model.number="charge.base_amount" type="number" step="0.01" min="0" class="w-full" :disabled="charge.suggested && charge.editable === false" @update:model-value="computeChargeTotal(charge)" />
          </UFormField>
          <UFormField label="IVA calculado">
            <UInput :model-value="findBankConcept(charge.bank_concept_id)?.calculates_iva ? formatCurrency(Number(charge.tax_amount ?? 0), form.currency_code) : 'No corresponde'" disabled class="w-full" />
          </UFormField>
          <UFormField label="Total del concepto">
            <UInput :model-value="formatCurrency(Number(charge.total_amount ?? 0), form.currency_code)" disabled class="w-full font-semibold" />
          </UFormField>
        </div>
      </div>
      <div v-if="bankChargesTotal !== 0" class="grid gap-3 rounded-lg border border-primary/20 bg-primary/5 p-4 text-sm sm:grid-cols-3">
        <span><span class="block text-xs text-muted">Importe aplicado</span><strong>{{ formatCurrency(totalApplied > 0 ? totalApplied : form.amount, form.currency_code) }}</strong></span>
        <span><span class="block text-xs text-muted">Gastos y retenciones</span><strong class="text-error">{{ formatCurrency(bankChargesTotal, form.currency_code) }}</strong></span>
        <span><span class="block text-xs text-muted">Neto bancario</span><strong class="text-lg">{{ formatCurrency((totalApplied > 0 ? totalApplied : form.amount) - bankChargesTotal, form.currency_code) }}</strong></span>
      </div>
    </div>

    <!-- TARJETA DE CRÉDITO -->
    <div v-if="isCreditCard" class="border border-primary/30 bg-primary/5 rounded-lg p-4 space-y-4">
      <div>
        <h3 class="font-semibold">{{ isCollection ? 'Cobro por tarjeta o canal' : 'Pago con tarjeta corporativa' }}</h3>
        <p class="text-sm text-muted">{{ isCollection ? 'La factura queda cobrada al cliente; el dinero queda pendiente hasta conciliar el depósito del POS o procesador.' : 'La factura quedará pagada y el consumo se incorporará a las cuotas de la tarjeta.' }}</p>
      </div>
      <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <UFormField :label="isCollection ? 'Canal de cobro' : 'Tarjeta corporativa'" required class="sm:col-span-2">
          <USelectMenu v-model="form.credit_card_id" :items="availableCardOptions" value-key="value" searchable class="w-full" :placeholder="isCollection ? 'Seleccionar POS, app o procesador' : 'Seleccionar tarjeta'" />
        </UFormField>
        <UFormField label="Cuotas" required><UInput v-model.number="form.installments_total" type="number" min="1" max="48" class="w-full" /></UFormField>
        <UFormField label="Autorización / cupón"><UInput v-model="form.card_authorization" class="w-full" /></UFormField>
        <UFormField v-if="isCollection" label="Acreditación estimada"><DataPicker v-model="form.expected_clearing_date" /></UFormField>
      </div>
      <UAlert v-if="!availableCardOptions.length" color="warning" variant="subtle" :title="isCollection ? 'No hay canales de cobro disponibles para esta moneda' : 'No hay tarjetas corporativas disponibles para esta moneda'" description="Configurá la tarjeta o el adquirente desde Tesorería → Tarjetas." />
    </div>

    <!-- CUENTA CORRIENTE (solo informativa) -->
    <div v-if="selectedPaymentMethod?.value === 'CURRENT_ACCOUNT'" class="border border-primary/30 bg-primary/5 rounded-lg p-4">
      <div class="flex items-start gap-3">
        <span class="i-lucide-arrow-right-circle text-primary text-lg mt-0.5" />
        <div class="text-sm space-y-1">
          <p class="font-medium text-primary">Pago/cobro vía cuenta corriente</p>
          <p class="text-muted">No se genera movimiento de caja ni banco. La entrada en la cuenta corriente del tercero se creará al confirmar el pago.</p>
        </div>
      </div>
    </div>

    <!-- RETENCIONES (motor fiscal) -->
    <div v-if="!viewingCreditors && form.party_id" class="border border-default rounded-lg p-4 space-y-3">
      <div class="flex items-center justify-between">
        <h4 class="text-sm font-medium">Retenciones</h4>
        <div class="flex gap-2">
          <UButton
            label="Calcular sugeridas"
            size="xs"
            variant="outline"
            icon="i-lucide-calculator"
            :loading="retentionLoading"
            :disabled="totalApplied <= 0 && totalChecksAmount <= 0"
            @click="calculateSuggestedWithholdings(totalApplied > 0 ? totalApplied : totalChecksAmount)"
          />
          <UButton
            label="Agregar manual"
            size="xs"
            variant="ghost"
            icon="i-lucide-plus"
            @click="addManualWithholding"
          />
        </div>
      </div>

      <div v-if="withholdings.length === 0" class="text-xs text-muted">
        Sin retenciones. Use "Calcular sugeridas" para que el motor fiscal proponga las retenciones según el perfil del tercero.
      </div>

      <div v-else class="space-y-2">
        <div class="grid grid-cols-12 gap-2 px-2 text-[10px] font-medium text-muted uppercase tracking-wide">
          <span class="col-span-3">Impuesto</span>
          <span class="col-span-2">Base (total docs.)</span>
          <span class="col-span-2">Alícuota %</span>
          <span class="col-span-3">Importe</span>
          <span class="col-span-1">Jurisd.</span>
          <span class="col-span-1"></span>
        </div>
        <div
          v-for="(wh, index) in withholdings"
          :key="index"
          class="grid grid-cols-12 gap-2 items-center p-2 rounded border border-default"
        >
          <div class="col-span-3">
            <USelectMenu
              v-model="wh.tax_type"
              :items="['GANANCIAS', 'IIBB', 'SUSS', 'IVA']"
              size="xs"
              class="w-full"
            />
          </div>
          <div class="col-span-2">
            <UInput v-model.number="wh.base_amount" type="number" size="xs" title="La base inicial toma el total de los comprobantes seleccionados; podés modificarla." placeholder="Base" @update:model-value="updateManualWithholdingBase(wh)" />
          </div>
          <div class="col-span-2">
            <UInput v-model.number="wh.rate" type="number" size="xs" title="Porcentaje de alícuota" placeholder="Alícuota %" @update:model-value="updateManualWithholdingRate(wh)" />
          </div>
          <div class="col-span-3">
            <UInput v-model.number="wh.withheld_amount" type="number" size="xs" :placeholder="suggestedWithheld(wh) ? `≈ ${suggestedWithheld(wh)}` : 'Importe'" title="Importe total retenido" @update:model-value="updateManualWithholdingAmount(wh)" />
          </div>
          <div class="col-span-1">
            <UBadge v-if="wh.jurisdiction_name" :label="wh.jurisdiction_name" size="xs" variant="soft" />
            <span v-else class="text-xs text-muted">—</span>
          </div>
          <div class="col-span-1 flex justify-end">
            <UButton icon="i-lucide-x" size="xs" variant="ghost" color="error" title="Quitar retención" @click="removeWithholding(index)" />
          </div>
        </div>
        <div class="flex justify-between text-sm pt-1 border-t border-default">
          <span class="text-muted">
            Bruto aplicado a comprobantes: {{ formatCurrency(totalApplied > 0 ? totalApplied : totalChecksAmount, form.currency_code) }}
          </span>
          <span class="font-medium">
            <template v-if="isMixedPayment">
              Medios combinados: {{ formatCurrency(mixedTenderTotal, form.currency_code) }} ·
              Retenciones: {{ formatCurrency(totalWithheld, form.currency_code) }} ·
              Neto a cubrir: {{ formatCurrency(netAppliedAmount, form.currency_code) }}
            </template>
            <template v-else>
              Retenciones: {{ formatCurrency(totalWithheld, form.currency_code) }} ·
              {{ isCheck ? 'Neto requerido' : form.payment_method === 'BANK_TRANSFER' ? 'Neto bancario' : form.payment_method === 'CASH' ? 'Neto de caja' : 'Neto a entregar' }}:
              {{ formatCurrency(netAppliedAmount, form.currency_code) }}
            </template>
          </span>
        </div>
        <p v-if="totalWithheld > 0" class="text-xs leading-relaxed text-muted">
          El importe aplicado es el bruto del comprobante. Las retenciones cubren una parte y el cheque o el movimiento de caja/banco debe cubrir el neto restante; no vuelven a reducir el saldo del comprobante.
        </p>
      </div>

      <UAlert
        v-if="selectedDocs.size > 0 && totalWithheld > totalApplied + 0.01"
        color="warning"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Las retenciones superan el bruto aplicado"
        :description="`Reducí las retenciones a ${formatCurrency(totalApplied, form.currency_code)} o menos para poder confirmar.`"
      />

      <div v-if="withholdingSkipped.length > 0" class="text-xs text-muted space-y-0.5">
        <div v-for="(s, i) in withholdingSkipped" :key="i">
          {{ s.tax_type }}: {{ s.reason }}
        </div>
      </div>
    </div>
    </section>

    <section v-show="paymentWizardStep === 'review'" class="rounded-xl border border-default bg-elevated/20 p-4 space-y-4 sm:p-5">
      <div class="flex items-start justify-between gap-3">
        <div><h2 class="text-lg font-semibold">{{ paymentWizardTitle }}</h2><p class="text-sm text-muted">Verificá los datos. Podés volver a cualquier paso para corregirlos.</p></div>
        <UBadge :label="props.saveOnlyWhenDirty ? (hasDraftChanges ? 'Cambios sin guardar' : 'Borrador') : 'Listo para guardar'" :color="props.saveOnlyWhenDirty && hasDraftChanges ? 'warning' : 'neutral'" variant="subtle" />
      </div>
      <div class="divide-y divide-default overflow-hidden rounded-lg border border-default">
        <div class="flex items-center justify-between gap-3 p-3"><div class="min-w-0"><p class="font-medium">{{ paymentWizardSummaryRows[0]?.value }}</p><p class="text-xs text-muted">{{ form.date }} · {{ form.currency_code }}<span v-if="form.exchange_rate"> · Cotización {{ form.exchange_rate }}</span></p></div><UButton label="Editar" icon="i-lucide-pencil" size="xs" variant="ghost" :disabled="props.loading" @click="goToPaymentWizardStep('movement')" /></div>
        <div class="flex items-center justify-between gap-3 p-3"><div class="min-w-0"><p class="text-xs text-muted">{{ isCollection ? 'Cliente' : 'Proveedor o entidad' }}</p><p class="truncate font-medium">{{ paymentWizardSummaryRows[1]?.value }}</p></div><UButton label="Editar" icon="i-lucide-pencil" size="xs" variant="ghost" :disabled="props.loading" @click="goToPaymentWizardStep(form.payment_mode === 'ADVANCE' || form.type === 'EXPENSE' ? 'movement' : 'documents')" /></div>
        <div v-if="selectedDocs.size" class="divide-y divide-default">
          <div v-for="[documentId, selection] in selectedDocs" :key="documentId" class="flex items-center justify-between gap-3 p-3"><div class="min-w-0"><p class="truncate font-medium">{{ selection.doc.document_type_description || 'Comprobante' }} · N.º {{ selection.doc.number }}</p><p class="text-xs text-muted">Queda {{ formatCurrency(remainingDocumentAmount(selection), selection.doc.currency_code) }}</p></div><p class="shrink-0 font-semibold">{{ formatCurrency(selection.amount, form.currency_code) }}</p></div>
        </div>
        <div v-else-if="form.payment_mode === 'ADVANCE' || form.type === 'EXPENSE'" class="flex items-center justify-between gap-3 p-3"><div><p class="font-medium">{{ form.payment_mode === 'ADVANCE' ? 'Movimiento a cuenta' : 'Gasto' }}</p><p v-if="form.description" class="text-xs text-muted">{{ form.description }}</p></div><p class="font-semibold">{{ formatCurrency(displayedPaymentAmount, form.currency_code) }}</p></div>
        <div class="flex items-center justify-between gap-3 p-3"><div class="min-w-0"><p class="font-medium">{{ isMixedPayment ? 'Medios combinados' : paymentMethods.find(method => method.value === form.payment_method)?.label }}</p><p class="text-xs text-muted">{{ paymentWizardInstrumentDetail }}</p></div><p class="shrink-0 font-semibold">{{ paymentWizardAmount }}</p><UButton label="Editar" icon="i-lucide-pencil" size="xs" variant="ghost" :disabled="props.loading" @click="goToPaymentWizardStep('method')" /></div>
      </div>
      <UAlert v-if="selectedDocs.size && totalApplied > 0 && checkCoverageGap > 0" color="warning" variant="subtle" icon="i-lucide-circle-alert" title="El medio no cubre todo el importe aplicado" :description="`Falta cubrir ${formatCurrency(checkCoverageGap, form.currency_code)}. Aplicá solo lo disponible o combiná medios para cubrir el resto.`">
        <template #actions><div class="flex flex-wrap gap-2"><UButton label="Aplicar solo lo disponible" size="sm" color="warning" variant="outline" :disabled="props.loading" @click="applyAvailableCheckAmount" /><UButton label="Combinar medios" size="sm" variant="ghost" :disabled="props.loading" @click="goToPaymentWizardStep('method')" /></div></template>
      </UAlert>
      <UAlert v-else-if="checkCreditBalance > 0" color="info" variant="subtle" icon="i-lucide-wallet" title="Queda un saldo a favor" :description="`El cheque supera el importe aplicado por ${formatCurrency(checkCreditBalance, form.currency_code)}.`" />
      <UAlert v-if="isCheck && [...selectedChecks.values()].some(check => check.status === 'CLEARED')" color="info" variant="subtle" icon="i-lucide-landmark" title="Se conserva la acreditación bancaria" description="Asociar estos cheques al movimiento no vuelve a registrar su acreditación." />
      <div class="grid gap-2 rounded-lg border border-default bg-default/40 p-3 text-sm sm:grid-cols-2"><p>Importe aplicado <strong class="block">{{ formatCurrency(displayedPaymentAmount, form.currency_code) }}</strong></p><p v-if="totalWithheld > 0">Retenciones <strong class="block">{{ formatCurrency(totalWithheld, form.currency_code) }}</strong></p><p v-if="totalWithheld > 0">Neto a entregar o recibir <strong class="block text-success">{{ formatCurrency(netAppliedAmount, form.currency_code) }}</strong></p><p v-if="form.description && String(form.type) !== 'EXPENSE'">Descripción <strong class="block">{{ form.description }}</strong></p></div>
    </section>

      </div>
      <aside class="hidden min-w-0 xl:block" aria-label="Resumen del movimiento">
        <UCard class="sticky top-28">
          <template #header><div class="flex items-center justify-between gap-2"><h2 class="font-semibold">Resumen</h2><UBadge :label="props.saveOnlyWhenDirty ? 'Borrador' : 'Nuevo'" color="neutral" variant="subtle" /></div></template>
          <div class="space-y-4">
            <div><p class="text-sm text-muted">Total {{ isCollection ? 'a cobrar' : 'a pagar' }}</p><p class="mt-1 text-2xl font-bold">{{ paymentWizardAmount }} <span class="text-sm font-normal text-muted">{{ form.currency_code }}</span></p></div>
            <div class="space-y-2 border-t border-default pt-3 text-sm"><div v-for="row in paymentWizardSummaryRows" :key="row.label" class="flex justify-between gap-3"><span class="text-muted">{{ row.label }}</span><span class="max-w-40 truncate text-right font-medium">{{ row.value }}</span></div></div>
            <div class="grid grid-cols-1 gap-2 border-t border-default pt-3 text-sm"><UFormField label="Fecha"><DataPicker v-model="form.date" /></UFormField><UFormField label="Moneda"><USelectMenu v-model="selectedCurrency" :items="currencyOptions" :search-input="{ placeholder: 'Buscar moneda...', icon: 'i-lucide-search' }" class="w-full min-w-0" /></UFormField></div>
            <UAlert color="info" variant="subtle" icon="i-lucide-lock-keyhole" title="Saldos al confirmar" description="Los saldos se actualizan al confirmar el movimiento." />
          </div>
        </UCard>
      </aside>
    </div>

    <UModal v-model:open="movementChangeOpen" :title="pendingMovementChange?.type ? 'Cambiar tipo de movimiento' : 'Cambiar modalidad'" @update:open="(open) => { if (!open) pendingMovementChange = null }">
      <template #body>
        <div class="space-y-4">
          <p class="text-sm text-muted">Se van a quitar las selecciones y los importes del formulario para evitar que queden asociados al movimiento nuevo. Podés cancelar y conservar todo lo que cargaste.</p>
          <div class="flex justify-end gap-2"><UButton label="Conservar datos" variant="ghost" @click="movementChangeOpen = false; pendingMovementChange = null" /><UButton label="Cambiar y limpiar" color="warning" icon="i-lucide-rotate-ccw" @click="applyMovementChange" /></div>
        </div>
      </template>
    </UModal>

    <CheckModal
      v-model:open="checkModalOpen"
      :loading="checkSaving"
      :bank-account-items="checkBankAccountItems"
      :bank-concept-items="checkAccreditationConcepts"
      :currency-items="currencyOptions"
      :forced-type="isPayment ? 'OWN' : 'THIRD_PARTY'"
      @success="handleCheckCreated"
    />

    <CreateInvoiceModal
      v-model:open="invoiceModalOpen"
      :module-code="invoiceModuleCode"
      @success="handleInvoiceCreated"
    />

    <CreateValeModal
      v-model:open="valeModalOpen"
      @success="handleValeCreated"
    />

    <!-- SESSION OPEN MODAL -->
    <UModal v-model:open="openSessionModalOpen" title="Abrir sesión de caja">
      <template #body>
        <div class="space-y-4">
          <p class="text-sm text-muted">
            Caja: <strong>{{ openingBox?.name }}</strong>
          </p>
          <UFormField label="Saldo de apertura" name="opening_balance" required>
            <UInput v-model.number="openingBalance" type="number" />
          </UFormField>
          <div class="flex justify-end gap-2 pt-4">
            <UButton label="Cancelar" variant="ghost" :disabled="openingSaving" @click="() => { openSessionModalOpen = false }" />
            <UButton label="Abrir sesión" color="success" :loading="openingSaving" :disabled="openingSaving" @click="handleOpenSession" />
          </div>
        </div>
      </template>
    </UModal>
  </form>
</template>
