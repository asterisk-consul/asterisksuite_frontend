import { apiProxy } from '~~/server/utils/api-proxy'

export default defineEventHandler(event => apiProxy(event, '/auth/me/avatar', { method: 'DELETE' }))
