<script setup lang="ts">
import { formatNamedTaskLink, taskLinkHref } from '~/modulos/erp/tasks/task-links.utils'
import TaskLinkControl from './TaskLinkControl.vue'

defineProps<{ rows?: number; placeholder?: string; label?: string }>()
const text = defineModel<string>({ required: true })
const input = ref<{ textareaRef: HTMLTextAreaElement | null } | null>(null)
const selectedText = ref('')
const toast = useToast()
const maxLength = 5000

function saveSelection() {
  const textarea = input.value?.textareaRef
  if (textarea) selectedText.value = text.value.slice(textarea.selectionStart, textarea.selectionEnd)
}

function insertLink({ href, label }: { href: string; label: string }) {
  const textarea = input.value?.textareaRef
  if (!textarea) return
  const start = textarea.selectionStart
  const end = textarea.selectionEnd
  const link = formatNamedTaskLink(href, label)
  const next = text.value.slice(0, start) + link + text.value.slice(end)
  if (next.length > maxLength) {
    toast.add({ title: 'El comentario admite hasta 5.000 caracteres', color: 'warning' })
    return
  }
  text.value = next
  void nextTick(() => {
    textarea.focus()
    textarea.setSelectionRange(start + link.length, start + link.length)
  })
}

function pasteNamedLink(event: ClipboardEvent) {
  const html = event.clipboardData?.getData('text/html')
  if (!html || html.length > 20_000) return
  const template = document.createElement('template')
  template.innerHTML = html
  const links = template.content.querySelectorAll<HTMLAnchorElement>('a[href]')
  const link = links.item(0)
  const label = link?.textContent?.trim()
  const href = taskLinkHref(link?.getAttribute('href') ?? '')
  if (links.length !== 1 || !label || !href || template.content.textContent?.trim() !== label) return
  event.preventDefault()
  insertLink({ href, label })
}
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1">
    <UTextarea
      ref="input"
      v-model="text"
      :rows="rows"
      :maxlength="maxLength"
      :placeholder="placeholder"
      :aria-label="label ?? 'Comentario'"
      :ui="{ root: 'w-full min-w-0', base: 'block w-full min-w-0 resize-y' }"
      @select="saveSelection"
      @paste="pasteNamedLink"
    />
    <div class="flex">
      <TaskLinkControl :selected-text="selectedText" @insert="insertLink" />
    </div>
  </div>
</template>
