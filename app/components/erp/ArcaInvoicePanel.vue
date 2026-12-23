<script setup lang="ts">
import { ArcaSettingsService, type ArcaInvoicePreview } from '~/modulos/erp/fiscal/services/arca-settings.service'

const props = defineProps<{ documentId: string, readOnly: boolean }>()
const state = ref<ArcaInvoicePreview>()
const busy = ref(false)
const open = ref(false)
const failure = ref('')
const result = computed(() => state.value?.result)
const preview = computed(() => state.value?.preview)
const pending = computed(() => result.value?.status === 'PENDING')
const approved = computed(() => result.value?.status === 'APPROVED')
const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' })
const displayDate = (date: string) => date.slice(0, 10).split('-').reverse().join('/')
const statusLabel = computed(() => approved.value ? 'CAE de prueba aprobado' : pending.value
  ? 'Resultado pendiente' : result.value ? 'Solicitud rechazada' : 'Probar factura con ARCA')

async function refresh() {
  busy.value = true
  failure.value = ''
  try {
    state.value = await ArcaSettingsService.previewInvoice(props.documentId)
  } catch {
    failure.value = 'No se pudo consultar el estado de homologación.'
  } finally {
    busy.value = false
  }
}

async function send(action: 'submit' | 'consult') {
  if (!state.value?.hash || busy.value || props.readOnly || approved.value || pending.value !== (action === 'consult')) return
  busy.value = true
  failure.value = ''
  try {
    state.value.result = await ArcaSettingsService.testInvoice(props.documentId, state.value.hash, action)
  } catch (error: any) {
    failure.value = error?.data?.message || 'No se recibió el resultado. Actualizá el estado de homologación.'
  } finally {
    busy.value = false
    open.value = false
  }
}

onMounted(refresh)
</script>

<template>
  <div v-if="failure || state?.enabled" class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-info/30 bg-info/5 p-4">
    <div class="flex min-w-0 flex-1 flex-col gap-1 text-sm">
      <div class="flex flex-wrap items-center gap-2">
        <UBadge color="info" variant="subtle" label="Homologación · sin valor fiscal" />
        <strong v-if="state?.enabled">{{ statusLabel }}</strong>
      </div>
      <p v-if="result" class="tabular-nums">
        CUIT {{ result.issuer_cuit }} · PV {{ result.point_of_sale }} · N.º {{ result.number }}
        <span v-if="approved && result.expires_at"> · CAE {{ result.cae }} · Vence el {{ displayDate(result.expires_at) }}</span>
      </p>
      <p v-else-if="preview" class="text-muted">CUIT {{ preview.issuer }} · Punto de venta {{ preview.point }} · Numeración de prueba independiente</p>
      <p v-if="result?.message" class="break-words">{{ result.message }}</p>
      <p v-if="pending" class="text-muted">La consulta verifica el número reservado sin volver a enviar la factura.</p>
      <p v-if="failure || state?.error" class="text-error">{{ failure || state?.error }}</p>
    </div>
    <UButton v-if="failure" label="Actualizar estado" color="neutral" variant="outline" :loading="busy" @click="refresh" />
    <template v-else-if="!readOnly && preview && !approved">
      <UButton v-if="pending" label="Consultar resultado" icon="i-lucide-refresh-cw" :loading="busy" @click="send('consult')" />
      <UModal v-else v-model:open="open" title="Solicitar CAE de prueba" :dismissible="!busy"
        description="Se enviarán estos datos a ARCA en homologación. La prueba usa un número de ese ambiente y no tiene valor fiscal.">
        <UButton color="info" variant="outline" icon="i-lucide-flask-conical" label="Solicitar CAE de prueba" />
        <template #body>
          <div class="flex flex-col gap-2 text-sm tabular-nums">
            <strong>Factura {{ preview.letter }} · Punto de venta {{ preview.point }}</strong>
            <p>CUIT emisor {{ preview.issuer }}</p>
            <p>Documento del cliente {{ preview.recipient }}</p>
            <p>IVA {{ money.format(preview.tax) }}</p>
            <p class="text-lg font-semibold">Total {{ money.format(preview.total) }}</p>
          </div>
        </template>
        <template #footer>
          <div class="flex w-full justify-end gap-2">
            <UButton label="Cancelar" color="neutral" variant="ghost" :disabled="busy" @click="open = false" />
            <UButton label="Enviar a homologación" :loading="busy" @click="send('submit')" />
          </div>
        </template>
      </UModal>
    </template>
  </div>
</template>
