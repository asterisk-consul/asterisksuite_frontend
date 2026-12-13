import { useAuthStore } from '~/modulos/auth/auth.store'

const STORAGE_KEY = 'app-dismissed-version'
const LEGACY_STORAGE_KEY = 'app-dismissed-version'

export function useAppVersion() {
  const auth = useAuthStore()
  const currentVersion = useRuntimeConfig().public.appVersion as string
  const dismissedVersion = ref<string | null>(null)
  const showBanner = ref(false)

  const init = () => {
    if (process.client && auth.user?.id) {
      const key = `${STORAGE_KEY}:${auth.user.id}`
      let stored: string | null = null
      try {
        stored = localStorage.getItem(key)
        if (stored === null) {
          const legacyDismissal = localStorage.getItem(LEGACY_STORAGE_KEY)
          if (legacyDismissal === currentVersion) {
            stored = legacyDismissal
            localStorage.setItem(key, legacyDismissal)
          }
        }
      } catch {
        stored = null
      }
      dismissedVersion.value = stored
      showBanner.value = stored !== currentVersion
      return
    }

    showBanner.value = false
  }

  const dismiss = () => {
    const userId = auth.user?.id
    if (process.client && userId) {
      try {
        localStorage.setItem(`${STORAGE_KEY}:${userId}`, currentVersion)
      } catch {
        // El aviso se cierra en esta sesión aunque el navegador no permita guardar la preferencia.
      }
      dismissedVersion.value = currentVersion
      showBanner.value = false
    }
  }

  watch(() => auth.user?.id, init)

  const getChangelogUrl = () => '/changelog'

  return {
    currentVersion,
    dismissedVersion: readonly(dismissedVersion),
    showBanner: readonly(showBanner),
    init,
    dismiss,
    getChangelogUrl
  }
}
