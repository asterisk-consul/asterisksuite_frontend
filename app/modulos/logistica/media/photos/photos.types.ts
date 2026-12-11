export interface Photo {
  id: string
  entity_type: string
  entity_id: string
  file_id: string
  photo_type?: string
  created_at: string
  updated_at: string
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
