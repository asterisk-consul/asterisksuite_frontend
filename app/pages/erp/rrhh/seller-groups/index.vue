<script setup lang="ts">
import { useRoles } from '~/modulos/access-control/composables/useRoles'
import { useCompanyRole } from '~/composables/useCompanyRole'
definePageMeta({ middleware: ['auth'] })

type Seller = { id: string; type: 'EMPLOYEE' | 'PARTNER'; name: string; group_id?: string | null }
type Group = { id: string; code: string; name: string; members: Seller[] }

const { hasPermission } = useRoles()
const { isOwnerOrAdmin } = useCompanyRole()
const canEdit = computed(() => isOwnerOrAdmin.value || hasPermission('employees.update'))
const toast = useToast()
const groups = ref<Group[]>([])
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const editorOpen = ref(false)
const deleteTarget = ref<Group | null>(null)
const editingId = ref<string>()
const name = ref('')
const selected = ref<Seller[]>([])
const search = ref('')
const results = ref<Seller[]>([])
const searching = ref(false)
let searchTimer: ReturnType<typeof setTimeout> | undefined
let searchVersion = 0
const key = (seller: Seller) => seller.type + ':' + seller.id

async function load() {
  loading.value = true
  error.value = ''
  try {
    groups.value = await $fetch<Group[]>('/api/backend/erp/seller-groups')
  } catch (e: any) {
    error.value = e?.data?.message ?? 'No se pudieron cargar los grupos.'
  } finally { loading.value = false }
}

function openEditor(group?: Group) {
  editingId.value = group?.id
  name.value = group?.name ?? ''
  selected.value = [...(group?.members ?? [])]
  search.value = ''
  results.value = []
  editorOpen.value = true
  void findSellers()
}

async function findSellers() {
  const version = ++searchVersion
  searching.value = true
  try {
    const data = await $fetch<Seller[]>('/api/backend/erp/seller-groups/sellers', { query: { search: search.value } })
    if (version === searchVersion) results.value = data
  } catch {
    if (version === searchVersion) toast.add({ title: 'No se pudieron buscar vendedores', color: 'error' })
  } finally { if (version === searchVersion) searching.value = false }
}

watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => void findSellers(), 250)
})
onBeforeUnmount(() => { if (searchTimer) clearTimeout(searchTimer); searchVersion++ })
onMounted(load)

function isSelected(seller: Seller) { return selected.value.some(item => key(item) === key(seller)) }
function toggle(seller: Seller) {
  if (isSelected(seller)) selected.value = selected.value.filter(item => key(item) !== key(seller))
  else selected.value = [...selected.value, seller]
}
async function save() {
  if (!name.value.trim() || saving.value) return
  saving.value = true
  const body = {
    name: name.value.trim(),
    employee_ids: selected.value.filter(p => p.type === 'EMPLOYEE').map(p => p.id),
    partner_ids: selected.value.filter(p => p.type === 'PARTNER').map(p => p.id),
  }
  try {
    await $fetch('/api/backend/erp/seller-groups' + (editingId.value ? '/' + editingId.value : ''), {
      method: editingId.value ? 'PATCH' : 'POST', body,
    })
    editorOpen.value = false
    toast.add({ title: 'Grupo guardado', color: 'success' })
    await load()
  } catch (e: any) {
    toast.add({ title: 'No se pudo guardar', description: e?.data?.message ?? 'Revisá los datos.', color: 'error' })
  } finally { saving.value = false }
}
async function remove() {
  if (!deleteTarget.value || saving.value) return
  saving.value = true
  try {
    await $fetch('/api/backend/erp/seller-groups/' + deleteTarget.value.id, { method: 'DELETE' })
    deleteTarget.value = null
    toast.add({ title: 'Grupo eliminado', color: 'success' })
    await load()
  } catch (e: any) {
    toast.add({ title: 'No se pudo eliminar', description: e?.data?.message, color: 'error' })
  } finally { saving.value = false }
}
function otherGroup(seller: Seller) {
  return seller.group_id && seller.group_id !== editingId.value
    ? groups.value.find(group => group.id === seller.group_id)?.name ?? 'Otro grupo' : null
}
</script>

