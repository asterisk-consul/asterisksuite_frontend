export interface Photo {
  id: string
  entity_type: string
  entity_id: string
  file_id: string
  photo_type?: string
  created_at: string
  updated_at: string
}

export interface MediaPhoto {
  /** ID de la asociación; es el identificador que espera el endpoint DELETE. */
  id: string
  photo_id: string
  file_id: string
  photo_type: string | null
  url: string
  download_url: string
  thumb_url: string | null
  medium_url: string | null
  file_name: string
  file_size: number
  mime_type: string
  can_delete?: boolean
}

export interface CreatePhotoDto {
  entity_type: string
  entity_id: string
  file_id: string
  photo_type?: string
}

export interface MediaAttachment {
  id: string
  file_id: string
  file_name: string
  mime_type: string
  file_size: number
  url: string
  download_url: string
  thumb_url: string | null
}
