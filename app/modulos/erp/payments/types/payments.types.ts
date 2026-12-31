import type { PaymentWithholdingPayload } from '~/modulos/erp/fiscal/types/fiscal.types'

export type PaymentType = 'PAYMENT' | 'COLLECTION'

export type PaymentMode = 'NORMAL' | 'ADVANCE'

export type PaymentMethod =
  | 'CASH'
  | 'CHECK'
  | 'BANK_TRANSFER'
  | 'MIXED'
  | 'CREDIT_CARD'
  | 'DEBIT_CARD'
  | 'VIRTUAL_WALLET'
  | 'PAYROLL_DEDUCTION'
  | 'ACCOUNT_CREDIT'

export type PaymentStatus = 'DRAFT' | 'CONFIRMED' | 'PAID' | 'REVERSED' | 'CANCELLED'

export interface PaymentDocument {
  id: string
  payment_id: string
  document_id: string
  amount_applied: number | string
  document?: {
    id: string
    number: number
    total: number | string
    paid_amount?: number | string
    party_id: string | null
    date: string
    currency_code: string
    exchange_rate?: number | string | null
    rate_type?: string | null
    document_types?: {
      id?: string
      code: string
      description: string
      category?: string | null
      system_modules?: { code: string } | null
    } | null
  }
}

export interface PaymentObligationSummary {
  id: string
  payment_id: string
  period_key: string
  description: string
  amount: number | string | null
  estimated_amount: number | string
  currency_code: string
  due_date: string
  reference?: string | null
}

export interface PaymentCheckSummary {
  id: string
  check_number: string
  bank_name?: string | null
  issuer_name?: string | null
  amount: number | string
  currency_code: string
  due_date?: string | null
  is_own: boolean
  status?: string
}

export interface Payment {
  creditor_loan_payment?: { loan_id: string; purpose: string; loan: { id: string; name: string; party: { id: string; name: string } } } | null
  id: string
  source_kind?: 'PARTNER_VALE'
  source_id?: string
  source_description?: string | null
  number: number
  type: PaymentType
  date: string
  party_id?: string | null
  party_type?: string | null
  source_document_id?: string | null
  source_document?: {
    id: string
    number: number
    date: string
    total: number | string
    currency_code: string | null
    document_types?: { description?: string | null; code?: string | null } | null
  } | null
  payment_method: PaymentMethod
  tenders?: PaymentTenderInput[]
  amount: number
  currency_code: string
  exchange_rate?: number | null
  rate_type?: string | null
  converted_amount?: number | null
  exchange_note?: string | null
  description?: string | null
  reference?: string | null
  bank_account_id?: string | null
  cash_box_id?: string | null
  bank_account_company_id?: string | null
  bank_account_external_id?: string | null
  cash_box_company_id?: string | null
  cash_box_external_id?: string | null
  intercompany_companies?: Array<{ id: string; name: string }>
  account_id?: string | null
  credit_card_id?: string | null
  installments_total?: number
  card_authorization?: string | null
  expected_clearing_date?: string | null
  credit_card_transactions?: any[]
  account?: { id: string; code: string; name: string; account_type: string } | null
  party?: { id: string; name: string } | null
  bank_account?: {
    id: string; name: string; bank_name: string; account_number?: string | null
    cbu?: string | null; alias?: string | null; currency_code: string
  } | null
  cash_box?: { id: string; name: string; type: string; currency_code?: string | null } | null
  payment_allocations?: Array<{
    amount_applied: number
    check: PaymentCheckSummary
  }>
  checks?: PaymentCheckSummary[]
  check_ids?: string[]
  status: PaymentStatus
  payment_mode?: PaymentMode

  created_at?: string
  updated_at?: string
  deleted_at?: string | null
  created_by?: string | null
  confirmed_at?: string | null
  confirmed_by?: string | null
  payment_date?: string | null
  creator?: { name: string; email: string } | null

  documents?: PaymentDocument[]
  obligations?: PaymentObligationSummary[]
}

export interface RelatedDocumentPayment {
  id: string
  number: number
  type: PaymentType
  date: string
  payment_method: PaymentMethod
  amount: number | string
  amount_applied: number | string
  currency_code: string
  status: PaymentStatus
  description?: string | null
  reference?: string | null
}

export interface CreatePaymentDocumentInput {
  document_id: string
  amount_applied: number
}

export interface CreatePaymentCheckInput {
  check_id: string
  amount_applied: number
}

export interface CreatePaymentObligationInput {
  obligation_id: string
  amount_applied: number
}

export interface CreatePaymentBankChargeInput {
  bank_concept_id: string
  nature?: 'DEBIT' | 'CREDIT'
  base_amount: number
  percentage?: number
  tax_amount?: number
  total_amount: number
  reference?: string
  retention?: {
    jurisdiction?: string
    tax_code?: string
    certificate_number?: string
    period?: string
  }
}

export interface PaymentTenderInput {
  method: 'CASH' | 'BANK_TRANSFER' | 'CHECK'
  amount: number
  cash_box?: { id: string; name: string; type?: string; currency_code?: string | null } | null
  bank_account?: { id: string; name: string; bank_name: string; account_number?: string | null; currency_code?: string | null } | null
  cash_box_id?: string
  bank_account_id?: string
  cash_box_company_id?: string
  cash_box_external_id?: string
  bank_account_company_id?: string
  bank_account_external_id?: string
}

export interface CreatePaymentInput {
  withholding_remittance_id?: string
  type: PaymentType
  payment_mode?: PaymentMode
  date: string
  party_id?: string
  party_type?: string
  payment_method: Exclude<PaymentMethod, 'ACCOUNT_CREDIT'>
  tenders?: PaymentTenderInput[]
  amount: number
  currency_code: string
  exchange_rate?: number
  rate_type?: string
  converted_amount?: number
  exchange_note?: string
  description?: string
  reference?: string
  bank_account_id?: string
  cash_box_id?: string
  bank_account_company_id?: string
  bank_account_external_id?: string
  cash_box_company_id?: string
  cash_box_external_id?: string
  account_id?: string
  credit_card_id?: string
  installments_total?: number
  card_authorization?: string
  expected_clearing_date?: string
  check_ids?: string[]
  checks?: CreatePaymentCheckInput[]
  documents?: CreatePaymentDocumentInput[]
  obligations?: CreatePaymentObligationInput[]
  withholdings?: PaymentWithholdingPayload[]
  bank_charges?: CreatePaymentBankChargeInput[]
  status?: PaymentStatus
}

export interface UpdatePaymentInput extends Partial<Omit<CreatePaymentInput, 'type'>> {}

export interface ApplyAdvanceInput {
  applications?: Array<{
    document_id: string
    amount: number
  }>
  /** Forma individual conservada para compatibilidad con clientes anteriores. */
  document_id?: string
  amount?: number
}

export interface AdvanceAvailable {
  id: string
  number: number
  date: string
  amount: number
  available: number
  currency_code: string
  party_id: string | null
  party_name: string | null
}