<template>
  <div class="flex flex-col gap-6 px-4">
    <AppPageHeader title="Grupos de vendedores" description="Organizá empleados y socios para los reportes de ventas.">
      <template #links>
        <UButton v-if="canEdit" label="Nuevo grupo" icon="i-lucide-plus" @click="openEditor()" />
      </template>
    </AppPageHeader>
    <UAlert v-if="error" color="error" :description="error" />
    <p v-else-if="loading" class="text-muted">Cargando grupos…</p>
    <p v-else-if="!groups.length" class="text-muted">Todavía no hay grupos en esta empresa.</p>
    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      <UCard v-for="group in groups" :key="group.id">
        <div class="flex flex-col gap-3">
          <div class="flex items-center justify-between gap-2">
            <UBadge color="primary" variant="subtle">{{ group.name }}</UBadge>
            <div v-if="canEdit" class="flex gap-1">
              <UButton icon="i-lucide-pencil" color="neutral" variant="ghost" aria-label="Editar grupo" @click="openEditor(group)" />
              <UButton icon="i-lucide-trash-2" color="error" variant="ghost" aria-label="Eliminar grupo" @click="deleteTarget = group" />
            </div>
          </div>
          <p class="text-sm text-muted">{{ group.members.length }} vendedores</p>
          <div class="flex flex-wrap gap-2">
            <UBadge v-for="member in group.members" :key="key(member)" color="neutral" variant="subtle">{{ member.name }} · {{ member.type === 'EMPLOYEE' ? 'Empleado' : 'Socio' }}</UBadge>
            <span v-if="!group.members.length" class="text-sm text-muted">Sin vendedores asignados</span>
          </div>
        </div>
      </UCard>
    </div>
    <UModal v-model:open="editorOpen" :title="editingId ? 'Editar grupo' : 'Nuevo grupo'">
      <template #body>
        <div class="flex flex-col gap-4">
          <UFormField label="Nombre del grupo" required>
            <UInput v-model="name" class="w-full" maxlength="100" />
          </UFormField>
          <UFormField label="Vendedores">
            <UInput v-model="search" icon="i-lucide-search" placeholder="Buscar empleado o socio" class="w-full" />
          </UFormField>
          <div v-if="selected.length" class="flex flex-wrap gap-2">
            <UButton v-for="seller in selected" :key="key(seller)" size="xs" variant="soft" color="primary" trailing-icon="i-lucide-x" @click="toggle(seller)">{{ seller.name }}</UButton>
          </div>
          <div class="max-h-56 overflow-y-auto flex flex-col gap-2">
            <p v-if="searching" class="text-sm text-muted">Buscando…</p>
            <p v-else-if="!results.length" class="text-sm text-muted">Sin coincidencias.</p>
            <label v-for="seller in results" :key="key(seller)" class="flex items-center gap-2 text-sm" :class="otherGroup(seller) ? 'text-muted' : 'cursor-pointer'">
              <input type="checkbox" :checked="isSelected(seller)" :disabled="Boolean(otherGroup(seller))" @change="toggle(seller)">
              <span>{{ seller.name }} · {{ seller.type === 'EMPLOYEE' ? 'Empleado' : 'Socio' }}<template v-if="otherGroup(seller)"> · {{ otherGroup(seller) }}</template></span>
            </label>
          </div>
          <p class="text-xs text-muted">Cada vendedor puede pertenecer a un grupo. Para moverlo, quitá primero su asignación anterior.</p>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton label="Cancelar" color="neutral" variant="ghost" @click="editorOpen = false" />
          <UButton label="Guardar" :disabled="!name.trim()" :loading="saving" @click="save" />
        </div>
      </template>
    </UModal>
    <UModal :open="Boolean(deleteTarget)" title="Eliminar grupo" @update:open="value => { if (!value) deleteTarget = null }">
      <template #body>Se eliminará {{ deleteTarget?.name }} y sus asignaciones al grupo. Los vendedores se conservan.</template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton label="Cancelar" color="neutral" variant="ghost" @click="deleteTarget = null" />
          <UButton label="Eliminar" color="error" :loading="saving" @click="remove" />
        </div>
      </template>
    </UModal>
  </div>
</template>
