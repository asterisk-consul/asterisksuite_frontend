<script setup lang="ts">
import { useBusinessPartiesService } from '~/modulos/logistica/master-data/bussiness-parties/bussines-parties.service'

const model = defineModel<{ id: string; label: string } | undefined>()
const service = useBusinessPartiesService()
const term = ref('')
const matches = ref<{ id: string; label: string }[]>([])
const loading = ref(false)
const failed = ref(false)
const selectedId = computed({
  get: () => model.value?.id,
  set: (id: string | undefined) => {
    const item = matches.value.find(party => party.id === id)
    if (item) model.value = item
    else if (!id) model.value = undefined
  },
})
const items = computed(() => {
  const selected = model.value
  return selected && !matches.value.some(item => item.id === selected.id) ? [selected, ...matches.value] : matches.value
})

const ready = ref(false)
onMounted(() => { ready.value = true })

watch([term, ready], ([value, mounted], _, onCleanup) => {
  const search = value.trim()
  if (!mounted) return
  failed.value = false
  loading.value = true

  const controller = new AbortController()
  const timer = setTimeout(async () => {
    try {
      const parties = await service.search(search, ['CUSTOMER'], controller.signal)
      if (!controller.signal.aborted) matches.value = parties.map(party => ({ id: party.id, label: party.name }))
    } catch {
      if (!controller.signal.aborted) failed.value = true
    } finally {
      if (!controller.signal.aborted) loading.value = false
    }
  }, search ? 250 : 0)
  onCleanup(() => {
    clearTimeout(timer)
    controller.abort()
  })
})
</script>

<template>
  <USelectMenu
    v-model="selectedId"
    v-model:search-term="term"
    :items="items"
    value-key="id"
    :loading="loading"
    :search-input="{ placeholder: 'Nombre o CUIT' }"
    :ui="{ content: 'z-[10030] max-w-[calc(100vw-2rem)]' }"
    ignore-filter
    placeholder="Buscar cliente…"
    aria-label="Cliente"
    class="w-full min-w-0"
  >
    <template #empty>
      {{ failed ? 'No se pudieron cargar los clientes. Revisá tus permisos o intentá nuevamente.' : 'Sin coincidencias' }}
    </template>
  </USelectMenu>
</template>
