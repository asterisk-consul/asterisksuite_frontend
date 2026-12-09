<script setup lang="ts">
import {
  useCurrentAccountsService,
  type SmallBalanceCandidate,
  type SmallBalanceLimit,
} from '~/modulos/erp/current-accounts/service/current-accounts.service'

const props = defineProps<{
  open: boolean
  partyId: string
  partyName?: string | null
  canConfigure: boolean
}>()
const emit = defineEmits<{ 'update:open': [value: boolean]; saved: [] }>()
const service = useCurrentAccountsService()
const toast = useToast()
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const candidates = ref<SmallBalanceCandidate[]>([])
const limits = ref<SmallBalanceLimit[]>([])
const selected = ref<SmallBalanceCandidate | null>(null)
const reason = ref('Cierre de diferencia residual')
const date = ref(todayInBuenosAires())
const showSettings = ref(false)
const currencyCode = ref('ARS')
const maxRemainingPercent = ref(1)
const maxAmount = ref(100)
const active = ref(true)

function todayInBuenosAires() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
}

const money = (value: number, currency: string) => new Intl.NumberFormat('es-AR', {
  style: 'currency', currency, maximumFractionDigits: 2,
}).format(Number(value) || 0)
const dateLabel = (value: string) => new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'medium', timeZone: 'UTC',
}).format(new Date(`${value.slice(0, 10)}T12:00:00Z`))

async function load() {
  if (!props.open || !props.partyId) return
  loading.value = true
  error.value = ''
  selected.value = null
  try {
    const [nextLimits, nextCandidates] = await Promise.all([
      service.getSmallBalanceLimits(),
      service.getSmallBalanceCandidates(props.partyId),
    ])
    limits.value = nextLimits
    candidates.value = nextCandidates
  } catch (cause: any) {
    error.value = cause?.data?.message || cause?.message || 'No se pudieron consultar las diferencias.'
  } finally {
    loading.value = false
  }
}

function editLimit(limit: SmallBalanceLimit) {
  currencyCode.value = limit.currency_code
  maxRemainingPercent.value = limit.max_remaining_percent
  maxAmount.value = limit.max_amount
  active.value = limit.active
  showSettings.value = true
}

async function saveLimit() {
  if (saving.value) return
  saving.value = true
  error.value = ''
  try {
    await service.upsertSmallBalanceLimit(currencyCode.value.trim().toUpperCase(), {
      max_remaining_percent: Number(maxRemainingPercent.value),
      max_amount: Number(maxAmount.value),
      active: active.value,
    })
    showSettings.value = false
    await load()
    toast.add({ title: 'Límite guardado', description: `Configuración actualizada para ${currencyCode.value.toUpperCase()}.`, color: 'success' })
  } catch (cause: any) {
    error.value = cause?.data?.message || cause?.message || 'No se pudo guardar el límite.'
  } finally {
    saving.value = false
  }
}

async function confirmAdjustment() {
  if (!selected.value || saving.value || !reason.value.trim() || !date.value) return
  const document = selected.value
  saving.value = true
  error.value = ''
  try {
    const result = await service.closeSmallDocumentBalance(props.partyId, {
      document_id: document.id,
      expected_amount: document.pending_amount,
      date: date.value,
      reason: reason.value.trim(),
    })
    toast.add({
      title: 'Diferencia ajustada',
      description: `${document.document_type_description} #${result.document.number} quedó saldado con un ajuste de ${money(result.adjusted_amount, result.document.currency_code)}.`,
      color: 'success',
    })
    selected.value = null
    await load()
    emit('saved')
  } catch (cause: any) {
    error.value = cause?.data?.message || cause?.message || 'No se pudo aplicar el ajuste.'
  } finally {
    saving.value = false
  }
}

watch(() => props.open, (opened) => {
  if (opened) {
    date.value = todayInBuenosAires()
    reason.value = 'Cierre de diferencia residual'
    showSettings.value = false
    void load()
  }
})
</script>

