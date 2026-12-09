<script setup lang="ts">
import CashFlowCommitmentDialog from './CashFlowCommitmentDialog.vue'
import { useCashFlowAccess } from './useCashFlowAccess'
import { useCashFlowService } from './cash-flow.service'
import { formatCheckDate } from '~/modulos/erp/checks/utils/check-dates'

const props = defineProps<{ documentId: string; direction: 'IN' | 'OUT' }>()
const { companyId, canRead, canSchedule } = useCashFlowAccess()
const service = useCashFlowService()
const open = ref(false)
const helpOpen = ref(false)
const helpDescriptionId = useId()
const date = ref<string | null>(null)
const available = ref(false)
const label = computed(() => props.direction === 'IN' ? 'Cobro previsto' : 'Pago previsto')
const action = computed(() => props.direction === 'IN' ? 'cobrar' : 'pagar')

function openDateDialog() {
  helpOpen.value = false
  open.value = true
}

watch(() => [companyId.value, canRead.value, props.documentId] as const, async ([id, enabled, documentId], _, onCleanup) => {
  open.value = false
  helpOpen.value = false
  date.value = null
  available.value = false
  if (!id || !enabled) return
  let stale = false
  onCleanup(() => { stale = true })
  try {
    const result = await service.getCommitment(documentId)
    if (stale) return
    date.value = result.managed_by_obligation ? null : result.date
    available.value = true
  } catch {
    // El circuito y los permisos del servidor determinan si se ofrece la acción.
  }
}, { immediate: true })
</script>

<template>
  <template v-if="canRead && available">
    <div class="inline-flex items-center gap-0.5">
      <UButton
        icon="i-lucide-calendar-clock"
        :label="date ? `${label} · ${formatCheckDate(date)}` : label"
        color="neutral"
        variant="outline"
        size="sm"
        @click="openDateDialog"
      />
      <UPopover
        v-model:open="helpOpen"
        mode="hover"
        :open-delay="150"
        :close-delay="150"
        :content="{ align: 'start' }"
        :ui="{ content: 'w-64 max-w-[calc(100vw-1rem)] p-3 text-sm' }"
      >
        <UButton
          icon="i-lucide-circle-help"
          :aria-label="`Más sobre ${label.toLocaleLowerCase('es-AR')}`"
          :aria-expanded="helpOpen"
          :aria-describedby="helpOpen ? helpDescriptionId : undefined"
          color="neutral"
          variant="ghost"
          size="xs"
          @click="() => { helpOpen = true }"
        />
        <template #content>
          <p :id="helpDescriptionId" class="leading-relaxed text-muted">
            Es la fecha en que esperás {{ action }} el saldo pendiente. Se usa en la agenda y la proyección de Flujo de caja.
            Podés cambiarla en cualquier momento.
          </p>
        </template>
      </UPopover>
    </div>
    <CashFlowCommitmentDialog
      v-if="open"
      v-model:open="open"
      :document-id="documentId"
      :direction="direction"
      :can-schedule="canSchedule"
      @saved="date = $event.date"
    />
  </template>
</template>
