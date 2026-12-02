import { useCompanyRole } from '~/composables/useCompanyRole'
import { useRoles } from './useRoles'

export const customerReadPermissions = ['sales.customers.read', 'business_parties.read']
export const customerCreatePermissions = ['sales.customers.create', 'business_parties.create']

export function usePartyDirectoryAccess() {
  const { isOwnerOrAdmin } = useCompanyRole()
  const { hasPermission } = useRoles()
  const canReadCustomers = computed(() => isOwnerOrAdmin.value || customerReadPermissions.some(hasPermission))

  return {
    canReadCustomers,
    canCreateCustomer: computed(() => canReadCustomers.value && (isOwnerOrAdmin.value || customerCreatePermissions.some(hasPermission))),
    canEditCustomer: computed(() => canReadCustomers.value && (isOwnerOrAdmin.value || hasPermission('sales.customers.update') || hasPermission('business_parties.update'))),
    canReadDirectory: computed(() => isOwnerOrAdmin.value || hasPermission('business_parties.read')),
    canCreateParty: computed(() => isOwnerOrAdmin.value || hasPermission('business_parties.create')),
    canEditParty: computed(() => isOwnerOrAdmin.value || hasPermission('business_parties.update'))
  }
}
