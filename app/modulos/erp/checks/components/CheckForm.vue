<script setup lang="ts">
import { reactive, watch } from 'vue'
import { useIntercompanyTreasuryService } from '~/modulos/erp/treasury/intercompany-treasury.service'
import { useChecksService } from '~/modulos/erp/checks/service/checks.service'
import type { CheckIssuer } from '~/modulos/erp/checks/types/checks.types'

export interface CheckFormData {
  id?: string
  check_format: 'PAPER' | 'ECHEQ'
  bank_concept_id: string
  check_number: string
  bank_name: string
  bank_branch: string
  account_number: string
  bank_account_id: string
  bank_account_company_id: string
  bank_account_external_id: string
  issuer_name: string
  issuer_id: string
  amount: number
  currency_code: string
  issue_date: string
  due_date: string
  is_own: boolean
  notes: string
}

export interface BankAccountItem {
  label: string
  value: string
  companyId?: string
  externalId?: string
  bankName?: string
  currencyCode?: string
}

export interface BankConceptItem {
  label: string
  value: string
}

const props = withDefaults(defineProps<{
  modelValue?: CheckFormData
  loading?: boolean
  readOnly?: boolean
  readOnlyReason?: string
  bankAccountItems?: BankAccountItem[]
  bankConceptItems?: BankConceptItem[]
  currencyItems?: BankAccountItem[]
  forcedType?: 'OWN' | 'THIRD_PARTY'
}>(), {
  bankAccountItems: () => [],
  bankConceptItems: () => [],
  currencyItems: () => [],
  readOnly: false,
  readOnlyReason: '',
})

const emit = defineEmits<{
  'update:modelValue': [CheckFormData]
  submit: [CheckFormData]
  cancel: []
}>()

const defaultForm: CheckFormData = {
  check_format: 'PAPER',
  bank_concept_id: '',
  check_number: '',
  bank_name: '',
  bank_branch: '',
  account_number: '',
  bank_account_id: '',
  bank_account_company_id: '',
  bank_account_external_id: '',
  issuer_name: '',
  issuer_id: '',
  amount: 0,
  currency_code: 'ARS',
  issue_date: today(),
  due_date: '',
  is_own: false,
  notes: '',
}

const form = reactive<CheckFormData>({ ...defaultForm })
const ownIssuer = ref<CheckIssuer | null>(null)
const ownIssuerLoading = ref(false)
const ownIssuerLoadFailed = ref(false)
const ownIssuerIsCustom = ref(false)
const checkService = useChecksService()
let ownIssuerRequest = 0

