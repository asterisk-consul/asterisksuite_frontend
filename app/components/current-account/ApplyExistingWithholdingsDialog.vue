<script setup lang="ts">
import { useCurrentAccountsService, type UnallocatedWithholding } from '~/modulos/erp/current-accounts/service/current-accounts.service'
import { usePaymentsService, type PendingDocument } from '~/modulos/erp/payments/service/payments.service'

const props = defineProps<{
  open: boolean
  partyId: string
  partyName?: string | null
  partyType: 'CUSTOMER' | 'SUPPLIER' | string
}>()
const emit = defineEmits<{ 'update:open': [value: boolean]; saved: [] }>()

const accountService = useCurrentAccountsService()
const paymentsService = usePaymentsService()
const toast = useToast()
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const documents = ref<PendingDocument[]>([])
const withholdings = ref<UnallocatedWithholding[]>([])
const selectedDocumentId = ref<string>()
const selectedWithholdingIds = ref<string[]>([])

const eligibleDocuments = computed(() => documents.value.filter(document =>
  document.source_type !== 'TREASURY_OBLIGATION'
  && ['INVOICE', 'OPENING_BALANCE'].includes(document.document_type_category ?? '')
  && document.party_id === props.partyId
  && Number(document.pending_amount) > 0.01,
))
const selectedDocument = computed(() => eligibleDocuments.value.find(document => document.id === selectedDocumentId.value) ?? null)

function toDocumentCurrency(withholding: UnallocatedWithholding, document: PendingDocument) {
  const amount = Number(withholding.withheld_amount)
  const from = withholding.currency_code.toUpperCase()
  const to = document.currency_code.toUpperCase()
  if (from === to) return Math.round(amount * 100) / 100
  if (!['ARS', 'USD'].includes(from) || !['ARS', 'USD'].includes(to)) return null
  const rate = Number(withholding.exchange_rate ?? document.exchange_rate)
  if (!Number.isFinite(rate) || rate <= 0) return null
  return Math.round((from === 'USD' && to === 'ARS' ? amount * rate : amount / rate) * 100) / 100
}

const compatibleWithholdings = computed(() => selectedDocument.value
  ? withholdings.value.filter(withholding => toDocumentCurrency(withholding, selectedDocument.value!) !== null)
  : [],
)
const selectedWithholdings = computed(() => compatibleWithholdings.value.filter(withholding => selectedWithholdingIds.value.includes(withholding.id)))
const appliedAmount = computed(() => selectedDocument.value
  ? Math.round(selectedWithholdings.value.reduce((sum, withholding) => sum + (toDocumentCurrency(withholding, selectedDocument.value!) ?? 0), 0) * 100) / 100
  : 0,
)
const remainingAfter = computed(() => selectedDocument.value
  ? Math.max(0, Math.round((Number(selectedDocument.value.pending_amount) - appliedAmount.value) * 100) / 100)
  : 0,
)
const exceedsPending = computed(() => Boolean(selectedDocument.value && appliedAmount.value > Number(selectedDocument.value.pending_amount) + 0.01))
const documentItems = computed(() => eligibleDocuments.value.map(document => ({
  label: `${document.document_type_code ?? 'Comprobante'} #${document.number} · Pendiente ${money(document.pending_amount, document.currency_code)}`,
  value: document.id,
})))

function money(value: number | string | null | undefined, currency: string) {
  try {
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency: currency.toUpperCase(), maximumFractionDigits: 2 }).format(Number(value ?? 0))
  } catch {
    return `${currency} ${Number(value ?? 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
  }
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${value.slice(0, 10)}T12:00:00Z`))
}

function toggleWithholding(id: string) {
  selectedWithholdingIds.value = selectedWithholdingIds.value.includes(id)
    ? selectedWithholdingIds.value.filter(selected => selected !== id)
    : [...selectedWithholdingIds.value, id]
}

async function load() {
  if (!props.open || !props.partyId) return
  loading.value = true
  error.value = ''
  selectedDocumentId.value = undefined
  selectedWithholdingIds.value = []
  try {
    const [available, pending] = await Promise.all([
      accountService.getUnallocatedWithholdings(props.partyId),
      props.partyType === 'CUSTOMER'
        ? paymentsService.findPendingSalesDocuments(props.partyId)
        : paymentsService.findPendingPurchaseDocuments(props.partyId),
    ])
    withholdings.value = available
    documents.value = pending
  } catch (cause: any) {
    error.value = cause?.data?.message || cause?.message || 'No se pudieron consultar las retenciones y documentos pendientes.'
  } finally {
    loading.value = false
  }
}

async function apply() {
  if (!selectedDocument.value || !selectedWithholdingIds.value.length || saving.value || exceedsPending.value) return
  saving.value = true
  error.value = ''
  try {
    const result = await accountService.applyExistingWithholdings(props.partyId, {
      document_id: selectedDocument.value.id,
      withholding_ids: selectedWithholdingIds.value,
    })
    toast.add({
      title: 'Retenciones imputadas',
      description: `${money(result.applied_amount, result.document.currency_code)} aplicados al comprobante #${result.document.number}. Pendiente: ${money(result.remaining_amount, result.document.currency_code)}. No se generó otro movimiento de caja o banco.`,
      color: 'success',
    })
    emit('update:open', false)
    emit('saved')
  } catch (cause: any) {
    error.value = cause?.data?.message || cause?.message || 'No se pudieron imputar las retenciones.'
  } finally {
    saving.value = false
  }
}

