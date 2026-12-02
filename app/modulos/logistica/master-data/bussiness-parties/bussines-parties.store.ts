import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { useAuthStore } from '~/modulos/auth/auth.store'
import { useRolesStore } from '~/modulos/access-control/stores/roles.store'
import { usePartyDirectoryAccess } from '~/modulos/access-control/composables/usePartyDirectoryAccess'
import { useSupplierAccess } from '~/modulos/access-control/composables/useSupplierAccess'
import { useBusinessPartiesService } from '~/modulos/logistica/master-data/bussiness-parties/bussines-parties.service'
import type {
  BusinessParty,
  CreateBusinessPartyInput,
  UpdateBusinessPartyInput
} from '~/modulos/logistica/master-data/bussiness-parties/types/bussines-parties.types'

export const useBusinessPartiesStore = defineStore('businessParties', () => {
  const service = useBusinessPartiesService()
  const authStore = useAuthStore()
  const roles = useRolesStore()
  const { canReadCustomers, canReadDirectory } = usePartyDirectoryAccess()
  const { canReadSuppliers } = useSupplierAccess()

  const CACHE_VERSION = 1
  const CACHE_PREFIX = 'asterisk:business-parties'
  const FRESH_FOR_MS = 5 * 60 * 1000
  const MAX_CACHE_AGE_MS = 7 * 24 * 60 * 60 * 1000

  const items = ref<BusinessParty[]>([])
  const current = ref<BusinessParty | null>(null)
  const loading = ref(false)
  const refreshing = ref(false)
  const usingCache = ref(false)
  const refreshFailed = ref(false)
  const lastUpdatedAt = ref<number | null>(null)
  const error = ref<string | null>(null)
  const errors = ref<Record<string, string>>({})

  const currentCompanyId = ref<string | null>(null)
  let fetchPromise: Promise<BusinessParty[]> | null = null
  let cacheGeneration = 0

  type CachedParties = {
    version: number
    savedAt: number
    items: BusinessParty[]
  }

  const accessScope = computed(() => {
    if (!roles.myPermissions && authStore.selectedCompany?.role !== 'OWNER' && authStore.selectedCompany?.role !== 'ADMIN') return null
    if (!canReadDirectory.value) {
      if (canReadCustomers.value) return canReadSuppliers.value ? 'commercial' : 'customers'
      if (roles.myPermissions?.permissions.includes('purchases.suppliers.read')) return 'suppliers'
    }
    return canReadSuppliers.value ? 'all' : 'without-suppliers'
  })

  const resolveCacheContext = () => {
    const companyId = authStore.selectedCompany?.id
      || (import.meta.client ? localStorage.getItem('selectedCompanyId') : null)
    const userId = authStore.user?.id
    if (!companyId || !userId) return null
    return `${companyId}:${userId}:${accessScope.value ?? 'pending'}`
  }

  const cacheKey = (companyId: string) => `${CACHE_PREFIX}:${companyId}`

  const persistCache = () => {
    if (!import.meta.client || !currentCompanyId.value || !accessScope.value) return

    try {
      const payload: CachedParties = {
        version: CACHE_VERSION,
        savedAt: Date.now(),
        items: items.value
      }
      localStorage.setItem(cacheKey(currentCompanyId.value), JSON.stringify(payload))
      lastUpdatedAt.value = payload.savedAt
    } catch {
      // El almacenamiento puede estar deshabilitado o lleno. La carga online sigue funcionando.
    }
  }

  const hydrateCache = (companyId: string) => {
    if (!import.meta.client || !accessScope.value) return false

    try {
      const raw = localStorage.getItem(cacheKey(companyId))
      if (!raw) return false

      const cached = JSON.parse(raw) as CachedParties
      const isValid = cached.version === CACHE_VERSION
        && Array.isArray(cached.items)
        && Date.now() - cached.savedAt <= MAX_CACHE_AGE_MS

      if (!isValid) {
        localStorage.removeItem(cacheKey(companyId))
        return false
      }

      items.value = cached.items
      lastUpdatedAt.value = cached.savedAt
      usingCache.value = true
      return true
    } catch {
      localStorage.removeItem(cacheKey(companyId))
      return false
    }
  }

  const prepareCompany = () => {
    const companyId = resolveCacheContext()

    if (currentCompanyId.value !== companyId) {
      cacheGeneration += 1
      currentCompanyId.value = companyId
      items.value = []
      current.value = null
      lastUpdatedAt.value = null
      usingCache.value = false
      loading.value = false
      refreshing.value = false
      fetchPromise = null
      if (companyId) hydrateCache(companyId)
    }

    return companyId
  }

  watch(resolveCacheContext, () => { prepareCompany() })

  const invalidateCache = () => {
    const companyId = prepareCompany()
    if (!companyId) return

    // RR. HH. también crea/edita la ficha común mediante sus propios endpoints.
    // Evitamos que Terceros reutilice una copia local anterior al cambio.
    lastUpdatedAt.value = null
    usingCache.value = false
    refreshFailed.value = false
    cacheGeneration += 1
    fetchPromise = null
    loading.value = false
    refreshing.value = false

    if (import.meta.client) {
      try {
        localStorage.removeItem(cacheKey(companyId))
      } catch {
        // La siguiente carga igualmente consulta al servidor.
      }
    }
  }

  // =========================
  // COMPUTEDS
  // =========================
  const activeItems = computed(() =>
    items.value.filter((i) => i.active !== false)
  )

  const clients = computed(() => items.value.filter((i) =>
    i.type === 'CUSTOMER' || i.roles?.some(role => role.role === 'CUSTOMER' && role.active)
  ))

  const suppliers = computed(() =>
    items.value.filter((i) => i.type === 'SUPPLIER')
  )

  // =========================
  // LOAD ALL
  // =========================
  const fetchAll = async (options: { force?: boolean } | string = {}) => {
    prepareCompany()

    // Algunos formularios heredados todavía envían un companyId. El tenant real
    // se resuelve por sesión/header; se acepta el argumento para no romperlos.
    const force = typeof options === 'object' && options.force === true

    const cacheIsFresh = lastUpdatedAt.value !== null
      && Date.now() - lastUpdatedAt.value < FRESH_FOR_MS

    if (!force && cacheIsFresh && items.value.length > 0) {
      return items.value
    }

    if (fetchPromise) return fetchPromise

    loading.value = items.value.length === 0
    refreshing.value = true
    refreshFailed.value = false
    error.value = null

    const requestGeneration = cacheGeneration
    let request: Promise<BusinessParty[]>
    request = service.findAll()
      .then((data) => {
        if (requestGeneration !== cacheGeneration) return items.value
        items.value = data
        usingCache.value = false
        persistCache()
        return data
      })
      .catch((err: any) => {
        if (requestGeneration !== cacheGeneration) return items.value
        error.value = err?.data?.message || err?.message || 'No se pudieron actualizar los clientes y proveedores'
        if (items.value.length > 0) {
          refreshFailed.value = true
          return items.value
        }
        throw err
      })
      .finally(() => {
        if (fetchPromise === request) {
          loading.value = false
          refreshing.value = false
          fetchPromise = null
        }
      })
    fetchPromise = request

    return request
  }

  // =========================
  // LOAD ONE
  // =========================
  const fetchOne = async (id: string) => {
    const context = prepareCompany()
    try {
      loading.value = true
      const data = await service.findOne(id)
      if (context !== resolveCacheContext()) throw new Error('Cambió la empresa o el acceso antes de cargar el registro.')
      current.value = data
      return data
    } finally {
      if (context === resolveCacheContext()) loading.value = false
    }
  }

  // =========================
  // CREATE
  // =========================
  const create = async (payload: CreateBusinessPartyInput) => {
    const context = prepareCompany()
    try {
      loading.value = true

      error.value = null
      errors.value = {}

      const created = await service.create(payload)
      if (context !== resolveCacheContext()) return created

      items.value = [created, ...items.value.filter(item => item.id !== created.id)]
      persistCache()

      return created
    } catch (err: any) {
      if (context !== resolveCacheContext()) throw err
      errors.value = err?.data?.data?.errors || err?.data?.errors || {}

      error.value =
        err?.data?.data?.message ||
        err?.data?.message ||
        err?.response?.data.message ||
        'Error parte interesada'

      throw err
    } finally {
      if (context === resolveCacheContext()) loading.value = false
    }
  }

  // =========================
  // UPDATEW
  // =========================
  const update = async (id: string, payload: UpdateBusinessPartyInput) => {
    const context = prepareCompany()
    try {
      loading.value = true
      error.value = null
      errors.value = {}

      const updated = await service.update(id, payload)
      if (context !== resolveCacheContext()) return updated

      const index = items.value.findIndex((i) => i.id === id)
      if (index !== -1) {
        items.value[index] = updated
      }

      if (current.value?.id === id) {
        current.value = updated
      }

      persistCache()

      return updated
    } catch (err: any) {
      if (context !== resolveCacheContext()) throw err
      errors.value = err?.data?.data?.errors || err?.data?.errors || {}

      error.value =
        err?.data?.data?.message ||
        err?.data?.message ||
        err?.response?.data?.message ||
        'Error al actualizar'

      throw err
    } finally {
      if (context === resolveCacheContext()) loading.value = false
    }
  }

  // =========================
  // DELETE
  // =========================
  const remove = async (id: string) => {
    const context = prepareCompany()
    await service.remove(id)
    if (context !== resolveCacheContext()) return

    items.value = items.value.filter((i) => i.id !== id)

    if (current.value?.id === id) {
      current.value = null
    }

    persistCache()
  }

  return {
    // state
    items,
    current,
    loading,
    refreshing,
    usingCache,
    refreshFailed,
    lastUpdatedAt,
    error,
    errors,

    // computed
    activeItems,
    clients,
    suppliers,

    // actions
    fetchAll,
    invalidateCache,
    fetchOne,
    create,
    update,
    remove
  }
})
