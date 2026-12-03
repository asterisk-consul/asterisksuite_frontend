<script setup lang="ts">
import { reactive, watch, computed, onMounted } from 'vue'
import { useDocumentSequencesStore } from '~/modulos/erp/document-sequences/store/document-sequences.store'
import { getCategoryStatuses } from '~/modulos/erp/documents/types/document-statuses'
import { TaxesService } from '~/modulos/erp/taxes/services/taxes.service'

export interface DocumentTypeFormData {
  id?: string
  code: string
  description: string
  direction: number
  affects_stock: boolean
  affects_accounting: boolean
  affects_tax_book: boolean
  affects_payment: boolean
  calculates_taxes?: boolean
  accepts_commercial_adjustments?: boolean
  active: boolean
  category: string
  letter_type: string
  afip_code: string
  requires_cae: boolean
  is_electronic: boolean
  requires_fiscal_authorization: boolean | null
  document_sequence_ids: string[]
  tax_ids?: string[]
  enabled_statuses?: number[] | null
  hidden_amount_statuses?: number[] | null
  pending_sequence_drafts?: Array<{
    name: string
    point_of_sale: string
    prefix?: string
    range_start?: number
    range_end?: number
    automatic?: boolean
  }>
}

const props = withDefaults(defineProps<{
  modelValue?: DocumentTypeFormData
  loading?: boolean
  documentTypes?: Array<{ id: string; code: string }>
}>(), {})

const emit = defineEmits<{
  'update:modelValue': [DocumentTypeFormData]
  submit: [DocumentTypeFormData]
  cancel: []
}>()

const sequencesStore = useDocumentSequencesStore()
const toast = useToast()
const seqCreating = ref(false)
const taxes = ref<any[]>([])

onMounted(async () => {
  await sequencesStore.fetchAll()
  try {
    taxes.value = await TaxesService.getAll()
  } catch (e) {
    console.error('Error loading taxes:', e)
  }
})

const defaultForm: DocumentTypeFormData = {
  code: '', description: '', direction: 1,
  affects_stock: false, affects_accounting: true, affects_tax_book: false, affects_payment: false,
  calculates_taxes: true,
  accepts_commercial_adjustments: undefined,
  active: true, category: '', letter_type: '', afip_code: '',
  requires_cae: false, is_electronic: false, document_sequence_ids: [], tax_ids: [],
  requires_fiscal_authorization: null,
  enabled_statuses: null,
  hidden_amount_statuses: null
}

const form = reactive<DocumentTypeFormData>({ ...defaultForm })
const pendingSequenceDrafts = ref<NonNullable<DocumentTypeFormData['pending_sequence_drafts']>>([])
const fiscalAuthorizationRequirementOptions = [
  { label: 'Usar política fiscal general', value: 'GLOBAL' },
  { label: 'Requiere CAI', value: 'REQUIRED' },
  { label: 'No requiere CAI', value: 'NOT_REQUIRED' },
]
const supportsFiscalAuthorizationRequirement = computed(() => form.category === 'REMITO' && Number(form.direction) === 1)
const fiscalAuthorizationRequirement = computed({
  get: () => form.requires_fiscal_authorization === true
    ? 'REQUIRED'
    : form.requires_fiscal_authorization === false
      ? 'NOT_REQUIRED'
      : 'GLOBAL',
  set: (value: string) => {
    form.requires_fiscal_authorization = value === 'REQUIRED'
      ? true
      : value === 'NOT_REQUIRED'
        ? false
        : null
  },
})
const acceptsCommercialAdjustmentsByDefault = (category = form.category, direction = form.direction) =>
  category === 'INVOICE' || (Number(direction) === 1 && ['QUOTE', 'ORDER'].includes(category))
