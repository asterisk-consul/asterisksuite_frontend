import { useAuthStore } from '~/modulos/auth/auth.store'

export type InterfaceFontSize = 'XS' | 'S' | 'M' | 'L' | 'XL'
export type InterfaceColorMode = 'dark' | 'light'
export type InterfaceCardStyle = 'bordered' | 'raised'
export type InterfaceContentWidth = 'wide' | 'centered'
export type SidebarDisplayMode = 'expanded' | 'collapsed' | 'overlay'

export interface InterfacePreferences {
  fontSize: InterfaceFontSize
  colorMode: InterfaceColorMode
  primaryColor: string
  neutralColor: string
  cardStyle: InterfaceCardStyle
  contentWidth: InterfaceContentWidth
  sidebarMode: SidebarDisplayMode
}

export const interfaceFontSizeOptions: Array<{ value: InterfaceFontSize; title: string; description: string }> = [
  { value: 'XS', title: 'Extra pequeña', description: 'Más espacio en pantalla' },
  { value: 'S', title: 'Pequeña', description: 'Más contenido en pantalla' },
  { value: 'M', title: 'Normal', description: 'Tamaño predeterminado' },
  { value: 'L', title: 'Grande', description: 'Lectura más cómoda' },
  { value: 'XL', title: 'Extra grande', description: 'Máxima legibilidad' },
]

export const interfacePrimaryColorOptions = [
  { value: 'green', title: 'Verde' },
  { value: 'blue', title: 'Azul' },
  { value: 'violet', title: 'Violeta' },
  { value: 'orange', title: 'Naranja' },
  { value: 'cyan', title: 'Cian' },
  { value: 'rose', title: 'Rosa' },
  { value: 'amber', title: 'Ámbar' },
  { value: 'teal', title: 'Turquesa' },
]

export const interfaceNeutralColorOptions = [
  { value: 'zinc', title: 'Zinc', lightTitle: 'Gris', darkSwatch: '#71717a', lightSwatch: '#e4e4e7' },
  { value: 'slate', title: 'Pizarra', lightTitle: 'Celeste', darkSwatch: '#64748b', lightSwatch: '#dbeafe' },
  { value: 'gray', title: 'Gris', lightTitle: 'Salvia', darkSwatch: '#6b7280', lightSwatch: '#dcebe0' },
  { value: 'neutral', title: 'Neutro', lightTitle: 'Lavanda', darkSwatch: '#737373', lightSwatch: '#e9e1f5' },
  { value: 'stone', title: 'Piedra', lightTitle: 'Arena', darkSwatch: '#78716c', lightSwatch: '#f1e6d4' },
  { value: 'black', title: 'Negro', lightTitle: 'Blanco', darkSwatch: '#0a0a0a', lightSwatch: '#ffffff' },
]

export const interfaceSidebarModeOptions: Array<{ value: SidebarDisplayMode; title: string; description: string; icon: string }> = [
  { value: 'expanded', title: 'Normal', description: 'Siempre visible y abierto al costado.', icon: 'i-lucide-panel-left' },
  { value: 'collapsed', title: 'Colapsado', description: 'Empieza compacto; lo podés expandir cuando quieras.', icon: 'i-lucide-panel-left-open' },
  { value: 'overlay', title: 'Superpuesto', description: 'El menú se abre sobre la página y se cierra al salir.', icon: 'i-lucide-panels-top-left' },
]

