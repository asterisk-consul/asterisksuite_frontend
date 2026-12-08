<script setup lang="ts">
import { useAdvanceAssistanceService, advanceMoney, advanceStateLabel, type AdvanceSelection, type AdvanceContext } from '../service/advance-assistance.service'
import { useAuthStore } from '~/modulos/auth/auth.store'
import { useRoles } from '~/modulos/access-control/composables/useRoles'
const props = defineProps<{ documentId: string; partyId: string; type: 'PAYMENT' | 'COLLECTION' }>()
const selection = defineModel<AdvanceSelection[]>({ default: () => [] })
const emit = defineEmits<{ loading: [value: boolean]; available: [value: boolean] }>()
const service = useAdvanceAssistanceService()
const auth = useAuthStore()
const companyId = auth.selectedCompany?.id
const { hasPermission } = useRoles()
const canApply = computed(() => auth.selectedCompany?.role === 'OWNER' || hasPermission('payments.read') && hasPermission('payments.update'))
const context = ref<AdvanceContext | null>(null)
const error = ref('')
const loading = ref(false)
const target = computed(() => context.value?.documents[0])
const candidates = computed(() => context.value?.advances.filter(a => a.usable && a.max_payment_amount > 0) ?? [])
const total = computed(() => Math.round(selection.value.reduce((sum, row) => sum + row.amount * (candidates.value.find(a => a.id === row.payment_id)?.factor ?? 0), 0) * 100) / 100)
const round = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100
function setAmount(id: string, value: unknown) {
  const advance = candidates.value.find(a => a.id === id)
  if (!advance?.factor || !target.value) return
  const other = selection.value.filter(s => s.payment_id !== id)
  const used = other.reduce((sum, row) => sum + row.amount * (candidates.value.find(a => a.id === row.payment_id)?.factor ?? 0), 0)
  const max = Math.min(advance.max_payment_amount, Math.floor((Math.max(0, target.value.pending_amount - used) / advance.factor + 1e-9) * 100) / 100)
  const requested = Number(value)
  const amount = Number.isFinite(requested) ? round(Math.max(0, Math.min(max, requested))) : 0
  selection.value = amount > 0 ? [...other, { payment_id: id, amount }].slice(0, 20) : other
}
function suggest() {
  selection.value = []
  for (const a of candidates.value.slice(0, 20)) setAmount(a.id, a.max_payment_amount)
}
watch([() => props.documentId, () => props.partyId, () => props.type, () => auth.selectedCompany?.id, canApply], async (_, __, onCleanup) => {
  const abort = new AbortController()
  onCleanup(() => abort.abort())
  selection.value = []; context.value = null; error.value = ''; loading.value = false; emit('loading', false); emit('available', false)
  if (!canApply.value || !props.partyId || !props.documentId || companyId !== auth.selectedCompany?.id) return
  loading.value = true; emit('loading', true)
  try {
    const result = await service.context(props.partyId, props.type, props.documentId, abort.signal)
    if (abort.signal.aborted) return
    context.value = result
    emit('available', candidates.value.length > 0)
    // La distribución es una propuesta: no consume fondos hasta confirmar.
    suggest()
  } catch (e: any) {
    if (!abort.signal.aborted) error.value = e?.data?.message || 'No se pudieron consultar los anticipos. Podés confirmar sin aplicarlos.'
  } finally {
    if (!abort.signal.aborted) { loading.value = false; emit('loading', false) }
  }
}, { immediate: true })
onBeforeUnmount(() => { emit('loading', false); emit('available', false); selection.value = [] })
</script>
<template>
  <div v-if="canApply" class="flex flex-col gap-3 rounded-lg border border-default p-3">
    <p class="text-sm font-medium">Aplicar anticipos disponibles</p>
    <p v-if="loading" class="text-sm text-muted">Consultando anticipos…</p>
    <p v-else-if="error" class="text-sm text-warning">{{ error }}</p>
    <p v-else-if="!candidates.length" class="text-sm text-muted">{{ context?.advances.length && !context.document_eligible ? 'El circuito de ventas cobra sobre la OV. Revisá las asociaciones desde la orden o el anticipo.' : 'No hay anticipos compatibles disponibles para esta factura.' }}</p>
    <div v-for="a in candidates" :key="a.id" class="flex flex-wrap items-center justify-between gap-2">
      <div class="text-sm"><span class="font-medium">Anticipo #{{ a.number }}</span> · {{ a.date.slice(0, 10) }}<p class="text-xs text-muted">{{ advanceMoney(a.available, a.currency_code) }} · {{ advanceStateLabel(a.state) }}</p></div>
      <UFormField :label="`Aplicar (${a.currency_code})`" :name="`advance-${a.id}`">
        <UInput type="number" :min="0" :max="a.max_payment_amount" :step="0.01" :model-value="selection.find(s => s.payment_id === a.id)?.amount || 0" class="w-40" @update:model-value="setAmount(a.id, $event)" />
      </UFormField>
    </div>
    <div v-if="candidates.length && target" class="flex flex-col gap-2 border-t border-default pt-2 text-sm">
      <p>Factura pendiente: {{ advanceMoney(target.pending_amount, target.currency_code) }} · Aplicar: {{ advanceMoney(total, target.currency_code) }} · Queda: {{ advanceMoney(Math.max(0, target.pending_amount - total), target.currency_code) }}</p>
      <div class="flex gap-2"><UButton label="Distribuir sugerencia" size="xs" variant="ghost" @click="suggest" /><UButton label="No aplicar anticipos" size="xs" color="neutral" variant="ghost" @click="selection = []" /></div>
      <p class="text-xs text-muted">Los importes se ingresan en la moneda de cada anticipo. No se vuelve a mover dinero.</p>
    </div>
    <p v-if="context?.has_more" class="text-xs text-muted">Se muestran hasta 50 anticipos. Podés continuar desde la cuenta corriente.</p>
  </div>
</template>