const normalizeIssuerName = (value?: string | null) =>
  (value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-AR')
const normalizeIssuerId = (value?: string | null) =>
  (value ?? '').replace(/[^a-z0-9]/gi, '').toLocaleUpperCase('en-US')

const syncOwnIssuerMode = () => {
  const existing = props.modelValue
  if (!existing?.id || !existing.is_own || !ownIssuer.value) return
  ownIssuerIsCustom.value = normalizeIssuerName(existing.issuer_name) !== normalizeIssuerName(ownIssuer.value.issuer_name)
    || normalizeIssuerId(existing.issuer_id) !== normalizeIssuerId(ownIssuer.value.issuer_id)
}

watch(
  () => props.modelValue,
  (val) => {
    if (!val) {
      Object.assign(form, { ...defaultForm })
      ownIssuerIsCustom.value = false
      return
    }
    Object.assign(form, val)
    ownIssuerIsCustom.value = Boolean(val.id && val.is_own)
    syncOwnIssuerMode()
  },
  { immediate: true }
)

watch(
  form,
  (val) => {
    emit('update:modelValue', { ...val })
  },
  { deep: true }
)

watch(ownIssuer, (value) => {
  syncOwnIssuerMode()
  if (!value || !form.is_own || !ownIssuerIsCustom.value || form.issuer_name.trim()) return
  form.issuer_name = value.issuer_name
  if (!form.issuer_id.trim()) form.issuer_id = value.issuer_id ?? ''
})

watch(
  () => form.is_own,
  async (isOwn) => {
    if (!isOwn) return
    syncOwnIssuerMode()
    if (ownIssuer.value || ownIssuerLoading.value) return
    const request = ++ownIssuerRequest
    ownIssuerLoading.value = true
    ownIssuerLoadFailed.value = false
    try {
      ownIssuer.value = await checkService.getCurrentCompanyIssuer()
    } catch {
      if (request === ownIssuerRequest) ownIssuerLoadFailed.value = true
    } finally {
      if (request === ownIssuerRequest) ownIssuerLoading.value = false
    }
  },
  { immediate: true },
)

const ownIssuerDescription = computed(() => {
  if (props.readOnly) {
    const identity = form.issuer_id ? ` · DNI/CUIT ${form.issuer_id}` : ''
    return `${form.issuer_name || 'Emisor no informado'}${identity}. Estos son los datos guardados en el cheque.`
  }
  if (ownIssuerLoading.value) return 'Cargando los datos de la empresa activa…'
  if (ownIssuerIsCustom.value) return 'Este cheque conservará el emisor personalizado que ingreses.'
  if (ownIssuer.value) {
    const identity = ownIssuer.value.issuer_id ? ` · DNI/CUIT ${ownIssuer.value.issuer_id}` : ''
    return `${ownIssuer.value.issuer_name}${identity}. Estos datos se guardarán como emisor.`
  }
  if (ownIssuerLoadFailed.value) return 'Se usarán la razón social y el DNI/CUIT registrados para la empresa activa al guardar.'
  return 'Se usarán los datos registrados para la empresa activa.'
})

const handleSubmit = () => {
  if (props.readOnly) return
  // Validación real: los "required" visuales no bloquean el submit
  const missing: string[] = []
  if (!form.check_number?.trim()) missing.push('N° Cheque')
  if (!form.bank_name?.trim()) missing.push('Banco')
  if ((!form.is_own || ownIssuerIsCustom.value) && !form.issuer_name?.trim()) missing.push('Emisor')
  if (!form.amount || Number(form.amount) <= 0) missing.push('Monto')
  if (!form.issue_date) missing.push('Fecha emisión')
  if (!form.due_date) missing.push('Vencimiento')
  if (form.is_own && !form.bank_account_id && !(form.bank_account_company_id && form.bank_account_external_id)) missing.push('Cuenta bancaria a debitar')
  if (!form.is_own && form.check_format === 'ECHEQ' && !form.bank_account_id) missing.push('Cuenta bancaria para acreditar el eCheq')
  if (missing.length > 0) {
    const toast = useToast()
    toast.add({
      title: 'Faltan campos obligatorios',
      description: missing.join(', '),
      color: 'error',
      icon: 'i-lucide-alert-circle'
    })
    return
  }
  if (form.issue_date && form.due_date && form.due_date < form.issue_date) {
    useToast().add({
      title: 'Revisá las fechas',
      description: 'El vencimiento no puede ser anterior a la fecha de emisión.',
      color: 'error',
      icon: 'i-lucide-calendar-x'
    })
    return
  }
  emit('submit', { ...form })
}

const selectedBankAccount = computed(() => form.bank_account_company_id && form.bank_account_external_id
  ? `shared:${form.bank_account_company_id}:${form.bank_account_external_id}`
  : form.bank_account_id)
const requiresAutomaticAccreditation = computed(() => !form.is_own && form.check_format === 'ECHEQ')
const isSharedAccreditationAccount = computed(() => Boolean(form.bank_account_company_id && form.bank_account_external_id))
const availableBankAccounts = computed(() => props.bankAccountItems.filter(item =>
  !item.currencyCode || item.currencyCode === form.currency_code
))
const externalBankConceptItems = ref<BankConceptItem[]>([])
const externalConceptsLoading = ref(false)
const visibleBankConceptItems = computed(() => isSharedAccreditationAccount.value
  ? externalBankConceptItems.value
  : props.bankConceptItems)
const intercompanyService = useIntercompanyTreasuryService()
let externalConceptRequest = 0

watch(
  () => [form.bank_account_company_id, form.bank_account_external_id, requiresAutomaticAccreditation.value] as const,
  async ([companyId, accountId, requiresAutomatic]) => {
    const request = ++externalConceptRequest
    externalBankConceptItems.value = []
    if (!companyId || !accountId || !requiresAutomatic) return
    externalConceptsLoading.value = true
    try {
      const concepts = await intercompanyService.findAvailableCreditConcepts(companyId, accountId)
      if (request === externalConceptRequest) {
        externalBankConceptItems.value = concepts.map(concept => ({ label: `${concept.code} - ${concept.name}`, value: concept.id }))
      }
    } catch {
      if (request === externalConceptRequest) externalBankConceptItems.value = []
    } finally {
      if (request === externalConceptRequest) externalConceptsLoading.value = false
    }
  },
  { immediate: true },
)

const onBankAccountSelect = (bankId: string) => {
  const item = availableBankAccounts.value.find(b => b.value === bankId)
  if (item) {
    const currentTarget = `${form.bank_account_company_id}:${form.bank_account_external_id}:${form.bank_account_id}`
    const nextTarget = `${item.companyId ?? ''}:${item.externalId ?? ''}:${item.companyId ? '' : item.value}`
    if (currentTarget !== nextTarget) form.bank_concept_id = ''
    form.bank_account_id = item.companyId ? '' : item.value
    form.bank_account_company_id = item.companyId ?? ''
    form.bank_account_external_id = item.externalId ?? ''
    if (form.is_own && !form.bank_name.trim()) {
      form.bank_name = item.bankName ?? item.label.split(' - ')[0] ?? ''
    }
  }
}

const setCheckFormat = (format: CheckFormData['check_format']) => {
  if (props.readOnly) return
  if (form.check_format === format) return
  form.check_format = format
  if (!form.is_own && format === 'PAPER') {
    form.bank_account_id = ''
    form.bank_account_company_id = ''
    form.bank_account_external_id = ''
    form.bank_concept_id = ''
  }
}

const setOrigin = (isOwn: boolean) => {
  if (props.readOnly) return
  if (form.is_own !== isOwn) {
    form.bank_account_id = ''
    form.bank_account_company_id = ''
    form.bank_account_external_id = ''
    form.bank_concept_id = ''
  }
  form.is_own = isOwn
  if (isOwn) {
    ownIssuerIsCustom.value = false
    form.issuer_name = ownIssuer.value?.issuer_name ?? ''
    form.issuer_id = ownIssuer.value?.issuer_id ?? ''
  }
}

const enableCustomIssuer = () => {
  if (props.readOnly) return
  ownIssuerIsCustom.value = true
  if (ownIssuer.value) {
    if (!form.issuer_name.trim()) form.issuer_name = ownIssuer.value.issuer_name
    if (!form.issuer_id.trim()) form.issuer_id = ownIssuer.value.issuer_id ?? ''
  }
}

const useActiveCompanyIssuer = () => {
  if (props.readOnly) return
  ownIssuerIsCustom.value = false
  form.issuer_name = ownIssuer.value?.issuer_name ?? ''
  form.issuer_id = ownIssuer.value?.issuer_id ?? ''
}

const knownBanks = [
  'Banco Nación', 'Banco Provincia', 'Banco Ciudad', 'Banco Galicia',
  'Santander', 'BBVA', 'Banco Macro', 'Banco Credicoop', 'Banco Supervielle',
  'Banco Patagonia', 'ICBC', 'Banco Hipotecario', 'Banco Comafi', 'BIND',
  'Galicia Más (ex HSBC)', 'Brubank', 'Banco del Sol'
]

const customBanks = ref<string[]>([])

const bankOptions = computed(() => [...new Set([
  ...knownBanks,
  ...customBanks.value,
  ...props.bankAccountItems.map(item => item.label.split(' - ')[0]?.trim()).filter(Boolean) as string[]
])].sort((a, b) => a.localeCompare(b, 'es')))

const createBank = (value: string) => {
  const bank = value.trim()
  if (!bank) return
  if (!bankOptions.value.some(item => item.toLocaleLowerCase('es') === bank.toLocaleLowerCase('es'))) {
    customBanks.value.push(bank)
  }
  form.bank_name = bank
}

watch(
  () => props.forcedType,
  (value) => {
    if (value !== undefined) setOrigin(value === 'OWN')
  },
  { immediate: true }
)
</script>

<template>
  <form @submit.prevent="handleSubmit">
    <UAlert
      v-if="readOnly"
      class="mb-5"
      color="warning"
      variant="subtle"
      icon="i-lucide-lock-keyhole"
      title="Cheque en solo lectura"
      :description="readOnlyReason || 'Este cheque está asociado a un pago o ya fue liquidado.'"
    />
    <fieldset :disabled="readOnly" class="flex min-w-0 flex-col gap-5 border-0 p-0">
    <section class="rounded-xl border border-default bg-elevated/40 p-4 space-y-4">
      <div class="flex items-start gap-3">
        <div class="rounded-lg bg-primary/10 p-2 text-primary"><UIcon name="i-lucide-landmark" class="size-5" /></div>
        <div><h3 class="font-semibold">Origen del cheque</h3><p class="text-sm text-muted">Indicá si sale de una cuenta propia o si fue recibido de un tercero.</p></div>
      </div>

      <UAlert
        v-if="forcedType !== undefined"
        :color="forcedType === 'OWN' ? 'primary' : 'info'"
        variant="subtle"
        :icon="forcedType === 'OWN' ? 'i-lucide-building-2' : 'i-lucide-hand-coins'"
        :title="forcedType === 'OWN' ? 'Cheque propio' : 'Cheque recibido de un tercero'"
        :description="forcedType === 'OWN' ? 'Se utilizará para registrar este pago.' : 'Ingresará a la cartera de cheques con este cobro.'"
      />
      <div v-else class="grid gap-3 sm:grid-cols-2">
        <button type="button" class="rounded-xl border p-4 text-left transition-colors" :class="!form.is_own ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-default hover:bg-muted/50'" @click="setOrigin(false)">
          <div class="flex items-center gap-2 font-medium"><UIcon name="i-lucide-hand-coins" class="size-5" /> De terceros</div>
          <p class="mt-1 text-xs text-muted">Recibido de un cliente u otra persona.</p>
        </button>
        <button type="button" class="rounded-xl border p-4 text-left transition-colors" :class="form.is_own ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-default hover:bg-muted/50'" @click="setOrigin(true)">
          <div class="flex items-center gap-2 font-medium"><UIcon name="i-lucide-building-2" class="size-5" /> Propio</div>
          <p class="mt-1 text-xs text-muted">Emitido desde una cuenta de la empresa.</p>
        </button>
      </div>
    </section>

    <section class="rounded-xl border border-default p-4 space-y-4">
      <div><h3 class="font-semibold">Datos del cheque</h3><p class="text-sm text-muted">Identificación bancaria que figura en el comprobante.</p></div>
      <UFormField label="Formato del cheque" name="check_format" required>
        <div class="grid gap-2 sm:grid-cols-2">
          <button type="button" class="rounded-lg border px-3 py-2 text-left transition-colors" :class="form.check_format === 'PAPER' ? 'border-primary bg-primary/5 text-primary' : 'border-default hover:bg-muted/50'" @click="setCheckFormat('PAPER')">
            <span class="flex items-center gap-2 font-medium"><UIcon name="i-lucide-file-text" class="size-4" /> Cheque físico</span>
          </button>
          <button type="button" class="rounded-lg border px-3 py-2 text-left transition-colors" :class="form.check_format === 'ECHEQ' ? 'border-primary bg-primary/5 text-primary' : 'border-default hover:bg-muted/50'" @click="setCheckFormat('ECHEQ')">
            <span class="flex items-center gap-2 font-medium"><UIcon name="i-lucide-monitor-smartphone" class="size-4" /> eCheq</span>
          </button>
        </div>
        <p class="mt-1.5 text-xs text-muted">El eCheq recibido se acredita automáticamente en el banco seleccionado al llegar su vencimiento.</p>
      </UFormField>
      <div class="grid gap-4 md:grid-cols-2">
        <UFormField label="Número de cheque" name="check_number" required><UInput v-model="form.check_number" class="w-full" placeholder="Ej. 00001234" icon="i-lucide-hash" /></UFormField>
        <UFormField label="Banco emisor del cheque" name="bank_name" required>
          <USelectMenu
            v-model="form.bank_name"
            class="w-full"
            :items="bankOptions"
            placeholder="Seleccionar o escribir el banco emisor"
            :search-input="{ placeholder: 'Buscar o escribir otro banco...' }"
            create-item="always"
            icon="i-lucide-landmark"
            @create="createBank"
          >
            <template #create-item-label="{ item }">
              Usar “{{ item }}” como nombre del banco
            </template>
          </USelectMenu>
          <p class="mt-1.5 text-xs text-muted">Elegí un banco frecuente o escribí el nombre que figura en el cheque.</p>
        </UFormField>
        <UFormField label="Sucursal" name="bank_branch"><UInput v-model="form.bank_branch" class="w-full" placeholder="Nombre o número de sucursal" /></UFormField>
        <UFormField label="Número de cuenta" name="account_number"><UInput v-model="form.account_number" class="w-full" placeholder="Cuenta informada en el cheque" /></UFormField>
      </div>
    </section>

    <section class="rounded-xl border border-default p-4 space-y-4">
      <div><h3 class="font-semibold">Importe y fechas</h3><p class="text-sm text-muted">Monto, moneda y período de validez.</p></div>
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <UFormField label="Monto" name="amount" required><UInput v-model.number="form.amount" class="w-full" type="number" :min="0.01" :step="0.01" icon="i-lucide-banknote" /></UFormField>
        <UFormField label="Moneda" name="currency_code" required><USelect v-model="form.currency_code" class="w-full" :items="currencyItems" placeholder="Seleccionar" /></UFormField>
        <UFormField label="Fecha de emisión" name="issue_date" required><UInput v-model="form.issue_date" class="w-full" type="date" /></UFormField>
        <UFormField label="Fecha de vencimiento" name="due_date" required><UInput v-model="form.due_date" class="w-full" type="date" :min="form.issue_date" /></UFormField>
      </div>
    </section>

    <section class="rounded-xl border border-default p-4 space-y-4">
      <div>
        <h3 class="font-semibold">Emisor y registro</h3>
        <p class="text-sm text-muted">{{ form.is_own ? (ownIssuerIsCustom ? 'Ingresá el emisor que figura en el cheque.' : 'El emisor se toma de los datos de la empresa activa; podés cambiarlos si hace falta.') : 'Identificá a la persona o empresa que emitió el cheque.' }}</p>
      </div>
      <div class="grid gap-4 md:grid-cols-2">
        <UAlert
          v-if="form.is_own"
          class="md:col-span-2"
          :color="ownIssuerIsCustom ? 'warning' : 'primary'"
          variant="subtle"
          :icon="ownIssuerIsCustom ? 'i-lucide-pencil' : 'i-lucide-building-2'"
          :title="ownIssuerIsCustom ? 'Emisor personalizado' : 'Emisor: empresa activa'"
          :description="ownIssuerDescription"
        >
          <template v-if="!readOnly" #actions>
            <UButton
              v-if="ownIssuerIsCustom"
              label="Usar empresa activa"
              size="sm"
              variant="outline"
              icon="i-lucide-building-2"
              @click="useActiveCompanyIssuer"
            />
            <UButton
              v-else
              label="Cambiar"
              size="sm"
              variant="outline"
              icon="i-lucide-pencil"
              @click="enableCustomIssuer"
            />
          </template>
        </UAlert>
        <template v-if="!form.is_own || ownIssuerIsCustom">
          <UFormField label="Nombre o razón social del emisor" name="issuer_name" required><UInput v-model="form.issuer_name" class="w-full" placeholder="Quién emite el cheque" icon="i-lucide-user-round" /></UFormField>
          <UFormField label="DNI o CUIT del emisor" name="issuer_id"><UInput v-model="form.issuer_id" class="w-full" placeholder="Opcional" /></UFormField>
        </template>
        <UFormField
          v-if="form.is_own || requiresAutomaticAccreditation"
          :label="form.is_own ? 'Cuenta bancaria a debitar' : 'Cuenta bancaria de acreditación'"
          name="bank_account_id"
          :description="form.is_own ? 'El importe se descontará de esta cuenta cuando se registre el débito.' : 'El eCheq se acreditará en esta cuenta al vencimiento. Debe ser local y operar en la moneda del cheque.'"
          required
        >
          <USelect :model-value="selectedBankAccount" class="w-full" :items="availableBankAccounts" :placeholder="form.is_own ? 'Seleccionar cuenta de débito' : 'Seleccionar cuenta de acreditación'" @update:model-value="onBankAccountSelect" />
        </UFormField>
        <UFormField
          v-if="requiresAutomaticAccreditation"
          label="Concepto bancario de acreditación"
          name="bank_concept_id"
          description="Opcional. Si lo elegís, quedará asociado al movimiento bancario automático."
        >
          <USelect v-model="form.bank_concept_id" class="w-full" :items="visibleBankConceptItems" placeholder="Sin concepto asociado" />
          <p v-if="externalConceptsLoading" class="mt-1 text-xs text-muted">Cargando conceptos de la empresa titular…</p>
          <p v-else-if="isSharedAccreditationAccount && !visibleBankConceptItems.length" class="mt-1 text-xs text-warning">La cuenta compartida no tiene conceptos de crédito activos. Podés continuar sin concepto o pedir que lo configuren en la empresa titular.</p>
        </UFormField>
        <UAlert
          v-else-if="!form.is_own"
          color="info"
          variant="subtle"
          icon="i-lucide-wallet-cards"
          title="Cheque de terceros"
          description="Queda en cartera hasta que se deposite o se entregue como medio de pago. La cuenta bancaria se elige recién al depositarlo."
        />
        <UAlert
          v-else-if="form.check_format === 'ECHEQ'"
          color="info"
          variant="subtle"
          icon="i-lucide-info"
          title="eCheq propio"
          description="Se registra como electrónico. La acreditación automática solo aplica a eCheq recibidos; el débito propio continúa registrándose desde la cuenta bancaria."
        />
        <UFormField label="Notas internas" name="notes"><UTextarea v-model="form.notes" class="w-full" :rows="3" placeholder="Información adicional para identificar el cheque" /></UFormField>
      </div>
    </section>

    </fieldset>
    <div class="mt-5 flex justify-end gap-2 border-t border-default pt-4">
      <UButton :label="readOnly ? 'Volver' : 'Cancelar'" variant="ghost" :disabled="loading" @click="emit('cancel')" />
      <UButton v-if="!readOnly" :label="modelValue?.id ? 'Guardar cambios' : 'Crear cheque'" icon="i-lucide-check" type="submit" :loading="loading" :disabled="loading" />
    </div>
  </form>
</template>
