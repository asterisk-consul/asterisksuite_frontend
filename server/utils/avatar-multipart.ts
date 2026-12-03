import type { H3Event } from 'h3'

const MAX_MULTIPART_BYTES = 1024 * 1024 + 16 * 1024

export async function readAvatarMultipart(event: H3Event) {
  const contentType = getRequestHeader(event, 'content-type')
  if (!contentType?.toLowerCase().startsWith('multipart/form-data;')) {
    throw createError({ statusCode: 415, message: 'Seleccioná un archivo de imagen.' })
  }

  const tooLarge = () => createError({ statusCode: 413, message: 'La imagen de perfil admite hasta 1 MB.' })
  if (Number(getRequestHeader(event, 'content-length')) > MAX_MULTIPART_BYTES) throw tooLarge()

  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of event.node.req.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += bytes.length
    if (size > MAX_MULTIPART_BYTES) throw tooLarge()
    chunks.push(bytes)
  }

  const body = Buffer.concat(chunks, size)
  return { contentType, body: new Uint8Array(body.buffer, body.byteOffset, body.byteLength) }
}
