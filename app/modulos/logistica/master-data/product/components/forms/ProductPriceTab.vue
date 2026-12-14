<script setup lang="ts">
import { computed, reactive, ref, onMounted, inject, watch } from 'vue'

import type { Product } from '~/modulos/logistica/master-data/product/types/product.types'
import type { Currency } from '~/modulos/erp/currencies/types/currencies.types'

import { useProductPriceStore } from '~/modulos/logistica/master-data/product-price/store/product-price.store'
import { useVariantCostsStore } from '~/modulos/logistica/master-data/variant-cost/store/variant-costs.store'
import { useVariantPrices } from '~/modulos/logistica/master-data/product-variants/composable/useVariantPrices'
import { useCurrencies } from '~/modulos/erp/currencies/composables/useCurrencies'
import ProductPriceHistory from '~/modulos/logistica/master-data/product-price/components/ProductPriceHistory.vue'
import { useCostingService } from '~/modulos/logistica/master-data/product/costing/service/costing.service'

const props = withDefaults(
  defineProps<{
    product?: Product | null
    priceEnabled?: boolean
  }>(),
  {
    priceEnabled: true
  }
)

const emit = defineEmits<{
  'update:priceEnabled': [value: boolean]
  costUpdated: []
}>()

const switchToAdvanced = inject<() => void>('switchToAdvancedTab')

const productPriceStore = useProductPriceStore()
const variantCostsStore = useVariantCostsStore()
const variantPrices = useVariantPrices()
const { selectItems: currencyOptions, init: initCurrencies, findById: findCurrency } = useCurrencies()
const toast = useToast()
const costingService = useCostingService()

const product = computed(() => props.product)

const isFinishedProduct = computed(() => ['FINISHED_PRODUCT', 'SERVICE'].includes(product.value?.product_type ?? ''))
const isSaleEnabled = computed(() => ['SALE', 'BOTH'].includes(product.value?.usage_type ?? 'BOTH'))
const hasVariants = computed(() => (product.value?.product_variants?.length ?? 0) > 0)
const canRegisterManualCost = computed(() => product.value?.product_type === 'RAW_MATERIAL' && !hasVariants.value)
const showManualCostModal = ref(false)
const savingManualCost = ref(false)
const manualCostForm = reactive({ current_cost: 0, currency_id: '', notes: '' })

const openManualCostModal = () => {
  manualCostForm.current_cost = Number(product.value?.current_cost ?? 0)
  manualCostForm.currency_id = product.value?.current_cost_currency_id ?? ''
  manualCostForm.notes = ''
  showManualCostModal.value = true
}

const saveManualCost = async () => {
  if (!product.value?.id || !manualCostForm.currency_id || manualCostForm.current_cost <= 0) return
  savingManualCost.value = true
  try {
    await costingService.setManualCost(product.value.id, manualCostForm)
    showManualCostModal.value = false
    emit('costUpdated')
    toast.add({ title: 'Costo registrado', description: 'Quedó guardado como costo manual y se agregó al historial.', color: 'success' })
  } catch (err: any) {
    toast.add({ title: 'No se pudo registrar el costo', description: err?.data?.message || 'Revisá los datos ingresados.', color: 'error' })
  } finally {
    savingManualCost.value = false
  }
}
const hasCalculatedCost = computed(() => !!product.value?.current_cost)
const hasCostTemplate = computed(() => !!product.value?.cost_template_id)
const hasExistingPrices = computed(() => (product.value?.product_price?.length ?? 0) > 0)

const latestProductCost = computed(() => {
  const costs = product.value?.product_costs
  if (!costs?.length) return null
  return costs[0]
})
const costHistory = computed(() => {
  const costs = product.value?.product_costs ?? []
  if (costs.length || !product.value?.current_cost) return costs

  return [{
    id: `current-${product.value.id}`,
    version: 1,
    cost_source: product.value.cost_source,
    total_cost: product.value.current_cost,
    notes: 'Costo vigente anterior al inicio del historial',
    created_at: product.value.last_cost_calculated_at ?? undefined,
    currencies: product.value.current_cost_currency ?? undefined
  }]
})
const showCostHistoryModal = ref(false)
const openCostHistory = () => {
  showCostHistoryModal.value = true
}
const closeCostHistory = () => {
  showCostHistoryModal.value = false
}

// auto_calculate_cost: el precio de venta se deriva del costo vigente más el margen.
const autoCalculate = computed(() => product.value?.auto_calculate_cost === true)
const canAddProductPrice = computed(() => isSaleEnabled.value && !hasVariants.value && !autoCalculate.value)
const showCostAsPrice = computed(() => autoCalculate.value && hasCalculatedCost.value)
const derivedSalePrice = computed(() => {
  const cost = Number(product.value?.current_cost ?? 0)
  const margin = Number(product.value?.sale_margin_percentage ?? 0)
  return cost * (1 + margin / 100)
})

const existingProductPrices = computed(() => product.value?.product_price ?? [])

const existingVariantCosts = computed(
  () =>
    product.value?.product_variants?.flatMap((variant) =>
      (variant.productVariantCosts ?? []).map((cost) => ({
        ...cost,
        variant_name: variant.name,
        variant_sku: variant.sku
      }))
    ) ?? []
)

const existingVariantPrices = computed(() => variantPrices.items.value)

const hasAnyData = computed(() => existingProductPrices.value.length > 0 || existingVariantCosts.value.length > 0 || existingVariantPrices.value.length > 0)

// =========================
// TABLA UNIFICADA
// =========================

type UnifiedRow = {
  id: string
  type: 'product_price' | 'variant_price' | 'variant_cost'
  variant_name: string | null
  variant_sku: string | null
  currency: any
  sale_price: number | null
  exemption_rate: number | null
  cost: number | null
  source: string | null
  margin: number | null
  price_list: string | null
  supplier: string | null
  updated_at: string | null
  original: any
}

