<script setup lang="ts">
import { useCashFlowService, type CashFlowCommitment } from './cash-flow.service'

const props = defineProps<{
  documentId: string
  direction: 'IN' | 'OUT'
  canSchedule: boolean
}>()
const emit = defineEmits<{ saved: [value: CashFlowCommitment] }>()
const open = defineModel<boolean>('open', { required: true })
const service = useCashFlowService()
const toast = useToast()
const alertRevision = useState('cash-flow:alert-revision', () => 0)
const commitment = ref<CashFlowCommitment | null>(null)
const date = ref('')
const remind = ref(true)
const loading = ref(false)
const saving = ref(false)
const errorMessage = ref('')
const action = computed(() => props.direction === 'IN' ? 'cobro' : 'pago')
const title = computed(() => props.direction === 'IN' ? 'Cobro previsto' : 'Pago previsto')

watch(() => [open.value, props.documentId] as const, async ([isOpen, id], _, onCleanup) => {
  if (!isOpen) return
  let stale = false
  onCleanup(() => { stale = true })
  loading.value = true
  commitment.value = null
  errorMessage.value = ''
  try {
    const result = await service.getCommitment(id)
    if (stale) return
    commitment.value = result
    date.value = result.date ?? ''
    remind.value = result.remind
  } catch {
    if (!stale) errorMessage.value = `No se pudo consultar la fecha prevista de ${action.value}.`
  } finally {
    if (!stale) loading.value = false
  }
}, { immediate: true })

async function save(nextDate: string | null) {
  if (saving.value || !props.canSchedule || !commitment.value || commitment.value.managed_by_obligation) return
  const documentId = props.documentId
  saving.value = true
  errorMessage.value = ''
  try {
    const result = await service.saveCommitment(documentId, { date: nextDate, remind: remind.value })
    if (props.documentId !== documentId || !open.value) return
    alertRevision.value++
    emit('saved', result)
    open.value = false
    toast.add({ title: nextDate ? 'Fecha prevista guardada' : 'Fecha prevista quitada', color: 'success' })
  } catch (error: any) {
    errorMessage.value = error?.data?.message || `No se pudo guardar la fecha prevista de ${action.value}.`
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    description="La fecha se usa en la agenda y la proyección de Flujo de caja."
    :dismissible="!saving"
    :close="!saving"
  >
    <template #body>
      <USkeleton v-if="loading" class="h-16 w-full" />
      <div v-else class="flex flex-col gap-4">
        <UAlert v-if="errorMessage" color="error" variant="soft" :title="errorMessage" />
        <UAlert
          v-if="commitment?.managed_by_obligation"
          color="info"
          variant="soft"
          title="La fecha viene de una obligación vinculada"
        >
          <template #actions>
            <UButton to="/erp/treasury/taxes-services" label="Abrir Impuestos y servicios" color="info" variant="outline" size="xs" />
          </template>
        </UAlert>
        <form v-else-if="commitment" class="flex flex-col gap-4" @submit.prevent="date && save(date)">
          <UFormField :label="`Fecha prevista de ${action}`" name="commitment-date" description="Podés reprogramarla cuando cambie el acuerdo.">
            <UInput v-model="date" type="date" class="w-full" :disabled="!canSchedule || saving" />
          </UFormField>
          <USwitch
            v-model="remind"
            label="Mostrar aviso en la campanita"
            description="Desde la fecha prevista, mientras quede saldo pendiente."
            :disabled="!canSchedule || saving"
          />
          <div class="flex flex-wrap justify-end gap-2">
            <UButton
              v-if="canSchedule && commitment.date"
              label="Quitar fecha"
              color="neutral"
              variant="outline"
              class="mr-auto"
              :disabled="saving"
              @click="save(null)"
            />
            <UButton :label="canSchedule ? 'Cancelar' : 'Cerrar'" color="neutral" variant="ghost" :disabled="saving" @click="() => { open = false }" />
            <UButton v-if="canSchedule" type="submit" label="Guardar fecha" :loading="saving" :disabled="!date" />
          </div>
        </form>
      </div>
    </template>
  </UModal>
</template>
