import { useAuthStore } from '~/modulos/auth/auth.store'
import { useRolesStore } from '~/modulos/access-control/stores/roles.store'
import { resolvePlatformModuleForRoute } from '~/modulos/platform-modules/platform-module-routes'
import { usePlatformModulesStore } from '~/modulos/platform-modules/platform-modules.store'

export default defineNuxtRouteMiddleware(async (to) => {
  if (to.path === '/module-unavailable') return

  const moduleCode = resolvePlatformModuleForRoute(to.path)
  if (!moduleCode) return

  // Captura la instancia de esta aplicación antes de cualquier await (también en SSR).
  const pinia = usePinia()
  const auth = useAuthStore(pinia)
  const store = usePlatformModulesStore(pinia)
  const roles = useRolesStore(pinia)
  const hostname = useRequestURL().hostname
  await auth.init()
  if (!auth.selectedCompany) {
    auth.autoSelectByHostname(hostname)
  }
  const companyId = auth.selectedCompany?.id
  if (!companyId) return

  try {
    await store.fetchEffective(companyId)
  } catch {
    return
  }

  if (to.path.replace(/\/$/, '') === '/erp/tasks') {
    const crmEnabled = store.hasModule('CRM')
    let lacksTaskReadPermission = false
    if (crmEnabled && auth.selectedCompany?.role !== 'OWNER') {
      try {
        const permissions = await roles.fetchMyPermissionsIfNeeded(companyId, auth.user?.id)
        lacksTaskReadPermission = !!permissions && !permissions.permissions.includes('tasks.read')
      } catch {
        // Un error de carga no confirma que falte el permiso. La API valida el acceso.
      }
    }
    if (!crmEnabled || lacksTaskReadPermission) {
      try {
        const hasSharedTasks = await $fetch<boolean>('/api/backend/erp/tasks/shared/available')
        if (hasSharedTasks) return navigateTo('/erp/tasks/shared')
      } catch {
        // Sin una tarea compartida explícita, se mantiene el bloqueo normal del CRM.
      }
    }
  }

  if (!store.hasModule(moduleCode)) {
    return navigateTo({
      path: '/module-unavailable',
      query: { module: moduleCode, from: to.fullPath }
    })
  }
})
