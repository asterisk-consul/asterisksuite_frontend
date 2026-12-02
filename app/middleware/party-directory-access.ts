import { usePartyDirectoryAccess } from '~/modulos/access-control/composables/usePartyDirectoryAccess'

export default defineNuxtRouteMiddleware((to) => {
  const { canReadCustomers, canReadDirectory, canCreateCustomer, canEditCustomer, canCreateParty, canEditParty } = usePartyDirectoryAccess()
  const path = to.path.replace(/\/$/, '')
  const customers = path.startsWith('/erp/sales/customers')
  const canRead = customers ? canReadCustomers.value : canReadDirectory.value
  const isCreate = path.endsWith('/create')
  const isEdit = path.endsWith('/edit') || (!customers && path !== '/erp/stakeholders' && !isCreate)
  const canCreate = customers ? canCreateCustomer.value : canCreateParty.value
  const canEdit = customers ? canEditCustomer.value : canEditParty.value
  const canPerformAction = (!isCreate || canCreate) && (!isEdit || canEdit)

  if (!canRead || !canPerformAction) {
    return abortNavigation(createError({
      statusCode: 403,
      statusMessage: customers ? 'No tenés permiso para esta acción en Clientes.' : 'No tenés permiso para esta acción en Partes interesadas.'
    }))
  }
})
