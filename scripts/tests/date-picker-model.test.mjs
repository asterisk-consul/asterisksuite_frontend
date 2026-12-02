import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import ts from 'typescript'

const require = createRequire(import.meta.url)
const nuxtRequire = createRequire(require.resolve('nuxt/package.json'))
const vue = nuxtRequire('vue')
const { parse, compileScript } = nuxtRequire('vue/compiler-sfc')
const { CalendarDate } = require('@internationalized/date')
const file = new URL('../../app/components/ui/DataPicker.vue', import.meta.url)
const { descriptor, errors } = parse(readFileSync(file, 'utf8'), { filename: file.pathname })
assert.deepEqual(errors, [])
const compiled = compileScript(descriptor, { id: 'date-picker-regression', inlineTemplate: true })
const js = ts.transpileModule(compiled.content, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
}).outputText
const module = { exports: {} }
new Function('require', 'module', 'exports', js)(name => name === 'vue' ? vue : require(name), module, module.exports)
const DatePicker = module.exports.default

// Render the real DataPicker with small stubs for Nuxt UI. Emit the same event
// that UInputDate emits when the user edits day/month/year using the keyboard.
function mountPicker(initialValue) {
  const controls = {}
  const value = vue.ref(initialValue)
  const emissions = []
  const renderer = vue.createRenderer({
    createElement: type => ({ type, children: [] }),
    createText: text => ({ text }), createComment: text => ({ text }),
    setText: (node, text) => { node.text = text },
    setElementText: (node, text) => { node.text = text },
    insert: (node, parent) => { parent.children.push(node); node.parent = parent },
    remove: node => { if (node.parent) node.parent.children = node.parent.children.filter(item => item !== node) },
    parentNode: node => node.parent, nextSibling: () => null, patchProp: () => {}
  })
  const control = (name, includeContent = false) => vue.defineComponent({
    props: ['modelValue'], emits: ['update:modelValue'],
    setup(props, { emit, slots }) {
      controls[name] = { update: next => emit('update:modelValue', next), props }
      return () => vue.h('div', null, [slots.default?.(), slots.trailing?.(), includeContent ? slots.content?.() : null])
    }
  })
  const app = renderer.createApp({
    setup: () => () => vue.h(DatePicker, {
      modelValue: value.value,
      'onUpdate:modelValue': next => { emissions.push(next); value.value = next }
    })
  })
  app.component('UInputDate', control('input'))
  app.component('UCalendar', control('calendar'))
  app.component('UPopover', control('popover', true))
  app.component('UButton', control('button'))
  app.mount({ children: [] })
  return { controls, value, emissions, unmount: () => app.unmount() }
}

test('typing 01/09 updates the value received by the payment form', async t => {
  const picker = mountPicker('2026-12-01')
  t.after(picker.unmount)
  picker.controls.input.update(new CalendarDate(2026, 9, 1))
  await vue.nextTick()
  await vue.nextTick()
  assert.equal(picker.value.value, '2026-09-01')
  assert.equal(picker.controls.calendar.props.modelValue.toString(), '2026-09-01')
  assert.equal(picker.emissions.filter(value => value === '2026-09-01').length, 1)
})

test('selecting the calendar updates the form and the keyboard input', async t => {
  const picker = mountPicker('2026-12-01')
  t.after(picker.unmount)
  picker.controls.calendar.update(new CalendarDate(2026, 9, 1))
  await vue.nextTick()
  await vue.nextTick()
  assert.equal(picker.value.value, '2026-09-01')
  assert.equal(picker.controls.input.props.modelValue.toString(), '2026-09-01')
})

test('clearing the keyboard date clears the form value', async t => {
  const picker = mountPicker('2026-09-01')
  t.after(picker.unmount)
  picker.controls.input.update(undefined)
  await vue.nextTick()
  await vue.nextTick()
  assert.equal(picker.value.value, '')
})

test('loading a saved form date updates both date controls without changing the day', async t => {
  const picker = mountPicker('2026-12-01')
  t.after(picker.unmount)
  picker.value.value = '2026-09-01'
  await vue.nextTick()
  await vue.nextTick()
  assert.equal(picker.controls.input.props.modelValue.toString(), '2026-09-01')
  assert.equal(picker.controls.calendar.props.modelValue.toString(), '2026-09-01')
})