watch(() => props.open, opened => { if (opened) void load() })
watch(selectedDocumentId, () => { selectedWithholdingIds.value = [] })
</script>

<template>
  <UModal
    :open="open"
    title="Imputar retenciones existentes"
    description="Aplicá retenciones ya registradas a una factura o saldo inicial pendiente."
    :ui="{ content: 'w-[calc(100vw-2rem)] max-w-3xl' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="flex flex-col gap-4">
        <UAlert
          color="info"
          variant="subtle"
          icon="i-lucide-info"
          title="La imputación no mueve fondos otra vez"
          description="El movimiento de la retención ya existe en la cuenta corriente. Al asociarla, se descuenta del pendiente del comprobante y se conserva el historial."
        />
        <p v-if="partyName" class="text-sm text-muted">Tercero: {{ partyName }}</p>
        <div v-if="error" role="alert" class="rounded-lg border border-error/30 bg-error/5 px-3 py-2 text-sm text-error">{{ error }}</div>
        <div v-if="loading" role="status" class="py-8 text-center text-sm text-muted">Buscando retenciones libres y documentos pendientes…</div>
        <div v-else class="flex flex-col gap-4">
          <UFormField label="Documento pendiente" required>
            <USelectMenu v-model="selectedDocumentId" :items="documentItems" value-key="value" placeholder="Seleccioná una factura o saldo inicial" class="w-full" />
          </UFormField>
          <div v-if="!eligibleDocuments.length" class="rounded-lg border border-default p-4 text-sm text-muted">
            No hay facturas ni saldos iniciales pendientes para este tercero.
          </div>
          <div v-else-if="selectedDocument && !compatibleWithholdings.length" class="rounded-lg border border-default p-4 text-sm text-muted">
            No hay retenciones activas sin imputar en {{ selectedDocument.currency_code }} compatibles con este documento.
          </div>
          <div v-else-if="selectedDocument" class="flex max-h-[40vh] flex-col gap-2 overflow-y-auto">
            <button
              v-for="withholding in compatibleWithholdings"
              :key="withholding.id"
              type="button"
              class="flex items-center gap-3 rounded-xl border p-3 text-left transition"
              :class="selectedWithholdingIds.includes(withholding.id) ? 'border-primary/50 bg-primary/5' : 'border-default hover:border-primary/30'"
              :aria-pressed="selectedWithholdingIds.includes(withholding.id)"
              @click="toggleWithholding(withholding.id)"
            >
              <UIcon :name="selectedWithholdingIds.includes(withholding.id) ? 'i-lucide-square-check' : 'i-lucide-square'" class="size-5 shrink-0 text-primary" />
              <span class="min-w-0 flex-1">
                <span class="block font-medium">Retención {{ withholding.tax_type }}<span v-if="withholding.certificate_number"> · Cert. {{ withholding.certificate_number }}</span></span>
                <span class="block text-xs text-muted">{{ dateLabel(withholding.date) }}<span v-if="withholding.payment_number"> · Pago #{{ withholding.payment_number }}</span></span>
              </span>
              <span class="text-right">
                <span class="block font-semibold">{{ money(withholding.withheld_amount, withholding.currency_code) }}</span>
                <span v-if="withholding.currency_code.toUpperCase() !== selectedDocument.currency_code.toUpperCase()" class="block text-xs text-muted">≈ {{ money(toDocumentCurrency(withholding, selectedDocument) ?? 0, selectedDocument.currency_code) }}</span>
              </span>
            </button>
          </div>
          <div v-if="selectedDocument" class="grid gap-3 rounded-xl border border-default p-4 sm:grid-cols-3">
            <div><p class="text-xs text-muted">Pendiente actual</p><p class="font-semibold">{{ money(selectedDocument.pending_amount, selectedDocument.currency_code) }}</p></div>
            <div><p class="text-xs text-muted">Retenciones seleccionadas</p><p class="font-semibold text-primary">{{ money(appliedAmount, selectedDocument.currency_code) }}</p></div>
            <div><p class="text-xs text-muted">Pendiente después</p><p class="font-semibold" :class="exceedsPending ? 'text-error' : ''">{{ money(exceedsPending ? Number(selectedDocument.pending_amount) - appliedAmount : remainingAfter, selectedDocument.currency_code) }}</p></div>
          </div>
          <p v-if="exceedsPending" class="text-sm text-error">La selección supera el pendiente. Quitá una o más retenciones antes de continuar.</p>
        </div>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton label="Cancelar" color="neutral" variant="ghost" :disabled="saving" @click="emit('update:open', false)" />
        <UButton label="Imputar retenciones" icon="i-lucide-check" :loading="saving" :disabled="!selectedDocument || !selectedWithholdingIds.length || exceedsPending" @click="apply" />
      </div>
    </template>
  </UModal>
</template>
