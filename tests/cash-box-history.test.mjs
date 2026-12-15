import test from 'node:test'
import assert from 'node:assert/strict'
import { buildCashBoxHistory, summarizeCashBoxSession, cashBoxDifference } from '../app/modulos/erp/cash-box-movements/cash-box-history.ts'

const movement = (id, date, before, after, session = 'session', currency = 'ARS', created = date) => ({
  id, date, created_at: created, balance_before: before, balance_after: after,
  session_id: session, currency_code: currency
})

test('reconstruye saldos por fecha de impacto aunque se carguen después', () => {
  const rows = [
    movement('14', '2026-12-14T10:00:00Z', 100, 130),
    movement('11', '2026-12-11T10:00:00Z', 130, 150, 'session', 'ARS', '2026-12-15T10:00:00Z')
  ]
  const history = buildCashBoxHistory(rows, [{ currency_code: 'ARS', balance: 150 }])
  assert.deepEqual(history.get('11'), { before: 100, after: 120 })
  assert.deepEqual(history.get('14'), { before: 120, after: 150 })
})

test('separa ingresos y egresos de la sesión y moneda e ignora eliminados', () => {
  const rows = [
    movement('1', '2026-12-11', 0, 100.25),
    movement('2', '2026-12-12', 100.25, 80.10),
    movement('3', '2026-12-12', 0, 500, 'other'),
    movement('4', '2026-12-12', 0, 500, 'session', 'USD'),
    { ...movement('5', '2026-12-12', 0, 500), deleted_at: '2026-12-13' }
  ]
  assert.deepEqual(summarizeCashBoxSession(rows, 'session', 'ARS'), { income: 100.25, expenses: 20.15 })
  assert.equal(cashBoxDifference(100.25, 80.10), 20.15)
})
