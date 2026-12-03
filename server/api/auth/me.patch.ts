import { apiProxy } from '~~/server/utils/api-proxy'
import { readAvatarMultipart } from '~~/server/utils/avatar-multipart'

export default defineEventHandler(async (event) => {
  const contentType = getRequestHeader(event, 'content-type')?.toLowerCase()
  const payload = contentType?.startsWith('multipart/form-data;')
    ? await readAvatarMultipart(event)
    : { body: await readBody(event) }

  return apiProxy(event, '/auth/me', { method: 'PATCH', ...payload })
})
