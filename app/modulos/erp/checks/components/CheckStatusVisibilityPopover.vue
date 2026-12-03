<script setup lang="ts">
import { onMounted } from 'vue'
import { useAuthStore } from '~/modulos/auth/auth.store'

export type CheckStatusVisibilityOption = {
  value: string
  label: string
  defaultHidden?: boolean
}

const props = defineProps<{ options: CheckStatusVisibilityOption[] }>()
const hiddenStatuses = defineModel<string[]>('hiddenStatuses', { default: () => [] })
const auth = useAuthStore()
const route = useRoute()
const knownStatuses = ref<string[]>([])
const storageReady = ref(false)
const loadedStorageKey = ref<string | null>(null)

const allValues = computed(() => props.options.map(option => option.value))
const allValuesSignature = computed(() => allValues.value.join('|'))
const preferenceStorageKey = computed(() => {
  const companyId = auth.selectedCompany?.id
  const userId = auth.user?.id
  if (!companyId || !userId) return ''
  return `asterisk:check-status-visibility:${companyId}:${userId}:${route.path}`
})
const hiddenCount = computed(() => hiddenStatuses.value.filter(value => allValues.value.includes(value)).length)

function applyDefaultsToUnknownStatuses() {
  const known = new Set(knownStatuses.value)
  const hidden = new Set(hiddenStatuses.value)
  for (const option of props.options) {
    if (known.has(option.value)) continue
    known.add(option.value)
    if (option.defaultHidden) hidden.add(option.value)
  }
  knownStatuses.value = [...known]
  hiddenStatuses.value = [...hidden]
}

function savePreferences() {
  const key = preferenceStorageKey.value
  if (!import.meta.client || !storageReady.value || !key) return
  try {
    localStorage.setItem(key, JSON.stringify({ hidden: hiddenStatuses.value, known: knownStatuses.value }))
  } catch {
    // La preferencia sigue funcionando durante esta visita aunque no se pueda persistir.
  }
}

function restorePreferences() {
  if (!import.meta.client) return
  const key = preferenceStorageKey.value
  if (!key) {
    storageReady.value = false
    loadedStorageKey.value = null
    knownStatuses.value = []
    hiddenStatuses.value = []
    applyDefaultsToUnknownStatuses()
    return
  }
  if (loadedStorageKey.value === key) return

  storageReady.value = false
  let saved: { hidden?: unknown; known?: unknown } | null = null
  try {
    const raw = localStorage.getItem(key)
    if (raw) saved = JSON.parse(raw)
  } catch {
    saved = null
  }
  hiddenStatuses.value = Array.isArray(saved?.hidden)
    ? saved.hidden.filter((value): value is string => typeof value === 'string')
    : []
  knownStatuses.value = Array.isArray(saved?.known)
    ? saved.known.filter((value): value is string => typeof value === 'string')
    : []
  applyDefaultsToUnknownStatuses()
  loadedStorageKey.value = key
  storageReady.value = true
  savePreferences()
}

watch(allValuesSignature, () => {
  applyDefaultsToUnknownStatuses()
  savePreferences()
}, { immediate: true })
watch(preferenceStorageKey, restorePreferences)
watch([hiddenStatuses, knownStatuses], savePreferences, { deep: true })
onMounted(restorePreferences)

function isVisible(value: string) {
  return !hiddenStatuses.value.includes(value)
}

function setVisibility(value: string, visible: boolean) {
  const next = new Set(hiddenStatuses.value)
  if (visible) next.delete(value)
  else next.add(value)
  hiddenStatuses.value = [...next]
}

function setAllVisible(visible: boolean) {
  const next = new Set(hiddenStatuses.value)
  for (const value of allValues.value) {
    if (visible) next.delete(value)
    else next.add(value)
  }
  hiddenStatuses.value = [...next]
}
</script>

<template>
  <UPopover v-if="options.length" :content="{ align: 'end', sideOffset: 8 }">
    <UButton color="neutral" variant="outline" size="sm" icon="i-lucide-list-filter" aria-label="Configurar estados visibles">
      <span>Estados</span>
      <UBadge v-if="hiddenCount" :label="`${hiddenCount} oculto${hiddenCount === 1 ? '' : 's'}`" color="warning" variant="soft" size="xs" />
    </UButton>

    <template #content>
      <div class="flex max-h-[min(70vh,36rem)] w-[min(22rem,calc(100vw-2rem))] flex-col gap-3 overflow-y-auto overscroll-contain p-4">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="text-sm font-semibold">Estados visibles</p>
            <p class="text-xs text-muted">Apagá los estados que quieras ocultar de la cartera.</p>
          </div>
          <div class="flex shrink-0 gap-1">
            <UButton label="Todos" color="neutral" variant="ghost" size="xs" :disabled="hiddenCount === 0" @click="setAllVisible(true)" />
            <UButton label="Ninguno" color="neutral" variant="ghost" size="xs" :disabled="hiddenCount === allValues.length" @click="setAllVisible(false)" />
          </div>
        </div>

        <section class="flex flex-col gap-1 border-t border-default pt-2">
          <label v-for="option in options" :key="option.value" class="flex cursor-pointer items-center justify-between gap-4 rounded-lg px-2 py-2 text-sm hover:bg-elevated">
            <span>{{ option.label }}</span>
            <USwitch
              :model-value="isVisible(option.value)"
              :aria-label="`Mostrar ${option.label}`"
              @update:model-value="setVisibility(option.value, $event)"
            />
          </label>
        </section>
      </div>
    </template>
  </UPopover>
</template>
