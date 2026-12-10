import { useDocumentVisibility, useWindowFocus } from '@vueuse/core'
import { watch } from 'vue'

export function useBankRefreshOnFocus(refresh: () => Promise<void>) {
  const visibility = useDocumentVisibility()
  const focused = useWindowFocus()
  let refreshing = false

  watch(() => focused.value && visibility.value === 'visible', async (visible) => {
    if (!visible || refreshing) return

    refreshing = true
    try {
      await refresh()
    } catch {
      // El próximo regreso a la pestaña puede reintentar la lectura.
    } finally {
      refreshing = false
    }
  })
}