const asText = (value: unknown): string => typeof value === 'string' ? value : ''
const selectValue = (value: unknown): string => {
  if (typeof value === 'string') return value
  const selected = (value as { value?: unknown } | null)?.value
  return typeof selected === 'string' ? selected : ''
}
const codeValidationError = computed(() => {
  const code = asText(form.code).trim()
  if (!code) return 'Ingresá un código para el tipo de documento.'
  if (code.length > 20) return 'El código no puede superar los 20 caracteres.'
  const duplicate = props.documentTypes?.some(type => type.id !== form.id && asText(type.code).trim().toLocaleLowerCase() === code.toLocaleLowerCase())
  return duplicate ? `El código “${code}” ya está utilizado. Elegí otro.` : ''
})
const descriptionValidationError = computed(() => {
  const description = asText(form.description)
  if (!description.trim()) return 'Ingresá una descripción para el tipo de documento.'
  if (description.length > 150) return 'La descripción no puede superar los 150 caracteres.'
  return ''
})
const directionValidationError = computed(() =>
  [1, -1].includes(Number(form.direction)) ? '' : 'Seleccioná si el tipo es de venta o de compra.'
)
const afipCodeValidationError = computed(() => {
  const code = asText(form.afip_code).trim()
  if (code.length > 5) return 'El código AFIP no puede superar los 5 caracteres.'
  if (code && !/^\d+$/.test(code)) return 'El código AFIP debe contener solo números.'
  return ''
})

watch(() => props.modelValue, (val) => {
  pendingSequenceDrafts.value = []
  if (!val) { Object.assign(form, { ...defaultForm }); return }
  const valAny = val as any
  const linkedSequenceIds = valAny.document_type_sequences?.length
    ? valAny.document_type_sequences.map((dts: any) => dts.document_sequences?.id ?? dts.sequence_id)
    : (val.document_sequence_ids ?? [])
  Object.assign(form, {
    ...defaultForm,
    ...val,
    code: asText(val.code),
    description: asText(val.description),
    afip_code: asText(val.afip_code),
    letter_type: selectValue(valAny.letter_type),
    document_sequence_ids: Array.isArray(linkedSequenceIds) ? linkedSequenceIds : [],
    tax_ids: Array.isArray(valAny.tax_ids) ? valAny.tax_ids : [],
    requires_fiscal_authorization: val.requires_fiscal_authorization ?? null,
    enabled_statuses: Array.isArray(valAny.enabled_statuses) ? valAny.enabled_statuses : null,
    hidden_amount_statuses: Array.isArray(valAny.hidden_amount_statuses) ? valAny.hidden_amount_statuses : null,
  })
}, { immediate: true })

watch(form, (val) => { emit('update:modelValue', { ...val }) }, { deep: true })

watch(() => form.category, (category) => {
  form.affects_stock = category === 'REMITO'
}, { immediate: true })

const handleSubmit = () => {
  const validationMessages = [
    codeValidationError.value,
    descriptionValidationError.value,
    directionValidationError.value,
    afipCodeValidationError.value,
  ].filter(Boolean)
  if (validationMessages.length) {
    toast.add({
      title: 'Revisá los datos del tipo',
      description: validationMessages.join(' '),
      color: 'error',
      icon: 'i-lucide-circle-alert'
    })
    return
  }
  const payload: DocumentTypeFormData = {
    code: form.code.trim(),
    description: form.description.trim(),
    direction: form.direction,
    affects_stock: form.affects_stock,
    affects_accounting: form.affects_accounting,
    affects_tax_book: form.affects_tax_book,
    affects_payment: form.affects_payment,
    calculates_taxes: form.calculates_taxes ?? true,
    accepts_commercial_adjustments: form.accepts_commercial_adjustments ?? acceptsCommercialAdjustmentsByDefault(),
    active: form.active,
    category: form.category,
    letter_type: selectValue(form.letter_type),
    afip_code: form.afip_code.trim(),
    requires_cae: form.requires_cae,
    is_electronic: form.is_electronic,
    requires_fiscal_authorization: supportsFiscalAuthorizationRequirement.value ? form.requires_fiscal_authorization : null,
    document_sequence_ids: (form.document_sequence_ids ?? []).map((item: any) => typeof item === 'string' ? item : item.value),
    ...(pendingSequenceDrafts.value.length ? { pending_sequence_drafts: pendingSequenceDrafts.value.map(item => ({ ...item })) } : {}),
    tax_ids: form.tax_ids?.length ? form.tax_ids : undefined,
    enabled_statuses: form.enabled_statuses?.length ? form.enabled_statuses : null,
    hidden_amount_statuses: form.category === 'ORDER' && form.hidden_amount_statuses?.length
      ? form.hidden_amount_statuses
      : null,
  }
  emit('submit', payload)
}

