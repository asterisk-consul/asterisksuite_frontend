import { h } from 'vue'
import { UButton } from '#components'
import type { ExtendedColumn } from '~/components/Tablas/types/tablas.types'
import type { BadgeColor } from '~/types/colors.types'
import { createTableBuilder } from '@/composables/table/createColumns'
import { useSelectColumn } from '@/composables/table/useSelectColumn'
import { useIdColumn } from '@/composables/table/useIdColumn'

type Row = any

const typeConfig: Record<string, { label: string; color: BadgeColor }> = {
  CREDITOR: { label: 'Acreedor', color: 'info' },
  CUSTOMER: { label: 'Cliente', color: 'success' },
  SUPPLIER: { label: 'Proveedor', color: 'info' },
  EMPLOYEE: { label: 'Empleado', color: 'warning' },
  PARTNER: { label: 'Socio', color: 'primary' },
  TAX_AUTHORITY: { label: 'Ente impositivo', color: 'error' },
  UTILITY: { label: 'Servicio', color: 'neutral' },
  FINANCIAL: { label: 'Financiero', color: 'secondary' },
  SERVICE_PROVIDER: { label: 'Prov. servicios', color: 'secondary' }
}

function partyRoleBadges(row: Row) {
  const activeRoles = (row.roles ?? []).filter((role: any) => role.active).map((role: any) => role.role)
  const roleCodes = [...new Set([row.type, ...activeRoles])]
  const badges = roleCodes.map((code) => typeConfig[code] ?? { label: code, color: 'neutral' as BadgeColor })
  const isSalesperson = [...(row.partners ?? []), ...(row.employees ?? [])].some((person: any) => person.is_salesperson)
  if (isSalesperson) badges.push({ label: 'Vendedor', color: 'warning' as BadgeColor })
  return badges
}

const ivaConfig: Record<string, { label: string; color: BadgeColor }> = {
  RESPONSABLE_INSCRIPTO: { label: 'RI', color: 'info' },
  MONOTRIBUTO: { label: 'Mono', color: 'warning' },
  CONSUMIDOR_FINAL: { label: 'CF', color: 'neutral' },
  EXENTO: { label: 'Exento', color: 'success' }
}

export const BusinessPartyColumns = (actions: {
  onSortFieldSelect?: (columnId: string) => void
  onEdit?: (row: Row) => void
  onDelete?: (row: Row) => void
}): ExtendedColumn<Row>[] => {
  const build = createTableBuilder<Row>({
    locale: 'es-AR',
    onSortFieldSelect: actions.onSortFieldSelect
  })

  return [
    useSelectColumn(),
    useIdColumn(actions.onEdit),

    ...build([
      {
        key: 'name',
        label: 'Razón Social',
        sortable: true
      },
      {
        key: 'business_names',
        label: 'Nombre Fantasía',
        sortable: true
      },
      {
        key: 'type',
        label: 'Tipo',
        sortable: true,
        multiBadge: { resolve: partyRoleBadges },
        meta: {
          filter: {
            type: 'select',
            operators: ['equals'],
            options: [
              { label: 'Cliente', value: 'CUSTOMER' },
              { label: 'Acreedor', value: 'CREDITOR' },
              { label: 'Proveedor', value: 'SUPPLIER' },
              { label: 'Empleado', value: 'EMPLOYEE' },
              { label: 'Socio', value: 'PARTNER' },
              { label: 'Ente impositivo', value: 'TAX_AUTHORITY' },
              { label: 'Servicio', value: 'UTILITY' }
            ]
          }
        }
      },
      {
        key: 'document_type',
        label: 'Doc. Tipo',
        sortable: true
      },
      {
        key: 'tax_id',
        label: 'CUIT',
        sortable: true
      },
      {
        key: 'email',
        label: 'Email',
        sortable: true
      },
      {
        key: 'vat_condition',
        label: 'IVA',
        badge: {
          resolve: (row) => ivaConfig[row.vat_condition] ?? { label: row.vat_condition ?? '—', color: 'neutral' }
        }
      },
      {
        key: 'exemption_rate',
        label: 'Exención',
        sortable: true
      },
      {
        key: 'active',
        label: 'Estado',
        sortable: true,
        badge: {
          resolve: (row) => ({
            label: row.active ? 'Activo' : 'Inactivo',
            color: row.active ? 'success' : 'error'
          })
        },
        meta: {
          filter: {
            type: 'select',
            operators: ['equals'],
            options: [
              { label: 'Activo', value: true },
              { label: 'Inactivo', value: false }
            ]
          }
        }
      },
      {
        key: 'created_at',
        label: 'Creado',
        sortable: true,
        date: true
      },

      {
        id: 'actions',
        label: '',
        cell: ({ row }) => h('div', { class: 'flex gap-1' }, [
          h(UButton, {
            icon: 'i-lucide-pencil',
            size: 'xs',
            variant: 'ghost',
            color: 'neutral',
            onClick: () => actions.onEdit?.(row.original)
          }),
          actions.onDelete
            ? h(UButton, {
                icon: 'i-lucide-trash-2',
                size: 'xs',
                variant: 'ghost',
                color: 'error',
                onClick: () => actions.onDelete?.(row.original)
              })
            : null
        ])
      }
    ])
  ]
}
