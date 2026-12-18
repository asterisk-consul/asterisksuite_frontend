<script setup lang="ts">
import { useTaskSalesService, salesStages, type SalesStage } from '~/modulos/erp/tasks/task-sales.service'
import { useTasksService } from '~/modulos/erp/tasks/tasks.service'

const props = defineProps<{ taskId: string; canEdit: boolean }>()
const emit = defineEmits<{ updated: [] }>()
const tasks = useTasksService()
const sales = useTaskSalesService()
const toast = useToast()
const stage = ref<SalesStage | null>(null)
const draft = ref<SalesStage>('NEW')
const stageOptions = salesStages.map(({ label, value }) => ({ label, value }))
const open = ref(false)
const loading = ref(false)
const saving = ref(false)
const failed = ref(false)
let request = 0

async function load() {
  const current = ++request
  loading.value = true
  failed.value = false
  stage.value = null
  try {
    const task = await tasks.getTask(props.taskId)
    if (current === request) stage.value = task.sales_stage ?? null
  } catch {
    if (current === request) failed.value = true
  } finally {
    if (current === request) loading.value = false
  }
}

watch(() => props.taskId, () => { open.value = false; void load() }, { immediate: true })

function show() {
  draft.value = stage.value ?? 'NEW'
  open.value = true
}

async function save(value: SalesStage | null) {
  if (!props.canEdit || saving.value) return
  const id = props.taskId
  saving.value = true
  try {
    await sales.updateStage(id, value)
    if (props.taskId === id) {
      stage.value = value
      open.value = false
    }
    toast.add({ title: value ? 'Oportunidad guardada' : 'Tarea quitada de Ventas', color: 'success' })
    emit('updated')
  } catch {
    toast.add({ title: 'No se pudo actualizar la oportunidad', color: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UButton
    :label="stage ? 'Oportunidad' : 'Asociar a oportunidad'"
    icon="i-lucide-target"
    :color="stage ? 'primary' : 'neutral'"
    variant="outline"
    :loading="loading"
    :disabled="failed"
    @click="show"
  />
  <UModal v-model:open="open" title="Oportunidad comercial" description="Usá esta tarea para el seguimiento comercial." :dismissible="!saving" :ui="{ overlay: 'z-[10060]', content: 'z-[10061] sm:max-w-md' }">
    <template #body>
      <UFormField label="Etapa comercial">
        <USelect v-model="draft" :items="stageOptions" class="w-full" :disabled="!canEdit || saving" />
      </UFormField>
    </template>
    <template #footer>
      <UButton v-if="stage && canEdit" color="neutral" variant="ghost" label="Quitar de Ventas" :disabled="saving" @click="save(null)" />
      <div class="ml-auto flex gap-2">
        <UButton color="neutral" variant="ghost" label="Cerrar" :disabled="saving" @click="open = false" />
        <UButton v-if="canEdit" :label="stage ? 'Guardar' : 'Asociar'" :loading="saving" @click="save(draft)" />
      </div>
    </template>
  </UModal>
</template>
