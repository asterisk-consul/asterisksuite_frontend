import type {
  Photo,
  MediaPhoto,
  CreatePhotoDto,
  MediaAttachment,
} from '~/modulos/logistica/media/photos/photos.types'

export const usePhotosService = () => {
  const create = (payload: CreatePhotoDto) =>
    $fetch<Photo>('/api/photos', {
      method: 'POST',
      body: payload
    })

  const findByEntity = (entityType: string, entityId: string) =>
    $fetch<Photo[]>(`/api/photos/${entityType}/${entityId}`)

  const findMediaByEntity = (entityType: string, entityId: string) =>
    $fetch<MediaPhoto[]>(`/api/media/photos/${entityType}/${entityId}`, { cache: 'no-store' })

  const findTaskAttachments = (taskId: string, signal?: AbortSignal) =>
    $fetch<MediaAttachment[]>(`/api/media/photos/task/${taskId}`, { signal })

  const getTaskBoardAttachments = (boardId: string) =>
    $fetch<{ items: Array<Record<string, any>>; has_more: boolean; has_more_tasks: boolean }>(`/api/media/task-boards/${boardId}/attachments`)

  const uploadMedia = (body: FormData) =>
    $fetch<any>('/api/media/upload', { method: 'POST', body })

  const getMediaBlob = async (url: string) => {
    const response = await fetch(url, { credentials: 'include' })
    if (!response.ok) throw new Error(`No se pudo abrir el archivo (${response.status})`)
    return response.blob()
  }

  const remove = (photoId: string) =>
    $fetch<void>(`/api/media/photos/${photoId}`, { method: 'DELETE' })

  const findProductPhotos = (productId: string) =>
    $fetch<any[]>(`/api/media/photos/product/${productId}`)

  return {
    create,
    findByEntity,
    findMediaByEntity,
    findTaskAttachments,
    getTaskBoardAttachments,
    uploadMedia,
    getMediaBlob,
    remove
  }
}
