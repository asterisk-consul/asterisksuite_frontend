const base = '/api/backend/erp/creditors'
export const useCreditorsService = () => ({
  list: (query: Record<string, unknown>) => $fetch<any>(base, { query }),
  summary: (party_id?: string) => $fetch<any[]>(`${base}/summary`, { query: { party_id } }),
  parties: (search = '') => $fetch<any[]>(`${base}/parties`, { query: { search } }),
  simulate: (body: Record<string, unknown>) => $fetch<any>(`${base}/simulate`, { method: 'POST', body }),
  create: (body: Record<string, unknown>) => $fetch<any>(base, { method: 'POST', body }),
  get: (id: string) => $fetch<any>(`${base}/${id}`),
  activate: (id: string) => $fetch<any>(`${base}/${id}/activate`, { method: 'POST' }),
  cancel: (id: string) => $fetch<any>(`${base}/${id}/cancel`, { method: 'POST' }),
  interest: (id: string, body: Record<string, unknown>, preview = false) => $fetch<any>(`${base}/${id}/interest${preview ? '/preview' : ''}`, { method: 'POST', body }),
  payment: (id: string, body: Record<string, unknown>) => $fetch<any>(`${base}/${id}/payments`, { method: 'POST', body })
})
export const creditorMoney = (value: unknown, currency = 'ARS') => `${currency} ${Number(value ?? 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
export const creditorDate = (value: string) => value?.slice(0, 10).split('-').reverse().join('/') ?? '—'
export const creditorStatus: Record<string, string> = { SIMULATION: 'Simulación', ACTIVE: 'Registrado', CANCELLED: 'Anulado', FUNDING_PENDING: 'Ingreso pendiente', SETTLED: 'Saldado' }
