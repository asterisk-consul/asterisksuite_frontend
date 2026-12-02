<script setup lang="ts">
definePageMeta({ middleware: ['auth', 'supplier-access'] })

import type { SortingState } from '@tanstack/vue-table'
import type { FilterField, SortField } from '~/components/Tablas/TableToolbar.vue'
import { storeToRefs } from 'pinia'
import AsteriskTable from '~/components/Tablas/AsteriskTable.vue'
import ExcelImportDialog from '~/components/documents/ExcelImportDialog.vue'
import { supplierColumns } from './columns'
import { useBusinessPartiesStore } from '~/modulos/logistica/master-data/bussiness-parties/bussines-parties.store'
import { usePartiesImportExport } from '~/modulos/logistica/master-data/bussiness-parties/composable/usePartiesImportExport'
import { useSupplierAccess } from '~/modulos/access-control/composables/useSupplierAccess'

const router = useRouter()
const store = useBusinessPartiesStore()
const { items: allParties, loading } = storeToRefs(store)
const { importOpen, allowImport, dataActions } = usePartiesImportExport()
const { canCreateSupplier, canEditSupplier } = useSupplierAccess()

const sorting = ref<SortingState>([])

const parties = computed(() => allParties.value.filter(p =>
  p.type === 'SUPPLIER' || p.roles?.some(role => role.role === 'SUPPLIER' && role.active)
))

onMounted(() => store.fetchAll())

const openEdit = (row: any) => router.push(`/erp/purchases/suppliers/${row.id}/edit`)
const openCreate = () => router.push('/erp/purchases/suppliers/create')

function onSortFieldSelect(columnId: string) {
  const current = sorting.value[0]
  sorting.value = [{ id: columnId, desc: current?.id === columnId ? !current.desc : false }]
}

const columns = computed(() => supplierColumns({ onEdit: canEditSupplier.value ? openEdit : undefined, onSortFieldSelect }))

const filterFields: FilterField[] = [
  { id: 'name', label: 'Filtrar por Razón Social...', class: 'w-40' },
  { id: 'tax_id', label: 'Filtrar por CUIT...', class: 'w-56' }
]

const sortFields: SortField[] = [
  { value: 'name', label: 'Razón Social' },
  { value: 'tax_id', label: 'CUIT' },
  { value: 'created_at', label: 'Fecha Creación' }
]

const importColumns = [
  { key: 'id', label: 'id', required: false },
  { key: 'tipo', label: 'tipo', required: true },
  { key: 'razon_social', label: 'razon_social', required: true },
  { key: 'nombre_fantasia', label: 'nombre_fantasia', required: false },
  { key: 'tipo_documento', label: 'tipo_documento', required: false },
  { key: 'CUIT', label: 'CUIT', required: false },
  { key: 'email', label: 'email', required: false },
  { key: 'condicion_iva', label: 'condicion_iva', required: false },
  { key: 'tasa_exencion', label: 'tasa_exencion', required: false },
  { key: 'contacto_nombre', label: 'contacto_nombre', required: false },
  { key: 'contacto_apellido', label: 'contacto_apellido', required: false },
  { key: 'contacto_cargo', label: 'contacto_cargo', required: false },
  { key: 'contacto_telefono', label: 'contacto_telefono', required: false },
  { key: 'contacto_email', label: 'contacto_email', required: false },
  { key: 'cuenta_bancaria_cbu', label: 'cuenta_bancaria_cbu', required: false },
  { key: 'cuenta_bancaria_alias', label: 'cuenta_bancaria_alias', required: false },
  { key: 'cuenta_bancaria_banco', label: 'cuenta_bancaria_banco', required: false },
  { key: 'cuenta_bancaria_tipo', label: 'cuenta_bancaria_tipo', required: false },
  { key: 'cuenta_bancaria_moneda', label: 'cuenta_bancaria_moneda', required: false },
  { key: 'cuenta_bancaria_titular', label: 'cuenta_bancaria_titular', required: false },
  { key: 'cuenta_bancaria_descripcion', label: 'cuenta_bancaria_descripcion', required: false },
  { key: 'cuenta_bancaria_principal', label: 'cuenta_bancaria_principal', required: false },
  { key: 'activo', label: 'activo', required: false }
]
</script>

<template>
  <UPage class="space-y-4">
    <AppPageHeader title="Proveedores" description="Gestión de proveedores del sistema">
      <template #links>
        <UFieldGroup v-if="dataActions.length">
          <UButton color="neutral" variant="subtle" label="Importar / Exportar" icon="i-lucide-database" />
          <UDropdownMenu :items="dataActions">
            <UButton color="neutral" variant="outline" icon="i-lucide-chevron-down" />
          </UDropdownMenu>
        </UFieldGroup>
        <ShortcutButton
          v-if="canCreateSupplier"
          data-global-create-shortcut
          label="Nuevo proveedor"
          icon="i-heroicons-plus"
          color="primary"
          :shortcut-keys="['Alt', 'N']"
          @click="openCreate"
        />
      </template>
    </AppPageHeader>

    <AsteriskTable
      :loading="loading"
      :data="parties"
      :columns="columns"
      :on-row-click="canEditSupplier ? openEdit : undefined"
      :filter-fields="filterFields"
      :sort-fields="sortFields"
      v-model:sorting="sorting"
    />
  </UPage>

  <ExcelImportDialog
    v-if="allowImport"
    v-model:open="importOpen"
    title="Importar Proveedores"
    description="Selecciona un archivo Excel con los proveedores a importar. Se pueden incluir contactos y cuentas bancarias en la misma fila."
    :columns="importColumns"
    endpoint="/api/backend/business-parties/import"
    @success="() => store.fetchAll()"
  />
</template>