const unifiedPriceRows = computed<UnifiedRow[]>(() => {
  if (!hasVariants.value) {
    return existingProductPrices.value.map((p: any) => ({
      id: p.id,
      type: 'product_price' as const,
      variant_name: null,
      variant_sku: null,
      currency: p.currencies,
      sale_price: Number(p.price),
      exemption_rate: Number(p.exemption_rate ?? 0),
      cost: null,
      source: null,
      margin: null,
      price_list: null,
      supplier: null,
      updated_at: p.updated_at,
      original: p
    }))
  }

  const rows: UnifiedRow[] = []

  for (const vp of existingVariantPrices.value) {
    rows.push({
      id: vp.id,
      type: 'variant_price',
      variant_name: vp.product_variant?.name ?? '-',
      variant_sku: vp.product_variant?.sku ?? null,
      currency: vp.currency,
      sale_price: Number(vp.price),
      exemption_rate: null,
      cost: null,
      source: null,
      margin: vp.margin ? Number(vp.margin) : null,
      price_list: vp.price_list ?? null,
      supplier: null,
      updated_at: vp.updated_at ?? null,
      original: vp
    })
  }

  for (const vc of existingVariantCosts.value) {
    const existing = rows.find(
      (r) => r.variant_name === vc.variant_name && r.currency?.id === vc.currency?.id
    )
    if (existing) {
      existing.cost = Number(vc.cost)
      existing.source = vc.source
      existing.supplier = vc.supplier ?? null
    } else {
      rows.push({
        id: vc.id,
        type: 'variant_cost',
        variant_name: vc.variant_name ?? null,
        variant_sku: vc.variant_sku ?? null,
        currency: vc.currency,
        sale_price: null,
        exemption_rate: null,
        cost: Number(vc.cost),
        source: vc.source,
        margin: null,
        price_list: null,
        supplier: vc.supplier ?? null,
        updated_at: null,
        original: vc
      })
    }
  }

  return rows
})

// Pricing mode: manual vs from costs
type PricingMode = 'manual' | 'from_costs'

const pricingMode = ref<PricingMode>('manual')

const defaultPricingMode = computed<PricingMode>(() => {
  if (hasExistingPrices.value) return 'manual'
  if (hasCalculatedCost.value || hasCostTemplate.value) return 'from_costs'
  return 'manual'
})

const showPricingDecision = computed(() =>
  isSaleEnabled.value && !hasVariants.value && props.priceEnabled && !hasAnyData.value && !hasCalculatedCost.value
)

const goToBom = () => {
  if (product.value?.id) {
    navigateTo(`/bom/${product.value.id}`)
  }
}

