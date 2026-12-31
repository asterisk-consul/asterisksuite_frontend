import { useAuthStore } from '~/modulos/auth/auth.store'

// Medianoche de Buenos Aires. Fuera de enero no se descarga la animación ni se consulta la API.
const start = Date.parse('2027-01-01T00:00:00-03:00')
const end = Date.parse('2027-02-01T00:00:00-03:00')
const endpoint = '/api/backend/user-preferences/new-year-2027'

export function useNewYearGreeting() {
  const auth = useAuthStore()
  const route = useRoute()
  const previewGreeting = computed(() => import.meta.dev && route.query.saludo === '2027')
  const account = computed(() => {
    if (route.meta.layout && route.meta.layout !== 'default') return null
    return auth.selectedCompany && auth.user?.id ? auth.user.id : null
  })
  const greetingOpen = ref(false)
  const dismissed = ref<string>()
  const visible = useDocumentVisibility()

  // Si se pierde la conexión al cerrar, reintentar en el próximo ingreso.
  function pendingKey(id: string) {
    return 'as-greeting-2027-' + id
  }

  async function syncDismissal(id: string) {
    const key = pendingKey(id)
    document.cookie = `${key}=1; Path=/; SameSite=Lax; Expires=${new Date(end).toUTCString()}`
    try {
      await $fetch(endpoint, { method: 'PUT', keepalive: true, retry: 1 })
      document.cookie = `${key}=; Path=/; Max-Age=0; SameSite=Lax`
    } catch {
      // La cookie temporal evita repetir el saludo si todavía no se sincronizó.
    }
  }

  onMounted(() => {
    watch([account, previewGreeting, visible], async ([id, preview, visibility], previous, onCleanup) => {
      if (id !== previous[0] || preview !== previous[1]) greetingOpen.value = false
      if (preview) {
        if (!previous[1]) greetingOpen.value = true
        return
      }
      const now = Date.now()
      if (!id || now < start || now >= end) {
        greetingOpen.value = false
        return
      }
      if (visibility !== 'visible' || greetingOpen.value || dismissed.value === id) return
      if (document.cookie.split('; ').includes(pendingKey(id) + '=1')) {
        dismissed.value = id
        void syncDismissal(id)
        return
      }
      const controller = new AbortController()
      onCleanup(() => controller.abort())
      try {
        const result = await $fetch<{ show: boolean }>(endpoint, { signal: controller.signal })
        if (controller.signal.aborted || Date.now() >= end) return
        if (result.show) greetingOpen.value = true
        else dismissed.value = id
      } catch {
        // Un error al consultar la preferencia no debe interrumpir el ingreso.
      }
    }, { immediate: true })
  })

  function closeGreeting() {
    if (!greetingOpen.value) return
    greetingOpen.value = false
    const id = account.value
    if (previewGreeting.value || !id) return
    dismissed.value = id
    void syncDismissal(id)
  }

  return { greetingOpen, previewGreeting, closeGreeting }
}
