import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import ts from 'typescript'

const require = createRequire(import.meta.url)
const nuxtRequire = createRequire(require.resolve('nuxt/package.json'))
const { parse } = nuxtRequire('vue/compiler-sfc')
const { createMemoryHistory, createRouter } = nuxtRequire('vue-router')
const vue = nuxtRequire('vue')
const orderId = '45c9bb6e-ba15-4369-981b-bd03473fb869'
const salesPath = `/erp/sales/${orderId}`

test('los enlaces históricos de OV abren el detalle de ventas con sus parámetros', async () => {
  const file = new URL('../../app/pages/erp/orders/[id]/index.vue', import.meta.url)
  const { descriptor, errors } = parse(readFileSync(file, 'utf8'))
  assert.deepEqual(errors, [])
  let pageMeta
  new Function('definePageMeta', descriptor.scriptSetup.content)(meta => { pageMeta = meta })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/erp/orders/:id', redirect: pageMeta.redirect },
      { path: '/erp/sales/:id', component: {} },
    ],
  })

  await router.push(`/erp/orders/${orderId}?from=report#items`)

  assert.equal(router.currentRoute.value.fullPath, `${salesPath}?from=report#items`)
})

test('la cuenta corriente abre la OV en el mismo detalle que el listado de ventas', () => {
  const file = new URL('../../app/modulos/erp/current-accounts/columns.ts', import.meta.url)
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  })
  const dependencies = {
    vue,
    '#components': { NuxtLink: () => null },
    '@/composables/table/createColumns': { createTableBuilder: () => columns => columns },
    './utils': { resolveCurrentAccountDescription: value => value },
    '~/components/current-account/DocumentChainPopover.vue': {},
  }
  const exports = {}
  new Function('require', 'exports', outputText)(name => dependencies[name], exports)
  const columns = exports.currentAccountEntryColumns({ partyType: 'CUSTOMER' })
  const reference = columns.find(column => column.key === 'reference')
  const cell = reference.cell({
    row: {
      original: {
        reference_id: orderId,
        reference_type: 'document',
        document_chain: [{ id: orderId, category: 'ORDER' }],
      },
    },
  })

  assert.equal(cell.children[0].props.to, salesPath)
})
