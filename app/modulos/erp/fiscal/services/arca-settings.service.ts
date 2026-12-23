export interface ArcaPointOfSale {
  number: number
  emissionType: string
}

export interface ArcaSettings {
  configured: boolean
  invoice_tests_enabled?: boolean
  company_cuit?: string | null
  issuer_cuit: string | null
  environment: 'HOMOLOGATION' | 'PRODUCTION'
  pending_certificate?: boolean
  pending_cuit?: string | null
  pending_alias?: string | null
  point_of_sale: number | null
  certificate_subject: string | null
  certificate_serial: string | null
  certificate_valid_to: string | null
  points_of_sale: ArcaPointOfSale[]
  last_test_status: 'NOT_TESTED' | 'READY' | 'ERROR'
  last_test_message: string | null
  last_tested_at: string | null
  simulation_enabled: boolean
  simulated?: boolean
}

const apiFetch = <T>(request: string, options?: any): Promise<T> =>
  ($fetch as unknown as (request: string, options?: any) => Promise<T>)(request, options)

const endpoint = '/api/backend/erp/arca/settings'
const suffix = (production: boolean) => production ? '?environment=PRODUCTION' : ''

export interface ArcaNumbering {
  point_of_sale: number
  voucher_type: number
  last_number: number
}

export interface ArcaInvoicePreview {
  enabled: boolean
  error?: string | null
  hash?: string
  preview?: { issuer: string, recipient: string, point: number, letter: string, total: number, tax: number } | null
  result?: {
    status: 'PENDING' | 'APPROVED' | 'REJECTED'
    issuer_cuit: string
    point_of_sale: number
    number: number
    cae: string | null
    expires_at: string | null
    message: string | null
  } | null
}

const testInvoices = '/api/backend/erp/arca/homologation/invoices'
export const ArcaSettingsService = {
  enableInvoiceTests: (enabled: boolean) => apiFetch<ArcaSettings>(testInvoices, { method: 'PATCH', body: { enabled } }),
  previewInvoice: (id: string) => apiFetch<ArcaInvoicePreview>(testInvoices + '/' + id),
  testInvoice: (id: string, hash: string, action: 'submit' | 'consult') =>
    apiFetch<NonNullable<ArcaInvoicePreview['result']>>(testInvoices + '/' + id, { method: 'POST', body: { hash, action }, retry: 0 }),
  voucherTypes: (production: boolean) => apiFetch<Array<{ label: string, value: number }>>(
    endpoint + '/voucher-types' + suffix(production), { method: 'POST' }),
  lastAuthorized: (production: boolean, point: number, type: number) => apiFetch<ArcaNumbering>(
    endpoint + '/last-authorized' + suffix(production),
    { method: 'POST', body: { point_of_sale: point, voucher_type: type } }),
  registeredVeps: (numbers: string[]) => apiFetch<Array<{ vep_number: string, status: string, paid_at: string | null }>>(
    endpoint + '/veps/registered', { method: 'POST', body: { numbers } }),
  get: (production = false) => apiFetch<ArcaSettings>(endpoint + suffix(production)),
  generateRequest: (cuit: string, alias: string, production: boolean) => apiFetch<{ request: string }>(endpoint + (production ? '/production/request' : '/homologation/request'), { method: 'POST', body: { cuit, alias } }),

  saveCredentials(issuerCuit: string, certificate: File, privateKey: File | null, production = false) {
    const body = new FormData()
    body.append('issuer_cuit', issuerCuit)
    body.append('certificate', certificate)
    if (privateKey) body.append('private_key', privateKey)
    return apiFetch<ArcaSettings>(`${endpoint}/credentials` + suffix(production), { method: 'POST', body })
  },

  test: (production = false) => apiFetch<ArcaSettings>(`${endpoint}/test` + suffix(production), { method: 'POST' }),

  simulateTest: () => apiFetch<ArcaSettings>(`${endpoint}/simulate-test`, { method: 'POST' }),

  selectPointOfSale(pointOfSale: number | null, production = false) {
    return apiFetch<ArcaSettings>(`${endpoint}/point-of-sale` + suffix(production), {
      method: 'PATCH',
      body: { point_of_sale: pointOfSale }
    })
  }
}