const defaultPreferences: InterfacePreferences = {
  fontSize: 'M',
  colorMode: 'dark',
  primaryColor: 'green',
  neutralColor: 'zinc',
  cardStyle: 'bordered',
  contentWidth: 'wide',
  sidebarMode: 'expanded',
}
type StoredInterfacePreferences = Omit<Partial<InterfacePreferences>, 'sidebarMode'> & {
  sidebarMode?: SidebarDisplayMode | 'fixed'
  sidebarDefaultVersion?: number
}
const validFontSizes = new Set<InterfaceFontSize>(['XS', 'S', 'M', 'L', 'XL'])
const validColorModes = new Set<InterfaceColorMode>(['dark', 'light'])
const validPrimaryColors = new Set(interfacePrimaryColorOptions.map(option => option.value))
const validNeutralColors = new Set(interfaceNeutralColorOptions.map(option => option.value))
const validCardStyles = new Set<InterfaceCardStyle>(['bordered', 'raised'])
const validContentWidths = new Set<InterfaceContentWidth>(['wide', 'centered'])
const validSidebarModes = new Set<SidebarDisplayMode>(['expanded', 'collapsed', 'overlay'])
const colorShades = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950']
const neutralGrayscaleShades: Record<string, string> = {
  '50': '#fafafa',
  '100': '#f5f5f5',
  '200': '#e5e5e5',
  '300': '#d4d4d4',
  '400': '#a3a3a3',
  '500': '#737373',
  '600': '#525252',
  '700': '#404040',
  '800': '#262626',
  '900': '#171717',
  '950': '#0a0a0a',
}
const blackNeutralShades: Record<string, string> = {
  '50': '#fafafa',
  '100': '#f5f5f5',
  '200': '#e5e5e5',
  '300': '#d4d4d4',
  '400': '#a3a3a3',
  '500': '#525252',
  '600': '#404040',
  '700': '#262626',
  '800': '#171717',
  '900': '#0a0a0a',
  '950': '#000000',
}
const createLightSurfacePalette = (shade50: string, shade100: string, shade200: string, shade300: string) => ({
  ...neutralGrayscaleShades,
  '50': shade50,
  '100': shade100,
  '200': shade200,
  '300': shade300,
})
const lightSurfacePalettes: Record<string, Record<string, string>> = {
  zinc: createLightSurfacePalette('#f1f1f3', '#e2e2e6', '#d4d4d8', '#a1a1aa'),
  slate: createLightSurfacePalette('#edf4ff', '#d9e9fc', '#bfdbfe', '#93b8e6'),
  gray: createLightSurfacePalette('#eff7f1', '#d9eadf', '#c3dac9', '#a3c3ad'),
  neutral: createLightSurfacePalette('#f4effb', '#e5d8f3', '#d9cbed', '#bca5da'),
  stone: createLightSurfacePalette('#faf3e8', '#eee0ca', '#e6d5bb', '#cfb998'),
  black: createLightSurfacePalette('#ffffff', '#f5f5f5', '#e5e7eb', '#d1d5db'),
}

