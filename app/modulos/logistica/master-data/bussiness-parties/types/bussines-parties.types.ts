// business-parties.types.ts

export type BusinessPartyType =
  | 'CREDITOR'
  | 'CUSTOMER'
  | 'SUPPLIER'
  | 'EMPLOYEE'
  | 'PARTNER'
  | 'TAX_AUTHORITY'
  | 'UTILITY'
  | 'FINANCIAL'
  | 'SERVICE_PROVIDER'

// ------------------
// BANK ACCOUNT
// ------------------
export interface PartyBankAccount {
  id?: string
  cbu: string
  alias?: string
  bank_name?: string
  account_type?: string
  currency?: string
  description?: string
  holder_name?: string
  is_default?: boolean
  active?: boolean
}

// ------------------
// LOCATION
// ------------------
export interface PartyLocation {
  id?: string
  location_id: string | null
  label?: string

  // include
  location?: {
    id: string
    address?: string
    city?: string
    province?: string
  }
}

// ------------------
// CONTACT
// ------------------
export interface PartyContact {
  id?: string
  first_name: string
  last_name: string
  role?: string
  phone?: string
  email?: string
}

// ------------------
// ENTITY
// ------------------
export interface BusinessParty {
  id: string

  type: BusinessPartyType
  name: string
  business_names?: string
  document_type?: string
  email?: string
  tax_id?: string
  vat_condition: string
  exemption_rate: number
  active?: boolean
  created_at?: string
  roles?: Array<{ id: string; role: BusinessPartyType; active: boolean }>
  customer_enabled?: boolean
  employees?: Array<{ is_salesperson: boolean }>
  partners?: Array<{ is_salesperson: boolean; partner_kind?: 'PARTNER' | 'INVESTOR' }>

  party_locations?: PartyLocation[]
  party_contacts?: PartyContact[]
  party_bank_accounts?: PartyBankAccount[]
  employee?: {
    id: string
    user_id?: string | null
    first_name?: string | null
    last_name?: string | null
    position?: string | null
    department?: string | null
    hire_date?: string | null
    salary?: string | null
    currency_code?: string | null
    is_salesperson: boolean
    default_commission_rate?: number | null
    commission_base?: 'INVOICED' | 'PAID' | null
    is_active: boolean
    user?: { id: string; name: string; email: string; active: boolean } | null
  } | null
  partner?: {
    id: string
    first_name: string
    last_name: string
    partner_kind?: 'PARTNER' | 'INVESTOR' | null
    share_percentage?: string | number | null
    share_percentage_effective_from?: string | null
    capital_contributed?: string | number | null
    is_salesperson?: boolean
    default_commission_rate?: string | number | null
    commission_base?: 'INVOICED' | 'PAID' | null
    is_active?: boolean
  } | null
}

// ------------------
// INPUTS (API) - must match backend CreateBusinessPartyDto
// ------------------
export type CreateBusinessPartyInput = {
  type: BusinessPartyType
  name: string
  business_names?: string
  document_type?: string
  email?: string
  tax_id?: string
  vat_condition?: string
  exemption_rate?: number

  active?: boolean

  // ─── Datos de persona / socio (solo cuando corresponda por tipo) ──
  first_name?: string
  last_name?: string
  partner_kind?: 'PARTNER' | 'INVESTOR'
  share_percentage?: string | null
  share_percentage_effective_from?: string | null
  capital_contributed?: string | null

  // ─── Employee labor fields (persisted on linked employee when type=EMPLOYEE) ──
  position?: string
  department?: string
  hire_date?: string
  salary?: string
  currency_code?: string
  is_salesperson?: boolean
  default_commission_rate?: number | null
  commission_base?: string
  customer_enabled?: boolean
  creditor_enabled?: boolean

  locations?: {
    location_id: string
    label?: string
  }[]

  contacts?: {
    first_name: string
    last_name: string
    role?: string
    phone?: string
    email?: string
  }[]

  bank_accounts?: {
    cbu: string
    alias?: string
    bank_name?: string
    account_type?: string
    currency?: string
    description?: string
    holder_name?: string
    is_default?: boolean
  }[]
}

export type UpdateBusinessPartyInput = Partial<CreateBusinessPartyInput>

// ------------------
// FORM
// ------------------
export interface BusinessPartyForm {
  id?: string
  type: BusinessPartyType
  roles?: Array<{ role: BusinessPartyType; active: boolean }>
  name: string
  create_user?: {
    name: string
    email: string
    password: string
    whatsapp_phone?: string
  }
  first_name?: string
  last_name?: string
  business_names?: string
  document_type?: string
  email?: string
  tax_id?: string
  vat_condition: string
  exemption_rate: number
  active?: boolean

  locations: {
    location_id: string
    label?: string
  }[]

  contacts: {
    first_name: string
    last_name: string
    role?: string
    phone?: string
    email?: string
  }[]

  bank_accounts: {
    cbu: string
    alias?: string
    bank_name?: string
    account_type?: string
    currency?: string
    description?: string
    holder_name?: string
    is_default?: boolean
  }[]

  // ─── Employee fields (optional, shown when type=EMPLOYEE) ──
  position?: string
  department?: string
  hire_date?: string
  salary?: string
  currency_code?: string
  default_commission_rate?: number
  is_salesperson?: boolean
  commission_base?: 'INVOICED' | 'PAID'
  customer_enabled?: boolean
  creditor_enabled?: boolean

  // ─── Partner fields (optional, shown when type=PARTNER) ──
  partner_kind?: 'PARTNER' | 'INVESTOR'
  share_percentage?: string
  share_percentage_effective_from?: string
  capital_contributed?: string
}
