import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

// Ejecuta el servicio real. Un cambio de selección por sí solo todavía no
// garantiza que el proxy haya cambiado la cookie: debe esperarse la recarga.
const source = readFileSync(new URL('../../app/modulos/erp/payments/service/advance-assistance.service.ts', import.meta.url), 'utf8')
const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
function setup() {
  const auth = { selectedCompany: { id: 'company-A' } }
  const calls = []
  const exports = {}
  new Function('require', 'exports', '$fetch', code)(
    () => ({ useAuthStore: () => auth }), exports,
    async (path, options) => { calls.push({ path, options }); return { advances: [], documents: [] } },
  )
  return { auth, calls, service: exports.useAdvanceAssistanceService() }
}
test('envía la consulta del tercero y la factura por el proxy de la empresa actual', async () => {
  const { calls, service } = setup()
  const abort = new AbortController()
  await service.context('party', 'COLLECTION', 'invoice', abort.signal)
  assert.equal(calls[0].path, '/api/backend/erp/advance-assistance/context')
  assert.deepEqual(calls[0].options.query, { party_id: 'party', type: 'COLLECTION', document_id: 'invoice' })
  assert.equal(calls[0].options.signal, abort.signal)
})
test('al cambiar empresa bloquea lecturas y mutaciones hasta recrear el servicio con la recarga', async () => {
  const { auth, calls, service } = setup()
  auth.selectedCompany = { id: 'company-B' }
  await assert.rejects(service.context('party', 'PAYMENT'), /empresa cambió/)
  await assert.rejects(service.confirmPayment('payment', {}), /empresa cambió/)
  await assert.rejects(service.documentAction('invoice', [{ payment_id: 'payment', amount: 100 }], true), /empresa cambió/)
  await assert.rejects(service.followup('payment', { intent: 'REVIEW', note: 'Revisar' }), /empresa cambió/)
  assert.equal(calls.length, 0)
})
