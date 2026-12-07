import { apiProxy } from '~~/server/utils/api-proxy'

export default defineEventHandler((event) => {
  const boardId = getRouterParam(event, 'boardId')
  if (!boardId) {
    throw createError({ statusCode: 400, statusMessage: 'Falta el identificador del tablero' })
  }

  return apiProxy(event, `/media/task-boards/${boardId}/attachments`)
})
