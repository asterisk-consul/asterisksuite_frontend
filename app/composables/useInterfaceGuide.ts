import { useAuthStore } from '~/modulos/auth/auth.store'

export type InterfaceGuideResolution = 'completed' | 'dismissed'

interface InterfaceGuideStatus {
  userId: string
  resolution: InterfaceGuideResolution | null
  loaded: boolean
  loading: boolean
}

const storageKey = (userId: string) => `asterisk:interface-guide:v1:${userId}`
const endpoint = '/api/backend/user-preferences/interface-guide'

function parseResolution(value: unknown): InterfaceGuideResolution | null {
  return value === 'completed' || value === 'dismissed' ? value : null
}

export function useInterfaceGuide() {
  const auth = useAuthStore()
  const userId = computed(() => auth.user?.id)
  const status = useState<InterfaceGuideStatus | null>('interface-guide-status', () => null)
  const showInvitation = computed(() => !!userId.value && status.value?.userId === userId.value
    && status.value.loaded && status.value.resolution === null)

  function rememberLocally(id: string, resolution: InterfaceGuideResolution) {
    try { localStorage.setItem(storageKey(id), resolution) } catch { /* La API conserva la decisión. */ }
  }

  async function load(id: string) {
    if (status.value?.userId === id && (status.value.loaded || status.value.loading)) return
    let local: InterfaceGuideResolution | null = null
    try { local = parseResolution(localStorage.getItem(storageKey(id))) } catch { /* Sin almacenamiento local. */ }
    status.value = { userId: id, resolution: local, loaded: false, loading: true }
    try {
      const saved = await $fetch<{ resolution: string } | null>(endpoint)
      if (status.value?.userId !== id) return
      const resolution = status.value.resolution ?? parseResolution(saved?.resolution)
      status.value = { userId: id, resolution, loaded: true, loading: false }
      if (resolution) {
        rememberLocally(id, resolution)
        if (!saved) await $fetch(endpoint, { method: 'PUT', body: { resolution } })
      }
    } catch {
      if (status.value?.userId === id) {
        status.value = { ...status.value, loading: false, loaded: Boolean(status.value.resolution) }
      }
    }
  }

  onMounted(() => {
    watch(userId, (id) => {
      if (id) void load(id)
      else status.value = null
    }, { immediate: true })
  })

  function resolveGuide(resolution: InterfaceGuideResolution) {
    const id = userId.value
    if (!id || !import.meta.client) return
    status.value = { userId: id, resolution, loaded: true, loading: false }
    rememberLocally(id, resolution)
    void $fetch(endpoint, { method: 'PUT', body: { resolution } }).catch(() => {
      // El valor local se sincroniza cuando se vuelva a cargar la guía.
    })
  }

  return { showInvitation, resolveGuide }
}
