import { useAuthStore } from '~/modulos/auth/auth.store'
import { useRoles } from '~/modulos/access-control/composables/useRoles'
import { usePlatformModulesStore } from '~/modulos/platform-modules/platform-modules.store'
import { useCompanyRole } from '~/composables/useCompanyRole'

export function useCashFlowAccess() {
  const auth = useAuthStore()
  const modules = usePlatformModulesStore()
  const { hasPermission } = useRoles()
  const { isOwnerOrAdmin } = useCompanyRole()
  const companyId = computed(() => auth.selectedCompany?.id)

  if (import.meta.client) {
    watch(companyId, (id) => {
      if (id) void modules.fetchEffective(id).catch(() => {})
    }, { immediate: true })
  }

  const canRead = computed(() => Boolean(companyId.value)
    && modules.loadedCompanyId === companyId.value
    && !modules.error
    && modules.enabledCodes.has('CASH_FLOW')
    && (isOwnerOrAdmin.value || hasPermission('payments.read')))
  const canSchedule = computed(() => canRead.value && (isOwnerOrAdmin.value || hasPermission('payments.update')))
  const checkingModule = computed(() => Boolean(companyId.value)
    && modules.loadedCompanyId !== companyId.value && !modules.error)
  return { companyId, canRead, canSchedule, checkingModule }
}
