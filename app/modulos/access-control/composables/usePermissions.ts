import { computed } from 'vue'
import { usePermissionsStore } from '../stores/permissions.store'
import type { Permission } from '~/modulos/access-control/types/roles.types'

export interface PermissionSelectItem {
  label: string
  value: string
  module?: string
}

export interface PermissionSubgroup {
  label: string
  permissions: Permission[]
}

export interface PermissionModuleGroup {
  label: string
  icon: string
  permissions: Permission[]
  subgroups?: PermissionSubgroup[]
}

// Agrupación lógica por módulo de negocio
const MODULE_META: Record<string, { label: string; icon: string; order: number; modules: string[]; subgroups?: Record<string, string> }> = {
  access: { label: 'Acceso', icon: 'i-lucide-shield', order: 0, modules: ['roles', 'users', 'permissions'] },
  audit: { label: 'Auditoría', icon: 'i-lucide-history', order: 5, modules: ['audit'] },
  arca: { label: 'ARCA', icon: 'i-lucide-badge-check', order: 12, modules: ['arca'] },
  tasks: { label: 'Tareas', icon: 'i-lucide-kanban-square', order: 45, modules: ['tasks'] },
  reports: { label: 'Reportes', icon: 'i-lucide-chart-column-big', order: 46, modules: ['management_reports'] },
  documents: {
    label: 'Documentos', icon: 'i-lucide-file-text', order: 10, modules: ['sales', 'purchases', 'documents', 'document_types', 'document_sequences', 'fiscal-authorizations'],
    subgroups: {
      documents: 'Todos los documentos · Ventas y compras',
      sales: 'Ventas · Todos los tipos',
      'sales.quotes': 'Ventas · Presupuestos',
      'sales.orders': 'Ventas · Órdenes de venta',
      'sales.customers': 'Ventas · Clientes',
      'sales.invoices': 'Ventas · Facturas',
      'sales.delivery_notes': 'Ventas · Remitos',
      'sales.credit_notes': 'Ventas · Notas de crédito',
      'sales.debit_notes': 'Ventas · Notas de débito',
      'sales.documents': 'Ventas · Importación y exportación',
      'sales.reports': 'Ventas · Exportación de reportes',
      purchases: 'Compras · Todos los tipos',
      'purchases.orders': 'Compras · Órdenes de compra',
      'purchases.invoices': 'Compras · Facturas',
      'purchases.delivery_notes': 'Compras · Remitos',
      'purchases.credit_notes': 'Compras · Notas de crédito',
      'purchases.debit_notes': 'Compras · Notas de débito',
      'purchases.opening_balances': 'Compras · Saldos iniciales',
      'purchases.suppliers': 'Compras · Proveedores',
      'purchases.documents': 'Compras · Importación y exportación',
      'purchases.reports': 'Compras · Exportación de reportes',
      document_types: 'Configuración · Tipos de documento',
      'fiscal-authorizations': 'Configuración · Autorizaciones fiscales',
      document_sequences: 'Configuración · Secuencias'
    }
  },
  master: {
    label: 'Maestros', icon: 'i-lucide-package', order: 20,
    modules: ['products', 'units', 'categories', 'currencies', 'taxes', 'accounts', 'companies', 'product_variants', 'product_components', 'product_categories', 'product_tags', 'product_attribute_values', 'attributes', 'tags', 'business_parties', 'contacts', 'locations'],
    subgroups: {
      products: 'Productos',
      units: 'Unidades de Medida',
      categories: 'Categorías',
      currencies: 'Monedas',
      taxes: 'Impuestos',
      accounts: 'Cuentas Contables',
      companies: 'Empresas',
      attributes: 'Atributos',
      tags: 'Etiquetas',
      business_parties: 'Terceros',
      contacts: 'Contactos',
      locations: 'Ubicaciones'
    }
  },
  engineering: {
    label: 'Ingeniería y Costos', icon: 'i-lucide-wrench', order: 25,
    modules: ['engineering', 'cost_templates', 'cost_components'],
    subgroups: { engineering: 'Ingeniería', cost_templates: 'Plantillas de Costo', cost_components: 'Componentes de Costo' }
  },
  logistics: {
    label: 'Logística', icon: 'i-lucide-route', order: 30,
    modules: ['trips', 'warehouses', 'drivers', 'vehicles', 'vehicle_combinations', 'corridors', 'transfer_rates', 'dispatch_orders', 'delivery_notes', 'transport_document_types', 'pallets', 'picking', 'stock', 'logistics'],
    subgroups: {
      trips: 'Viajes',
      drivers: 'Choferes',
      vehicles: 'Vehículos',
      vehicle_combinations: 'Combinaciones de Vehículo',
      corridors: 'Corredores',
      transfer_rates: 'Tarifas de Transferencia',
      dispatch_orders: 'Órdenes de Despacho',
      delivery_notes: 'Notas de Entrega',
      transport_document_types: 'Tipos Doc. Transporte',
      warehouses: 'Almacenes',
      pallets: 'Pallets',
      picking: 'Picking',
      stock: 'Stock',
      'logistics.reports': 'Exportación de reportes'
    }
  },
  manufacturing: {
    label: 'Fabricación', icon: 'i-lucide-factory', order: 35,
    modules: ['production'],
    subgroups: { production: 'Fabricación y producción' }
  },
  intake: {
    label: 'Capturas y adjuntos', icon: 'i-lucide-paperclip', order: 36,
    modules: ['intake']
  },
  treasury: {
    label: 'Tesorería', icon: 'i-lucide-wallet', order: 40,
    modules: ['treasury', 'creditors', 'cash_boxes', 'cash_box_movements', 'cash_box_renditions', 'cash_box_transfers', 'bank_accounts', 'bank_concepts', 'bank_movements', 'bank_expenses', 'financial_investments', 'payments', 'currency_rates', 'checks', 'credit_cards', 'card_collections', 'card_settlements', 'card_settings', 'card_reports'],
    subgroups: {
      payments: 'Pagos',
      'treasury.payments': 'Pagos · Importación y exportación',
      'treasury.reports': 'Exportación de reportes',
      cash_boxes: 'Cajas',
      cash_box_movements: 'Movimientos de Caja',
      cash_box_renditions: 'Rendiciones de Caja',
      cash_box_transfers: 'Transferencias entre Cajas',
      bank_accounts: 'Bancos',
      bank_concepts: 'Conceptos bancarios',
      bank_movements: 'Movimientos bancarios',
      bank_expenses: 'Gastos bancarios',
      financial_investments: 'Inversiones financieras',
      creditors: 'Acreedores y préstamos',
      treasury: 'General',
      currency_rates: 'Tipos de Cambio',
      checks: 'Cheques',
      credit_cards: 'Tarjetas corporativas',
      card_collections: 'Cobros con tarjeta',
      card_settlements: 'Liquidaciones de tarjeta',
      card_settings: 'Configuración de tarjetas',
      card_reports: 'Reportes de tarjetas'
    }
  },
  hr: {
    label: 'RRHH', icon: 'i-lucide-users', order: 45,
    modules: ['employees', 'partners', 'vales'],
    subgroups: {
      employees: 'Empleados',
      partners: 'Socios',
      vales: 'Vales'
    }
  },
  system: {
    label: 'Sistema', icon: 'i-lucide-cog', order: 90,
    modules: ['data_import', 'trash', 'media'],
    subgroups: { data_import: 'Importación', trash: 'Papelera', media: 'Archivos' }
  },
}