// Sequence inline creation
const showSeqCreate = ref(false)
const seqForm = reactive<{
  name: string
  point_of_sale: string
  prefix: string
  range_start: number | ''
  range_end: number | ''
  automatic: boolean
}>({ name: '', point_of_sale: '0001', prefix: '', range_start: 1, range_end: 999999, automatic: true })

const openSeqCreate = () => {
  Object.assign(seqForm, { name: '', point_of_sale: '0001', prefix: '', range_start: 1, range_end: 999999, automatic: true })
  showSeqCreate.value = true
}

const handleSeqCreate = async () => {
  const rangeStart = seqForm.range_start === '' ? undefined : Number(seqForm.range_start)
  const rangeEnd = seqForm.range_end === '' ? undefined : Number(seqForm.range_end)
  const sequenceErrors = [
    !seqForm.name.trim() ? 'Ingresá el nombre de la secuencia.' : '',
    seqForm.name.trim().length > 50 ? 'El nombre no puede superar los 50 caracteres.' : '',
    !seqForm.point_of_sale.trim() ? 'Ingresá el punto de venta.' : '',
    seqForm.point_of_sale.trim().length > 10 ? 'El punto de venta no puede superar los 10 caracteres.' : '',
    seqForm.prefix.trim().length > 20 ? 'El prefijo no puede superar los 20 caracteres.' : '',
    rangeStart !== undefined && (rangeStart < 1 || rangeStart > 2147483647 || !Number.isInteger(rangeStart))
      ? 'El inicio del rango debe ser un entero entre 1 y 2.147.483.647.'
      : '',
    rangeEnd !== undefined && (rangeEnd < 1 || rangeEnd > 2147483647 || !Number.isInteger(rangeEnd))
      ? 'El fin del rango debe ser un entero entre 1 y 2.147.483.647.'
      : '',
    rangeStart !== undefined && rangeEnd !== undefined && rangeEnd < rangeStart
      ? 'El fin del rango no puede ser menor que el inicio.'
      : '',
  ].filter(Boolean)
  if (sequenceErrors.length) {
    toast.add({
      title: 'Revisá los datos de la secuencia',
      description: sequenceErrors.join(' '),
      color: 'warning'
    })
    return
  }
  const sequencePayload = {
    name: seqForm.name.trim(),
    point_of_sale: seqForm.point_of_sale.trim(),
    prefix: seqForm.prefix.trim(),
    ...(rangeStart !== undefined ? { range_start: rangeStart } : {}),
    ...(rangeEnd !== undefined ? { range_end: rangeEnd } : {}),
    automatic: seqForm.automatic,
  }
  if (!form.id) {
    pendingSequenceDrafts.value.push(sequencePayload)
    showSeqCreate.value = false
    toast.add({ title: 'Secuencia preparada', description: 'Se creará y vinculará cuando guardes este tipo de documento.', color: 'success' })
    return
  }
  seqCreating.value = true
  try {
    const created = await sequencesStore.create({ ...sequencePayload, document_type_ids: [form.id] })
    form.document_sequence_ids = [...(form.document_sequence_ids ?? []), created.id]
    showSeqCreate.value = false
    toast.add({ title: 'Secuencia creada', color: 'success' })
  } catch (e: any) {
    toast.add({ title: 'Error', description: e?.data?.message, color: 'error', icon: 'i-lucide-alert-circle' })
  } finally {
    seqCreating.value = false
  }
}

// Taxes
const itemTaxes = computed(() => taxes.value.filter(t => t.calculation_level === 'ITEM'))
const documentTaxes = computed(() => taxes.value.filter(t => t.calculation_level === 'DOCUMENT'))

const toggleTax = (taxId: string) => {
  if (!form.tax_ids) form.tax_ids = []
  const idx = form.tax_ids.indexOf(taxId)
  if (idx === -1) {
    form.tax_ids.push(taxId)
  } else {
    form.tax_ids.splice(idx, 1)
  }
}

const isTaxSelected = (taxId: string) => {
  return form.tax_ids?.includes(taxId) ?? false
}

// ─── Estados configurables ───────────────────────────────
const availableStatuses = computed(() => {
  if (!form.category) return []
  return getCategoryStatuses(form.category)
})

