export interface VepRow {
  id: string
  cuit: string
  amount: number
  description: string
  status: string
  paidAt: string
  dueDate: string
}

export type VepDraft = { companyId: string, userId: string, row: VepRow }

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')

function splitLine(line: string, sep: string) {
  const fields: string[] = []
  let value = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') { value += '"'; i++ }
      else quoted = !quoted
    } else if (ch === sep && !quoted) {
      if (fields.length >= 80) throw new Error('La consulta tiene demasiadas columnas.')
      fields.push(value.trim())
      value = ''
    } else value += ch
  }
  if (quoted) throw new Error('Hay comillas sin cerrar. Revisá el archivo.')
  return [...fields, value.trim()]
}

function parseAmount(raw: string) {
  const money = raw.replace(/^(ARS|\$)\s*/i, '')
  const value = /^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(money)
    ? Number(money.replaceAll('.', '').replace(',', '.'))
    : /^\d+\.\d{1,2}$/.test(money) ? Number(money) : NaN
  return value > 0 && Number.isSafeInteger(Math.round(value * 100)) ? value : NaN
}

function dueDate(raw: string) {
  if (!raw || raw === '-') return ''
  const key = raw.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Number.isFinite(Date.parse(key)) ||
      new Date(key).toISOString().slice(0, 10) !== key) throw new Error('Revisá la fecha de vencimiento del VEP.')
  return key
}

export function parseVeps(text: string, cuit: string): VepRow[] {
  if (!/^\d{11}$/.test(cuit)) throw new Error('Falta el CUIT de la empresa.')
  if (text.length > 512 * 1024) throw new Error('La consulta supera los 512 KB.')
  const lines = text.split(/\r\n?|\n/).filter(line => line.trim())
  if (lines.length < 2 || lines.length > 501) throw new Error('Incluí el encabezado y entre 1 y 500 VEP.')
  const header = lines.shift()!
  const separator = header.includes('\t') ? '\t' : header.includes(';') ? ';' : ','
  const columns = splitLine(header, separator).map(normalize)
  const col = (...names: string[]) => columns.findIndex(key => names.includes(key))
  const number = col('vep', 'nrovep', 'numerovep', 'nvep', 'nrodevep', 'numerodevep')
  const taxpayer = col('cuit', 'cuitcontribuyente', 'cuitdelcontribuyente', 'contribuyentecuit')
  const amount = col('importe', 'importetotal', 'importevep', 'monto', 'total')
  if ([number, taxpayer, amount].includes(-1)) throw new Error('Se necesitan las columnas Nro. VEP, CUIT e Importe.')
  const ids = new Set<string>()
  return lines.map((line, index) => {
    const fields = splitLine(line, separator)
    const get = (...names: string[]) => fields[col(...names)] ?? ''
    const id = fields[number] ?? ''
    const value = parseAmount(fields[amount] ?? '')
    const row = 'Fila ' + (index + 2)
    if (fields.length !== columns.length || !/^\d{1,20}$/.test(id) || !Number.isFinite(value) ||
        !['', 'ARS', '$'].includes(get('moneda').toUpperCase())) throw new Error(row + ' con datos inválidos. Revisá el número y el importe en pesos.')
    if (fields[taxpayer]?.replace(/[\s-]/g, '') !== cuit) throw new Error(row + ' de otro CUIT. Filtrá por la empresa activa.')
    if (ids.has(id)) throw new Error(row + ' con número de VEP repetido.')
    ids.add(id)
    return {
      id, cuit, amount: value, description: get('descripcion', 'concepto', 'tipodepago'),
      status: get('estado', 'estadovep'), paidAt: get('fechadepago', 'fechapago').replace(/^-$/, ''),
      dueDate: dueDate(get('vencimiento', 'fechadevencimiento', 'fechaexpiracion', 'fechadeexpiracion')),
    }
  })
}

export function vepState(row: VepRow, today: string, paidLocally = false) {
  const status = normalize(row.status)
  if (paidLocally) return 'Pagado en Tesorería'
  if (row.paidAt || ['pagado', 'pagada', 'abonado'].includes(status)) return 'Pagado'
  if (/^(revertido|anulado|cancelado)$/.test(status)) return 'Anulado o revertido'
  if (/^(expirado|vencido)$/.test(status) || (row.dueDate && row.dueDate < today)) return 'Vencido'
  if (/^(pendiente|pendientedepago|apagar|enredlink|enbanelco|eninterbanking|enpagomiscuentas|generado|enviado)$/.test(status)) return 'A pagar'
  return 'Revisar estado'
}

export function canAssociateVep(row: VepRow, today: string) {
  return vepState(row, today) === 'A pagar'
}