const formatMoney = (value?: string | number | null, currency?: Currency | null) => {
  if (value === null || value === undefined) return '-'
  return `${currency?.symbol ?? '$'} ${Number(value).toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
}
const SOURCE_LABELS: Record<string, string> = {
  MANUAL: 'Manual',
  PURCHASE: 'Compra',
  IMPORT: 'Importación',
  PRODUCTION: 'Producción',
  ENGINEERING: 'Ingeniería',
  BOM: 'BOM',
  RATE: 'Tarifa'
}

const getCostSourceLabel = (source?: string | null) => SOURCE_LABELS[source ?? ''] ?? source ?? 'Sin origen'

// =========================
// MODAL: PRODUCT PRICE (create + edit)
// =========================

const showProductPriceModal = ref(false)
const loadingProductPrice = ref(false)
const editingPriceId = ref<string | null>(null)

const productPriceForm = reactive({
  currency_id: '',
  price: undefined as number | undefined,
  exemption_rate: 0
})

const isEditingPrice = computed(() => !!editingPriceId.value)
const productPriceModalTitle = computed(() => (isEditingPrice.value ? 'Editar precio' : 'Nuevo precio'))

const resetProductPriceForm = () => {
  productPriceForm.currency_id = ''
  productPriceForm.price = undefined
  productPriceForm.exemption_rate = 0
  editingPriceId.value = null
}

const openCreateProductPriceModal = () => {
  resetProductPriceForm()
  showProductPriceModal.value = true
}

const openEditProductPriceModal = (price: any) => {
  editingPriceId.value = price.id
  productPriceForm.currency_id = price.currency_id ?? ''
  productPriceForm.price = Number(price.price) ?? undefined
  productPriceForm.exemption_rate = Number(price.exemption_rate ?? 0)
  showProductPriceModal.value = true
}

const submitProductPrice = async () => {
  if (!product.value?.id || !productPriceForm.currency_id || !productPriceForm.price) return

  try {
    loadingProductPrice.value = true

    if (isEditingPrice.value && editingPriceId.value) {
      await productPriceStore.update(editingPriceId.value, {
        price: productPriceForm.price,
        exemption_rate: productPriceForm.exemption_rate
      })
      toast.add({ title: 'Precio actualizado', color: 'success' })
    } else {
      await productPriceStore.create({
        product_id: product.value.id,
        currency_id: productPriceForm.currency_id,
        price: productPriceForm.price,
        exemption_rate: productPriceForm.exemption_rate
      })
      toast.add({ title: 'Precio creado', color: 'success' })
    }

    if (product.value) {
      await productPriceStore.fetchByProduct(product.value.id)
      product.value.product_price = productPriceStore.items as any
    }

    showProductPriceModal.value = false
  } catch (err: any) {
    const msg = err?.data?.message ?? 'Error desconocido'
    toast.add({ title: 'Error al guardar precio', description: msg, color: 'error', icon: 'i-lucide-alert-circle' })
  } finally {
    loadingProductPrice.value = false
  }
}

// =========================
// DELETE: PRODUCT PRICE
// =========================

const showDeletePriceConfirm = ref(false)
const deletingPriceId = ref<string | null>(null)
const loadingDelete = ref(false)

const openDeletePriceConfirm = (priceId: string) => {
  deletingPriceId.value = priceId
  showDeletePriceConfirm.value = true
}

const confirmDeletePrice = async () => {
  if (!deletingPriceId.value || !product.value?.id) return

  try {
    loadingDelete.value = true
    await productPriceStore.remove(deletingPriceId.value)

    if (product.value) {
      await productPriceStore.fetchByProduct(product.value.id)
      product.value.product_price = productPriceStore.items as any
    }

    toast.add({ title: 'Precio eliminado', color: 'success' })
    showDeletePriceConfirm.value = false
  } catch (err: any) {
    const msg = err?.data?.message ?? 'Error desconocido'
    toast.add({ title: 'Error al eliminar precio', description: msg, color: 'error', icon: 'i-lucide-alert-circle' })
  } finally {
    loadingDelete.value = false
  }
}

// =========================
// HISTORY
// =========================

const showHistoryModal = ref(false)
const historyPriceId = ref<string | null>(null)

const openHistory = (priceId: string) => {
  historyPriceId.value = priceId
  showHistoryModal.value = true
}

// =========================
// MODAL: VARIANT COST
// =========================

const showVariantCostModal = ref(false)
const loadingVariantCost = ref(false)

const variantCostForm = reactive({
  variant_id: '',
  currency_id: '',
  source: 'MANUAL' as 'MANUAL' | 'PURCHASE' | 'IMPORT' | 'PRODUCTION',
  cost: undefined as number | undefined,
  supplier: '',
  notes: ''
})

const resetVariantCostForm = () => {
  variantCostForm.variant_id = ''
  variantCostForm.currency_id = ''
  variantCostForm.source = 'MANUAL'
  variantCostForm.cost = undefined
  variantCostForm.supplier = ''
  variantCostForm.notes = ''
  editingVariantCostId.value = null
}

const openVariantCostModal = () => {
  resetVariantCostForm()
  showVariantCostModal.value = true
}

const isEditingVariantCost = computed(() => !!editingVariantCostId.value)
const variantCostModalTitle = computed(() => (isEditingVariantCost.value ? 'Editar costo de variante' : 'Nuevo costo de variante'))

const variantOptions = computed(() =>
  (product.value?.product_variants ?? []).map((v) => ({
    label: `${v.sku ? v.sku + ' - ' : ''}${v.name ?? ''}`,
    value: v.id
  }))
)

const sourceOptions = [
  { label: 'Manual', value: 'MANUAL' },
  { label: 'Compra', value: 'PURCHASE' },
  { label: 'Importación', value: 'IMPORT' },
  { label: 'Producción', value: 'PRODUCTION' }
]

const submitVariantCost = async () => {
  if (!variantCostForm.variant_id || !variantCostForm.currency_id || !variantCostForm.cost) return

  try {
    loadingVariantCost.value = true

    if (editingVariantCostId.value) {
      await variantCostsStore.update(editingVariantCostId.value, {
        variant_id: variantCostForm.variant_id,
        currency_id: variantCostForm.currency_id,
        source: variantCostForm.source,
        cost: variantCostForm.cost,
        supplier: variantCostForm.supplier || undefined,
        notes: variantCostForm.notes || undefined
      })
      toast.add({ title: 'Costo de variante actualizado', color: 'success' })
    } else {
      const created = await variantCostsStore.create({
        variant_id: variantCostForm.variant_id,
        currency_id: variantCostForm.currency_id,
        source: variantCostForm.source,
        cost: variantCostForm.cost,
        supplier: variantCostForm.supplier || undefined,
        notes: variantCostForm.notes || undefined
      })

      if (product.value?.product_variants) {
        const variant = product.value.product_variants.find((v) => v.id === variantCostForm.variant_id)
        if (variant) {
          variant.productVariantCosts = [...(variant.productVariantCosts ?? []), created as any]
        }
      }
      toast.add({ title: 'Costo de variante creado', color: 'success' })
    }

    showVariantCostModal.value = false
    editingVariantCostId.value = null
  } catch (err: any) {
    const msg = err?.data?.message ?? 'Error desconocido'
    toast.add({ title: 'Error', description: msg, color: 'error', icon: 'i-lucide-alert-circle' })
  } finally {
    loadingVariantCost.value = false
  }
}

// =========================
// MODAL: VARIANT PRICE (create + edit)
// =========================

const showVariantPriceModal = ref(false)
const loadingVariantPrice = ref(false)
const editingVariantPriceId = ref<string | null>(null)

const variantPriceForm = reactive({
  variant_id: '',
  currency_id: '',
  price: undefined as number | undefined,
  price_list: '',
  margin: undefined as number | undefined
})

const isEditingVariantPrice = computed(() => !!editingVariantPriceId.value)
const variantPriceModalTitle = computed(() => (isEditingVariantPrice.value ? 'Editar precio de variante' : 'Nuevo precio de variante'))

const variantPriceOptions = computed(() =>
  (product.value?.product_variants ?? []).map((v) => ({
    label: `${v.name}${v.sku ? ` (${v.sku})` : ''}`,
    value: v.id
  }))
)

const openCreateVariantPriceModal = () => {
  editingVariantPriceId.value = null
  variantPriceForm.variant_id = ''
  variantPriceForm.currency_id = ''
  variantPriceForm.price = undefined
  variantPriceForm.price_list = ''
  variantPriceForm.margin = undefined
  showVariantPriceModal.value = true
}

const openEditVariantPriceModal = (price: any) => {
  editingVariantPriceId.value = price.id
  variantPriceForm.variant_id = price.variant_id
  variantPriceForm.currency_id = price.currency_id
  variantPriceForm.price = Number(price.price)
  variantPriceForm.price_list = price.price_list ?? ''
  variantPriceForm.margin = price.margin ? Number(price.margin) : undefined
  showVariantPriceModal.value = true
}

const saveVariantPrice = async () => {
  if (!variantPriceForm.variant_id || !variantPriceForm.currency_id || variantPriceForm.price === undefined) return

  loadingVariantPrice.value = true
  try {
    if (isEditingVariantPrice.value) {
      await variantPrices.update(editingVariantPriceId.value!, {
        variant_id: variantPriceForm.variant_id,
        currency_id: variantPriceForm.currency_id,
        price: variantPriceForm.price,
        price_list: variantPriceForm.price_list || undefined,
        margin: variantPriceForm.margin
      })
      toast.add({ title: 'Precio de variante actualizado', color: 'success' })
    } else {
      await variantPrices.create({
        variant_id: variantPriceForm.variant_id,
        currency_id: variantPriceForm.currency_id,
        price: variantPriceForm.price,
        price_list: variantPriceForm.price_list || undefined,
        margin: variantPriceForm.margin
      })
      toast.add({ title: 'Precio de variante creado', color: 'success' })
    }
    showVariantPriceModal.value = false
  } catch (err: any) {
    const msg = err?.data?.message ?? 'Error desconocido'
    toast.add({ title: 'Error', description: msg, color: 'error', icon: 'i-lucide-alert-circle' })
  } finally {
    loadingVariantPrice.value = false
  }
}

const deleteVariantPrice = async (id: string) => {
  try {
    await variantPrices.remove(id)
    toast.add({ title: 'Precio eliminado', color: 'success' })
  } catch (err: any) {
    const msg = err?.data?.message ?? 'Error desconocido'
    toast.add({ title: 'Error al eliminar', description: msg, color: 'error', icon: 'i-lucide-alert-circle' })
  }
}

// =========================
// EDIT / DELETE: VARIANT COST
// =========================

const editingVariantCostId = ref<string | null>(null)

const openEditVariantCostModal = (cost: any) => {
  editingVariantCostId.value = cost.id
  variantCostForm.variant_id = cost.variant_id
  variantCostForm.currency_id = cost.currency_id
  variantCostForm.source = cost.source
  variantCostForm.cost = Number(cost.cost)
  variantCostForm.supplier = cost.supplier ?? ''
  variantCostForm.notes = cost.notes ?? ''
  showVariantCostModal.value = true
}

const deleteVariantCost = async (id: string) => {
  try {
    await variantCostsStore.remove(id)
    if (product.value?.product_variants) {
      for (const variant of product.value.product_variants) {
        if (variant.productVariantCosts) {
          variant.productVariantCosts = variant.productVariantCosts.filter((c: any) => c.id !== id)
        }
      }
    }
    toast.add({ title: 'Costo eliminado', color: 'success' })
  } catch (err: any) {
    const msg = err?.data?.message ?? 'Error desconocido'
    toast.add({ title: 'Error al eliminar', description: msg, color: 'error', icon: 'i-lucide-alert-circle' })
  }
}

const showVariantCostHistory = ref(false)
const variantCostHistoryId = ref<string | null>(null)

const openVariantCostHistory = async (id: string) => {
  variantCostHistoryId.value = id
  showVariantCostHistory.value = true
}

const showVariantPriceHistory = ref(false)
const variantPriceHistoryId = ref<string | null>(null)
const variantPriceHistoryData = ref<any[]>([])

const openVariantPriceHistory = async (id: string) => {
  variantPriceHistoryId.value = id
  try {
    variantPriceHistoryData.value = await variantPrices.getHistory(id) as any[]
    showVariantPriceHistory.value = true
  } catch {
    toast.add({ title: 'Error al cargar historial', color: 'error' })
  }
}

const handleEnablePrice = () => {
  emit('update:priceEnabled', true)
}

const goToAdvanced = () => {
  switchToAdvanced?.()
}

onMounted(async () => {
  await initCurrencies()
  if (product.value?.id) {
    await variantPrices.fetchByProduct(product.value.id)
  }
})

watch(
  () => product.value?.id,
  async (id) => {
    if (id) await variantPrices.fetchByProduct(id)
  }
)
</script>

<template>
  <div class="space-y-6">
    <!-- HEADER -->
    <div class="flex items-center justify-between">
      <div>
        <h3 class="text-lg font-semibold">Precios y costos</h3>
        <p class="text-sm text-gray-500">
          {{ hasVariants ? 'Costos y precios por variante' : 'Costo de compra y precio de venta del producto' }}
        </p>
      </div>

      <div class="flex gap-2">
        <UButton
          v-if="canRegisterManualCost"
          icon="i-lucide-calculator"
          size="sm"
          variant="soft"
          @click="openManualCostModal"
        >
          Registrar costo
        </UButton>
        <UButton
          v-if="priceEnabled && canAddProductPrice && pricingMode === 'manual'"
          icon="i-lucide-plus"
          size="sm"
          @click="openCreateProductPriceModal"
        >
          Agregar precio
        </UButton>

        <UButton v-if="hasVariants" icon="i-lucide-plus" size="sm" @click="openVariantCostModal">
          Agregar costo de variante
        </UButton>

        <UButton v-if="priceEnabled && hasVariants" icon="i-lucide-plus" size="sm" variant="outline" @click="openCreateVariantPriceModal">
          Agregar precio de variante
        </UButton>
      </div>
    </div>

    <UModal v-model:open="showManualCostModal" title="Registrar costo de materia prima" description="Ingresá el costo unitario vigente. Las compras confirmadas podrán actualizarlo posteriormente.">
      <template #body>
        <div class="space-y-4">
          <UAlert color="info" variant="soft" icon="i-lucide-info" title="Costo de compra" description="Este importe se usa en BOM e ingeniería. No modifica el precio de venta." />
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField label="Costo unitario" required>
              <UInputNumber v-model="manualCostForm.current_cost" :min="0.01" :step="0.01" class="w-full" />
            </UFormField>
            <UFormField label="Moneda" required>
              <USelect v-model="manualCostForm.currency_id" :items="currencyOptions" placeholder="Seleccionar moneda" class="w-full" />
            </UFormField>
          </div>
          <UFormField label="Referencia u observación">
            <UTextarea v-model="manualCostForm.notes" placeholder="Ej.: costo inicial informado por el proveedor" class="w-full" />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton color="neutral" variant="ghost" @click="() => { showManualCostModal = false }">Cancelar</UButton>
          <UButton
            label="Guardar costo"
            icon="i-lucide-save"
            :loading="savingManualCost"
            :disabled="manualCostForm.current_cost <= 0 || !manualCostForm.currency_id"
            @click="saveManualCost"
          />
        </div>
      </template>
    </UModal>

    <!-- PRICE DISABLED STATE -->
    <UCard v-if="!priceEnabled">
      <div class="py-10 text-center space-y-4">
        <UIcon name="i-lucide-wallet-off" class="mx-auto h-10 w-10 text-amber-400" />
        <div>
          <p class="text-sm font-semibold text-gray-900">Precio inhabilitado</p>
          <p class="text-sm text-gray-500 mt-1">
            Este producto no tiene habilitado el uso de precios de venta.
            <br />
            Los precios existentes se conservan, pero no se usarán al facturar hasta habilitarlo.
          </p>
        </div>
        <div class="flex gap-2 justify-center">
          <UButton size="sm" icon="i-lucide-check" @click="handleEnablePrice">Habilitar precio</UButton>
          <UButton size="sm" variant="outline" icon="i-lucide-settings-2" @click="goToAdvanced">Ir a Avanzado</UButton>
        </div>
      </div>
    </UCard>

    <!-- COST AS PRICE (auto_calculate_cost activo) -->
    <UCard v-if="showCostAsPrice">
      <div class="flex items-center gap-3">
        <UIcon name="i-lucide-calculator" class="size-5 text-primary" />
        <div>
          <p class="text-sm font-semibold">Precio desde costo</p>
          <p class="text-xs text-muted">Costo vigente + {{ Number(product?.sale_margin_percentage ?? 0) }}% de margen.</p>
        </div>
        <UBadge label="Automático" color="primary" variant="soft" size="sm" />
      </div>
      <div class="mt-3 pt-3 border-t">
        <p class="text-2xl font-bold">
          {{ formatMoney(derivedSalePrice, latestProductCost?.currencies ?? product?.current_cost_currency) }}
        </p>
        <p v-if="product?.last_cost_calculated_at" class="text-xs text-muted mt-1">
          Último cálculo: {{ new Date(product.last_cost_calculated_at).toLocaleString('es-AR') }}
        </p>
      </div>
    </UCard>

    <UCard v-else-if="hasCalculatedCost">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-center gap-3">
          <div class="flex size-10 items-center justify-center rounded-lg bg-warning/10">
            <UIcon name="i-lucide-package-check" class="size-5 text-warning" />
          </div>
          <div>
            <p class="text-sm font-semibold">Costo vigente</p>
            <p class="text-xs text-muted">
              {{ product?.cost_source === 'PURCHASE' ? 'Actualizado desde la última compra confirmada.' : 'Costo utilizado para BOM e ingeniería.' }}
            </p>
          </div>
        </div>
        <div class="text-right">
          <p class="text-xl font-bold">
            {{ formatMoney(product?.current_cost, product?.current_cost_currency ?? latestProductCost?.currencies) }}
          </p>
          <p class="text-xs text-muted">No es el precio de venta</p>
          <UButton
            v-if="costHistory.length"
            class="mt-2"
            icon="i-lucide-history"
            label="Ver historial"
            size="xs"
            variant="soft"
            color="neutral"
            @click="openCostHistory"
          />
        </div>
      </div>
    </UCard>

    <!-- PRICING DECISION CARD (solo FINISHED_PRODUCT sin variantes) -->
    <UCard v-if="showPricingDecision">
      <div class="space-y-4">
        <div>
          <p class="text-sm font-semibold text-gray-900">¿Cómo querés definir el precio de venta?</p>
          <p class="text-sm text-gray-500 mt-1">
            Elegí si querés ingresar el precio manualmente o calcularlo desde los costos de producción.
          </p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            class="flex flex-col items-start p-4 rounded-lg border-2 transition-colors text-left"
            :class="pricingMode === 'manual' ? 'border-primary-500 bg-primary-50 dark:bg-primary-950' : 'border-default hover:border-default-hover'"
            @click="pricingMode = 'manual'"
          >
            <div class="flex items-center gap-2 mb-2">
              <UIcon name="i-lucide-pencil" class="h-4 w-4" :class="pricingMode === 'manual' ? 'text-primary-600' : 'text-gray-400'" />
              <p class="text-sm font-medium" :class="pricingMode === 'manual' ? 'text-primary-700' : 'text-gray-700'">
                Precio manual
              </p>
            </div>
            <p class="text-xs text-gray-500">
              Ingresá el precio de venta directamente por cada moneda.
            </p>
          </button>

          <button
            class="flex flex-col items-start p-4 rounded-lg border-2 transition-colors text-left"
            :class="pricingMode === 'from_costs' ? 'border-primary-500 bg-primary-50 dark:bg-primary-950' : 'border-default hover:border-default-hover'"
            @click="pricingMode = 'from_costs'"
          >
            <div class="flex items-center gap-2 mb-2">
              <UIcon name="i-lucide-calculator" class="h-4 w-4" :class="pricingMode === 'from_costs' ? 'text-primary-600' : 'text-gray-400'" />
              <p class="text-sm font-medium" :class="pricingMode === 'from_costs' ? 'text-primary-700' : 'text-gray-700'">
                Desde costos
              </p>
            </div>
            <p class="text-xs text-gray-500">
              Calculado desde la estructura BOM (ingeniería + costos de materiales).
            </p>
          </button>
        </div>

        <div v-if="pricingMode === 'from_costs'" class="flex justify-end">
          <UButton size="sm" icon="i-lucide-arrow-right" variant="outline" @click="goToBom">
            Ir a BOM
          </UButton>
        </div>
      </div>
    </UCard>

    <!-- EMPTY STATE -->
    <UCard v-else-if="!hasAnyData && !hasCalculatedCost">
      <div class="py-10 text-center space-y-3">
        <UIcon name="i-lucide-wallet" class="mx-auto h-10 w-10 text-gray-400" />
        <div>
          <p class="text-sm font-medium text-gray-900">Sin precios ni costos</p>
          <p class="text-sm text-gray-500 mt-1">
            <template v-if="hasVariants">Agregá el costo de cada variante del producto.</template>
            <template v-else-if="isSaleEnabled">Agregá el precio de venta del producto.</template>
            <template v-else>Este producto no tiene precios configurados.</template>
          </p>
        </div>
      </div>
    </UCard>

    <!-- COSTO CALCULADO (solo modo desde costos) -->
    <UCard v-if="hasCalculatedCost && pricingMode === 'from_costs'">
      <div class="flex items-center justify-between">
        <div class="space-y-1">
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-calculator" class="h-4 w-4 text-gray-400" />
            <p class="text-sm font-medium text-gray-500">Costo calculado</p>
            <UBadge color="success" variant="soft" size="sm">Automático</UBadge>
          </div>
          <p class="text-2xl font-semibold">
            {{ formatMoney(product?.current_cost, latestProductCost?.currencies) }}
          </p>
          <p v-if="product?.last_cost_calculated_at" class="text-xs text-gray-400">
            Último cálculo: {{ new Date(product.last_cost_calculated_at).toLocaleString('es-AR') }}
          </p>
        </div>
        <UBadge color="neutral" variant="outline" size="lg">
          {{ latestProductCost?.currencies?.code ?? '' }}
        </UBadge>
      </div>
    </UCard>

    <!-- ========================= -->
    <!-- TABLA UNIFICADA PRECIOS   -->
    <!-- ========================= -->
    <UCard v-if="hasVariants || existingProductPrices.length" :ui="{ body: 'p-0' }">
      <template #header>
        <div class="flex items-center justify-between px-1">
          <p class="text-sm font-medium">
            {{ hasVariants ? 'Precios y costos por variante' : 'Precios del producto' }}
          </p>
          <div class="flex gap-1">
            <UButton
              v-if="!hasVariants"
              icon="i-lucide-plus"
              size="xs"
              variant="soft"
              @click="openCreateProductPriceModal"
            >
              Agregar precio
            </UButton>
            <template v-else>
              <UDropdownMenu
                :items="[
                  [
                    { label: 'Precio de venta', icon: 'i-lucide-tag', onSelect: openCreateVariantPriceModal },
                    { label: 'Costo de variante', icon: 'i-lucide-calculator', onSelect: openVariantCostModal }
                  ]
                ]"
              >
                <UButton icon="i-lucide-plus" size="xs" variant="soft">
                  Agregar
                </UButton>
              </UDropdownMenu>
            </template>
          </div>
        </div>
      </template>

      <div v-if="!unifiedPriceRows.length" class="py-8 text-center text-sm text-muted">
        No hay precios ni costos configurados.
      </div>

      <!-- TABLA SIN VARIANTES -->
      <UTable
        v-if="!hasVariants"
        :data="unifiedPriceRows"
        :columns="[
          { accessorKey: 'currency', header: 'Moneda' },
          { accessorKey: 'sale_price', header: 'Precio' },
          { accessorKey: 'exemption_rate', header: 'Exencion IVA' },
          { accessorKey: 'updated_at', header: 'Ultima actualizacion' },
          { accessorKey: 'actions', header: '' }
        ]"
      >
        <template #currency-cell="{ row }">
          <UBadge color="primary" variant="soft" size="sm">
            {{ row.original.currency?.code ?? '-' }}
          </UBadge>
        </template>

        <template #sale_price-cell="{ row }">
          <span class="font-semibold">{{ formatMoney(row.original.sale_price, row.original.currency) }}</span>
        </template>

        <template #exemption_rate-cell="{ row }">
          <span class="text-sm">{{ row.original.exemption_rate ?? 0 }}%</span>
        </template>

        <template #updated_at-cell="{ row }">
          <span class="text-xs text-muted">
            {{ row.original.updated_at ? new Date(row.original.updated_at).toLocaleDateString('es-AR') : '-' }}
          </span>
        </template>

        <template #actions-cell="{ row }">
          <div class="flex items-center gap-1 justify-end">
            <UTooltip text="Editar precio">
              <UButton icon="i-lucide-pencil" variant="ghost" size="xs" @click="openEditProductPriceModal(row.original.original)" />
            </UTooltip>
            <UTooltip text="Historial">
              <UButton icon="i-lucide-history" variant="ghost" size="xs" @click="openHistory(row.original.id)" />
            </UTooltip>
            <UTooltip text="Eliminar">
              <UButton icon="i-lucide-trash-2" variant="ghost" color="error" size="xs" @click="openDeletePriceConfirm(row.original.id)" />
            </UTooltip>
          </div>
        </template>
      </UTable>

      <!-- TABLA CON VARIANTES -->
      <UTable
        v-else
        :data="unifiedPriceRows"
        :columns="[
          { accessorKey: 'variant_name', header: 'Variante' },
          { accessorKey: 'currency', header: 'Moneda' },
          { accessorKey: 'sale_price', header: 'Precio venta' },
          { accessorKey: 'cost', header: 'Costo' },
          { accessorKey: 'margin', header: 'Margen' },
          { accessorKey: 'price_list', header: 'Lista' },
          { accessorKey: 'actions', header: '' }
        ]"
      >
        <template #variant_name-cell="{ row }">
          <div>
            <p class="font-medium text-sm">{{ row.original.variant_name ?? '-' }}</p>
            <p v-if="row.original.variant_sku" class="text-xs text-gray-400">{{ row.original.variant_sku }}</p>
          </div>
        </template>

        <template #currency-cell="{ row }">
          <UBadge color="primary" variant="soft" size="sm">
            {{ row.original.currency?.code ?? '-' }}
          </UBadge>
        </template>

        <template #sale_price-cell="{ row }">
          <span v-if="row.original.sale_price != null" class="font-semibold">
            {{ formatMoney(row.original.sale_price, row.original.currency) }}
          </span>
          <span v-else class="text-muted">-</span>
        </template>

        <template #cost-cell="{ row }">
          <span v-if="row.original.cost != null" class="font-semibold">
            {{ formatMoney(row.original.cost, row.original.currency) }}
          </span>
          <span v-else class="text-muted">-</span>
        </template>

        <template #margin-cell="{ row }">
          {{ row.original.margin != null ? `${row.original.margin}%` : '-' }}
        </template>

        <template #price_list-cell="{ row }">
          {{ row.original.price_list || '-' }}
        </template>

        <template #actions-cell="{ row }">
          <div class="flex items-center gap-1 justify-end">
            <template v-if="row.original.type === 'variant_price'">
              <UTooltip text="Editar precio">
                <UButton icon="i-lucide-pencil" variant="ghost" size="xs" @click="openEditVariantPriceModal(row.original.original)" />
              </UTooltip>
              <UTooltip text="Historial">
                <UButton icon="i-lucide-history" variant="ghost" size="xs" @click="openVariantPriceHistory(row.original.id)" />
              </UTooltip>
              <UTooltip text="Eliminar">
                <UButton icon="i-lucide-trash-2" variant="ghost" color="error" size="xs" @click="deleteVariantPrice(row.original.id)" />
              </UTooltip>
            </template>
            <template v-else-if="row.original.type === 'variant_cost'">
              <UTooltip text="Editar costo">
                <UButton icon="i-lucide-pencil" variant="ghost" size="xs" @click="openEditVariantCostModal(row.original.original)" />
              </UTooltip>
              <UTooltip text="Historial">
                <UButton icon="i-lucide-history" variant="ghost" size="xs" @click="openVariantCostHistory(row.original.id)" />
              </UTooltip>
              <UTooltip text="Eliminar">
                <UButton icon="i-lucide-trash-2" variant="ghost" color="error" size="xs" @click="deleteVariantCost(row.original.id)" />
              </UTooltip>
              <UBadge :label="SOURCE_LABELS[row.original.source ?? ''] ?? row.original.source ?? '—'" color="warning" variant="soft" size="xs" />
            </template>
          </div>
        </template>
      </UTable>
    </UCard>

    <!-- ========================= -->
    <!-- MODAL: PRECIO PRODUCTO    -->
    <!-- ========================= -->
    <UModal v-model:open="showProductPriceModal">
      <template #content>
        <UCard>
          <template #header>
            <h3 class="text-lg font-semibold">{{ productPriceModalTitle }}</h3>
          </template>

          <div class="space-y-4">
            <UFormField label="Moneda" required>
              <UTooltip text="Moneda en la que se expresa el precio de venta">
                <template #text>Seleccioná la moneda para este precio</template>
                <USelect
                  v-model="productPriceForm.currency_id"
                  :items="currencyOptions"
                  placeholder="Seleccioná una moneda"
                  :disabled="isEditingPrice"
                />
              </UTooltip>
            </UFormField>

            <UFormField label="Precio" required>
              <UTooltip text="Precio de venta del producto en esta moneda">
                <template #text>Monto que el cliente paga por unidad</template>
                <UInputNumber v-model="productPriceForm.price" placeholder="0.00" :min="0" :step="0.01" />
              </UTooltip>
            </UFormField>

            <UFormField label="Exención IVA (%)">
              <UTooltip text="Porcentaje de exención impositiva">
                <template #text>0 = sin exención (IVA completo), 100 = exento</template>
                <UInputNumber v-model="productPriceForm.exemption_rate" :min="0" :max="100" placeholder="0" />
              </UTooltip>
            </UFormField>
          </div>

          <template #footer>
            <div class="flex justify-end gap-2">
              <UButton color="neutral" variant="ghost" @click="() => { showProductPriceModal = false }">Cancelar</UButton>
              <UButton
                :loading="loadingProductPrice"
                :disabled="!productPriceForm.currency_id || !productPriceForm.price"
                @click="submitProductPrice"
              >
                {{ isEditingPrice ? 'Guardar cambios' : 'Guardar precio' }}
              </UButton>
            </div>
          </template>
        </UCard>
      </template>
    </UModal>

    <!-- ========================= -->
    <!-- CONFIRM: ELIMINAR PRECIO  -->
    <!-- ========================= -->
    <UModal v-model:open="showDeletePriceConfirm">
      <template #content>
        <UCard>
          <template #header>
            <h3 class="text-lg font-semibold">Eliminar precio</h3>
          </template>

          <p class="text-sm text-gray-600">
            ¿Estás seguro de que deseas eliminar este precio? Esta acción no se puede deshacer.
          </p>

          <template #footer>
            <div class="flex justify-end gap-2">
              <UButton color="neutral" variant="ghost" @click="() => { showDeletePriceConfirm = false }">Cancelar</UButton>
              <UButton color="error" :loading="loadingDelete" @click="confirmDeletePrice">Eliminar</UButton>
            </div>
          </template>
        </UCard>
      </template>
    </UModal>

    <!-- ========================= -->
    <!-- MODAL: COSTO VARIANTE     -->
    <!-- ========================= -->
    <UModal v-model:open="showVariantCostModal">
      <template #content>
        <UCard>
          <template #header>
            <h3 class="text-lg font-semibold">{{ variantCostModalTitle }}</h3>
          </template>

          <div class="space-y-4">
            <UFormField label="Variante" required>
              <USelect
                v-model="variantCostForm.variant_id"
                :items="variantOptions"
                placeholder="Seleccioná una variante"
              />
            </UFormField>

            <div class="grid grid-cols-2 gap-4">
              <UFormField label="Moneda" required>
                <USelect v-model="variantCostForm.currency_id" :items="currencyOptions" placeholder="Moneda" />
              </UFormField>

              <UFormField label="Origen" required>
                <USelect v-model="variantCostForm.source" :items="sourceOptions" />
              </UFormField>
            </div>

            <UFormField label="Costo" required>
              <UInputNumber v-model="variantCostForm.cost" placeholder="0.00" :min="0" />
            </UFormField>

            <UFormField label="Proveedor">
              <UInput v-model="variantCostForm.supplier" placeholder="Nombre del proveedor" />
            </UFormField>

            <UFormField label="Notas">
              <UTextarea v-model="variantCostForm.notes" placeholder="Observaciones opcionales" />
            </UFormField>
          </div>

          <template #footer>
            <div class="flex justify-end gap-2">
              <UButton color="neutral" variant="ghost" @click="() => { showVariantCostModal = false }">Cancelar</UButton>
              <UButton
                :loading="loadingVariantCost"
                :disabled="!variantCostForm.variant_id || !variantCostForm.currency_id || !variantCostForm.cost"
                @click="submitVariantCost"
              >
                Guardar costo
              </UButton>
            </div>
          </template>
        </UCard>
      </template>
    </UModal>

    <!-- ========================= -->
    <!-- MODAL: HISTORIAL          -->
    <!-- ========================= -->
    <ProductPriceHistory
      v-model:open="showHistoryModal"
      :price-id="historyPriceId"
      :product-name="product?.name ?? ''"
    />

    <UModal v-model:open="showCostHistoryModal" :ui="{ content: 'sm:max-w-3xl' }">
      <template #content>
        <UCard :ui="{ body: 'p-0' }">
          <template #header>
            <div>
              <h3 class="text-lg font-semibold">Historial de costos</h3>
              <p class="text-sm text-muted">{{ product?.name }}</p>
            </div>
          </template>

          <div v-if="costHistory.length" class="max-h-[60vh] divide-y divide-default overflow-y-auto">
            <div
              v-for="cost in costHistory"
              :key="cost.id"
              class="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <UBadge color="neutral" variant="soft">
                    {{ getCostSourceLabel(cost.cost_source) }}
                  </UBadge>
                  <span v-if="cost.version" class="text-xs text-muted">Versión {{ cost.version }}</span>
                </div>
                <p v-if="cost.notes" class="mt-1 text-sm text-default">{{ cost.notes }}</p>
                <p class="mt-1 text-xs text-muted">
                  {{ cost.created_at ? new Date(cost.created_at).toLocaleString('es-AR') : 'Fecha no disponible' }}
                </p>
              </div>
              <div class="shrink-0 text-left sm:text-right">
                <p class="text-base font-semibold tabular-nums">
                  {{ formatMoney(cost.total_cost, cost.currencies) }}
                </p>
                <p class="text-xs text-muted">Costo unitario vigente en ese momento</p>
              </div>
            </div>
          </div>

          <div v-else class="p-8 text-center text-sm text-muted">
            Todavía no hay cambios de costo registrados.
          </div>

          <template #footer>
            <div class="flex justify-end">
              <UButton color="neutral" variant="outline" @click="closeCostHistory">Cerrar</UButton>
            </div>
          </template>
        </UCard>
      </template>
    </UModal>

    <!-- ========================= -->
    <!-- MODAL: PRECIO VARIANTE    -->
    <!-- ========================= -->
    <UModal v-model:open="showVariantPriceModal">
      <template #content>
        <UCard>
          <template #header>
            <h3 class="text-lg font-semibold">{{ variantPriceModalTitle }}</h3>
          </template>

          <div class="space-y-4">
            <UFormField label="Variante" required>
              <USelect
                v-model="variantPriceForm.variant_id"
                :items="variantPriceOptions"
                placeholder="Seleccioná una variante"
                :disabled="isEditingVariantPrice"
              />
            </UFormField>

            <UFormField label="Moneda" required>
              <USelect
                v-model="variantPriceForm.currency_id"
                :items="currencyOptions"
                placeholder="Seleccioná una moneda"
                :disabled="isEditingVariantPrice"
              />
            </UFormField>

            <UFormField label="Precio" required>
              <UInputNumber v-model="variantPriceForm.price" :min="0" :step="0.01" />
            </UFormField>

            <div class="grid grid-cols-2 gap-4">
              <UFormField label="Lista de precio">
                <UInput v-model="variantPriceForm.price_list" placeholder="Opcional" />
              </UFormField>

              <UFormField label="Margen %">
                <UInputNumber v-model="variantPriceForm.margin" :min="0" :max="100" :step="0.01" />
              </UFormField>
            </div>
          </div>

          <template #footer>
            <div class="flex justify-end gap-2">
              <UButton color="neutral" variant="ghost" @click="() => { showVariantPriceModal = false }">Cancelar</UButton>
              <UButton
                :loading="loadingVariantPrice"
                :disabled="!variantPriceForm.variant_id || !variantPriceForm.currency_id || variantPriceForm.price === undefined"
                @click="saveVariantPrice"
              >
                {{ isEditingVariantPrice ? 'Actualizar' : 'Crear' }}
              </UButton>
            </div>
          </template>
        </UCard>
      </template>
    </UModal>

    <!-- ========================= -->
    <!-- MODAL: HISTORIAL VARIANTE -->
    <!-- ========================= -->
    <ProductPriceHistory
      v-model:open="showVariantPriceHistory"
      :price-id="variantPriceHistoryId"
      :product-name="product?.name ?? ''"
      entity-name="product_variant_prices"
    />

    <!-- ========================= -->
    <!-- MODAL: HISTORIAL COSTO VARIANTE -->
    <!-- ========================= -->
    <ProductPriceHistory
      v-model:open="showVariantCostHistory"
      :price-id="variantCostHistoryId"
      :product-name="product?.name ?? ''"
      entity-name="product_variant_costs"
    />
  </div>
</template>
