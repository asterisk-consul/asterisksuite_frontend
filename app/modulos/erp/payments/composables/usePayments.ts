import { computed } from 'vue'
import { usePaymentsStore } from '../store/payments.store'

import type {
  Payment,
  PaymentStatus,
  CreatePaymentInput,
  UpdatePaymentInput,
  ApplyAdvanceInput,
  AdvanceAvailable
} from '~/modulos/erp/payments/types/payments.types'

import type { PendingDocument, AvailableCheck, CreateCheckInput } from '~/modulos/erp/payments/service/payments.service'

export function usePayments() {
  const store = usePaymentsStore()

  // =========================
  // INIT
  // =========================

  const init = async (params?: {
    party_id?: string
    type?: string
    payment_method?: string
    status?: PaymentStatus
  }) => {
    await store.fetchAll(params)
  }

  // =========================
  // ACTIONS
  // =========================

  const create = async (payload: CreatePaymentInput) => store.create(payload)

  const update = async (id: string, payload: UpdatePaymentInput) => store.update(id, payload)

  const updateFinalizedFinancialDetails = (id: string, payload: { rate_only?: boolean; account_id?: string | null; party_id?: string | null; withholdings?: NonNullable<UpdatePaymentInput['withholdings']>; exchange_rate?: number | null; rate_type?: string | null }) => store.updateFinalizedFinancialDetails(id, payload)

  const remove = async (id: string) => store.remove(id)

  const reverse = async (id: string, checkAction?: 'RETURN_TO_PORTFOLIO' | 'CANCEL') => store.reverse(id, checkAction)

  const reopenAsDraft = async (id: string) => store.reopenAsDraft(id)

  const confirm = async (id: string) => store.confirm(id)

  const markAsPaid = async (id: string) => store.markAsPaid(id)

  const reject = async (id: string) => store.reject(id)

  const fetchPendingSalesDocuments = async (partyId?: string) => store.fetchPendingSalesDocuments(partyId)

  const fetchPendingPurchaseDocuments = async (partyId?: string) => store.fetchPendingPurchaseDocuments(partyId)

  const fetchAvailableOwnChecks = async () => store.fetchAvailableOwnChecks()

  const fetchAvailableCustomerChecks = async () => store.fetchAvailableCustomerChecks()
  const fetchAvailableCollectionChecks = async () => store.fetchAvailableCollectionChecks()
  const fetchAvailablePaymentChecks = async () => store.fetchAvailablePaymentChecks()

  // Refresca ambas listas de cartera (propios + terceros)
  const fetchAvailableChecks = async () => {
    await Promise.all([
      store.fetchAvailableOwnChecks(),
      store.fetchAvailableCustomerChecks(),
      store.fetchAvailableCollectionChecks(),
      store.fetchAvailablePaymentChecks()
    ])
  }

  const createLightCheck = async (data: CreateCheckInput) => store.createLightCheck(data)

  const applyAdvance = async (paymentId: string, data: ApplyAdvanceInput) => store.applyAdvance(paymentId, data)

  const removeAdvanceApplication = async (paymentId: string, documentId: string) => store.removeAdvanceApplication(paymentId, documentId)

  const fetchAdvanceAvailable = async (partyId?: string) => store.fetchAdvanceAvailable(partyId)

  // =========================
  // COMPUTED
  // =========================

  const payments = computed(() => store.items)
  const pendingSalesDocuments = computed(() => store.pendingSalesDocuments)
  const pendingPurchaseDocuments = computed(() => store.pendingPurchaseDocuments)
  const availableOwnChecks = computed(() => store.availableOwnChecks)
  const availableCustomerChecks = computed(() => store.availableCustomerChecks)
  const availableCollectionChecks = computed(() => store.availableCollectionChecks)
  const availablePaymentChecks = computed(() => store.availablePaymentChecks)

  const paymentsByType = computed(() => ({
    payments: store.items.filter((p) => p.type === 'PAYMENT'),
    collections: store.items.filter((p) => p.type === 'COLLECTION')
  }))

  // =========================
  // HELPERS
  // =========================

  const findById = (id: string) => store.items.find((p) => p.id === id)

  const getPayment = async (id: string) => {
    const local = findById(id)
    if (local) return local
    return await store.fetchOne(id)
  }

  // =========================
  // RETURN
  // =========================

  return {
    // state
    payments,
    current: computed(() => store.current),
    pendingSalesDocuments,
    pendingPurchaseDocuments,
    availableOwnChecks,
    availableCustomerChecks,
    availableCollectionChecks,
    availablePaymentChecks,
    fetchAvailableCollectionChecks,
    fetchAvailablePaymentChecks,
    fetchAvailableChecks,
    loading: computed(() => store.loading),

    // computed
    paymentsByType,

    // helpers
    findById,
    getPayment,

    // actions
    init,
    create,
    update,
    updateFinalizedFinancialDetails,
    remove,
    reverse,
    reopenAsDraft,
    confirm,
    markAsPaid,
    reject,
    fetchPendingSalesDocuments,
    fetchPendingPurchaseDocuments,
    fetchAvailableOwnChecks,
    fetchAvailableCustomerChecks,
    createLightCheck,
    applyAdvance,
    removeAdvanceApplication,
    fetchAdvanceAvailable,
    fetchOne: store.fetchOne
  }
}
