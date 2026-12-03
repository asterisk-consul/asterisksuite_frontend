import { apiProxy } from '~~/server/utils/api-proxy'

export default defineEventHandler((event) => {
  const revision = getRouterParam(event, 'revision')
  if (!revision || !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(revision)) {
    throw createError({ statusCode: 404, message: 'Imagen de perfil no encontrada.' })
  }
  setResponseHeader(event, 'X-Content-Type-Options', 'nosniff')
  setResponseHeader(event, 'Vary', 'Cookie')
  return apiProxy(event, `/auth/avatars/${revision}`, { method: 'GET', rawResponse: true })
})
