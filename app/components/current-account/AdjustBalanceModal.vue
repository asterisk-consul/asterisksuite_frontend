<script setup lang="ts">
import type { CurrentAccount } from '~/modulos/erp/current-accounts/types/current-accounts.types'
import { useCurrentAccounts } from '~/modulos/erp/current-accounts/composables/useCurrentAccounts'
import { useCurrentAccountsService, type SmallBalanceCandidate } from '~/modulos/erp/current-accounts/service/current-accounts.service'

const props = defineProps<{ open: boolean; account: CurrentAccount; balance: number; canAssociate: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean]; saved: [] }>()
const toast = useToast()
const { addEntry } = useCurrentAccounts()
const service = useCurrentAccountsService()
const loading = ref(false)
const targetBalance = ref(0)
const reason = ref('')
const date = ref(today())
const showDocuments = ref(false)
const loadingDocuments = ref(false)
const documents = ref<SmallBalanceCandidate[]>([])
const selectedIds = ref<string[]>([])
const documentsError = ref('')
let request = 0

watch(() => props.open, (open) => {
  request++
  showDocuments.value = false
  selectedIds.value = []
  documents.value = []
  loadingDocuments.value = false
  documentsError.value = ''
  if (open) {
    targetBalance.value = Number(props.balance)
    reason.value = ''
    date.value = today()
  }
})

const hasTarget = computed(() => targetBalance.value != null
  && String(targetBalance.value).trim() !== ''
  && Number.isFinite(Number(targetBalance.value)))
const difference = computed(() => hasTarget.value ? Number((Number(targetBalance.value) - Number(props.balance)).toFixed(2)) : 0)
const baseCurrency = computed(() => props.account.currency_code ?? 'ARS')
const formatCurrency = (value: number, currency = baseCurrency.value) => new Intl.NumberFormat('es-AR', {
  style: 'currency', currency, maximumFractionDigits: 2,
}).format(value)
const selectedDocuments = computed(() => documents.value.filter(document => selectedIds.value.includes(document.id)))
const selectedAmount = computed(() => Number(selectedDocuments.value.reduce((sum, document) => sum + (document.pending_base_amount ?? 0), 0).toFixed(2)))
const overBudget = computed(() => selectedDocuments.value.length > 0 && selectedAmount.value > -difference.value)
const documentOptions = computed(() => documents.value.map(document => ({
  value: document.id,
  label: `${document.document_type_code} #${document.number}${document.description ? ` · ${document.description}` : ''}`,
  description: `Pendiente ${formatCurrency(document.pending_amount, document.currency_code)}${document.currency_code === baseCurrency.value
    ? '' : document.pending_base_amount == null ? ' · Sin cotización registrada' : ` · ${formatCurrency(document.pending_base_amount)} en cuenta corriente`}`,
  disabled: !document.pending_base_amount,
})))

async function loadDocuments() {
  const current = ++request
  showDocuments.value = true
  loadingDocuments.value = true
  documentsError.value = ''
  try {
    const result = await service.getSmallBalanceCandidates(props.account.party_id)
    if (current === request) documents.value = result
  } catch (error: any) {
    if (current === request) documentsError.value = error?.data?.message ?? 'No se pudieron consultar los remanentes.'
  } finally {
    if (current === request) loadingDocuments.value = false
  }
}

