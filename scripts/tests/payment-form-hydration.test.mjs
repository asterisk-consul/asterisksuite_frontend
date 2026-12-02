import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import ts from 'typescript'

// Execute the component's actual hydration watcher with Vue reactivity. Loading
// catalogues asynchronously must not reset an advance entered without a model.
// No Nuxt server, DOM, network or database is involved.
const require = createRequire(import.meta.url)
const nuxtRequire = createRequire(require.resolve('nuxt/package.json'))
const { reactive, ref, watch, nextTick, effectScope } = nuxtRequire('vue')
const source = readFileSync(new URL('../../app/modulos/erp/payments/components/PaymentForm.vue', import.meta.url), 'utf8')
const script = source.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)?.[1]
assert.ok(script, 'PaymentForm must contain a script')
const ast = ts.createSourceFile('PaymentForm.ts', script, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
const hydrationWatcher = ast.statements.find(statement => {
  if (!ts.isExpressionStatement(statement) || !ts.isCallExpression(statement.expression)) return false
  const call = statement.expression
  if (call.expression.getText(ast) !== 'watch') return false
  const sources = call.arguments[0]?.getText(ast) ?? ''
  return ['props.modelValue', 'props.pendingPurchaseDocuments', 'props.pendingSalesDocuments', 'props.initialWithholdings']
    .every(name => sources.includes(name))
})
assert.ok(hydrationWatcher, 'Locate the model and catalogue hydration watcher')
const watcherCode = ts.transpileModule(hydrationWatcher.getText(ast), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
}).outputText

function createHarness(modelValue) {
  const defaultForm = { type: 'PAYMENT', payment_mode: 'NORMAL', date: '2026-12-01', party_id: '', amount: 0 }
  const props = reactive({ modelValue, pendingPurchaseDocuments: [], pendingSalesDocuments: [], initialWithholdings: undefined, saveOnlyWhenDirty: false, readonly: false })
  const form = reactive({ ...defaultForm })
  const scope = effectScope()
  const bindings = {
    props, form, defaultForm, watch, nextTick,
    selectedDocs: ref(new Map()), bankCharges: ref([]), withholdings: ref([]),
    dirtySections: ref([]), resetPaymentDraftSnapshot: () => {}
  }
  scope.run(() => new Function(...Object.keys(bindings), watcherCode)(...Object.values(bindings)))
  return { props, form, stop: () => scope.stop() }
}

for (const type of ['PAYMENT', 'COLLECTION']) {
  test(`${type} advance keeps its backdated date while pending documents arrive`, async t => {
    const harness = createHarness(undefined)
    t.after(harness.stop)
    Object.assign(harness.form, { type, payment_mode: 'ADVANCE', date: '2026-09-18', party_id: 'party', amount: 4000 })
    harness.props.pendingPurchaseDocuments = [{ id: 'purchase' }]
    await nextTick()
    harness.props.pendingSalesDocuments = [{ id: 'sale' }]
    await nextTick()
    assert.deepEqual({ ...harness.form }, { type, payment_mode: 'ADVANCE', date: '2026-09-18', party_id: 'party', amount: 4000 })
  })
}

test('late withholding options do not erase an advance date', async t => {
  const harness = createHarness(undefined)
  t.after(harness.stop)
  harness.form.date = '2026-08-13'
  harness.props.initialWithholdings = []
  await nextTick()
  assert.equal(harness.form.date, '2026-08-13')
})

test('pending documents keep unsaved date changes in an existing draft', async t => {
  const harness = createHarness({ type: 'PAYMENT', payment_mode: 'ADVANCE', date: '2026-09-18', amount: 4000 })
  t.after(harness.stop)
  harness.form.date = '2026-09-20'
  harness.props.pendingSalesDocuments = [{ id: 'sale' }]
  await nextTick()
  assert.equal(harness.form.date, '2026-09-20')
})

test('explicitly clearing the model resets once and later catalogues preserve new input', async t => {
  const harness = createHarness({ date: '2026-09-18', payment_mode: 'ADVANCE', amount: 4000 })
  t.after(harness.stop)
  harness.props.modelValue = undefined
  await nextTick()
  assert.equal(harness.form.date, '2026-12-01')
  assert.equal(harness.form.amount, 0)
  harness.form.date = '2026-10-28'
  harness.props.pendingPurchaseDocuments = []
  await nextTick()
  assert.equal(harness.form.date, '2026-10-28')
})
