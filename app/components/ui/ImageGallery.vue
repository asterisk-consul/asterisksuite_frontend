<script setup lang="ts">
import { usePhotosService } from '~/modulos/logistica/media/photos/photos.service'
import type { MediaPhoto } from '~/modulos/logistica/media/photos/photos.types'

interface Props {
  entityType: string
  entityId: string
  maxFiles?: number
  readonly?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  maxFiles: 5,
})

const emit = defineEmits<{
  deleted: [photoId: string]
  loaded: [photos: MediaPhoto[]]
}>()

const photos = ref<MediaPhoto[]>([])
const photosService = usePhotosService()
const toast = useToast()
const loading = ref(false)
const loadError = ref('')
const deletingPhotoId = ref<string | null>(null)
const selectedPhoto = ref<MediaPhoto | null>(null)
const previewUrl = ref<string | null>(null)
const previewLoading = ref(false)
const previewError = ref('')
const thumbnailUrls = ref<Record<string, string>>({})
let thumbnailLoad = 0

function clearThumbnailUrls() {
  thumbnailLoad++
  Object.values(thumbnailUrls.value).forEach(url => URL.revokeObjectURL(url))
  thumbnailUrls.value = {}
}

async function loadThumbnails(items: MediaPhoto[]) {
  clearThumbnailUrls()
  const currentLoad = thumbnailLoad
  await Promise.all(items.filter(isImage).map(async (photo) => {
    try {
      const originalUrl = `/api/media/files/${photo.file_id}/view`
      const blob = photo.thumb_url
        ? await photosService.getMediaBlob(photo.thumb_url).catch(() => photosService.getMediaBlob(originalUrl))
        : await photosService.getMediaBlob(originalUrl)
      if (currentLoad === thumbnailLoad && blob.size) thumbnailUrls.value[photo.id] = URL.createObjectURL(blob)
    } catch {
      // Se conserva el icono del archivo si no puede generarse la miniatura.
    }
  }))
}

function clearPreviewUrl() {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = null
}

const previewOpen = computed({
  get: () => selectedPhoto.value !== null,
  set: (open: boolean) => {
    if (!open) {
      selectedPhoto.value = null
      previewError.value = ''
      clearPreviewUrl()
    }
  },
})

async function openPreview(photo: MediaPhoto) {
  selectedPhoto.value = photo
  previewLoading.value = true
  previewError.value = ''
  clearPreviewUrl()
  try {
    const originalUrl = `/api/media/files/${photo.file_id}/view`
    const blob = photo.medium_url
      ? await photosService.getMediaBlob(photo.medium_url).catch(() => photosService.getMediaBlob(originalUrl))
      : await photosService.getMediaBlob(originalUrl)
    if (!blob.size) throw new Error('El servidor devolvió un archivo vacío')
    if (!Number(photo.file_size)) photo.file_size = blob.size
    if (blob.type && (!photo.mime_type || photo.mime_type === 'application/octet-stream')) {
      photo.mime_type = blob.type
    }
    previewUrl.value = URL.createObjectURL(blob)
  } catch (error: any) {
    previewError.value = error?.message || 'No se pudo generar la vista previa'
  } finally {
    previewLoading.value = false
  }
}

async function refreshPhotos() {
  const items = await photosService.findMediaByEntity(props.entityType, props.entityId)
  photos.value = items
  emit('loaded', items)
  void loadThumbnails(items)
  return items
}

async function loadPhotos() {
  loading.value = true
  loadError.value = ''
  try {
    await refreshPhotos()
  } catch (e: any) {
    console.error(e)
    loadError.value = e?.data?.message || e?.message || 'No se pudieron cargar los adjuntos.'
  } finally {
    loading.value = false
  }
}

onMounted(() => loadPhotos())
watch(() => [props.entityType, props.entityId] as const, () => loadPhotos())
onBeforeUnmount(() => {
  clearPreviewUrl()
  clearThumbnailUrls()
})

async function handleDelete(photo: MediaPhoto) {
  if (deletingPhotoId.value) return
  const associationId = photo.photo_id || photo.id
  deletingPhotoId.value = associationId
  let deleteError: { data?: { message?: string }; message?: string } | undefined
  try {
    await photosService.remove(associationId)
  } catch (error) {
    deleteError = error as typeof deleteError
  }

  try {
    const refreshedPhotos = await refreshPhotos()
    const stillAttached = refreshedPhotos.some(item => item.id === associationId || item.file_id === photo.file_id)
    if (stillAttached) {
      toast.add({
        title: 'No se pudo quitar el adjunto',
        description: deleteError?.data?.message || deleteError?.message || 'El archivo sigue vinculado. Volvé a intentar.',
        color: 'error'
      })
      return
    }

    emit('deleted', associationId)
    if (selectedPhoto.value?.file_id === photo.file_id) previewOpen.value = false
    toast.add({ title: deleteError ? 'El adjunto ya no está en la lista' : 'Adjunto eliminado', color: 'success' })
  } catch {
    toast.add({
      title: deleteError ? 'No se pudo quitar el adjunto' : 'No se pudo actualizar la lista de adjuntos',
      description: deleteError?.data?.message || deleteError?.message || 'Volvé a abrir la galería para actualizarla.',
      color: 'error'
    })
  } finally {
    deletingPhotoId.value = null
  }
}

