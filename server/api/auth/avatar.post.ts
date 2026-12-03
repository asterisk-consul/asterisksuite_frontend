import { apiProxy } from '~~/server/utils/api-proxy'
import { readAvatarMultipart } from '~~/server/utils/avatar-multipart'

export default defineEventHandler(async event => apiProxy(event, '/auth/me/avatar', {
  method: 'POST',
  ...await readAvatarMultipart(event),
}))
