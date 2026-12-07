import type {
  CurrentAccount,
  CurrentAccountEntry,
  CreateCurrentAccountEntryInput,
  CurrentAccountStatement,
  UsdAccountBalance,
  UsdAccountStatement
} from '~/modulos/erp/current-accounts/types/current-accounts.types'

const urlBase = '/api/backend/current-accounts'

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

  return {
    addEntry,
    registerWithholdings,
    findByParty,
    getEntries,
    getStatement,
    getUsdStatement,
    getUsdBalances,
    getBalance,
    deleteOpeningBalance,
    deleteManualAdjustment,
    findActive,
    findAll
  }
}