function formatSize(value: number | string | null | undefined) {
  const bytes = Number(value) || 0
  if (!bytes) return 'Tamaño no disponible'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const isImage = (photo: MediaPhoto) => photo.mime_type?.startsWith('image/') === true || /\.(jpe?g|png|webp|gif)$/i.test(photo.file_name || '')
const isPdf = (photo: MediaPhoto) => photo.mime_type === 'application/pdf' || /\.pdf$/i.test(photo.file_name || '')

defineExpose({ loadPhotos })
</script>

<template>
  <div class="space-y-3">
    <!-- Loading -->
    <div v-if="loading" class="flex justify-center py-4">
      <ULoader size="sm" />
    </div>

    <div v-else-if="loadError" class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning/5 p-3 text-sm">
      <p class="text-muted">{{ loadError }}</p>
      <UButton label="Volver a cargar" icon="i-lucide-refresh-cw" size="xs" variant="soft" @click="loadPhotos" />
    </div>

    <!-- Empty -->
    <div v-else-if="photos.length === 0" class="rounded-lg border border-dashed border-default py-8 text-center text-muted text-sm">
      <UIcon name="i-lucide-paperclip" class="size-8 mx-auto mb-2" />
      Todavía no hay archivos adjuntos.
    </div>

    <!-- Gallery grid -->
    <div v-else class="space-y-2">
      <div
        v-for="photo in photos"
        :key="photo.id"
        class="flex items-center gap-3 rounded-lg border border-default bg-default p-3"
      >
        <button
          class="size-16 shrink-0 overflow-hidden rounded-md bg-muted/40 text-muted hover:text-primary"
          type="button"
          :aria-label="`Vista previa de ${photo.file_name || 'archivo adjunto'}`"
          @click="openPreview(photo)"
        >
          <img v-if="isImage(photo) && thumbnailUrls[photo.id]"
          :src="thumbnailUrls[photo.id]"
          :alt="photo.file_name"
          class="w-full h-full object-cover"
          loading="lazy"
          />
          <span v-else class="flex size-full items-center justify-center">
            <UIcon :name="isImage(photo) ? 'i-lucide-image' : isPdf(photo) ? 'i-lucide-file-text' : 'i-lucide-file'" class="size-7" />
          </span>
        </button>
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-medium" :title="photo.file_name">{{ photo.file_name || 'Archivo adjunto' }}</p>
          <p class="mt-1 text-xs text-muted">
            {{ isImage(photo) ? 'Imagen' : isPdf(photo) ? 'Documento PDF' : 'Archivo' }} · {{ formatSize(photo.file_size) }}
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-1">
          <UButton
            label="Ver"
            icon="i-lucide-eye"
            size="xs"
            variant="soft"
            @click="openPreview(photo)"
          />
          <UButton
            label="Descargar"
            icon="i-lucide-download"
            size="xs"
            color="neutral"
            variant="ghost"
            :to="photo.download_url || `/api/media/files/${photo.file_id}/download`"
            external
          />
          <UButton
            v-if="!readonly || photo.can_delete"
            icon="i-lucide-trash-2"
            size="xs"
            color="error"
            variant="ghost"
            aria-label="Quitar adjunto"
            :loading="deletingPhotoId === (photo.photo_id || photo.id)"
            :disabled="deletingPhotoId !== null"
            @click="handleDelete(photo)"
          />
        </div>
      </div>
    </div>

    <!-- Lightbox -->
    <UModal v-model:open="previewOpen" :title="selectedPhoto?.file_name || 'Vista previa del comprobante'" :ui="{ content: 'sm:max-w-5xl' }">
      <template #body>
        <div v-if="selectedPhoto" class="space-y-3">
          <div v-if="previewLoading" class="flex min-h-64 flex-col items-center justify-center gap-3 text-muted">
            <UIcon name="i-lucide-loader-circle" class="size-9 animate-spin" />
            <p>Cargando vista previa...</p>
          </div>
          <UAlert
            v-else-if="previewError"
            color="error"
            variant="soft"
            icon="i-lucide-circle-alert"
            title="No se pudo mostrar el archivo"
            :description="previewError"
          />
          <img v-else-if="previewUrl && isImage(selectedPhoto)"
            :src="previewUrl"
            :alt="selectedPhoto.file_name"
            class="max-h-[70vh] w-full rounded-lg object-contain bg-muted/20"
          />
          <iframe
            v-else-if="previewUrl && isPdf(selectedPhoto)"
            :src="previewUrl"
            class="w-full h-[70vh] rounded-lg border border-default"
            title="Vista previa del PDF"
          />
          <div v-else class="p-8 text-center text-muted">Este archivo se puede descargar para visualizarlo.</div>
          <div class="flex items-center justify-between text-xs text-muted">
            <span>{{ selectedPhoto.file_name }}</span>
            <span>{{ formatSize(selectedPhoto.file_size || 0) }}</span>
          </div>
          <div class="flex justify-end">
            <UButton
              label="Descargar original"
              icon="i-lucide-download"
              :to="selectedPhoto.download_url || `/api/media/files/${selectedPhoto.file_id}/download`"
              external
            />
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
