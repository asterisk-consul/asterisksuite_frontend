<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import BusinessPartyForm from './BusinessPartyForm.vue'
import type { BusinessPartyForm as FormType } from '../types/bussines-parties.types'
import { useBusinessPartiesStore } from '../bussines-parties.store'
import { mapBusinessPartyToForm, mapFormToBusinessPartyDto } from '../mapper/mapFormToBusines'
import { usePartyDirectoryAccess } from '~/modulos/access-control/composables/usePartyDirectoryAccess'
import { useSupplierAccess } from '~/modulos/access-control/composables/useSupplierAccess'

const props = defineProps<{
  partyType: 'CUSTOMER' | 'SUPPLIER'
  partyId?: string
}>()

const router = useRouter()
const store = useBusinessPartiesStore()
const { loading } = storeToRefs(store)
const { canEditCustomer } = usePartyDirectoryAccess()
const { canEditSupplier } = useSupplierAccess()

const saving = ref(false)
const formData = ref<FormType | null>(null)
const loadError = ref('')
const isEditing = computed(() => Boolean(props.partyId))
const partyLabel = computed(() => props.partyType === 'CUSTOMER' ? 'Cliente' : 'Proveedor')
const title = computed(() => `${isEditing.value ? 'Editar' : 'Nuevo'} ${partyLabel.value}`)
const initialForm = computed(() => ({ type: props.partyType }) as FormType)
const basePath = computed(() => props.partyType === 'CUSTOMER' ? '/erp/sales/customers' : '/erp/purchases/suppliers')
const canEdit = computed(() => props.partyType === 'CUSTOMER' ? canEditCustomer.value : canEditSupplier.value)

onMounted(async () => {
  if (!props.partyId) return
  try {
    const party = await store.fetchOne(props.partyId)
    const belongsToCatalog = party.type === props.partyType || party.roles?.some(role => role.active && role.role === props.partyType)
    if (!belongsToCatalog) {
      loadError.value = 'La ficha no pertenece a este listado.'
      return
    }
    formData.value = { ...mapBusinessPartyToForm(party), type: props.partyType }
  } catch {
    loadError.value = 'No se pudo cargar la ficha.'
  }
})

async function handleSubmit(form: FormType) {
  if (saving.value) return

  try {
    saving.value = true
    const payload = mapFormToBusinessPartyDto(form)

    if (props.partyId) {
      await store.update(props.partyId, { ...payload, type: undefined })
      await router.push(basePath.value)
      return
    }

    const created = await store.create(payload)
    if (canEdit.value) {
      await router.push(`${basePath.value}/${created.id}/edit?section=taxes&created=1`)
    } else {
      await router.push(props.partyType === 'CUSTOMER' ? `${basePath.value}/${created.id}` : basePath.value)
    }
  } catch (error) {
    console.error(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="mx-auto w-full max-w-3xl p-4">
    <h1 class="mb-4 text-xl font-semibold">{{ title }}</h1>

    <div v-if="isEditing && loading">Cargando...</div>

    <UAlert v-else-if="loadError" color="error" :title="loadError" />

    <BusinessPartyForm
      v-else-if="!isEditing || formData"
      :model-value="formData ?? initialForm"
      :allowed-types="[partyType]"
      :loading="saving"
      :error="store.error"
      @submit="handleSubmit"
    />
  </div>
</template>
