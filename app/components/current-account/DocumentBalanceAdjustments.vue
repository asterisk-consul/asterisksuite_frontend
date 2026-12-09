<script setup lang="ts">
import { useCurrentAccountsService, type DocumentAdjustment } from '~/modulos/erp/current-accounts/service/current-accounts.service'

const props = defineProps<{ documentId: string }>()
const emit = defineEmits<{ changed: [] }>()
const { isOwnerOrAdmin } = useCompanyRole()
const service = useCurrentAccountsService()
const toast = useToast()
const adjustments = ref<DocumentAdjustment[]>([])
const error = ref('')
const selected = ref<DocumentAdjustment | null>(null)
const saving = ref(false)
let request = 0

function money(adjustment: DocumentAdjustment) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency', currency: adjustment.currency_code, maximumFractionDigits: 2,
  }).format(Number(adjustment.amount))
}

function dateLabel(date: string) {
  return new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date))
}

async function load() {
  const current = ++request
  error.value = ''
  try {
    const result = await service.listDocumentAdjustments(props.documentId)
    if (current === request) adjustments.value = result
  } catch (cause: any) {
    if (current === request) error.value = cause?.data?.message ?? 'No se pudieron cargar los ajustes del comprobante.'
  }
}

async function reverse() {
  if (!selected.value || saving.value) return
  const adjustmentId = selected.value.id
  const documentId = props.documentId
  saving.value = true
  try {
    await service.reverseDocumentOnlyAdjustment(documentId, adjustmentId)
    if (documentId !== props.documentId) return
    selected.value = null
    adjustments.value = adjustments.value.filter(adjustment => adjustment.id !== adjustmentId)
    toast.add({ title: 'Ajuste revertido', description: 'Se restituyó el pendiente del comprobante.', color: 'success' })
    emit('changed')
  } catch (cause: any) {
    toast.add({ title: 'No se pudo revertir el ajuste', description: cause?.data?.message ?? cause.message, color: 'error' })
  } finally {
    saving.value = false
  }
}

watch(() => props.documentId, () => {
  selected.value = null
  adjustments.value = []
  void load()
}, { immediate: true })
</script>

<template>
  <UAlert v-if="error" color="warning" variant="subtle" :title="error" />
  <UCard v-else-if="adjustments.length" :ui="{ body: 'p-4 sm:p-4', header: 'p-4 sm:p-4' }">
    <template #header><h3 class="font-semibold">Ajustes del comprobante</h3></template>
    <ul class="divide-y divide-default">
      <li v-for="adjustment in adjustments" :key="adjustment.id" class="flex flex-wrap items-center justify-between gap-3 py-2">
        <div class="min-w-0">
          <p class="text-sm font-medium">{{ adjustment.reason }}</p>
          <p class="text-xs text-muted">{{ dateLabel(adjustment.date) }} · {{ adjustment.linked_to_account ? 'Vinculado a cuenta corriente' : 'Solo comprobante' }}</p>
        </div>
        <div class="flex items-center gap-2">
          <span class="font-semibold tabular-nums">{{ money(adjustment) }}</span>
          <UButton
            v-if="isOwnerOrAdmin && !adjustment.linked_to_account"
            label="Revertir"
            icon="i-lucide-undo-2"
            color="neutral"
            variant="ghost"
            size="xs"
            @click="() => { selected = adjustment }"
          />
        </div>
      </li>
    </ul>
  </UCard>
  <UModal
    :open="Boolean(selected)"
    title="Revertir ajuste del comprobante"
    :description="selected ? `Se restituirá un pendiente de ${money(selected)} en el comprobante.` : undefined"
    :dismissible="!saving"
    @update:open="(open) => { if (!open) selected = null }"
  >
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton label="Cancelar" variant="ghost" :disabled="saving" @click="() => { selected = null }" />
        <UButton label="Revertir ajuste" color="warning" :loading="saving" @click="reverse" />
      </div>
    </template>
  </UModal>
</template>
