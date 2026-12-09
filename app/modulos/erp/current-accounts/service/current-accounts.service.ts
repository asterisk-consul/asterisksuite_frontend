import type {
  CurrentAccount,
  CurrentAccountEntry,
  CreateCurrentAccountEntryInput,
  CurrentAccountStatement,
  UsdAccountBalance,
  UsdAccountStatement
} from '~/modulos/erp/current-accounts/types/current-accounts.types'

const urlBase = '/api/backend/current-accounts'

export interface SmallBalanceLimit {
  currency_code: string
  max_remaining_percent: number
  max_amount: number
  active: boolean
}

export interface SmallBalanceCandidate {
  id: string
  number: number
  date: string
  currency_code: string
  document_type_code: string
  document_type_description: string
  description?: string | null
  total: number
  paid_amount: number
  credited_amount: number
  adjusted_amount: number
  pending_amount: number
  pending_base_amount: number | null
  max_remaining_percent: number
  max_amount: number
}

export interface DocumentAdjustment {
  id: string
  amount: number | string
  currency_code: string
  date: string
  reason: string
  linked_to_account: boolean
}

export interface UnallocatedWithholding {
  id: string
  tax_type: string
  withheld_amount: number | string
  currency_code: string
  exchange_rate: number | string | null
  date: string
  certificate_number: string | null
  payment_id: string | null
  payment_number: number | null
}

export const useCurrentAccountsService = () => {
  const addEntry = (data: CreateCurrentAccountEntryInput) => {
    return $fetch<CurrentAccountEntry>(`${urlBase}/entries`, {
      method: 'POST',
      body: data
    })
  }

  const registerWithholdings = (partyId: string, data: Record<string, any>) => {
    return $fetch(`${urlBase}/party/${partyId}/withholdings`, {
      method: 'POST',
      body: data
    })
  }

  const getUnallocatedWithholdings = (partyId: string) =>
    $fetch<UnallocatedWithholding[]>(`${urlBase}/party/${partyId}/unallocated-withholdings`)

  const applyExistingWithholdings = (partyId: string, body: { document_id: string; withholding_ids: string[] }) =>
    $fetch<{ document: { id: string; number: number; currency_code: string }; applied_amount: number; remaining_amount: number }>(
      `${urlBase}/party/${partyId}/apply-existing-withholdings`, { method: 'POST', body },
    )

  const findByParty = (partyId: string) => {
    return $fetch<CurrentAccount[]>(`${urlBase}/party/${partyId}`)
  }

  const getEntries = (partyId: string) => {
    return $fetch<CurrentAccountEntry[]>(`${urlBase}/party/${partyId}/entries`)
  }

  const getStatement = (partyId: string) => {
    return $fetch<CurrentAccountStatement>(`${urlBase}/party/${partyId}/statement`)
  }

  const getUsdStatement = (partyId: string) =>
    $fetch<UsdAccountStatement>(`${urlBase}/party/${partyId}/statement-usd`)

  const getUsdBalances = () => $fetch<UsdAccountBalance[]>(`${urlBase}/usd-balances`)

  const getBalance = (partyId: string) => {
    return $fetch<{ currency_code: string; balance: number }>(`${urlBase}/party/${partyId}/balance`)
  }

  const deleteOpeningBalance = (partyId: string) => {
    return $fetch<{ success: boolean; balance: number }>(`${urlBase}/party/${partyId}/opening-balance`, {
      method: 'DELETE'
    })
  }

  const deleteManualAdjustment = (partyId: string, entryId: string) => {
    return $fetch<{ success: boolean; balance: number }>(`${urlBase}/party/${partyId}/entries/${entryId}`, {
      method: 'DELETE'
    })
  }

  const findActive = () => {
    return $fetch<CurrentAccount[]>(`${urlBase}/active`, {
      method: 'GET',
    })
  }

  const findAll = (params?: { party_type?: string; balance_filter?: string }) => {
    return $fetch<CurrentAccount[]>(urlBase, {
      method: 'GET',
      query: params,
    })
  }

  const getSmallBalanceLimits = () => $fetch<SmallBalanceLimit[]>(`${urlBase}/small-balance-limits`)

  const upsertSmallBalanceLimit = (currencyCode: string, body: Omit<SmallBalanceLimit, 'currency_code'>) =>
    $fetch<SmallBalanceLimit>(`${urlBase}/small-balance-limits/${encodeURIComponent(currencyCode)}`, { method: 'PATCH', body })

  const getSmallBalanceCandidates = (partyId: string) =>
    $fetch<SmallBalanceCandidate[]>(`${urlBase}/party/${partyId}/small-balance-candidates`)

  const correctBalanceWithDocuments = (partyId: string, body: {
    expected_balance: number
    target_balance: number
    date: string
    reason: string
    documents: Array<{ document_id: string; expected_amount: number; expected_base_amount: number }>
  }) => $fetch<{ balance: number; document_count: number }>(`${urlBase}/party/${partyId}/balance-correction-with-documents`, { method: 'POST', body })

  const listDocumentAdjustments = (documentId: string) =>
    $fetch<DocumentAdjustment[]>(`${urlBase}/documents/${documentId}/balance-adjustments`)

  const reverseDocumentOnlyAdjustment = (documentId: string, adjustmentId: string) =>
    $fetch(`${urlBase}/documents/${documentId}/balance-adjustments/${adjustmentId}`, { method: 'DELETE' })

  const closeSmallDocumentBalance = (partyId: string, body: { document_id: string; date: string; reason: string; expected_amount: number }) =>
    $fetch<{ adjusted_amount: number; document: { id: string; number: number; currency_code: string } }>(
      `${urlBase}/party/${partyId}/close-small-document-balance`, { method: 'POST', body },
    )

  return {
    addEntry,
    registerWithholdings,
    getUnallocatedWithholdings,
    applyExistingWithholdings,
    findByParty,
    getEntries,
    getStatement,
    getUsdStatement,
    getUsdBalances,
    getBalance,
    deleteOpeningBalance,
    deleteManualAdjustment,
    findActive,
    findAll,
    getSmallBalanceLimits,
    upsertSmallBalanceLimit,
    getSmallBalanceCandidates,
    correctBalanceWithDocuments,
    listDocumentAdjustments,
    reverseDocumentOnlyAdjustment,
    closeSmallDocumentBalance,
  }
}
