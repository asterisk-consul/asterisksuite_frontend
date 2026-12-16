import { supplierCreatePermissions, supplierReadPermissions } from '~/modulos/access-control/composables/useSupplierAccess'
import { customerCreatePermissions, customerReadPermissions } from '~/modulos/access-control/composables/usePartyDirectoryAccess'

export interface DrilldownNode {
  label: string
  icon?: string
  to?: string
  exact?: boolean
  permission?: string
  permissions?: string[]
  strictPermissions?: boolean
  moduleCode?: string
  visibleIf?: 'is_salesperson' | 'is_platform_admin' | 'has_intercompany'
  children?: DrilldownNode[]
}

// 🔥 ÁRBOL UNIFICADO DE NAVEGACIÓN (drill-down)
// Campo `permission`: si el usuario no tiene este permiso, el nodo no se muestra
export const navigationTree: DrilldownNode[] = [
  {
    label: 'Inicio',
    icon: 'i-lucide-house',
    to: '/',
    exact: true
  },

  // ─── MIS VENTAS ──────────────────────────────────────────────
  {
    label: 'Mis ventas',
    moduleCode: 'SALES',
    icon: 'i-lucide-bar-chart-3',
    to: '/mis-ventas',
    visibleIf: 'is_salesperson',
    children: [
      { label: 'Resumen', icon: 'i-lucide-layout-dashboard', to: '/mis-ventas' },
      { label: 'Mis órdenes', icon: 'i-lucide-file-text', to: '/mis-ventas/ordenes' },
      { label: 'Pend. de cobro', icon: 'i-lucide-clock', to: '/mis-ventas/pendientes' },
      { label: 'Por cliente', icon: 'i-lucide-users', to: '/mis-ventas/por-cliente' },
      { label: 'Análisis', icon: 'i-lucide-bar-chart-3', to: '/mis-ventas/analisis' }
    ]
  },

  // ─── ERP: VENTAS ───────────────────────────────────────────────
  {
    label: 'Ventas',
    moduleCode: 'SALES',
    icon: 'i-lucide-receipt',
    children: [
      {
        label: 'Resumen',
        icon: 'i-lucide-layout-dashboard',
        to: '/erp/sales',
        permissions: ['sales.read', 'documents.read']
      },
      {
        label: 'Presupuestos',
        icon: 'i-lucide-file-text',
        to: '/erp/budgets',
        permissions: ['sales.quotes.read', 'sales.read', 'documents.read']
      },
      {
        label: 'Órdenes de Venta',
        icon: 'i-lucide-shopping-cart',
        to: '/erp/orders',
        permissions: ['sales.orders.read', 'sales.read', 'documents.read']
      },
      {
        label: 'Facturas',
        icon: 'i-lucide-receipt-text',
        to: '/erp/sales/comprobantes?category=INVOICE',
        permissions: ['sales.invoices.read', 'sales.read', 'documents.read']
      },
      {
        label: 'NC y ND',
        icon: 'i-lucide-file-diff',
        to: '/erp/sales/comprobantes?category=NOTES',
        permissions: [
          'sales.credit_notes.read',
          'sales.debit_notes.read',
          'sales.read',
          'documents.read'
        ]
      },
      {
        label: 'Todos los comprobantes',
        icon: 'i-lucide-file-check',
        to: '/erp/sales/comprobantes',
        permissions: [
          'sales.invoices.read',
          'sales.credit_notes.read',
          'sales.debit_notes.read',
          'sales.receipts.read',
          'sales.read',
          'documents.read'
        ]
      },
      {
        label: 'Remitos',
        icon: 'i-lucide-truck',
        to: '/erp/remitos',
        permissions: ['sales.delivery_notes.read', 'sales.read', 'documents.read']
      },
      {
        label: 'Clientes',
        icon: 'i-lucide-users',
        to: '/erp/sales/customers',
        permissions: customerReadPermissions,
        children: [
          { label: 'Listado', icon: 'i-lucide-list', to: '/erp/sales/customers' },
          { label: 'Nuevo cliente', icon: 'i-lucide-user-plus', to: '/erp/sales/customers/create', permissions: customerCreatePermissions }
        ]
      },
      {
        label: 'Resumen de productos vendidos',
        icon: 'i-lucide-bar-chart-3',
        to: '/erp/sales/sales-reports/salesProducts',
        permissions: ['sales.read', 'documents.read']
      },
      {
        label: 'Ventas por Punto de Venta',
        icon: 'i-lucide-map-pin',
        to: '/erp/sales/sales-reports/by-point-of-sale',
        permissions: ['sales.read', 'documents.read']
      }
    ]
  },

  {
    label: 'Tareas',
    moduleCode: 'CRM',
    icon: 'i-lucide-kanban-square',
    to: '/erp/tasks',
    permission: 'tasks.read'
  },

  // ─── ERP: COMPRAS ──────────────────────────────────────────────
  {
    label: 'Compras',
    moduleCode: 'PURCHASES',
    icon: 'i-lucide-folder-closed',
    children: [
      {
        label: 'Resumen',
        icon: 'i-lucide-layout-dashboard',
        to: '/erp/purchases/',
        permissions: ['purchases.read', 'documents-purchases.read', 'documents.read']
      },
      {
        label: 'Órdenes de Compra',
        icon: 'i-lucide-shopping-cart',
        to: '/erp/purchases/orders',
        permissions: ['purchases.orders.read', 'purchases.read', 'documents-purchases.read', 'documents.read']
      },
      {
        label: 'Remitos de Compra',
        icon: 'i-lucide-truck',
        to: '/erp/purchases/remitos',
        permissions: ['purchases.delivery_notes.read', 'purchases.read', 'documents-purchases.read', 'documents.read']
      },
      {
        label: 'Facturas',
        icon: 'i-lucide-receipt-text',
        to: '/erp/purchases/comprobantes?category=INVOICE',
        permissions: ['purchases.invoices.read', 'purchases.read', 'documents-purchases.read', 'documents.read']
      },
      {
        label: 'NC y ND',
        icon: 'i-lucide-file-diff',
        to: '/erp/purchases/comprobantes?category=NOTES',
        permissions: [
          'purchases.credit_notes.read',
          'purchases.debit_notes.read',
          'purchases.read',
          'documents-purchases.read',
          'documents.read'
        ]
      },
      {
        label: 'Todos los comprobantes',
        icon: 'i-lucide-file-check',
        to: '/erp/purchases/comprobantes',
        permissions: [
          'purchases.invoices.read',
          'purchases.credit_notes.read',
          'purchases.debit_notes.read',
          'purchases.receipts.read',
          'purchases.opening_balances.read',
          'purchases.read',
          'documents-purchases.read',
          'documents.read'
        ]
      },
      {
        label: 'Proveedores',
        icon: 'i-lucide-building-2',
        to: '/erp/purchases/suppliers',
        permissions: supplierReadPermissions,
        children: [
          { label: 'Listado', icon: 'i-lucide-list', to: '/erp/purchases/suppliers' },
          { label: 'Nuevo proveedor', icon: 'i-lucide-user-plus', to: '/erp/purchases/suppliers/create', permissions: supplierCreatePermissions }
        ]
      },
      {
        label: 'Resumen de productos comprados',
        icon: 'i-lucide-bar-chart-3',
        to: '/erp/purchases/purchases-reports/purchasesProducts',
        permissions: ['purchases.read', 'documents-purchases.read', 'documents.read']
      }
    ]
  },

  // ─── ERP: TESORERÍA ────────────────────────────────────────────
  {
    label: 'Tesorería',
    moduleCode: 'TREASURY',
    icon: 'i-lucide-wallet',
    to: '/erp/treasury/dashboard',
    children: [
      {
        label: 'Resumen',
        icon: 'i-lucide-layout-dashboard',
        to: '/erp/treasury/dashboard',
        permission: 'payments.read'
      },
      {
        label: 'Cajas y bancos',
        icon: 'i-lucide-wallet-cards',
        to: '/erp/treasury/cash-boxes',
        children: [
          { label: 'Cajas', icon: 'i-lucide-wallet', to: '/erp/treasury/cash-boxes', permission: 'cash_boxes.read' },
          { label: 'Cuentas bancarias', icon: 'i-lucide-landmark', to: '/erp/treasury/bank-accounts', permission: 'bank_accounts.read' },
          {
            label: 'Transferencias',
            icon: 'i-lucide-arrow-left-right',
            to: '/erp/treasury/cash-box-transfers',
            permission: 'cash_box_transfers.read'
          },
          {
            label: 'Entre empresas',
            icon: 'i-lucide-building-2',
            to: '/erp/treasury/intercompany',
            permissions: ['payments.read', 'cash_box_transfers.read'],
            visibleIf: 'has_intercompany'
          }
        ]
      },
      {
        label: 'Pagos y cobros',
        icon: 'i-lucide-hand-coins',
        to: '/erp/treasury/payments',
        permission: 'payments.read'
      },
      {
        label: 'Capturas pendientes',
        icon: 'i-lucide-inbox',
        to: '/erp/treasury/intake',
        permission: 'intake.read'
      },
      { label: 'Cheques', icon: 'i-lucide-square-check', to: '/erp/treasury/checks', permission: 'payments.read' },
      {
        label: 'Tarjetas',
        icon: 'i-lucide-credit-card',
        permissions: ['credit_cards.company.read', 'card_collections.read', 'card_settlements.read'],
        children: [
          {
            label: 'Tarjetas y resúmenes',
            icon: 'i-lucide-wallet-cards',
            to: '/erp/treasury/cards',
            permissions: ['credit_cards.company.read', 'card_settings.read']
          },
          {
            label: 'Liquidaciones',
            icon: 'i-lucide-landmark',
            to: '/erp/treasury/card-settlements',
            permission: 'card_settlements.read'
          },
          {
            label: 'Reporte de tarjetas',
            icon: 'i-lucide-chart-column',
            to: '/erp/treasury/reports/cards',
            permission: 'card_reports.read'
          }
        ]
      },
      {
        label: 'Cuentas corrientes',
        icon: 'i-lucide-file-text',
        to: '/erp/treasury/current-accounts',
        permission: 'payments.read'
      },
      {
        label: 'Acreedores y préstamos',
        moduleCode: 'CREDITORS',
        icon: 'i-lucide-hand-coins',
        to: '/erp/treasury/creditors',
        permission: 'creditors.read'
      },
      {
        label: 'Inversiones',
        moduleCode: 'FINANCIAL_INVESTMENTS',
        icon: 'i-lucide-chart-no-axes-combined',
        to: '/erp/treasury/investments',
        permission: 'financial_investments.read'
      },
      {
        label: 'Flujo de caja',
        moduleCode: 'CASH_FLOW',
        icon: 'i-lucide-calendar-range',
        to: '/erp/treasury/cash-flow',
        permission: 'payments.read'
      },
      {
        label: 'Impuestos y servicios',
        icon: 'i-lucide-landmark',
        to: '/erp/treasury/taxes-services',
        permission: 'payments.read'
      },
      {
        label: 'Retenciones fiscales',
        icon: 'i-lucide-hand-coins',
        to: '/erp/fiscal/withholdings',
        permission: 'payments.read'
      },
      {
        label: 'Reportes de tesorería',
        icon: 'i-lucide-bar-chart-3',
        permission: 'payments.read',
        children: [
          {
            label: 'Movimientos',
            icon: 'i-lucide-activity',
            to: '/erp/treasury/reports/movements',
            permission: 'payments.read'
          },
          {
            label: 'Pagos por usuario',
            icon: 'i-lucide-users',
            to: '/erp/treasury/reports/by-user',
            permission: 'payments.read'
          }
        ]
      },
      {
        label: 'Contabilidad',
        moduleCode: 'ACCOUNTING',
        icon: 'i-lucide-calculator',
        children: [
          {
            label: 'Plan de cuentas',
            icon: 'i-lucide-list-tree',
            to: '/erp/contabilidad/accounts',
            permission: 'accounts.read'
          },
          {
            label: 'Conceptos bancarios',
            icon: 'i-lucide-receipt',
            to: '/erp/treasury/bank-concepts',
            permission: 'bank_accounts.read'
          },
          {
            label: 'Libro IVA',
            icon: 'i-lucide-book-open',
            to: '/erp/treasury/reports/libro-iva',
            permission: 'payments.read'
          },
          {
            label: 'Registro IIBB',
            icon: 'i-lucide-landmark',
            to: '/erp/treasury/reports/iibb',
            permission: 'payments.read'
          },
          {
            label: 'Reportes contables',
            icon: 'i-lucide-bar-chart-3',
            to: '/erp/treasury/reports/accounting',
            permission: 'payments.read'
          },
          {
            label: 'Movimientos por Cuenta Contable',
            icon: 'i-lucide-chart-pie',
            to: '/erp/treasury/reports/expenses-by-account',
            permission: 'payments.read'
          },
          {
            label: 'Informe consolidado',
            icon: 'i-lucide-file-text',
            to: '/erp/treasury/reports/consolidated',
            permission: 'payments.read'
          }
        ]
      }
    ]
  },

  // ─── ERP: REPORTES ─────────────────────────────────────────────
  {
    label: 'Reportes',
    moduleCode: 'REPORTS',
    icon: 'i-lucide-chart-column-big',
    permissions: [
      'management_reports.read',
      'management_reports.management.read',
      'management_reports.consolidated.read',
      'management_reports.financial_results.read',
      'management_reports.sales_products.read',
      'management_reports.customers.read',
      'management_reports.suppliers.read',
      'management_reports.hr.read',
      'management_reports.treasury.read',
      'management_reports.documents.read',
      'management_reports.inventory.read',
    ],
    strictPermissions: true,
    children: [
      {
        label: 'Panel de reportes',
        icon: 'i-lucide-layout-dashboard',
        to: '/erp/reports',
        permissions: [
          'management_reports.read',
          'management_reports.management.read',
          'management_reports.consolidated.read',
          'management_reports.financial_results.read',
          'management_reports.sales_products.read',
          'management_reports.customers.read',
          'management_reports.suppliers.read',
          'management_reports.hr.read',
          'management_reports.treasury.read',
          'management_reports.documents.read',
          'management_reports.inventory.read',
        ],
        strictPermissions: true,
      },
      /* Diseñador oculto temporalmente hasta terminar su validación funcional.
      {
        label: 'Diseñador de reportes',
        icon: 'i-lucide-panels-top-left',
        to: '/erp/reports/builder',
        permissions: ['management_reports.read', 'management_reports.management.read']
      },
      */
      {
        label: 'Resumen gerencial',
        icon: 'i-lucide-chart-no-axes-combined',
        to: '/erp/reports/management',
        permissions: ['management_reports.read', 'management_reports.management.read'],
        strictPermissions: true,
      },
      {
        label: 'Consolidado de empresas',
        icon: 'i-lucide-building-2',
        to: '/erp/reports/consolidated',
        permissions: ['management_reports.read', 'management_reports.consolidated.read'],
        strictPermissions: true,
      },
      {
        label: 'Resultado y composición',
        icon: 'i-lucide-chart-no-axes-combined',
        to: '/erp/reports/financial-results',
        permissions: ['management_reports.read', 'management_reports.financial_results.read'],
        strictPermissions: true,
      },
      {
        label: 'Productos vendidos por empresa',
        icon: 'i-lucide-chart-no-axes-column-increasing',
        to: '/erp/reports/sales-products',
        permissions: ['management_reports.read', 'management_reports.sales_products.read'],
        strictPermissions: true,
      },
      {
        label: 'Comisiones de venta',
        icon: 'i-lucide-receipt-text',
        to: '/erp/reports/sales-ledger',
        permissions: ['management_reports.read', 'management_reports.documents.read'],
        strictPermissions: true,
      },
      {
        label: 'Clientes',
        icon: 'i-lucide-users',
        to: '/erp/reports/consolidated?view=customers',
        permissions: ['management_reports.read', 'management_reports.customers.read'],
        strictPermissions: true,
      },
      {
        label: 'Proveedores',
        icon: 'i-lucide-truck',
        to: '/erp/reports/consolidated?view=suppliers',
        permissions: ['management_reports.read', 'management_reports.suppliers.read'],
        strictPermissions: true,
      },
      {
        label: 'Empleados y socios',
        icon: 'i-lucide-user-round-cog',
        to: '/erp/reports/consolidated?view=hr',
        permissions: ['management_reports.read', 'management_reports.hr.read'],
        strictPermissions: true,
      },
      {
        label: 'Bancos, cajas y cheques',
        icon: 'i-lucide-landmark',
        to: '/erp/reports/consolidated?view=treasury',
        permissions: ['management_reports.read', 'management_reports.treasury.read'],
        strictPermissions: true,
      },
      {
        label: 'Documentos',
        icon: 'i-lucide-files',
        to: '/erp/reports/consolidated?view=documents',
        permissions: ['management_reports.read', 'management_reports.documents.read'],
        strictPermissions: true,
      },
      {
        label: 'Inventario y logística',
        icon: 'i-lucide-package-search',
        to: '/erp/reports/consolidated?view=inventory',
        permissions: ['management_reports.read', 'management_reports.inventory.read'],
        strictPermissions: true,
      }
    ]
  },

  // ─── ERP: RRHH ─────────────────────────────────────────────────
  {
    label: 'RRHH',
    moduleCode: 'HR',
    icon: 'i-lucide-users',
    to: '/erp/rrhh',
    permission: 'employees.read',
    children: [
      { label: 'Resumen', icon: 'i-lucide-layout-dashboard', to: '/erp/rrhh', permission: 'employees.read' },
      { label: 'Empleados', icon: 'i-lucide-user', to: '/erp/rrhh/employees', permission: 'employees.read' },
      { label: 'Socios', icon: 'i-lucide-users', to: '/erp/rrhh/partners', permission: 'partners.read' },
      { label: 'Grupos de vendedores', icon: 'i-lucide-users-round', to: '/erp/rrhh/seller-groups', permission: 'employees.read' },
      { label: 'Vales', icon: 'i-lucide-receipt', to: '/erp/rrhh/vales', permission: 'vales.read' },
      {
        label: 'Comisiones',
        icon: 'i-lucide-percent',
        to: '/erp/rrhh/commissions',
        permission: 'commissions.view'
      },
      {
        label: 'Cuentas Corrientes',
        icon: 'i-lucide-file-text',
        to: '/erp/rrhh/current-accounts',
        permission: 'employees.read'
      },
      {
        label: 'Reportes',
        icon: 'i-lucide-bar-chart-3',
        permission: 'employees.read',
        children: [
          {
            label: 'Reporte de socios',
            icon: 'i-lucide-chart-no-axes-combined',
            to: '/erp/rrhh/reports/socios',
            permission: 'partners.read'
          }
        ]
      }
    ]
  },

  // ─── ERP: PARTES INTERESADAS ───────────────────────────────────
  {
    label: 'Partes interesadas',
    moduleCode: 'MASTER_DATA',
    icon: 'i-lucide-building-2',
    to: '/erp/stakeholders',
    permission: 'business_parties.read',
    children: [
      { label: 'Listado', icon: 'i-lucide-list', to: '/erp/stakeholders', permission: 'business_parties.read' },
      { label: 'Nuevo', icon: 'i-lucide-plus', to: '/erp/stakeholders/create', permission: 'business_parties.create' }
    ]
  },

  // ─── LOGÍSTICA ─────────────────────────────────────────────────
  {
    label: 'Logística',
    moduleCode: 'LOGISTICS',
    icon: 'i-lucide-truck',
    to: '/logistica',
    permission: 'trips.read',
    children: [
      { label: 'Resumen', icon: 'i-lucide-layout-dashboard', to: '/logistica', permission: 'trips.read' },
      {
        label: 'Viajes',
        icon: 'i-lucide-route',
        to: '/logistica/viajes',
        permission: 'trips.read',
        children: [
          { label: 'Viajes', icon: 'i-lucide-truck', to: '/logistica/viajes', permission: 'trips.read' },
          {
            label: 'Orden de despacho',
            icon: 'i-lucide-clipboard-list',
            to: '/logistica/viajes/dispatch-orders',
            permission: 'dispatch_orders.read'
          },
          {
            label: 'Corredores',
            icon: 'i-lucide-map',
            to: '/logistica/viajes/corridors',
            permission: 'corridors.read'
          },
          { label: 'Choferes', icon: 'i-lucide-user', to: '/logistica/viajes/drivers', permission: 'drivers.read' }
        ]
      },
      {
        label: 'Flota',
        icon: 'i-lucide-car',
        to: '/logistica/vehicles-combinations',
        permission: 'vehicles.read',
        children: [
          {
            label: 'Combinaciones',
            icon: 'i-lucide-layers',
            to: '/logistica/vehicles-combinations',
            permission: 'vehicle_combinations.read'
          },
          {
            label: 'Vehículos',
            icon: 'i-lucide-bus-front',
            to: '/logistica/vehicles-combinations/vehicles',
            permission: 'vehicles.read'
          }
        ]
      },
      {
        label: 'Mantenimiento',
        moduleCode: 'MAINTENANCE',
        icon: 'i-lucide-wrench',
        to: '/logistica/mantenimiento',
        permission: 'trips.read',
        children: [
          {
            label: 'Dashboard',
            icon: 'i-lucide-layout-dashboard',
            to: '/logistica/mantenimiento/dashboard',
            permission: 'trips.read'
          },
          {
            label: 'Órdenes',
            icon: 'i-lucide-clipboard-list',
            to: '/logistica/mantenimiento',
            permission: 'trips.read'
          },
          {
            label: 'Cubiertas',
            icon: 'i-lucide-circle',
            to: '/logistica/mantenimiento/cubiertas',
            permission: 'trips.read'
          },
          {
            label: 'Planes preventivos',
            icon: 'i-lucide-calendar-check',
            to: '/logistica/mantenimiento/planes',
            permission: 'trips.read'
          }
        ]
      },
      {
        label: 'Partes interesadas',
        icon: 'i-lucide-building-2',
        to: '/logistica/business-parties',
        permission: 'business_parties.read',
        children: [
          {
            label: 'Listado',
            icon: 'i-lucide-list',
            to: '/logistica/business-parties',
            permission: 'business_parties.read'
          },
          {
            label: 'Contactos',
            icon: 'i-lucide-users',
            to: '/logistica/business-parties/contacts',
            permission: 'contacts.read'
          }
        ]
      },
      { label: 'Reportes', icon: 'i-lucide-bar-chart-3', to: '/logistica/reportes/choferes', permission: 'trips.read' },
      {
        label: 'Configuraciones',
        icon: 'i-lucide-cog',
        permission: 'trips.read',
        children: [
          {
            label: 'Documentación de transporte',
            icon: 'i-lucide-book-open',
            to: '/logistica/configuraciones/transport-document',
            permission: 'transport_document_types.read'
          },
          {
            label: 'Tarifas',
            icon: 'i-lucide-banknotes',
            to: '/logistica/configuraciones/tarifas',
            permission: 'transfer_rates.read'
          }
        ]
      }
    ]
  },

  // ─── STOCK / PRODUCTOS ─────────────────────────────────────────
  {
    label: 'Stock',
    icon: 'i-lucide-box',
    to: '/stock',
    permissions: [
      'products.read',
      'categories.read',
      'tags.read',
      'units.read',
      'warehouses.read',
      'stock.read',
      'stock.replenishment.read',
      'sales.read',
      'sales.orders.read',
      'sales.quotes.read',
      'sales.invoices.read',
      'production.read',
      'production.execute',
      'production.history',
      'production.manage_bom'
    ],
    children: [
      { label: 'Resumen', moduleCode: 'INVENTORY', icon: 'i-lucide-layout-dashboard', to: '/stock', permission: 'products.read' },
      {
        label: 'Productos',
        moduleCode: 'MASTER_DATA',
        icon: 'i-lucide-package',
        to: '/productos',
        children: [
          { label: 'Listado', icon: 'i-lucide-list', to: '/productos', permission: 'products.read' },
          { label: 'Nuevo producto', icon: 'i-lucide-plus', to: '/productos/create', permission: 'products.create' },
          // { label: 'Listas de precio', icon: 'i-lucide-tag', to: '/productos/price-lists' },
          { label: 'Por cliente / proveedor', icon: 'i-lucide-users', to: '/productos/by-party', permission: 'products.read' },
          { label: 'Plantillas de costo', icon: 'i-lucide-file-text', to: '/cost-templates', permission: 'cost_templates.read' },
          { label: 'Categorías', icon: 'i-lucide-folder-tree', to: '/productos/settings/categorias', permission: 'categories.read' },
          { label: 'Etiquetas', icon: 'i-lucide-tags', to: '/productos/settings/tags', permission: 'tags.read' },
          { label: 'Unidades de medida', icon: 'i-lucide-ruler', to: '/productos/settings/unidades', permission: 'units.read' }
        ]
      },
      { label: 'Depósitos', icon: 'i-lucide-warehouse', to: '/productos/warehouses', permission: 'warehouses.read' },
      {
        label: 'Disponibilidad',
        icon: 'i-lucide-chart-no-axes-combined',
        to: '/stock/disponibilidad',
        permissions: ['stock.read', 'sales.read', 'sales.orders.read', 'sales.quotes.read', 'sales.invoices.read']
      },
      {
        label: 'Reposición',
        icon: 'i-lucide-package-plus',
        to: '/stock/reposicion',
        permission: 'stock.replenishment.read'
      },
      {
        label: 'Fabricación',
        moduleCode: 'MANUFACTURING',
        icon: 'i-lucide-factory',
        to: '/fabricacion',
        permissions: ['production.read', 'production.execute', 'production.history', 'production.manage_bom'],
        children: [
          { label: 'Resumen', icon: 'i-lucide-layout-dashboard', to: '/fabricacion', permission: 'production.read' },
          {
            label: 'Fabricar productos',
            icon: 'i-lucide-factory',
            to: '/fabricacion/fabricar',
            permission: 'production.execute'
          },
          {
            label: 'Historial de fabricación',
            icon: 'i-lucide-history',
            to: '/fabricacion/historial',
            permission: 'production.history'
          },
          {
            label: 'BOM (Ingeniería)',
            icon: 'i-lucide-git-branch',
            to: '/bom',
            permission: 'production.manage_bom'
          },
          {
            label: 'Nuevo BOM',
            icon: 'i-lucide-plus',
            to: '/bom/create',
            permission: 'production.manage_bom'
          }
        ]
      }
    ]
  },

  // ─── OPERACIONES INTERNACIONALES ───────────────────────────────
  {
    label: 'Operaciones Internacionales',
    moduleCode: 'INTERNATIONAL_OPERATIONS',
    icon: 'i-lucide-globe',
    permission: 'international_operations.read',
    children: [
      {
        label: 'Operaciones',
        icon: 'i-lucide-ship',
        to: '/operaciones-internacionales',
        permission: 'international_operations.read'
      },
      {
        label: 'Nueva operación',
        icon: 'i-lucide-plus',
        to: '/operaciones-internacionales/create',
        permission: 'international_operations.create'
      },
      {
        label: 'Configuración',
        icon: 'i-lucide-settings',
        to: '/operaciones-internacionales/configuracion',
        permission: 'international_operations.update'
      }
    ]
  },

  // ─── AJUSTES ───────────────────────────────────────────────────
  {
    label: 'Configuración',
    icon: 'i-lucide-settings',
    to: '/settings',
    exact: true,
    children: [
      { label: 'Centro de configuración', icon: 'i-lucide-layout-dashboard', to: '/settings', exact: true },
      { label: 'Mi perfil', icon: 'i-lucide-user', to: '/settings/profile' },
      { label: 'Empresa', icon: 'i-lucide-building-2', to: '/settings/company', permission: 'companies.read' },
      { label: 'Documentos', icon: 'i-lucide-files', to: '/settings/documents', permission: 'document_types.read' },
      { label: 'Archivos', icon: 'i-lucide-folder-open', to: '/erp/files', permission: 'media.read' },
      {
        label: 'Fiscal e impuestos',
        icon: 'i-lucide-percent',
        to: '/settings/fiscal-config',
        permissions: ['companies.read', 'arca.read', 'arca.connections.manage'],
        children: [
          { label: 'Configuración fiscal', icon: 'i-lucide-landmark', to: '/settings/fiscal-config', permission: 'companies.read' },
          {
            label: 'Conexión con ARCA',
            icon: 'i-lucide-badge-check',
            to: '/settings/arca',
            moduleCode: 'ARCA',
            permissions: ['arca.read', 'arca.connections.manage']
          }
        ]
      },
      { label: 'Usuarios', icon: 'i-lucide-users', to: '/settings/users', permission: 'roles.read' },
      { label: 'Roles y permisos', icon: 'i-lucide-shield', to: '/settings/roles', permission: 'roles.read' },
      { label: 'WhatsApp', moduleCode: 'WHATSAPP', icon: 'i-lucide-message-circle', to: '/settings/whatsapp', permission: 'companies.read' },
      { label: 'Conexiones de IA', moduleCode: 'MCP', icon: 'i-lucide-plug-zap', to: '/settings/connected-apps' },
      {
        label: 'Planes y módulos',
        icon: 'i-lucide-blocks',
        to: '/settings/platform-plans',
        visibleIf: 'is_platform_admin'
      },
      { label: 'Notificaciones', icon: 'i-lucide-bell', to: '/settings/notifications' },
      { label: 'Papelera', icon: 'i-lucide-trash-2', to: '/settings/trash', permission: 'trash.read' }
    ]
  }
]