function extractModule(code: string): string {
  const prefix = code.split('.')[0] ?? ''
  for (const [groupKey, meta] of Object.entries(MODULE_META)) {
    if (meta.modules.includes(prefix)) return groupKey
  }
  return 'other'
}

function getModuleMeta(module: string) {
  return MODULE_META[module] || { label: module, icon: 'i-lucide-puzzle', order: 99, modules: [], subgroups: undefined }
}

export function usePermissions() {
  const store = usePermissionsStore()

  const init = async () => {
    await store.fetchAll()
  }

  const findByCode = async (code: string) => store.findByCode(code)

  const items = computed(() =>
    store.items.map((perm) => ({
      label: perm.name,
      value: perm.code,
      module: extractModule(perm.code)
    }))
  )

  const groupedByModule = computed<PermissionModuleGroup[]>(() => {
    const map = new Map<string, Permission[]>()

    for (const perm of store.items) {
      const mod = extractModule(perm.code)
      if (!map.has(mod)) map.set(mod, [])
      map.get(mod)!.push(perm)
    }

    const groups: PermissionModuleGroup[] = []
    for (const [mod, perms] of map) {
      const meta = getModuleMeta(mod)
      const group: PermissionModuleGroup = {
        label: meta.label || mod,
        icon: meta.icon,
        permissions: perms.sort((a, b) => a.code.localeCompare(b.code))
      }

      // Crear subgrupos si existen
      if (meta.subgroups) {
        group.subgroups = []
        for (const [prefix, subLabel] of Object.entries(meta.subgroups)) {
          const subPerms = perms.filter((p) => {
            if (prefix.includes('.')) return p.code.startsWith(prefix + '.')
            return p.code.startsWith(prefix + '.') && p.code.split('.').length === 2
          })
          if (subPerms.length > 0) {
            group.subgroups.push({
              label: subLabel,
              permissions: subPerms.sort((a, b) => a.code.localeCompare(b.code))
            })
          }
        }
      }

      groups.push(group)
    }

    groups.sort((a, b) => {
      const aOrder = getModuleMeta(extractModule(a.permissions[0]?.code ?? '')).order
      const bOrder = getModuleMeta(extractModule(b.permissions[0]?.code ?? '')).order
      return aOrder - bOrder
    })

    return groups
  })

  const findByCodeSync = (code: string) =>
    store.items.find((p) => p.code === code)

  const exists = (code: string) =>
    store.items.some((p) => p.code === code)

  return {
    permissions: computed(() => store.items),
    loading: computed(() => store.loading),
    error: computed(() => store.error),
    total: computed(() => store.items.length),
    items,
    groupedByModule,
    findByCode,
    findByCodeSync,
    exists,
    init
  }
}
