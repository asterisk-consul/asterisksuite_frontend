<script setup lang="ts">
import FacturaForm from '~/modulos/erp/facturas/components/FacturaForm.vue'
import { DocumentsSalesService } from '~/modulos/erp/sales/services/sales.service'
import { DocumentsPurchasesService } from '~/modulos/erp/purchases/purchases-documents.services'
import AdvanceDocumentPicker from './AdvanceDocumentPicker.vue'
import { useAdvanceAssistanceService, type AdvanceSelection } from '../service/advance-assistance.service'
import { useAuthStore } from '~/modulos/auth/auth.store'
import { useRoles } from '~/modulos/access-control/composables/useRoles'

const props = defineProps<{
  moduleCode: 'SALES' | 'PURCHASES'
}>()

const emit = defineEmits<{
  success: []
}>()

const open = defineModel<boolean>('open', { default: false })

const toast = useToast()
const saving = ref(false)
const formRef = ref<InstanceType<typeof FacturaForm> | null>(null)
const confirmAutomatically = ref(true)
const alertDismissed = ref(false)
const createdDocument = ref<any | null>(null)
const confirmationFailed = ref(false)
const assistance = useAdvanceAssistanceService()
const auth = useAuthStore()
const { hasPermission } = useRoles()
const reviewAdvances = ref(false)
const advancePartyId = ref('')
const advanceSelections = ref<AdvanceSelection[]>([])
const advancesLoading = ref(false)

const title = computed(() =>
  props.moduleCode === 'SALES' ? 'Nueva Factura de Venta' : 'Nueva Factura de Compra'
)

const service = computed(() =>
  props.moduleCode === 'SALES' ? DocumentsSalesService : DocumentsPurchasesService
)

const alertTitle = computed(() =>
  confirmAutomatically.value
    ? 'La factura se creará y confirmará automáticamente'
    : 'La factura se creará como borrador'
)

const alertDescription = computed(() =>
  confirmAutomatically.value
    ? 'Una vez confirmada, no podrá ser editada. Aparecerá en documentos pendientes de pago.'
    : 'Podés confirmarla después desde la vista del documento.'
)

async function handleSubmit(payload: any, reviewed = false) {
  if (saving.value) return
  try {
    saving.value = true
    const created = createdDocument.value ?? await service.value.create(payload)
    createdDocument.value = created
    if (confirmAutomatically.value) {
      try {
        const canApply = auth.selectedCompany?.role === 'OWNER' || hasPermission('payments.read') && hasPermission('payments.update')
        const partyId = created.party_id || payload.party_id
        if (!reviewed && canApply && partyId) {
          const context = await assistance.context(partyId, props.moduleCode === 'SALES' ? 'COLLECTION' : 'PAYMENT', created.id)
          if (context.advances.some(a => a.usable && a.max_payment_amount > 0)) {
            advancePartyId.value = partyId
            reviewAdvances.value = true
            return
          }
        }
        if (reviewed && advanceSelections.value.length) await assistance.documentAction(created.id, advanceSelections.value, true)
        else await service.value.confirm(created.id)
        toast.add({ title: 'Factura creada y confirmada', color: 'success' })
      } catch (confirmError: any) {
        confirmationFailed.value = true
        const message = confirmError?.data?.data?.message || confirmError?.data?.message || confirmError?.message
        toast.add({
          title: 'La factura se creó, pero no pudo confirmarse',
          description: `${Array.isArray(message) ? message[0] : (message || 'Revisá la configuración del comprobante')}. Al reintentar se confirmará esta misma factura; no se creará otra.`,
          color: 'warning',
          duration: 8000
        })
        return
      }
    } else {
      toast.add({ title: 'Factura creada como borrador', color: 'success' })
    }
    createdDocument.value = null
    reviewAdvances.value = false
    advanceSelections.value = []
    confirmationFailed.value = false
    open.value = false
    emit('success')
  } catch (e: any) {
    const msg = e?.data?.data?.message || e?.data?.message || e?.message || 'Error desconocido'
    toast.add({
      title: 'Error al crear factura',
      description: Array.isArray(msg) ? msg[0] : msg,
      color: 'error'
    })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal v-model:open="open" :title="title" :ui="{ content: 'max-w-4xl' }">
    <template #body>
      <div v-if="reviewAdvances && createdDocument" class="flex flex-col gap-3">
        <p class="text-sm">La factura está guardada como borrador. Hay anticipos disponibles: revisá la distribución antes de confirmar.</p>
        <AdvanceDocumentPicker v-model="advanceSelections" :document-id="createdDocument.id" :party-id="advancePartyId" :type="moduleCode === 'SALES' ? 'COLLECTION' : 'PAYMENT'" @loading="advancesLoading = $event" />
      </div>
      <template v-else>
      <UAlert
        v-if="!alertDismissed"
        color="warning"
        variant="subtle"
        icon="i-lucide-alert-triangle"
        :title="alertTitle"
        :description="alertDescription"
        close
        class="mb-4"
        @update:open="alertDismissed = true"
      />

      <div class="flex items-center gap-3 mb-4 p-3 bg-muted/30 rounded-lg">
        <USwitch
          v-model="confirmAutomatically"
          label="Confirmar automáticamente"
          description="Si está activado, la factura se confirmará al crearla."
        />
      </div>

      <UAlert
        v-if="createdDocument && confirmationFailed"
        class="mb-4"
        color="warning"
        variant="soft"
        icon="i-lucide-file-warning"
        title="La factura ya fue creada como borrador"
        description="Usá Reintentar confirmación. Este botón trabaja sobre la misma factura y evita generar duplicados."
      >
        <template #actions>
          <UButton
            label="Abrir factura"
            size="xs"
            variant="outline"
            :to="moduleCode === 'SALES' ? `/erp/sales/${createdDocument.id}` : `/erp/purchases/purchases-documents/${createdDocument.id}`"
          />
        </template>
      </UAlert>

      <FacturaForm
        ref="formRef"
        :loading="saving"
        :module-code="moduleCode"
        category="INVOICE"
        @submit="handleSubmit"
      />
      </template>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2">
        <UButton label="Cancelar" variant="ghost" :disabled="saving" @click="() => { open = false }" />
        <UButton
          v-if="!reviewAdvances && !confirmAutomatically"
          label="Crear borrador"
          variant="outline"
          :loading="saving"
          @click="formRef?.submit()"
        />
        <UButton
          :label="reviewAdvances ? (advanceSelections.length ? 'Confirmar y aplicar' : 'Confirmar sin aplicar') : createdDocument ? 'Reintentar confirmación' : 'Crear y confirmar'"
          color="success"
          :loading="saving"
          :disabled="saving || advancesLoading"
          @click="() => { if (reviewAdvances) void handleSubmit({}, true); else formRef?.submit() }"
        />
      </div>
    </template>
  </UModal>
</template>
