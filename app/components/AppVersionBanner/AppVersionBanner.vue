<script setup lang="ts">
import { useChangelogService, type ChangelogChange, type ChangelogVersion } from '~/services/changelog.service'

interface Props {
  version: string
  changelogUrl: string
  message?: string
}

interface Emits {
  (e: 'dismiss'): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const changelogService = useChangelogService()
const { data: versions } = useAsyncData('app-changelog', () => changelogService.findAll(), { default: () => [] })
const { filteredTree } = useDrilldownNavigation()

const allVisibleNodes = computed(() => {
  const nodes = [] as Array<{ label: string; to?: string }>
  const visit = (items: typeof filteredTree.value) => {
    for (const item of items) {
      nodes.push(item)
      if (item.children?.length) visit(item.children)
    }
  }
  visit(filteredTree.value)
  return nodes
})

const visibleLabels = computed(() => new Set(allVisibleNodes.value.map(item => item.label.toLocaleLowerCase('es-AR'))))
const visiblePaths = computed(() => allVisibleNodes.value.map(item => item.to?.split('?')[0]).filter((path): path is string => !!path))

const universalScopes = new Set(['interface', 'ui', 'navigation', 'nav', 'layout', 'header', 'breadcrumbs', 'shortcuts', 'changelog', 'general', 'dashboard', 'help'])
const scopeRoots: Record<string, string[]> = {
  crm: ['Tareas'],
  'crm-tasks': ['Tareas'],
  tasks: ['Tareas'],
  sales: ['Ventas', 'Mis ventas'],
  'sales-orders': ['Ventas', 'Mis ventas'],
  'sales-invoices': ['Ventas'],
  'sales-delivery': ['Ventas'],
  'sales-ledger': ['Ventas', 'Reportes'],
  'sales-reports': ['Ventas', 'Reportes'],
  commissions: ['RRHH', 'Ventas', 'Reportes'],
  comisiones: ['RRHH', 'Ventas', 'Reportes'],
  'hr-commissions': ['RRHH', 'Ventas', 'Reportes'],
  hr: ['RRHH'],
  rrhh: ['RRHH'],
  employees: ['RRHH'],
  partners: ['RRHH', 'Partes interesadas'],
  stakeholders: ['Partes interesadas'],
  'business-parties': ['Partes interesadas', 'Ventas', 'Compras'],
  customers: ['Ventas'],
  clientes: ['Ventas'],
  purchases: ['Compras'],
  compras: ['Compras'],
  suppliers: ['Compras'],
  payments: ['Tesorería'],
  collections: ['Tesorería'],
  creditors: ['Tesorería'],
  'current-accounts': ['Tesorería'],
  'cash-flow': ['Tesorería'],
  'treasury-dashboard': ['Tesorería'],
  'treasury-obligations': ['Tesorería'],
  'treasury-reports': ['Tesorería', 'Reportes'],
  'bank-accounts': ['Tesorería'],
  'bank-reconciliation': ['Tesorería'],
  'cash-boxes': ['Tesorería'],
  checks: ['Tesorería'],
  cheques: ['Tesorería'],
  treasury: ['Tesorería'],
  reportes: ['Reportes'],
  reports: ['Reportes'],
  'management-reports': ['Reportes'],
  'financial-investments': ['Tesorería'],
  investments: ['Tesorería'],
  products: ['Stock'],
  productos: ['Stock'],
  inventory: ['Stock'],
  stock: ['Stock'],
  warehouses: ['Stock'],
  units: ['Stock'],
  'international-operations': ['Operaciones Internacionales'],
  'international-quotes': ['Operaciones Internacionales'],
  'international-stock': ['Operaciones Internacionales'],
  'operaciones-intl': ['Operaciones Internacionales'],
  logistica: ['Logística'],
  trips: ['Logística'],
  flota: ['Logística'],
  transporte: ['Logística'],
  maintenance: ['Logística'],
  settings: ['Configuración'],
  users: ['Configuración'],
  permissions: ['Configuración'],
  rbac: ['Configuración'],
  security: ['Configuración'],
}

function isChangeAvailable(change: ChangelogChange) {
  if (change.type === 'docs' || change.type === 'chore') return false
  const scope = change.scope?.toLocaleLowerCase('es-AR').trim()
  if (!scope) return true
  if (universalScopes.has(scope)) return true
  if (scopeRoots[scope]) return scopeRoots[scope]!.some(label => visibleLabels.value.has(label.toLocaleLowerCase('es-AR')))

  const matchingPath = visiblePaths.value.some(path => {
    const normalizedPath = path.toLocaleLowerCase('es-AR')
    const words = scope.split(/[-_\s]+/).filter(word => word.length >= 4)
    return words.some(word => normalizedPath.includes(word))
  })
  return matchingPath || visibleLabels.value.has(scope)
}

const release = computed<ChangelogVersion | null>(() => {
  const entries = versions.value ?? []
  return entries.find(item => item.tag === props.version || item.tag === `v${props.version}`) ?? entries[0] ?? null
})
const relevantChanges = computed(() => (release.value?.changes ?? []).filter(isChangeAvailable))
const shownChanges = computed(() => relevantChanges.value.slice(0, 2))
const additionalChangesCount = computed(() => Math.max(0, relevantChanges.value.length - shownChanges.value.length))
const hasVisibleUpdates = computed(() => relevantChanges.value.length > 0 || (!!release.value && !release.value.changes?.length))
const releaseLink = computed(() => ({
  path: props.changelogUrl,
  query: release.value?.tag ? { version: release.value.tag } : undefined,
}))
</script>

<template>
  <div v-if="hasVisibleUpdates" class="fixed inset-x-0 top-0 z-[100] px-3 sm:px-4" role="status" aria-live="polite">
    <section class="mx-auto flex max-w-3xl items-start gap-3 rounded-b-xl border border-primary/25 bg-default/95 px-4 py-3 shadow-xl backdrop-blur-md">
      <div class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <UIcon name="i-lucide-sparkles" class="size-5" />
      </div>

      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h2 class="text-sm font-semibold text-highlighted">Novedades para vos</h2>
          <UBadge :label="`v${version}`" color="primary" variant="subtle" size="xs" />
        </div>
        <p class="mt-0.5 text-xs text-muted">Cambios en las secciones habilitadas para tu usuario.</p>
        <ul v-if="shownChanges.length" class="mt-2 space-y-1">
          <li v-for="change in shownChanges" :key="`${change.scope}-${change.title}`" class="flex items-start gap-2 text-xs text-toned">
            <span class="mt-1.5 size-1 shrink-0 rounded-full bg-primary" />
            <span>{{ change.title }}</span>
          </li>
        </ul>
        <p v-if="additionalChangesCount" class="mt-1 text-xs text-muted">Y {{ additionalChangesCount }} novedad{{ additionalChangesCount === 1 ? '' : 'es' }} más.</p>
      </div>

      <div class="flex shrink-0 items-center gap-1.5">
        <UButton :to="releaseLink" label="Ver novedades" icon="i-lucide-arrow-up-right" size="sm" />
        <UButton color="neutral" variant="ghost" icon="i-lucide-x" size="sm" aria-label="Cerrar aviso de novedades" @click="emit('dismiss')" />
      </div>
    </section>
  </div>
</template>