const isStatusEnabled = (statusValue: number) => {
  if (!form.enabled_statuses || form.enabled_statuses.length === 0) return true
  return form.enabled_statuses.includes(statusValue)
}

const toggleStatus = (statusValue: number) => {
  if (!form.enabled_statuses) {
    form.enabled_statuses = availableStatuses.value
      .map(s => s.value)
      .filter(v => v !== statusValue)
  } else {
    const idx = form.enabled_statuses.indexOf(statusValue)
    if (idx === -1) {
      form.enabled_statuses.push(statusValue)
    } else {
      form.enabled_statuses.splice(idx, 1)
    }
  }
}

const enableAllStatuses = () => {
  form.enabled_statuses = null
}

const isAmountHidden = (statusValue: number) => form.hidden_amount_statuses?.includes(statusValue) ?? false

const toggleAmountVisibility = (statusValue: number) => {
  const statuses = form.hidden_amount_statuses ?? []
  form.hidden_amount_statuses = statuses.includes(statusValue)
    ? statuses.filter(value => value !== statusValue)
    : [...statuses, statusValue]
}

const directionOptions = [
  { label: 'Venta (emisión)', value: 1 },
  { label: 'Compra (recepción)', value: -1 }
]

const categoryOptions = [
  { label: 'Factura', value: 'INVOICE' },
  { label: 'Nota de Crédito', value: 'CREDIT_NOTE' },
  { label: 'Nota de Débito', value: 'DEBIT_NOTE' },
  { label: 'Orden', value: 'ORDER' },
  { label: 'Presupuesto', value: 'QUOTE' },
  { label: 'Recibo', value: 'RECEIPT' },
  { label: 'Remito', value: 'REMITO' }
]

const NO_FISCAL_LETTER = '__NO_FISCAL_LETTER__'
const letterOptions = [
  { label: 'Sin letra fiscal (no aplica)', value: NO_FISCAL_LETTER },
  { label: 'A', value: 'A' },
  { label: 'B', value: 'B' },
  { label: 'C', value: 'C' },
  { label: 'X', value: 'X' }
]

const sequenceOptions = computed(() => sequencesStore.items
  .filter((sequence) => {
    const links = sequence.document_type_sequences ?? []
    return links.length === 0 || links.every(link => link.document_type_id === form.id)
  })
  .map(sequence => ({
    label: `${sequence.name} (PV: ${sequence.point_of_sale}${sequence.prefix ? ` - ${sequence.prefix}` : ''})`,
    value: sequence.id
  })))

type SequenceOption = (typeof sequenceOptions.value)[number]

const selectedSequences = computed({
  get: (): SequenceOption[] =>
    (form.document_sequence_ids ?? [])
      .map((id: any) => sequenceOptions.value.find(o => o.value === (typeof id === 'string' ? id : id.value)))
      .filter((option): option is SequenceOption => option !== undefined),
  set: (val: any) => {
    form.document_sequence_ids = (val ?? []).map((item: any) => typeof item === 'string' ? item : item.value)
  }
})

const selectedDirection = computed({
  get: () => directionOptions.find(o => o.value === form.direction) ?? directionOptions[0],
  set: (val: any) => { form.direction = val?.value ?? val ?? 1 }
})

const selectedCategory = computed({
  get: () => categoryOptions.find(o => o.value === form.category),
  set: (val: any) => { form.category = val?.value ?? val ?? '' }
})

const selectedLetterType = computed({
  get: () => form.letter_type || NO_FISCAL_LETTER,
  set: (val: any) => {
    const value = selectValue(val)
    form.letter_type = value === NO_FISCAL_LETTER ? '' : value
  }
})
</script>

