<script setup lang="ts">
import { taskLinkInputHref } from '~/modulos/erp/tasks/task-links.utils'

const props = defineProps<{ selectedText?: string; disabled?: boolean }>()
const emit = defineEmits<{ insert: [link: { href: string; label: string }] }>()

const open = ref(false)
const url = ref('')
const text = ref('')
const href = computed(() => taskLinkInputHref(url.value))

watch(open, (visible) => {
  if (!visible) return
  url.value = ''
  text.value = props.selectedText?.trim().slice(0, 200) ?? ''
})

function insertLink() {
  if (!href.value) return
  const link = { href: href.value, label: text.value.trim() }
  open.value = false
  emit('insert', link)
}
</script>

<template>
  <UPopover v-model:open="open" :content="{ align: 'start', collisionPadding: 12 }" :ui="{ content: 'z-[10060] w-80 max-w-[calc(100vw-1rem)]' }">
    <UButton icon="i-lucide-link" color="neutral" variant="ghost" size="xs" aria-label="Insertar enlace" title="Insertar enlace" :disabled="disabled" />
    <template #content>
      <form class="flex flex-col gap-3 p-3" @submit.prevent="insertLink">
        <UFormField label="URL">
          <UInput v-model="url" placeholder="https://…" class="w-full" autofocus />
        </UFormField>
        <UFormField label="Texto visible">
          <UInput v-model="text" maxlength="200" placeholder="Opcional" class="w-full" />
        </UFormField>
        <UButton type="submit" label="Insertar enlace" size="sm" class="self-end" :disabled="!href" />
      </form>
    </template>
  </UPopover>
</template>
