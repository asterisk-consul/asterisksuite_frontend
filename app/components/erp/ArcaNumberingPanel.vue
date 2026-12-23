<script setup lang="ts">
import { ArcaSettingsService, type ArcaNumbering } from '~/modulos/erp/fiscal/services/arca-settings.service'

const props = defineProps<{ production: boolean, point: number }>()
const types = ref<Array<{ label: string, value: number }>>([])
const type = ref<number>()
const result = ref<ArcaNumbering>()
const error = ref('')
const busy = ref(false)
const pv = computed(() => String(props.point).padStart(5, '0'))
const format = (number: number) => String(number).padStart(8, '0')

watch(type, () => {
  result.value = undefined
  error.value = ''
})

async function consult() {
  if (busy.value) return
  busy.value = true
  result.value = undefined
  error.value = ''
  try {
    if (!types.value.length) {
      types.value = await ArcaSettingsService.voucherTypes(props.production)
    } else if (type.value) {
      result.value = await ArcaSettingsService.lastAuthorized(props.production, props.point, type.value)
    }
  } catch (err: any) {
    error.value = err?.data?.message || 'No se pudo consultar la numeración en ARCA.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UCard>
    <div class="flex flex-col gap-4">
      <div>
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="font-semibold">Último comprobante autorizado</h2>
          <UBadge variant="subtle" :color="production ? 'warning' : 'info'">{{ production ? 'Producción' : 'Homologación' }} · PV {{ pv }}</UBadge>
        </div>
        <p class="mt-1 text-sm text-muted">La consulta a ARCA no emite comprobantes ni reserva números. El próximo número puede cambiar si se factura desde otro sistema.</p>
      </div>
      <div class="flex flex-wrap items-end gap-3">
        <UFormField v-if="types.length" label="Tipo de comprobante" class="w-full sm:max-w-md">
          <USelectMenu v-model="type" :items="types" value-key="value" placeholder="Elegí el tipo de comprobante" :disabled="busy" class="w-full" />
        </UFormField>
        <UButton :label="types.length ? 'Consultar último autorizado' : 'Traer tipos de comprobante de ARCA'" icon="i-lucide-search"
          :loading="busy" :disabled="!!types.length && !type" @click="consult" />
      </div>
      <UAlert v-if="error" color="error" variant="subtle" :title="error" />
      <div v-if="result" class="grid gap-3 rounded-lg border border-default bg-elevated/40 p-4 sm:grid-cols-2">
        <div>
          <p class="text-xs text-muted">Último autorizado</p>
          <p class="font-semibold tabular-nums">{{ result.last_number ? pv + '-' + format(result.last_number) : 'Sin comprobantes autorizados' }}</p>
        </div>
        <div>
          <p class="text-xs text-muted">Próximo número estimado</p>
          <p class="font-semibold tabular-nums text-primary">{{ result.last_number < 99999999 ? pv + '-' + format(result.last_number + 1) : 'Numeración agotada' }}</p>
        </div>
      </div>
    </div>
  </UCard>
</template>
