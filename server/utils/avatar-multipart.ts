import type { H3Event } from 'h3'
import { readLimitedMultipart } from './limited-multipart'

export function readAvatarMultipart(event: H3Event) {
  return readLimitedMultipart(event, 1024 * 1024 + 16 * 1024,
    'Seleccioná un archivo de imagen.', 'La imagen de perfil admite hasta 1 MB.')
}
