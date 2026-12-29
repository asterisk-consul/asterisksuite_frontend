const base = '/api/backend/erp/creditors'
export const useCreditorsService = () => ({
  list: (query: Record<string, unknown>) => $fetch<any>(base, { query }),
  summary: (party_id?: string, currency_view: 'native' | 'USD' = 'native', hide_settled = true) => $fetch<any[]>(`${base}/summary`, { query: { party_id, currency_view, hide_settled } }),
  parties: (search = '') => $fetch<any[]>(`${base}/parties`, { query: { search } }),
  simulate: (body: Record<string, unknown>) => $fetch<any>(`${base}/simulate`, { method: 'POST', body }),
  create: (body: Record<string, unknown>) => $fetch<any>(base, { method: 'POST', body }),
  get: (id: string, currency_view: 'native' | 'USD' = 'native') => $fetch<any>(`${base}/${id}`, { query: { currency_view } }),
  activate: (id: string, body: Record<string, unknown> = {}) => $fetch<any>(`${base}/${id}/activate`, { method: 'POST', body }),
  cancel: (id: string) => $fetch<any>(`${base}/${id}/cancel`, { method: 'POST' }),
  interest: (id: string, body: Record<string, unknown>, preview = false) => $fetch<any>(`${base}/${id}/interest${preview ? '/preview' : ''}`, { method: 'POST', body }),
  adjustment: (id: string, body: Record<string, unknown>, preview = false) => $fetch<any>(`${base}/${id}/adjustments${preview ? '/preview' : ''}`, { method: 'POST', body }),
  payment: (id: string, body: Record<string, unknown>) => $fetch<any>(`${base}/${id}/payments`, { method: 'POST', body })
})
export const creditorMoney = (value: unknown, currency = 'ARS') => {
  const amount = Number(value ?? 0)
  const code = String(currency || 'ARS').toUpperCase()
  try {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount)
  } catch {
    return `${code} ${amount.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
}
export const creditorDate = (value: string) => value?.slice(0, 10).split('-').reverse().join('/') ?? '—'
export const creditorStatus: Record<string, string> = { SIMULATION: 'Simulación', ACTIVE: 'Registrado', CANCELLED: 'Anulado', FUNDING_PENDING: 'Ingreso pendiente', SETTLED: 'Saldado' }
