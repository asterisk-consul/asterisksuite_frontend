import { useAuthStore } from '~/modulos/auth/auth.store'

export type InterfaceFontSize = 'S' | 'M' | 'L' | 'XL'
export type SidebarDisplayMode = 'fixed' | 'overlay'

export interface InterfacePreferences {
  fontSize: InterfaceFontSize
  sidebarMode: SidebarDisplayMode
}

export const interfaceFontSizeOptions: Array<{ value: InterfaceFontSize; title: string; description: string }> = [
  { value: 'S', title: 'Pequeña', description: 'Más contenido en pantalla' },
  { value: 'M', title: 'Normal', description: 'Tamaño predeterminado' },
  { value: 'L', title: 'Grande', description: 'Lectura más cómoda' },
  { value: 'XL', title: 'Extra grande', description: 'Máxima legibilidad' },
]

const defaultPreferences: InterfacePreferences = { fontSize: 'M', sidebarMode: 'fixed' }
const validFontSizes = new Set<InterfaceFontSize>(['S', 'M', 'L', 'XL'])
const validSidebarModes = new Set<SidebarDisplayMode>(['fixed', 'overlay'])

export function useInterfacePreferences() {
  const auth = useAuthStore()
  const preferences = useState<InterfacePreferences>('interface-preferences', () => ({ ...defaultPreferences }))
  const loadedUserId = useState<string | null>('interface-preferences-user', () => null)
  const storageKey = computed(() => `asterisk:interface-preferences:${auth.user?.id ?? 'anonymous'}`)

  function applyPreferences() {
    if (!import.meta.client) return
    document.documentElement.dataset.interfaceFontSize = preferences.value.fontSize
    document.documentElement.dataset.sidebarMode = preferences.value.sidebarMode
  }

  function persistPreferences() {
    if (!import.meta.client || !auth.user?.id || loadedUserId.value !== auth.user.id) return
    try {
      localStorage.setItem(storageKey.value, JSON.stringify(preferences.value))
    } catch {
      // The current session still uses the selected values when storage is unavailable.
    }
  }

  watch(() => auth.user?.id ?? null, (userId) => {
    if (!import.meta.client) return
    if (!userId) {
      loadedUserId.value = null
      preferences.value = { ...defaultPreferences }
      applyPreferences()
      return
    }
    if (loadedUserId.value === userId) return

    loadedUserId.value = userId
    let saved: Partial<InterfacePreferences> = {}
    try {
      saved = JSON.parse(localStorage.getItem(`asterisk:interface-preferences:${userId}`) || '{}')
    } catch {
      saved = {}
    }
    preferences.value = {
      fontSize: validFontSizes.has(saved.fontSize as InterfaceFontSize) ? saved.fontSize as InterfaceFontSize : defaultPreferences.fontSize,
      sidebarMode: validSidebarModes.has(saved.sidebarMode as SidebarDisplayMode) ? saved.sidebarMode as SidebarDisplayMode : defaultPreferences.sidebarMode,
    }
    applyPreferences()
  }, { immediate: true, flush: 'sync' })

  watch(preferences, () => {
    applyPreferences()
    persistPreferences()
  }, { deep: true })

  function setFontSize(value: InterfaceFontSize) {
    if (!validFontSizes.has(value) || preferences.value.fontSize === value) return
    preferences.value = { ...preferences.value, fontSize: value }
  }

  function setSidebarMode(value: SidebarDisplayMode) {
    if (!validSidebarModes.has(value) || preferences.value.sidebarMode === value) return
    preferences.value = { ...preferences.value, sidebarMode: value }
  }

  return { preferences, interfaceFontSizeOptions, setFontSize, setSidebarMode }
}
