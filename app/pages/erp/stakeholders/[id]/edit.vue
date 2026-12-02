<script setup lang="ts">
definePageMeta({ middleware: ['auth', 'party-directory-access'] })

import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BusinessPartyForm from '~/modulos/logistica/master-data/bussiness-parties/components/BusinessPartyForm.vue'
import type { BusinessPartyForm as FormType } from '~/modulos/logistica/master-data/bussiness-parties/types/bussines-parties.types'
import { useBusinessPartiesStore } from '~/modulos/logistica/master-data/bussiness-parties/bussines-parties.store'
import { storeToRefs } from 'pinia'
import { mapBusinessPartyToForm, mapFormToBusinessPartyDto } from '~/modulos/logistica/master-data/bussiness-parties/mapper/mapFormToBusines'
import PartyProductPrices from '~/modulos/erp/pricing/components/PartyProductPrices.vue'
import { getBusinessPartySaveError } from '~/modulos/logistica/master-data/bussiness-parties/business-party-error'

const route = useRoute()
const router = useRouter()
const toast = useToast()

const store = useBusinessPartiesStore()
const { loading } = storeToRefs(store)

const id = route.params.id as string

const saving = ref(false)
const formData = ref<FormType | null>(null)

useBreadcrumbEntityLabel(
  `/erp/stakeholders/${id}`,
  computed(() => formData.value?.name)
)

onMounted(async () => {
  const data = await store.fetchOne(id)
  formData.value = mapBusinessPartyToForm(data)
})

const handleSubmit = async (form: FormType) => {
  try {
    saving.value = true
    const payload = mapFormToBusinessPartyDto(form)
    await store.update(id, payload)
    await router.push('/erp/stakeholders')
  } catch (error) {
    toast.add({
      title: 'No se pudo guardar la parte interesada',
      description: getBusinessPartySaveError(error, store.error, 'Revisá los datos e intentá nuevamente.'),
      color: 'error',
      icon: 'i-lucide-alert-circle'
    })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
    <h1 class="text-xl font-semibold mb-4">Editar parte interesada</h1>

    <div v-if="loading">Cargando...</div>

    <BusinessPartyForm
      v-else-if="formData"
      :model-value="formData"
      :loading="saving"
      :error="store.error"
      :errors="store.errors"
      @submit="handleSubmit"
    />

    <PartyProductPrices v-if="formData" :party-id="id" />
  </div>
</template>