export function useInterfacePreferences() {
  const auth = useAuthStore()
  const colorMode = useColorMode()
  const appConfig = useAppConfig()
  const preferences = useState<InterfacePreferences>('interface-preferences', () => ({ ...defaultPreferences }))
  const loadedUserId = useState<string | null>('interface-preferences-user', () => null)
  const storageKey = computed(() => `asterisk:interface-preferences:${auth.user?.id ?? 'anonymous'}`)
  const neutralColorOptions = computed(() => interfaceNeutralColorOptions.map(option => ({
    ...option,
    title: preferences.value.colorMode === 'light' ? option.lightTitle : option.title,
    swatchColor: preferences.value.colorMode === 'light' ? option.lightSwatch : option.darkSwatch,
  })))

  function applyPreferences() {
    if (!import.meta.client) return
    document.documentElement.dataset.interfaceFontSize = preferences.value.fontSize
    document.documentElement.dataset.interfaceCardStyle = preferences.value.cardStyle
    document.documentElement.dataset.interfaceContentWidth = preferences.value.contentWidth
    document.documentElement.dataset.interfacePrimaryColor = preferences.value.primaryColor
    document.documentElement.dataset.interfaceNeutralColor = preferences.value.neutralColor
    document.documentElement.dataset.sidebarMode = preferences.value.sidebarMode
    colorMode.preference = preferences.value.colorMode
    appConfig.ui.colors.primary = preferences.value.primaryColor
    appConfig.ui.colors.neutral = preferences.value.neutralColor

    for (const [shade, color] of Object.entries(neutralGrayscaleShades)) {
      document.documentElement.style.setProperty(`--asterisk-neutral-${shade}`, color)
    }
    for (const [shade, color] of Object.entries(blackNeutralShades)) {
      document.documentElement.style.setProperty(`--asterisk-black-${shade}`, color)
    }
    const lightSurfacePalette = lightSurfacePalettes[preferences.value.neutralColor] ?? lightSurfacePalettes.zinc

    for (const shade of colorShades) {
      document.documentElement.style.setProperty(`--ui-color-primary-${shade}`, `var(--color-${preferences.value.primaryColor}-${shade})`)
      document.documentElement.style.setProperty(`--asterisk-light-surface-${shade}`, lightSurfacePalette[shade] ?? neutralGrayscaleShades[shade])
      const neutralSource = preferences.value.colorMode === 'light'
        ? `var(--asterisk-light-surface-${shade})`
        : preferences.value.neutralColor === 'neutral'
          ? `var(--asterisk-neutral-${shade})`
          : preferences.value.neutralColor === 'black'
            ? `var(--asterisk-black-${shade})`
            : `var(--color-${preferences.value.neutralColor}-${shade})`
      document.documentElement.style.setProperty(`--ui-color-neutral-${shade}`, neutralSource)
    }
    document.documentElement.style.setProperty(
      '--ui-bg',
      `var(--ui-color-neutral-${preferences.value.colorMode === 'dark' ? '900' : '50'})`,
    )
  }

  function persistPreferences() {
    if (!import.meta.client || !auth.user?.id || loadedUserId.value !== auth.user.id) return
    try {
      localStorage.setItem(storageKey.value, JSON.stringify({ ...preferences.value, sidebarDefaultVersion: 2 }))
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
    let saved: StoredInterfacePreferences = {}
    try {
      saved = JSON.parse(localStorage.getItem(`asterisk:interface-preferences:${userId}`) || '{}')
    } catch {
      saved = {}
    }
    const legacyColorMode = colorMode.preference === 'light' || colorMode.preference === 'dark'
      ? colorMode.preference
      : colorMode.value === 'light' ? 'light' : 'dark'

    preferences.value = {
      ...defaultPreferences,
      fontSize: validFontSizes.has(saved.fontSize as InterfaceFontSize) ? saved.fontSize as InterfaceFontSize : defaultPreferences.fontSize,
      colorMode: validColorModes.has(saved.colorMode as InterfaceColorMode) ? saved.colorMode as InterfaceColorMode : legacyColorMode,
      primaryColor: validPrimaryColors.has(saved.primaryColor as string) ? saved.primaryColor as string : defaultPreferences.primaryColor,
      neutralColor: validNeutralColors.has(saved.neutralColor as string) ? saved.neutralColor as string : defaultPreferences.neutralColor,
      cardStyle: validCardStyles.has(saved.cardStyle as InterfaceCardStyle) ? saved.cardStyle as InterfaceCardStyle : defaultPreferences.cardStyle,
      contentWidth: validContentWidths.has(saved.contentWidth as InterfaceContentWidth) ? saved.contentWidth as InterfaceContentWidth : defaultPreferences.contentWidth,
      sidebarMode: saved.sidebarMode === 'collapsed' && saved.sidebarDefaultVersion !== 2
        ? 'expanded'
        : validSidebarModes.has(saved.sidebarMode as SidebarDisplayMode)
        ? saved.sidebarMode as SidebarDisplayMode
        : saved.sidebarMode === 'fixed' ? 'expanded' : defaultPreferences.sidebarMode,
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

  function setColorMode(value: InterfaceColorMode) {
    if (!validColorModes.has(value) || preferences.value.colorMode === value) return
    preferences.value = { ...preferences.value, colorMode: value }
  }

  function setPrimaryColor(value: string) {
    if (!validPrimaryColors.has(value) || preferences.value.primaryColor === value) return
    preferences.value = { ...preferences.value, primaryColor: value }
  }

  function setNeutralColor(value: string) {
    if (!validNeutralColors.has(value) || preferences.value.neutralColor === value) return
    preferences.value = { ...preferences.value, neutralColor: value }
  }

  function setCardStyle(value: InterfaceCardStyle) {
    if (!validCardStyles.has(value) || preferences.value.cardStyle === value) return
    preferences.value = { ...preferences.value, cardStyle: value }
  }

  function setContentWidth(value: InterfaceContentWidth) {
    if (!validContentWidths.has(value) || preferences.value.contentWidth === value) return
    preferences.value = { ...preferences.value, contentWidth: value }
  }

  return {
    preferences,
    interfaceFontSizeOptions,
    interfacePrimaryColorOptions,
    interfaceNeutralColorOptions: neutralColorOptions,
    interfaceSidebarModeOptions,
    setFontSize,
    setSidebarMode,
    setColorMode,
    setPrimaryColor,
    setNeutralColor,
    setCardStyle,
    setContentWidth,
  }
}
