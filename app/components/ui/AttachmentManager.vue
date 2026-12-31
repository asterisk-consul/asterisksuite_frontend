<script setup lang="ts">
const props = withDefaults(defineProps<{
  entityType: string
  entityId: string
  readonly?: boolean
  allowUpload?: boolean
  allowUploadWhenReadonly?: boolean
  maxFiles?: number
  defaultExpanded?: boolean
  heading?: string
  hint?: string
  prominentHeading?: boolean
}>(), { readonly: false, allowUpload: true, maxFiles: 10, defaultExpanded: false })

const gallery = ref<any>()
const expanded = ref(props.defaultExpanded)
const attachmentCount = ref(0)
const toast = useToast()
const emit = defineEmits<{ uploaded: [file: any] }>()

const onUploaded = async (file: any) => {
  await gallery.value?.loadPhotos()
  toast.add({ title: 'Archivo adjuntado', color: 'success' })
  emit('uploaded', file)
}

const onError = (message: string) => toast.add({ title: 'No se pudo adjuntar', description: message, color: 'error' })
const toggleExpanded = () => { expanded.value = !expanded.value }
const onQueued = () => toast.add({
  title: 'Archivo guardado en este dispositivo',
  description: 'Cuando vuelva la conexión, usá “Subir pendientes” para enviarlo.',
  color: 'warning'
})
</script>

<template>
  <UCard :ui="{ body: expanded ? '' : 'hidden' }">
    <template #header>
      <div class="flex items-center gap-3">
        <div class="rounded-lg bg-primary/10 p-2 text-primary"><UIcon name="i-lucide-files" class="size-5" /></div>
        <div class="min-w-0 flex-1">
          <p :class="prominentHeading ? 'text-lg font-semibold' : 'font-medium'">{{ heading || 'Archivo del comprobante' }}</p>
          <p class="truncate text-sm text-muted">{{ hint || 'Fotos hasta 5 MB o PDF hasta 10 MB.' }}</p>
        </div>
        <UBadge :label="`${attachmentCount} ${attachmentCount === 1 ? 'archivo' : 'archivos'}`" color="neutral" variant="subtle" />
        <UButton
          :label="expanded ? 'Contraer' : 'Ver o adjuntar'"
          :icon="expanded ? 'i-lucide-chevron-up' : 'i-lucide-paperclip'"
          color="neutral"
          variant="soft"
          size="sm"
          @click="toggleExpanded"
        />
      </div>
    </template>
    <div class="space-y-4">
      <UiImageUploader
        v-if="allowUpload && (!readonly || allowUploadWhenReadonly)"
        :entity-type="entityType"
        :entity-id="entityId"
        :max-files="maxFiles"
        :max-size-mb="5"
        allow-documents
        @uploaded="onUploaded"
        @queued="onQueued"
        @error="onError"
      />
      <UiImageGallery ref="gallery" :entity-type="entityType" :entity-id="entityId" :max-files="maxFiles" :readonly="readonly" @loaded="attachmentCount = $event.length" />
    </div>
  </UCard>
</template>
