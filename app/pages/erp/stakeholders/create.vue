<script setup lang="ts">
definePageMeta({ middleware: ['auth', 'party-directory-access'] })

import { ref } from 'vue'
import { useRouter } from 'vue-router'
import BusinessPartyForm from '~/modulos/logistica/master-data/bussiness-parties/components/BusinessPartyForm.vue'
import type { BusinessPartyForm as FormType } from '~/modulos/logistica/master-data/bussiness-parties/types/bussines-parties.types'
import { useBusinessPartiesStore } from '~/modulos/logistica/master-data/bussiness-parties/bussines-parties.store'
import { mapFormToBusinessPartyDto } from '~/modulos/logistica/master-data/bussiness-parties/mapper/mapFormToBusines'
import { getBusinessPartySaveError } from '~/modulos/logistica/master-data/bussiness-parties/business-party-error'

const router = useRouter()
const store = useBusinessPartiesStore()
const toast = useToast()

const saving = ref(false)

const handleSubmit = async (form: FormType) => {
  try {
    saving.value = true
    const payload = mapFormToBusinessPartyDto(form)
    await store.create(payload)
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
  <div class="p-4 max-w-3xl mx-auto">
    <h1 class="text-xl font-semibold mb-4">Nueva parte interesada</h1>

    <BusinessPartyForm
      :model-value="{} as any"
      :loading="saving"
      :error="store.error"
      :errors="store.errors"
      @submit="handleSubmit"
    />
  </div>
</template>
