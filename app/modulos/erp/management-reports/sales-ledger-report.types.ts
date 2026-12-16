export type SalesLedgerDateBasis = 'DOCUMENT' | 'COLLECTION'

export interface SalesLedgerReportQuery {
  company_ids: string[]
  date_from: string
  date_to: string
  date_basis?: SalesLedgerDateBasis
  apply_commissionable_products?: boolean
  search?: string
  seller?: string[]
  seller_group?: NonNullable<SalesLedgerRow['seller_group']>
  point_of_sale?: string[]
  customer?: string[]
  document_reference?: string[]
  product_name?: string[]
  company_name?: string[]
  status_search?: string[]
  category?: SalesLedgerRow['category']
}

export interface SalesLedgerProduct {
  id: string
  name: string
  variant: string | null
  sku: string | null
  quantity: number
  unit_price: number
  line_amount: number
  commissionable_snapshot: boolean | null
  commissionable_for_report: boolean | null
  commission_base_amount: number | null
  currency_code: string
}

export interface SalesLedgerInvoice {
  id: string
  reference: string
  point_of_sale: string | null
  date: string
  status: number
  total: number
  currency_code: string
  confirmed: boolean
}

export interface SalesLedgerPayment {
  id: string
  number: number
  date: string
  method: string
  reference: string | null
  description: string | null
  currency_code: string
  amount_applied: number
  applied_to: string[]
}

export interface SalesLedgerRow {
  id: string
  company_id: string
  company_name: string
  subdomain: string
  document_id: string
  category: 'ORDER' | 'INVOICE'
  document_reference: string
  point_of_sale: string | null
  date: string
  seller_name: string
  seller_group: string | null
  seller_group_name: string | null
  customer_name: string
  status: number
  currency_code: string
  total_amount: number
  commission_base_amount: number
  paid_amount: number
  credited_amount: number
  balance: number
  payment_state: 'UNPAID' | 'PARTIAL' | 'PAID'
  products: SalesLedgerProduct[]
  invoices: SalesLedgerInvoice[]
  payments: SalesLedgerPayment[]
}

export interface SalesLedgerReport {
  generated_at: string
  period: { from: string; to: string; basis: SalesLedgerDateBasis }
  criteria: Record<string, string>
  page: number
  page_size: number
  total_rows: number
  available_rows: number
  metadata?: {
    seller_group_labels: Record<string, string>
    covered_rows: number
    complete: boolean
    totals: Array<{ currency_code: string; total_amount: number; paid_amount: number }>
    commission_totals: Array<{ currency_code: string; commission_base_amount: number }>
    filter_options: Record<string, string[]>
  }
  items: SalesLedgerRow[]
}
