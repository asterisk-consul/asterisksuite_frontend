import { useAuthStore } from '~/modulos/auth/auth.store'
export type AdvanceType = 'PAYMENT' | 'COLLECTION'
export interface AdvanceSelection { payment_id: string; amount: number }
export interface AdvanceFollowup { intent: 'AVAILABLE' | 'RESERVED' | 'REVIEW'; note?: string; review_date?: string }
export interface AdvanceContext {
  advances: Array<{ id: string; number: number; date: string; type: AdvanceType; payment_mode: 'ADVANCE' | 'NORMAL'; available: number; currency_code: string; exchange_rate?: number; usable: boolean; state: string; intent: string; note?: string; review_date?: string; factor: number | null; max_payment_amount: number }>
  documents: Array<{ id: string; number: number; pending_amount: number; currency_code: string; document_type_code: string }>
  document_eligible: boolean
  has_more: boolean
}
export const advanceMoney = (amount: number, currency: string) => `${currency} ${Number(amount).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
export const advanceStateLabel = (state: string) => ({ READY: 'Listo para asociar', WAITING: 'Esperando comprobantes', PARTIAL: 'Aplicado parcialmente', UNASSIGNED: 'Sin documentos asociados', RESERVED: 'Reservado para futuras facturas', REVIEW: 'En revisión' }[state] || state)
export const useAdvanceAssistanceService = () => {
  const base = '/api/backend/erp/advance-assistance'
  const auth = useAuthStore()
  const companyId = auth.selectedCompany?.id
  const request = <T>(path: string, options?: any): Promise<T> => {
    if (!companyId || companyId !== auth.selectedCompany?.id) return Promise.reject(new Error('La empresa cambió. Esperá a que termine la recarga antes de continuar.'))
    return $fetch<T>(path, options) as Promise<T>
  }
  return {
    context: (partyId: string, type: AdvanceType, documentId?: string, signal?: AbortSignal, includeUnassigned = false) => request<AdvanceContext>(`${base}/context`, { query: { party_id: partyId, type, document_id: documentId || undefined, include_unassigned: includeUnassigned ? 'true' : undefined }, signal }),
    followup: (id: string, body: AdvanceFollowup) => request(`${base}/payments/${id}/followup`, { method: 'PATCH', body }),
    documentAction: (id: string, advances: AdvanceSelection[], confirm: boolean) => request<any>(`${base}/documents/${id}/${confirm ? 'confirm' : 'apply'}`, { method: 'POST', body: { advances } }),
    confirmPayment: (id: string, body: { applications?: Array<{ document_id: string; amount: number }>; followup?: AdvanceFollowup }) => request(`/api/backend/payments/${id}/confirm`, { method: 'POST', body }),
    settings: () => request<{ reminders_enabled: boolean; reminder_days: number }>(`${base}/settings`),
    updateSettings: (body: { reminders_enabled: boolean; reminder_days: number }) => request(`${base}/settings`, { method: 'PATCH', body }),
  }
}