async function submit() {
  if (loading.value || !hasTarget.value || !date.value || overBudget.value || selectedDocuments.value.length > 20) return
  if (Math.abs(difference.value) < 0.01) {
    toast.add({ title: 'El saldo correcto es igual al saldo actual', color: 'warning' })
    return
  }
  if (!reason.value.trim()) {
    toast.add({ title: 'Indicá el motivo de la corrección', color: 'error' })
    return
  }
  try {
    loading.value = true
    const result = selectedDocuments.value.length
      ? await service.correctBalanceWithDocuments(props.account.party_id, {
          expected_balance: Number(props.balance),
          target_balance: Number(targetBalance.value),
          date: date.value,
          reason: reason.value.trim(),
          documents: selectedDocuments.value.map(document => ({
            document_id: document.id,
            expected_amount: document.pending_amount,
            expected_base_amount: document.pending_base_amount!,
          })),
        })
      : null
    if (!result) await addEntry({
      party_id: props.account.party_id,
      party_type: props.account.party_type,
      currency_code: baseCurrency.value,
      type: 'ADJUSTMENT',
      amount: Math.abs(difference.value),
      balance_effect: difference.value > 0 ? 'INCREASE' : 'DECREASE',
      description: reason.value.trim(),
      reference_type: 'manual_balance_correction',
      date: date.value,
    })
    toast.add({
      title: 'Ajuste registrado',
      description: `Nuevo saldo ${formatCurrency(result?.balance ?? Number(targetBalance.value))}${result ? ` · Comprobantes cerrados ${result.document_count}` : ''}`,
      color: 'success',
    })
    emit('update:open', false)
    emit('saved')
  } catch (error: any) {
    toast.add({ title: 'No se pudo corregir el saldo', description: error?.data?.message ?? error.message, color: 'error' })
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <UModal
    :open="open"
    title="Registrar ajuste de saldo"
    description="Indicá el saldo real y el sistema calculará el movimiento necesario."
    :ui="{ content: 'w-[calc(100vw-2rem)] max-w-xl' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="space-y-5">
        <div class="rounded-xl border border-info/30 bg-info/5 p-4">
          <div class="flex gap-3">
            <UIcon name="i-lucide-info" class="mt-0.5 size-5 shrink-0 text-info" />
            <div>
              <p class="font-medium">Este procedimiento no modifica el saldo inicial</p>
              <p class="mt-1 text-sm text-muted">
                Agrega un movimiento de ajuste con fecha y motivo para llevar la cuenta al saldo correcto y conservar el historial.
              </p>
            </div>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <UPageCard variant="subtle">
            <p class="text-xs text-muted">Saldo actual</p>
            <p class="text-lg font-semibold">{{ formatCurrency(balance) }}</p>
          </UPageCard>
          <UPageCard variant="subtle">
            <p class="text-xs text-muted">Ajuste calculado</p>
            <p class="text-lg font-semibold" :class="difference < 0 ? 'text-error' : 'text-success'">
              {{ difference > 0 ? '+' : '' }}{{ formatCurrency(difference) }}
            </p>
          </UPageCard>
        </div>
        <UFormField label="Saldo correcto" description="Podés ingresar un importe positivo, cero o negativo." required>
          <UInput v-model.number="targetBalance" type="number" step="0.01" size="lg" class="w-full" />
        </UFormField>
        <section v-if="canAssociate && (difference < 0 || showDocuments)" class="flex flex-col gap-3 rounded-lg border border-default p-3">
          <UButton
            v-if="!showDocuments"
            label="Asociar remanentes de comprobantes"
            icon="i-lucide-link"
            variant="outline"
            class="self-start"
            @click="loadDocuments"
          />
          <template v-else>
            <UFormField label="Comprobantes a saldar" description="Podés usar parte o todo el ajuste para cerrar remanentes.">
              <USelectMenu v-model="selectedIds" multiple value-key="value" :items="documentOptions" :loading="loadingDocuments" :disabled="loading" placeholder="Seleccioná los comprobantes" class="w-full" />
            </UFormField>
            <p v-if="documentsError" class="text-sm text-error" role="alert">{{ documentsError }}</p>
            <p v-else-if="!loadingDocuments && !documentOptions.length" class="text-sm text-muted">No hay remanentes dentro de los límites para este tercero.</p>
            <p v-else-if="overBudget" class="text-sm text-error" role="alert">Los remanentes seleccionados superan la reducción de la cuenta.</p>
            <p v-else-if="selectedDocuments.length > 20" class="text-sm text-error">Seleccioná hasta 20 comprobantes por ajuste.</p>
            <p v-else-if="selectedDocuments.length" class="text-sm text-muted">
              Aplicado a comprobantes {{ formatCurrency(selectedAmount) }} · Resto del ajuste {{ formatCurrency(-difference - selectedAmount) }}
            </p>
            <UButton v-if="documentsError" label="Reintentar" variant="ghost" size="xs" class="self-start" @click="loadDocuments" />
          </template>
        </section>
        <UFormField label="Fecha" required>
          <UInput v-model="date" type="date" size="lg" class="w-full" />
        </UFormField>
        <UFormField label="Motivo de la corrección" required>
          <UTextarea v-model="reason" placeholder="Ej.: corrección del saldo migrado" :rows="3" class="w-full" />
        </UFormField>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton label="Cancelar" variant="ghost" :disabled="loading" @click="emit('update:open', false)" />
        <UButton :label="selectedDocuments.length ? 'Registrar ajuste y saldar comprobantes' : 'Registrar movimiento de ajuste'" icon="i-lucide-check" :loading="loading" :disabled="loading || !hasTarget || !date || !reason.trim() || overBudget || selectedDocuments.length > 20" @click="submit" />
      </div>
    </template>
  </UModal>
</template>
