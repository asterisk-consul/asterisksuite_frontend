<script setup lang="ts">
import { useCompanyRole } from '~/composables/useCompanyRole'
import { useRoles } from '~/modulos/access-control/composables/useRoles'
import { partyContactsService } from '~/modulos/logistica/master-data/contacts/service/contacts.service'
import type { PartyContact } from '~/modulos/logistica/master-data/contacts/types/contacts.types'

const props = defineProps<{ partyId: string }>()
const { isOwner } = useCompanyRole()
const { hasPermission } = useRoles()
const canRead = computed(() => isOwner.value || hasPermission('contacts.read'))
const canCreate = computed(() => isOwner.value || hasPermission('contacts.create'))
const canUpdate = computed(() => isOwner.value || hasPermission('contacts.update'))
const contacts = ref<PartyContact[]>([])
const loading = ref(false)
const failed = ref(false)
const editing = ref<string | null>()
const saving = ref(false)
const formError = ref('')
const form = reactive({ first_name: '', last_name: '', role: '', phone: '', email: '' })
const toast = useToast()
let request = 0

async function load() {
  const current = ++request
  contacts.value = []
  failed.value = false
  loading.value = canRead.value && !!props.partyId
  if (!loading.value) return
  try {
    const result = await partyContactsService.getAll(props.partyId)
    if (current === request) contacts.value = result
  } catch {
    if (current === request) failed.value = true
  } finally {
    if (current === request) loading.value = false
  }
}

watch([() => props.partyId, canRead], () => {
  editing.value = undefined
  void load()
}, { immediate: true })

function open(contact?: PartyContact) {
  Object.assign(form, {
    first_name: contact?.first_name ?? '', last_name: contact?.last_name ?? '',
    role: contact?.role ?? '', phone: contact?.phone ?? '', email: contact?.email ?? '',
  })
  formError.value = ''
  editing.value = contact?.id ?? null
}

async function save() {
  if (saving.value || editing.value === undefined || !form.first_name.trim() || !form.last_name.trim()) return
  if (editing.value === null ? !canCreate.value : !canUpdate.value) return
  const partyId = props.partyId
  const id = editing.value
  const data = {
    first_name: form.first_name.trim(), last_name: form.last_name.trim(),
    role: form.role.trim() || undefined, phone: form.phone.trim() || undefined,
    email: form.email.trim() || undefined,
  }
  saving.value = true
  formError.value = ''
  try {
    if (id) await partyContactsService.update(id, { ...data, role: data.role ?? null, phone: data.phone ?? null, email: data.email ?? null })
    else await partyContactsService.create({ ...data, party_id: partyId })
    editing.value = undefined
    toast.add({ title: 'Contacto guardado', color: 'success' })
    if (props.partyId === partyId) await load()
  } catch {
    formError.value = 'No se pudo guardar el contacto. Revisá los datos e intentá de nuevo.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section v-if="canRead" class="min-w-0 overflow-hidden rounded-xl border border-default bg-default">
    <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
      <h2 class="text-sm font-semibold">Contactos del cliente</h2>
      <UButton v-if="canCreate" size="xs" icon="i-lucide-plus" color="neutral" variant="outline" label="Agregar contacto" @click="open()" />
    </div>
    <div v-if="loading" class="border-t border-default p-3"><USkeleton class="h-10" /></div>
    <div v-else-if="failed" class="flex items-center gap-2 border-t border-default p-3 text-sm text-muted">
      No se pudieron cargar los contactos.
      <UButton size="xs" variant="ghost" label="Reintentar" @click="load" />
    </div>
    <p v-else-if="!contacts.length" class="border-t border-default p-4 text-sm text-muted">Este cliente no tiene contactos registrados.</p>
    <div v-for="contact in contacts" v-else :key="contact.id" class="flex min-w-0 items-start gap-2 border-t border-default px-3 py-2.5 sm:px-4">
      <UIcon name="i-lucide-user-round" class="mt-0.5 size-4 shrink-0 text-muted" />
      <div class="min-w-0 flex-1 text-sm">
        <p class="font-medium">{{ contact.first_name }} {{ contact.last_name }}</p>
        <p v-if="contact.role" class="text-xs text-muted">{{ contact.role }}</p>
        <a v-if="contact.email" :href="'mailto:' + contact.email" class="block break-all text-xs text-primary hover:underline">{{ contact.email }}</a>
        <a v-if="contact.phone" :href="'tel:' + contact.phone" class="block text-xs text-muted hover:underline">{{ contact.phone }}</a>
      </div>
      <UButton v-if="canUpdate" size="xs" color="neutral" variant="ghost" icon="i-lucide-pencil" aria-label="Editar contacto" @click="open(contact)" />
    </div>
  </section>
  <UModal :open="editing !== undefined" :title="editing ? 'Editar contacto' : 'Nuevo contacto'" :dismissible="!saving" @update:open="!$event && !saving && (editing = undefined)">
    <template #body>
      <form id="crm-contact-form" class="flex flex-col gap-3" @submit.prevent="save">
        <UAlert v-if="formError" color="error" :title="formError" />
        <div class="grid gap-3 sm:grid-cols-2">
          <UFormField label="Nombre" required><UInput v-model="form.first_name" required maxlength="100" class="w-full" /></UFormField>
          <UFormField label="Apellido" required><UInput v-model="form.last_name" required maxlength="100" class="w-full" /></UFormField>
        </div>
        <UFormField label="Cargo"><UInput v-model="form.role" maxlength="100" class="w-full" /></UFormField>
        <UFormField label="Teléfono"><UInput v-model="form.phone" type="tel" maxlength="50" class="w-full" /></UFormField>
        <UFormField label="Correo electrónico"><UInput v-model="form.email" type="email" maxlength="150" class="w-full" /></UFormField>
      </form>
    </template>
    <template #footer>
      <UButton color="neutral" variant="ghost" label="Cancelar" :disabled="saving" @click="editing = undefined" />
      <UButton type="submit" form="crm-contact-form" label="Guardar" :loading="saving" />
    </template>
  </UModal>
</template>
