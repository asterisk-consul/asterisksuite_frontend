import { apiProxy } from '~~/server/utils/api-proxy'
import { readLimitedMultipart } from '~~/server/utils/limited-multipart'

export default defineEventHandler(async event => apiProxy(event, '/erp/arca/settings/credentials', {
  method: 'POST',
  query: getQuery(event).environment === 'PRODUCTION' ? { environment: 'PRODUCTION' } : undefined,
  // Conservar el boundary y los bytes originales del CUIT y ambos archivos.
  ...await readLimitedMultipart(event, 2 * 64 * 1024 + 16 * 1024,
    'Enviá el CUIT, el certificado y la clave privada.', 'Cada archivo admite hasta 64 KB.')
}))
