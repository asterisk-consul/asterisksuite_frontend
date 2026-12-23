import type { H3Event } from 'h3'

export async function readLimitedMultipart(event: H3Event, maxBytes: number, invalid: string, oversized: string) {
  const contentType = getRequestHeader(event, 'content-type')
  if (!contentType?.toLowerCase().startsWith('multipart/form-data;')) {
    throw createError({ statusCode: 415, message: invalid })
  }

  const tooLarge = () => createError({ statusCode: 413, message: oversized })
  if (Number(getRequestHeader(event, 'content-length')) > maxBytes) throw tooLarge()

  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of event.node.req.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += bytes.length
    if (size > maxBytes) throw tooLarge()
    chunks.push(bytes)
  }

  const body = Buffer.concat(chunks, size)
  return { contentType, body: new Uint8Array(body.buffer, body.byteOffset, body.byteLength) }
}
