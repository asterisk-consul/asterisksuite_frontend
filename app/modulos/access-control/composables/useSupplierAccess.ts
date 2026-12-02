import { useCompanyRole } from '~/composables/useCompanyRole'
import { useRoles } from './useRoles'

export const supplierReadPermissions = [
  'purchases.suppliers.read',
  'purchases.read',
  'documents-purchases.read',
  'documents.read',
  'purchases.quotes.read',
  'purchases.orders.read',
  'purchases.invoices.read',
  'purchases.delivery_notes.read',
  'purchases.credit_notes.read',
  'purchases.debit_notes.read',
  'purchases.receipts.read',
  'purchases.opening_balances.read'
]
export const supplierCreatePermissions = ['purchases.suppliers.create', 'business_parties.create']

export function useSupplierAccess() {
  const { isOwnerOrAdmin } = useCompanyRole()
  const { hasPermission } = useRoles()
  const canReadSuppliers = computed(() => isOwnerOrAdmin.value || supplierReadPermissions.some(hasPermission))
  const canCreateSupplier = computed(() => canReadSuppliers.value && (isOwnerOrAdmin.value || supplierCreatePermissions.some(hasPermission)))
  const canEditSupplier = computed(() => canReadSuppliers.value && (isOwnerOrAdmin.value || hasPermission('purchases.suppliers.update') || hasPermission('business_parties.update')))

  return { canReadSuppliers, canCreateSupplier, canEditSupplier }
}
