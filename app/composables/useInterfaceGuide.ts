import { useAuthStore } from '~/modulos/auth/auth.store'

export type InterfaceGuideResolution = 'completed' | 'dismissed'

interface InterfaceGuideStatus {
  userId: string
  resolution: InterfaceGuideResolution | null
}

const storageKey = (userId: string) => `asterisk:interface-guide:v1:${userId}`

function parseResolution(value: string | null): InterfaceGuideResolution | null {
  return value === 'completed' || value === 'dismissed' ? value : null
}

export function useInterfaceGuide() {
  const auth = useAuthStore()
  const userId = computed(() => auth.user?.id)
  const status = useState<InterfaceGuideStatus | null>('interface-guide-status', () => null)
  const showInvitation = computed(() => !!userId.value && status.value?.userId === userId.value && status.value.resolution === null)

  onMounted(() => {
    watch(userId, (id) => {
      if (!id) return

      try {
        status.value = { userId: id, resolution: parseResolution(localStorage.getItem(storageKey(id))) }
      } catch {
        // Con almacenamiento bloqueado, recordá la decisión durante la sesión.
        if (status.value?.userId !== id) status.value = { userId: id, resolution: null }
      }
    }, { immediate: true })
  })

  if (import.meta.client) {
    useEventListener(window, 'storage', (event) => {
      const id = userId.value
      if (id && event.key === storageKey(id)) {
        status.value = { userId: id, resolution: parseResolution(event.newValue) }
      }
    })
  }

  function resolveGuide(resolution: InterfaceGuideResolution) {
    const id = userId.value
    if (!id || !import.meta.client) return

    status.value = { userId: id, resolution }
    try {
      localStorage.setItem(storageKey(id), resolution)
    } catch {
      // La decisión ya quedó aplicada en esta sesión.
    }
  }

  return { showInvitation, resolveGuide }
}
