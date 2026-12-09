<script setup lang="ts">
import { useAdvanceAssistanceService, advanceMoney, advanceStateLabel, type AdvanceContext, type AdvanceType } from '../service/advance-assistance.service'
import PaymentApplyAdvanceModal from './PaymentApplyAdvanceModal.vue'
import { useAuthStore } from '~/modulos/auth/auth.store'
import { useRoles } from '~/modulos/access-control/composables/useRoles'
const props = defineProps<{ partyId?: string; type: AdvanceType; documentId?: string; previewOnly?: boolean; paymentDraft?: boolean; includeUnassignedPayments?: boolean }>()
const emit = defineEmits<{ resolved: [] }>()
const auth = useAuthStore()
const companyId = auth.selectedCompany?.id
const { hasPermission } = useRoles()
const canRead = computed(() => auth.selectedCompany?.role === 'OWNER' || hasPermission('payments.read'))
const canUpdate = computed(() => auth.selectedCompany?.role === 'OWNER' || hasPermission('payments.update'))
const service = useAdvanceAssistanceService()
const context = ref<AdvanceContext | null>(null)
const open = ref(false)
const selected = ref<AdvanceContext['advances'][number] | null>(null)
const applyOpen = ref(false)
const error = ref('')
const saving = ref(false)
const edit = ref<AdvanceContext['advances'][number] | null>(null)
const intent = ref<'AVAILABLE' | 'RESERVED' | 'REVIEW'>('AVAILABLE')
const note = ref('')
const reviewDate = ref('')
const refresh = ref(0)
const balances = computed(() => {
  const byCurrency: Record<string, number> = {}
  for (const a of context.value?.advances ?? []) if (a.usable) byCurrency[a.currency_code] = (byCurrency[a.currency_code] ?? 0) + a.available
  return Object.entries(byCurrency).map(([c, n]) => advanceMoney(n, c)).join(' · ')
})
watch([() => props.partyId, () => props.type, () => props.includeUnassignedPayments, () => auth.selectedCompany?.id, canRead, refresh], async (_, __, onCleanup) => {
  const abort = new AbortController(); onCleanup(() => abort.abort())
  context.value = null; selected.value = null; applyOpen.value = false; edit.value = null; error.value = ''
  if (!canRead.value || !props.partyId || companyId !== auth.selectedCompany?.id) { open.value = false; return }
  try { const result = await service.context(props.partyId, props.type, undefined, abort.signal, props.includeUnassignedPayments); if (!abort.signal.aborted) context.value = result }
  catch (e: any) { if (!abort.signal.aborted && open.value) error.value = e?.data?.message || 'No se pudieron consultar las asociaciones.' }
}, { immediate: true })
function resolved() { refresh.value++; emit('resolved') }
function beginEdit(a: AdvanceContext['advances'][number]) {
  edit.value = a; intent.value = ['RESERVED', 'REVIEW'].includes(a.intent) ? a.intent as 'RESERVED' | 'REVIEW' : 'AVAILABLE'; note.value = a.note || ''; reviewDate.value = a.review_date?.slice(0, 10) || ''; error.value = ''
}
async function saveFollowup() {
  if (!edit.value || saving.value) return
  saving.value = true; error.value = ''
  try { await service.followup(edit.value.id, { intent: intent.value, note: note.value, review_date: reviewDate.value || undefined }); edit.value = null; resolved() }
  catch (e: any) { error.value = e?.data?.message || 'No se pudo guardar el seguimiento.' }
  finally { saving.value = false }
}
</script>
<template>
  <div v-if="canRead && context && (context.advances.length || paymentDraft && context.documents.length)" class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-sm">
    <div class="flex min-w-0 items-center gap-2"><UIcon name="i-lucide-link" class="size-4 shrink-0 text-primary" /><span>{{ paymentDraft ? `Hay ${context.documents.length} documentos pendientes para asociar al confirmar.` : balances ? `Saldos disponibles para asociar: ${balances}` : 'Hay anticipos reservados o en revisión.' }}</span></div>
    <UButton :label="paymentDraft ? 'Revisar documentos' : previewOnly ? 'Revisar anticipos' : 'Resolver asociaciones'" size="xs" variant="ghost" @click="() => { open = true }" />
    <UModal v-model:open="open" :title="includeUnassignedPayments ? 'Pagos, cobros y anticipos' : 'Anticipos y documentos pendientes'" description="Revisá las asociaciones del mismo tercero y empresa." :ui="{ content: 'sm:max-w-2xl' }">
      <template #body>
        <div class="flex flex-col gap-3">
          <p v-if="previewOnly && !paymentDraft" class="text-sm text-muted">Guardar un borrador no consume anticipos. Al confirmar la factura podrás elegir cuáles aplicar.</p>
          <p v-if="paymentDraft" class="text-sm text-muted">Al confirmar el pago podrás distribuirlo entre estos documentos o dejarlo para después.</p>
          <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
          <div v-for="a in context.advances" :key="a.id" class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-default p-3">
            <div><p class="text-sm font-medium">{{ a.payment_mode === 'ADVANCE' ? 'Anticipo' : a.type === 'COLLECTION' ? 'Cobro' : 'Pago' }} #{{ a.number }} · {{ advanceMoney(a.available, a.currency_code) }}</p><p class="text-xs text-muted">{{ a.date.slice(0, 10) }} · {{ advanceStateLabel(a.state) }}</p><p v-if="a.note" class="text-xs text-muted">{{ a.note }} <span v-if="a.review_date">· Revisar {{ a.review_date.slice(0, 10) }}</span></p></div>
            <div v-if="!previewOnly && canUpdate" class="flex gap-1"><UButton v-if="a.usable && context.documents.length" label="Asociar documentos" size="xs" @click="selected = a; applyOpen = true" /><UButton v-if="a.payment_mode === 'ADVANCE'" label="Seguimiento" size="xs" color="neutral" variant="ghost" @click="beginEdit(a)" /></div>
          </div>
          <div v-if="edit" class="flex flex-col gap-3 rounded-lg bg-muted/30 p-3">
            <p class="text-sm font-medium">Seguimiento del anticipo #{{ edit.number }}</p>
            <USelect v-model="intent" :items="[{ label: 'Disponible para asociar', value: 'AVAILABLE' }, { label: 'Reservar para futuras facturas', value: 'RESERVED' }, { label: 'En revisión', value: 'REVIEW' }]" />
            <UFormField label="Motivo" :required="intent !== 'AVAILABLE'"><UTextarea v-model="note" :maxlength="500" class="w-full" /></UFormField>
            <UFormField v-if="intent === 'RESERVED'" label="Fecha de revisión" required><UInput v-model="reviewDate" type="date" /></UFormField>
            <div class="flex justify-end gap-2"><UButton label="Cancelar" color="neutral" variant="ghost" :disabled="saving" @click="() => { edit = null }" /><UButton label="Guardar seguimiento" :loading="saving" :disabled="intent !== 'AVAILABLE' && !note.trim() || intent === 'RESERVED' && !reviewDate" @click="saveFollowup" /></div>
          </div>
          <div v-if="context.documents.length" class="flex flex-col gap-2 border-t border-default pt-3"><p class="text-sm font-medium">Documentos pendientes</p><p v-for="d in context.documents" :key="d.id" class="text-sm">{{ d.document_type_code }} #{{ d.number }} · {{ advanceMoney(d.pending_amount, d.currency_code) }}</p></div>
          <p v-else class="text-sm text-muted">{{ includeUnassignedPayments ? 'No hay documentos compatibles pendientes para estos movimientos.' : 'Esperando comprobantes compatibles. Un anticipo sin comprobantes todavía es válido.' }}</p>
          <p v-if="context.has_more" class="text-xs text-muted">Se muestran los primeros 50 anticipos y 100 documentos. Luego de aplicar, actualizá para continuar.</p>
        </div>
      </template>
    </UModal>
    <PaymentApplyAdvanceModal v-if="selected" v-model:open="applyOpen" :payment-id="selected.id" :payment-type="type" :payment-mode="selected.payment_mode" :available-balance="selected.available" :currency-code="selected.currency_code" :exchange-rate="selected.exchange_rate" :party-id="partyId" @success="resolved" />
  </div>
</template>
