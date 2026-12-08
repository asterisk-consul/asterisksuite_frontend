<script setup lang="ts">
import { useAdvanceAssistanceService } from '../service/advance-assistance.service'
import { useAuthStore } from '~/modulos/auth/auth.store'
import { useRoles } from '~/modulos/access-control/composables/useRoles'
const auth = useAuthStore()
const { hasPermission } = useRoles()
const allowed = computed(() => ['OWNER', 'ADMIN'].includes(auth.selectedCompany?.role ?? '') && (auth.selectedCompany?.role === 'OWNER' || hasPermission('payments.update')))
const open = ref(false)
const enabled = ref(true)
const days = ref(7)
const busy = ref(false)
const error = ref('')
const service = useAdvanceAssistanceService()
watch(open, async value => {
  if (!value) return
  busy.value = true; error.value = ''
  try { const s = await service.settings(); enabled.value = s.reminders_enabled; days.value = s.reminder_days }
  catch (e: any) { error.value = e?.data?.message || 'No se pudo cargar la configuración.' }
  finally { busy.value = false }
})
watch(() => auth.selectedCompany?.id, () => { open.value = false })
async function save() {
  busy.value = true; error.value = ''
  try { await service.updateSettings({ reminders_enabled: enabled.value, reminder_days: Number(days.value) }); open.value = false }
  catch (e: any) { error.value = e?.data?.message || 'No se pudo guardar la configuración.' }
  finally { busy.value = false }
}
</script>
<template>
  <div v-if="allowed">
    <UButton label="Recordatorios de anticipos" icon="i-lucide-settings-2" size="xs" color="neutral" variant="ghost" @click="() => { open = true }" />
    <UModal v-model:open="open" title="Recordatorios de anticipos" description="Esta configuración corresponde a la empresa actual.">
      <template #body><div class="flex flex-col gap-4">
        <USwitch v-model="enabled" label="Avisar en la campanita" :disabled="busy" />
        <UFormField label="Días con comprobantes disponibles antes de avisar" hint="Entre 1 y 365 días"><UInput v-model="days" type="number" :min="1" :max="365" :step="1" :disabled="busy || !enabled" /></UFormField>
        <p class="text-sm text-muted">Solo se recuerdan anticipos que pueden asociarse. Las reservas y los registros en revisión quedan fuera. Podés usar «Recordar después» desde la campanita.</p>
        <p v-if="error" class="text-sm text-error" role="alert">{{ error }}</p>
      </div></template>
      <template #footer><div class="flex justify-end gap-2"><UButton label="Cancelar" variant="ghost" :disabled="busy" @click="() => { open = false }" /><UButton label="Guardar" :loading="busy" :disabled="!Number.isInteger(Number(days)) || Number(days) < 1 || Number(days) > 365" @click="save" /></div></template>
    </UModal>
  </div>
</template>
