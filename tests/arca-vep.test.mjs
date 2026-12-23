import test from 'node:test'
import assert from 'node:assert/strict'
import { parseVeps, canAssociateVep, vepState } from '../app/modulos/erp/fiscal/arca-vep.ts'

const cuit = '30123456789'
const header = 'Estado;Nro. VEP;CUIT;Importe;Descripción;Fecha de Pago;Vencimiento\n'
const sample = 'En RED LINK;54581769;30-12345678-9;1.315,25;"IVA; período 11";;31/12/2026'

test('consulta de ARCA en pesos con cabecera, texto entre comillas e importe local', () => {
  const [row] = parseVeps(header + sample, cuit)
  assert.deepEqual(row, { id: '54581769', cuit, amount: 1315.25, description: 'IVA; período 11',
    status: 'En RED LINK', paidAt: '', dueDate: '2026-12-31' })
  assert.equal(canAssociateVep(row, '2026-12-31'), true)
  for (const status of ['Pagado', 'Expirado', 'Revertido', 'Desconocido', '']) {
    assert.equal(canAssociateVep({ ...row, status }, '2026-12-31'), false)
  }
  assert.equal(canAssociateVep({ ...row, paidAt: '10/10/2026' }, '2026-12-31'), false)
})

test('interpreta CSV con comas y montos entrecomillados', () => {
  assert.equal(parseVeps('VEP,CUIT,Importe\n123,30123456789,"315,00"', cuit)[0].amount, 315)
})

test('rechaza CUIT ajeno, repeticiones, fechas o importes inválidos y archivos grandes', () => {
  assert.throws(() => parseVeps(header + sample, '30123456788'), /otro CUIT/)
  assert.throws(() => parseVeps(header + sample + '\n' + sample, cuit), /repetido/)
  assert.throws(() => parseVeps(header + sample.replace('31/12', '31/11'), cuit), /fecha/)
  for (const invalid of ['0', '-10', 'USD 10', '1,2345', '1.23.4']) {
    assert.throws(() => parseVeps(header + sample.replace('1.315,25', invalid), cuit))
  }
  assert.throws(() => parseVeps(header + (sample + '\n').repeat(501), cuit), /500/)
})

test('pendientes por fecha argentina y pagos locales al pegar desde la consulta', () => {
  const [row] = parseVeps((header + sample).replaceAll(';', '\t'), cuit)
  assert.equal(vepState(row, '2026-12-31'), 'A pagar')
  assert.equal(vepState(row, '2027-01-01'), 'Vencido')
  assert.equal(vepState(row, '2026-12-31', true), 'Pagado en Tesorería')
  assert.equal(vepState({ ...row, status: '' }, '2026-12-31'), 'Revisar estado')
  assert.equal(vepState({ ...row, paidAt: '10/10/2026' }, '2026-12-31'), 'Pagado')
})

test('conserva fecha de pago vacía y columnas sin título al pegar la tabla completa', () => {
  const [row] = parseVeps('\tEstado\tNro. VEP\tCUIT\tImporte\tFecha de Pago\t\r\n\tPendiente\t123\t30123456789\t5.300,10\t\t', cuit)
  assert.equal(row.paidAt, '')
  assert.equal(row.amount, 5300.10)
  assert.equal(vepState(row, '2026-12-31'), 'A pagar')
})
