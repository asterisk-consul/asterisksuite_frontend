export interface CashFlowEvent {
  id: string
  source_type: string
  source_id: string | null
  title: string
  detail: string | null
  party_name: string | null
  date: string | null
  direction: 'IN' | 'OUT'
  amount: number
  currency_code: string
  certainty: 'COMMITTED' | 'ESTIMATED' | 'UNDATED'
  href: string | null
}

export interface CashFlowData {
  period: { from: string; to: string }
  accounts: Array<{ id: string; name: string; type: 'BANK' | 'CASH'; currency_code: string; balance: number }>
  totals: Array<{ currency_code: string; opening_balance: number; expected_incoming: number; expected_outgoing: number; projected_balance: number }>
  daily: Record<string, Record<string, { incoming: number; outgoing: number; projected_balance: number }>>
  events: CashFlowEvent[]
  limits: { undated_open_documents: number; max_period_days: number; limited_sources: boolean }
}

export interface CashFlowCommitment {
  date: string | null
  remind: boolean
  managed_by_obligation: boolean
}

export interface CashFlowCommitmentAlert {
  id: string
  title: string
  date: string
  direction: 'IN' | 'OUT'
  party_name: string | null
  amount: number
  currency_code: string
  href: string
}

const base = '/api/backend/erp/treasury/cash-flow'
export const useCashFlowService = () => ({
  get: (from: string, to: string) => $fetch<CashFlowData>(base, { query: { from, to } }),
  getCommitment: (id: string) => $fetch<CashFlowCommitment>(`${base}/documents/${id}/commitment`),
  saveCommitment: (id: string, body: Pick<CashFlowCommitment, 'date' | 'remind'>) =>
    $fetch<CashFlowCommitment>(`${base}/documents/${id}/commitment`, { method: 'PUT', body }),
  getCommitmentAlerts: () => $fetch<CashFlowCommitmentAlert[]>(`${base}/commitment-alerts`)
})