<template>
  <form class="space-y-6" @submit.prevent="handleSubmit">
    <!-- DATOS GENERALES -->
    <UPageCard>
      <div class="space-y-6">
        <div class="flex items-start gap-3">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <UIcon name="i-lucide-file-text" class="size-5" />
          </div>
          <div>
            <h2 class="font-semibold text-highlighted">Datos generales</h2>
            <p class="mt-0.5 text-sm text-muted">Identificación y configuración básica del tipo de documento.</p>
          </div>
        </div>

        <div class="grid gap-5 sm:grid-cols-2">
          <UFormField label="Código" name="code" required :error="codeValidationError || undefined" :description="`${form.code.length}/20 caracteres · Ej.: FA-A, OV, REM`">
            <UInput v-model="form.code" placeholder="Ej: FA-A" maxlength="20" :disabled="!!form.id" class="w-full" icon="i-lucide-hash" />
          </UFormField>
          <UFormField label="Dirección" name="direction" required description="Si es de emisión o recepción." :error="directionValidationError || undefined">
            <USelectMenu v-model="selectedDirection" :items="directionOptions" class="w-full" />
          </UFormField>
          <UFormField label="Descripción" name="description" required :error="descriptionValidationError || undefined" :description="`${form.description.length}/150 caracteres · Nombre completo que se muestra al usuario.`">
            <UInput v-model="form.description" placeholder="Ej: Factura A Venta" maxlength="150" class="w-full" icon="i-lucide-type" />
          </UFormField>
          <UFormField label="Categoría" name="category" description="Opcional para tipos internos. Elegí la categoría correspondiente si lo vas a usar en un circuito del ERP.">
            <USelectMenu v-model="selectedCategory" :items="categoryOptions" placeholder="Seleccionar..." class="w-full" />
          </UFormField>
          <UFormField label="Letra AFIP" name="letter_type" description="Elegí A, B, C o X cuando corresponda. Si el tipo no usa letra fiscal, indicá que no aplica.">
            <USelectMenu v-model="selectedLetterType" :items="letterOptions" value-key="value" placeholder="A, B, C, X" class="w-full" />
          </UFormField>
          <UFormField label="Código AFIP" name="afip_code" :error="afipCodeValidationError || undefined" description="Opcional · hasta 5 dígitos numéricos.">
            <UInput v-model="form.afip_code" placeholder="Ej: 01, 06, 11" maxlength="5" inputmode="numeric" class="w-full" icon="i-lucide-stamp" />
          </UFormField>
        </div>
      </div>
    </UPageCard>

    <!-- SECUENCIAS -->
    <UPageCard>
      <div class="space-y-5">
        <div class="flex items-start gap-3">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-warn/10 text-warn">
            <UIcon name="i-lucide-list-ordered" class="size-5" />
          </div>
          <div class="flex-1">
            <h2 class="font-semibold text-highlighted">Secuencias de numeración</h2>
            <p class="mt-0.5 text-sm text-muted">Define cómo se numeran los comprobantes (punto de venta, prefijo y rango).</p>
          </div>
          <UButton
            label="Crear secuencia"
            variant="outline"
            size="xs"
            icon="i-lucide-plus"
            type="button"
            @click="openSeqCreate"
          />
        </div>

        <UFormField name="document_sequence_ids">
          <USelectMenu
            v-model="selectedSequences"
            :items="sequenceOptions"
            placeholder="Seleccionar secuencias..."
            multiple
            searchable
            class="w-full"
          />
          <template #help>
            Cada secuencia pertenece a un solo tipo de documento. Podés reutilizar el mismo número de punto de venta creando otra secuencia para este comprobante.
          </template>
        </UFormField>
        <div v-if="pendingSequenceDrafts.length" class="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
          <p class="text-sm font-medium">Secuencias que se crearán al guardar</p>
          <div v-for="(sequence, index) in pendingSequenceDrafts" :key="`${sequence.point_of_sale}-${index}`" class="flex items-center justify-between gap-3 text-sm">
            <span class="min-w-0 truncate">{{ sequence.name }} · PV {{ sequence.point_of_sale }}{{ sequence.prefix ? ` · ${sequence.prefix}` : '' }}</span>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="xs" type="button" :aria-label="`Quitar ${sequence.name}`" @click="() => { pendingSequenceDrafts.splice(index, 1) }" />
          </div>
        </div>
      </div>
    </UPageCard>

    <!-- COMPORTAMIENTO -->
    <UPageCard>
      <div class="space-y-5">
        <div class="flex items-start gap-3">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-info/10 text-info">
            <UIcon name="i-lucide-settings" class="size-5" />
          </div>
          <div>
            <h2 class="font-semibold text-highlighted">Comportamiento</h2>
            <p class="mt-0.5 text-sm text-muted">Define qué afecta este tipo de documento en el sistema.</p>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div class="flex items-center justify-between gap-3 rounded-lg border border-default p-3">
            <div>
              <p class="text-sm font-medium">Requiere CAE</p>
              <p class="text-xs text-muted">Solicita CAE a ARCA/AFIP</p>
            </div>
            <USwitch v-model="form.requires_cae" />
          </div>
          <UFormField v-if="supportsFiscalAuthorizationRequirement" label="Requisito de CAI" class="rounded-lg border border-default p-3">
            <USelect
              v-model="fiscalAuthorizationRequirement"
              :items="fiscalAuthorizationRequirementOptions"
              value-key="value"
              label-key="label"
              class="w-full"
            />
            <template #help>
              Si elegís que el CAI es requerido, el remito no se podrá confirmar sin una autorización válida. “Usar política fiscal general” mantiene la configuración actual.
            </template>
          </UFormField>
          <div class="flex items-center justify-between gap-3 rounded-lg border border-default p-3">
            <div>
              <p class="text-sm font-medium">Electrónico</p>
              <p class="text-xs text-muted">Comprobante electrónico</p>
            </div>
            <USwitch v-model="form.is_electronic" />
          </div>
          <div class="flex items-center justify-between gap-3 rounded-lg border border-default p-3">
            <div>
              <p class="text-sm font-medium">Afecta stock</p>
              <p class="text-xs text-muted">Se activa automáticamente sólo para remitos</p>
            </div>
            <USwitch :model-value="form.category === 'REMITO'" disabled />
          </div>
          <div class="flex items-center justify-between gap-3 rounded-lg border border-default p-3">
            <div>
              <p class="text-sm font-medium">Afecta cuenta corriente</p>
              <p class="text-xs text-muted">Genera movimientos en la cuenta corriente del tercero</p>
            </div>
            <USwitch v-model="form.affects_accounting" />
          </div>
          <div class="flex items-center justify-between gap-3 rounded-lg border border-default p-3">
            <div>
              <p class="text-sm font-medium">Libro IVA</p>
              <p class="text-xs text-muted">Se informa en libro IVA</p>
            </div>
            <USwitch v-model="form.affects_tax_book" />
          </div>
          <div class="flex items-center justify-between gap-3 rounded-lg border border-default p-3">
            <div>
              <p class="text-sm font-medium">Afecta pagos</p>
              <p class="text-xs text-muted">Se aplica en pagos/cobros</p>
            </div>
            <USwitch v-model="form.affects_payment" />
          </div>
          <div class="flex items-center justify-between gap-3 rounded-lg border border-default p-3 col-span-2">
            <div>
              <p class="text-sm font-medium">Calcula impuestos</p>
              <p class="text-xs text-muted">El motor fiscal calcula impuestos para este tipo</p>
            </div>
            <USwitch :model-value="form.calculates_taxes ?? true" @update:model-value="(v: boolean | 'indeterminate') => form.calculates_taxes = v === true" />
          </div>
          <div class="flex items-center justify-between gap-3 rounded-lg border border-default p-3 col-span-2">
            <div>
              <p class="text-sm font-medium">Acepta conceptos comerciales</p>
              <p class="text-xs text-muted">Permite descuentos por artículo o globales (porcentaje o importe fijo) y transferirlos a otro documento compatible.</p>
            </div>
            <USwitch
              :model-value="form.accepts_commercial_adjustments ?? acceptsCommercialAdjustmentsByDefault()"
              @update:model-value="(value: boolean | 'indeterminate') => form.accepts_commercial_adjustments = value === true"
            />
          </div>
        </div>

        <UAlert
          v-if="form.calculates_taxes === false"
          color="warning"
          variant="soft"
          icon="i-lucide-alert-triangle"
          class="text-xs"
          title="Comprobante sin desglose de impuestos"
          description="Se conservan la categoría fiscal del producto y la condición fiscal del tercero. Para este tipo, el motor no calcula impuestos en el comprobante."
        />
      </div>
    </UPageCard>

    <!-- ESTADOS DISPONIBLES -->
    <UPageCard v-if="form.category">
      <div class="space-y-5">
        <div class="flex items-start gap-3">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
            <UIcon name="i-lucide-list-checks" class="size-5" />
          </div>
          <div class="flex-1">
            <h2 class="font-semibold text-highlighted">Estados disponibles</h2>
            <p class="mt-0.5 text-sm text-muted">Elegí qué estados podrá usar este tipo de documento. Si no seleccionás ninguno, se habilitan todos.</p>
          </div>
          <UButton label="Habilitar todos" variant="ghost" size="xs" @click="enableAllStatuses" />
        </div>

        <div class="flex flex-wrap gap-2">
          <button
            v-for="status in availableStatuses"
            :key="status.value"
            type="button"
            class="px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors"
            :class="isStatusEnabled(status.value)
              ? 'border-primary bg-primary/10 text-primary'
              : 'border-default text-muted hover:border-primary/50'"
            @click="toggleStatus(status.value)"
          >
            {{ status.label }}
          </button>
        </div>

        <UAlert
          v-if="form.enabled_statuses && form.enabled_statuses.length > 0"
          color="info"
          variant="soft"
          icon="i-lucide-info"
          class="text-xs"
          :title="`${form.enabled_statuses.length} de ${availableStatuses.length} estados habilitados`"
          description="Los estados deshabilitados no aparecerán al filtrar documentos de este tipo."
        />
      </div>
    </UPageCard>

    <!-- VISIBILIDAD DE IMPORTES EN OV -->
    <UPageCard v-if="form.category === 'ORDER'">
      <div class="space-y-5">
        <div class="flex items-start gap-3">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <UIcon name="i-lucide-eye-off" class="size-5" />
          </div>
          <div>
            <h2 class="font-semibold text-highlighted">Visibilidad de importes</h2>
            <p class="mt-0.5 text-sm text-muted">Marcá los estados en los que precios, totales y comisiones quedarán ocultos para usuarios sin el permiso especial.</p>
          </div>
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <label
            v-for="status in availableStatuses"
            :key="`amount-${status.value}`"
            class="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-default p-3"
          >
            <div>
              <p class="text-sm font-medium">{{ status.label }}</p>
              <p class="text-xs text-muted">{{ isAmountHidden(status.value) ? 'Importes restringidos' : 'Importes visibles' }}</p>
            </div>
            <USwitch :model-value="isAmountHidden(status.value)" @update:model-value="toggleAmountVisibility(status.value)" />
          </label>
        </div>

        <UAlert
          color="info"
          variant="soft"
          icon="i-lucide-shield-check"
          title="Permiso especial"
          description="OWNER, administradores y usuarios con sales.orders.view_amounts podrán ver los importes aun en estos estados."
        />
      </div>
    </UPageCard>

    <!-- ESTADO -->
    <div class="flex items-center justify-between gap-3 rounded-lg border p-3"
      :class="form.active ? 'border-success/40 bg-success/5' : 'border-default'"
    >
      <div class="flex items-center gap-2">
        <UIcon :name="form.active ? 'i-lucide-check-circle' : 'i-lucide-circle-off'" class="size-4"
          :class="form.active ? 'text-success' : 'text-muted'" />
        <div>
          <p class="text-sm font-medium">{{ form.active ? 'Tipo de documento activo' : 'Tipo de documento inactivo' }}</p>
          <p class="text-xs text-muted">{{ form.active ? 'Disponible para crear documentos' : 'No aparecerá al crear documentos' }}</p>
        </div>
      </div>
      <USwitch v-model="form.active" color="success" />
    </div>

    <!-- IMPUESTOS -->
    <UPageCard>
      <div class="space-y-5">
        <div class="flex items-start gap-3">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-error/10 text-error">
            <UIcon name="i-lucide-receipt" class="size-5" />
          </div>
          <div>
            <h2 class="font-semibold text-highlighted">Impuestos del tipo de documento</h2>
            <p class="mt-0.5 text-sm text-muted">
              {{ form.calculates_taxes === false
                ? 'Las selecciones se conservan, pero no se calculan mientras este tipo tenga desactivada la opción anterior.'
                : 'Estos impuestos se aplican automáticamente al crear documentos de este tipo.' }}
            </p>
          </div>
        </div>

        <!-- ITEM-LEVEL TAXES -->
        <div v-if="itemTaxes.length > 0">
          <p class="text-xs font-medium text-muted mb-2">Impuestos por ítem (se calculan por producto)</p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="tax in itemTaxes"
              :key="tax.id"
              type="button"
              class="px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors"
              :disabled="form.calculates_taxes === false"
              :class="[
                isTaxSelected(tax.id) ? 'border-primary bg-primary/10 text-primary' : 'border-default hover:border-primary/50',
                form.calculates_taxes === false ? 'cursor-not-allowed opacity-50' : ''
              ]"
              @click="toggleTax(tax.id)"
            >
              {{ tax.name }} ({{ tax.rate }}%)
            </button>
          </div>
        </div>

        <!-- DOCUMENT-LEVEL TAXES -->
        <div v-if="documentTaxes.length > 0">
          <p class="text-xs font-medium text-muted mb-2">Impuestos por documento (se aplican al total)</p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="tax in documentTaxes"
              :key="tax.id"
              type="button"
              class="px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors"
              :disabled="form.calculates_taxes === false"
              :class="[
                isTaxSelected(tax.id) ? 'border-primary bg-primary/10 text-primary' : 'border-default hover:border-primary/50',
                form.calculates_taxes === false ? 'cursor-not-allowed opacity-50' : ''
              ]"
              @click="toggleTax(tax.id)"
            >
              {{ tax.name }} ({{ tax.rate }}%)
            </button>
          </div>
        </div>

        <div v-if="itemTaxes.length === 0 && documentTaxes.length === 0" class="rounded-lg border border-dashed border-default px-4 py-6 text-center">
          <UIcon name="i-lucide-receipt" class="mx-auto mb-2 size-6 text-dimmed" />
          <p class="text-sm font-medium text-highlighted">No hay impuestos configurados</p>
          <p class="mt-1 text-xs text-muted">Configurá impuestos en Ajustes > Impuestos para asignarlos aquí.</p>
        </div>
      </div>
    </UPageCard>

    <!-- SUBMIT BAR -->
    <div class="sticky bottom-0 z-20 -mx-2 flex flex-col-reverse gap-3 border-t border-default bg-default/95 px-2 py-4 shadow-[0_-8px_24px_-18px_rgba(0,0,0,0.45)] backdrop-blur sm:flex-row sm:justify-end">
      <UButton label="Cancelar" variant="ghost" color="neutral" :disabled="loading" class="justify-center" @click="emit('cancel')" />
      <UButton label="Guardar" type="submit" icon="i-lucide-check" :loading="loading" class="justify-center" />
    </div>

    <!-- Inline Sequence Creation -->
    <UModal v-model:open="showSeqCreate" title="Nueva secuencia" :ui="{ content: 'max-w-lg' }">
      <template #body>
        <UForm :state="seqForm" class="space-y-4" @submit="handleSeqCreate">
          <UFormField label="Nombre" required :description="`${seqForm.name.length}/50 caracteres`">
            <UInput v-model="seqForm.name" placeholder="Ej: Factura A - PV 0001" maxlength="50" />
          </UFormField>
          <div class="grid grid-cols-2 gap-4">
            <UFormField label="Punto de venta" required :description="`${seqForm.point_of_sale.length}/10 caracteres`">
              <UInput v-model="seqForm.point_of_sale" placeholder="0001" maxlength="10" />
            </UFormField>
            <UFormField label="Prefijo" :description="`${seqForm.prefix.length}/20 caracteres`">
              <UInput v-model="seqForm.prefix" placeholder="A, B, C..." maxlength="20" />
            </UFormField>
          </div>
          <div class="grid grid-cols-2 gap-4">
            <UFormField label="Rango inicio">
              <UInput v-model.number="seqForm.range_start" type="number" min="1" max="2147483647" step="1" />
            </UFormField>
            <UFormField label="Rango fin">
              <UInput v-model.number="seqForm.range_end" type="number" min="1" max="2147483647" step="1" />
            </UFormField>
          </div>
          <USwitch v-model="seqForm.automatic" label="Numeración automática" />
          <div class="flex justify-end gap-2 pt-4">
            <UButton label="Cancelar" variant="ghost" @click="() => { showSeqCreate = false }" />
            <UButton label="Crear secuencia" color="primary" type="submit" :loading="seqCreating" />
          </div>
        </UForm>
      </template>
    </UModal>
  </form>
</template>
