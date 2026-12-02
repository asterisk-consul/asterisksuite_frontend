import { useSupplierAccess } from '~/modulos/access-control/composables/useSupplierAccess'

export default defineNuxtRouteMiddleware((to) => {
  const { canReadSuppliers, canCreateSupplier, canEditSupplier } = useSupplierAccess()
  const path = to.path.replace(/\/$/, '')
  const allowed = path.endsWith('/create')
    ? canCreateSupplier.value
    : path.endsWith('/edit')
      ? canEditSupplier.value
      : canReadSuppliers.value

  if (!allowed) {
    return abortNavigation(createError({
      statusCode: 403,
      statusMessage: 'No tenés permiso para acceder a proveedores.'
    }))
  }
})