<template>
  <UModal
    :open="open"
    title="Cerrar diferencias de comprobantes"
    description="Ajustá remanentes de saldos iniciales, facturas y OV según el circuito de cobro."
    :ui="{ content: 'w-[calc(100vw-2rem)] max-w-3xl' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="flex flex-col gap-4">
        <UAlert
          color="info"
          variant="subtle"
          icon="i-lucide-info"
          title="Ajuste solo del comprobante"
          description="Se cierra el remanente y el ajuste queda en el detalle del comprobante. Se conserva el saldo de la cuenta corriente."
        />
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-sm text-muted">{{ partyName ?? 'Comprobantes de esta cuenta corriente' }}</p>
          <UButton v-if="canConfigure" size="xs" color="neutral" variant="outline" icon="i-lucide-settings-2" :label="showSettings ? 'Volver a comprobantes' : 'Configurar límites'" @click="() => { showSettings = !showSettings; selected = null }" />
        </div>

        <div v-if="error" role="alert" class="rounded-lg border border-error/30 bg-error/5 px-3 py-2 text-sm text-error">{{ error }}</div>

        <section v-if="showSettings" class="flex flex-col gap-4 rounded-xl border border-default p-4">
          <div>
            <h3 class="font-semibold">Límites por moneda</h3>
            <p class="mt-1 text-sm text-muted">Se guardan en la empresa activa. El ajuste requiere confirmación manual.</p>
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField label="Moneda" hint="Código, por ejemplo ARS o USD" required>
              <UInput v-model="currencyCode" maxlength="10" class="w-full" />
            </UFormField>
            <UFormField label="Saldo restante máximo (%)" required>
              <UInput v-model.number="maxRemainingPercent" type="number" min="0.0001" max="100" step="0.01" class="w-full" />
            </UFormField>
            <UFormField label="Tope del ajuste" required>
              <UInput v-model.number="maxAmount" type="number" min="0.01" step="0.01" class="w-full" />
            </UFormField>
            <div class="flex items-end pb-1"><USwitch v-model="active" label="Límite activo" /></div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap gap-2">
              <UButton v-for="limit in limits" :key="limit.currency_code" size="xs" color="neutral" variant="outline" :label="`${limit.currency_code} · ${limit.max_remaining_percent}% · ${money(limit.max_amount, limit.currency_code)}${limit.active ? '' : ' · apagado'}`" @click="editLimit(limit)" />
            </div>
            <UButton label="Guardar límite" icon="i-lucide-save" :loading="saving" :disabled="!currencyCode.trim() || Number(maxRemainingPercent) <= 0 || Number(maxRemainingPercent) > 100 || Number(maxAmount) <= 0" @click="saveLimit" />
          </div>
        </section>

        <section v-else-if="selected" class="flex flex-col gap-4 rounded-xl border border-warning/30 bg-warning/5 p-4">
          <div>
            <p class="font-semibold">{{ selected.document_type_description }} #{{ selected.number }}</p>
            <p v-if="selected.description" class="mt-1 text-sm text-muted">{{ selected.description }}</p>
            <p class="mt-1 text-sm text-muted">Total {{ money(selected.total, selected.currency_code) }} · Pagado {{ money(selected.paid_amount, selected.currency_code) }} · Saldo a ajustar <strong class="text-warning">{{ money(selected.pending_amount, selected.currency_code) }}</strong></p>
          </div>
          <UFormField label="Fecha del ajuste" required><UInput v-model="date" type="date" class="w-full sm:max-w-xs" /></UFormField>
          <UFormField label="Motivo" required><UInput v-model="reason" maxlength="255" class="w-full" /></UFormField>
          <div class="flex justify-end gap-2">
            <UButton label="Volver" color="neutral" variant="ghost" :disabled="saving" @click="() => { selected = null }" />
            <UButton label="Confirmar ajuste" icon="i-lucide-check" color="warning" :loading="saving" :disabled="!reason.trim() || !date" @click="confirmAdjustment" />
          </div>
        </section>

        <div v-else-if="loading" role="status" class="py-8 text-center text-sm text-muted">Buscando comprobantes con diferencias…</div>
        <div v-else-if="!limits.some(limit => limit.active)" class="rounded-lg border border-default p-5 text-center">
          <UIcon name="i-lucide-sliders-horizontal" class="mx-auto size-6 text-muted" />
          <p class="mt-2 font-medium">Configurá un límite para habilitar esta función</p>
          <p class="mt-1 text-sm text-muted">Definí un porcentaje y un importe máximo por moneda. Cada ajuste requiere confirmación.</p>
          <UButton v-if="canConfigure" class="mt-3" label="Configurar límites" icon="i-lucide-settings-2" @click="() => { showSettings = true }" />
        </div>
        <div v-else-if="!candidates.length" class="rounded-lg border border-default p-5 text-center text-sm text-muted">
          No hay saldos iniciales, facturas ni OV elegibles con un remanente dentro de los límites.
        </div>
        <div v-else class="flex max-h-[42vh] flex-col gap-2 overflow-y-auto">
          <button
            v-for="candidate in candidates"
            :key="candidate.id"
            type="button"
            class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-default p-3 text-left transition hover:border-primary/50 hover:bg-primary/5"
            @click="selected = candidate"
          >
            <span class="min-w-0">
              <span class="block font-medium">{{ candidate.document_type_description }} #{{ candidate.number }}</span>
              <span v-if="candidate.description" class="block text-xs text-muted">{{ candidate.description }}</span>
              <span class="block text-xs text-muted">{{ candidate.document_type_code }} · {{ dateLabel(candidate.date) }} · {{ money(candidate.paid_amount, candidate.currency_code) }} pagados de {{ money(candidate.total, candidate.currency_code) }}</span>
            </span>
            <span class="text-right">
              <span class="block font-semibold text-warning">{{ money(candidate.pending_amount, candidate.currency_code) }}</span>
              <span class="block text-xs text-muted">{{ ((candidate.pending_amount / candidate.total) * 100).toLocaleString('es-AR', { maximumFractionDigits: 2 }) }}% restante · tope {{ money(candidate.max_amount, candidate.currency_code) }}</span>
            </span>
          </button>
        </div>
      </div>
    </template>
  </UModal>
</template>
