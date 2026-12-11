<script setup lang="ts">
import type { TaskActiveTimer } from '~/modulos/erp/tasks/tasks.service'
import { useTaskTimerStore } from '~/modulos/erp/tasks/task-timer.store'
import { startSelectedTaskTimers } from '~/modulos/erp/tasks/task-timer-board'
import TaskTimerRow from './TaskTimerRow.vue'

const props = defineProps<{
  open: boolean
  boardId: string
  boardName: string
  companyId?: string
  userId?: string
  taskOptions: Array<{ id: string; label: string }>
  activeTimers: TaskActiveTimer[]
  canStart: boolean
  limited: boolean
}>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()
const timer = useTaskTimerStore()
const toast = useToast()
const selectedTaskIds = ref<string[]>([])
const starting = ref(false)
const errors = ref<Record<string, string>>({})
const boardTimers = computed(() => props.activeTimers.filter(active => active.board_id === props.boardId))
const taskLabels = computed(() => new Map(props.taskOptions.map(task => [task.id, task.label])))

watch(() => props.open, open => {
  if (open) {
    selectedTaskIds.value = []
    errors.value = {}
  }
})

async function startSelected() {
  if (starting.value || !props.canStart || !timer.ready) return
  const selected = [...new Set(selectedTaskIds.value)].filter(id => !timer.byTask.has(id))
  if (!selected.length) return
  starting.value = true
  errors.value = {}
  try {
    const results = await startSelectedTaskTimers(selected, id => timer.start(id))
    const failures: Record<string, string> = {}
    let succeeded = 0
    for (const result of results) {
      if (result.status === 'failed') failures[result.taskId] = result.error
      else succeeded++
    }
    errors.value = failures
    selectedTaskIds.value = selected.filter(id => failures[id])
    if (succeeded) toast.add({ title: succeeded === 1 ? 'Temporizador iniciado' : 'Temporizadores iniciados', description: `${succeeded} tarea${succeeded === 1 ? '' : 's'} comenzó${succeeded === 1 ? '' : 'aron'} a registrar tiempo.`, color: 'success' })
  } finally {
    starting.value = false
  }
}
</script>

<template>
  <UModal :open="open" :title="`Temporizadores · ${boardName}`" description="Elegí una o varias tareas del tablero e iniciá cada temporizador. Cada tarea conserva su propio tiempo y acciones." :ui="{ content: 'sm:max-w-2xl' }" @update:open="emit('update:open', $event)">
    <template #body>
      <div class="flex max-h-[min(70dvh,42rem)] flex-col gap-4 overflow-y-auto">
        <section class="flex flex-col gap-3 rounded-lg border border-default p-3" aria-label="Iniciar temporizadores de tareas">
          <UFormField label="Tareas del tablero" description="Podés seleccionar una o varias tareas para iniciar sus temporizadores.">
            <USelectMenu v-model="selectedTaskIds" :items="taskOptions" value-key="id" label-key="label" multiple searchable placeholder="Seleccioná tareas…" class="w-full" :disabled="!canStart || starting" aria-label="Seleccionar tareas para temporizar" />
          </UFormField>
          <p v-if="limited" class="text-xs text-warning">El tablero contiene más tareas que las cargadas en esta vista. La selección incluye las tareas cargadas actualmente.</p>
          <ul v-if="Object.keys(errors).length" class="flex flex-col gap-1 rounded-md border border-error/30 bg-error/5 p-3 text-sm" aria-label="Tareas que no pudieron iniciar">
            <li v-for="(message, id) in errors" :key="id"><span class="font-medium">{{ taskLabels.get(id) ?? id }}:</span> {{ message }}</li>
          </ul>
          <div class="flex justify-end">
            <UButton label="Iniciar temporizadores seleccionados" icon="i-lucide-play" :loading="starting" :disabled="!canStart || !timer.ready || !selectedTaskIds.length" @click="startSelected" />
          </div>
        </section>
        <section class="flex flex-col gap-2" aria-label="Tareas con temporizador abierto en este tablero">
          <h3 class="text-sm font-semibold">Temporizadores de este tablero</h3>
          <ul v-if="boardTimers.length" class="flex flex-col gap-2">
            <TaskTimerRow
              v-for="active in boardTimers"
              :key="JSON.stringify([timer.generation, active.task_id, active.timer_key])"
              :active="active"
              :storage-key="`task-timer-continuity:${companyId}:${userId}:${active.task_id}:${active.timer_key}`"
              :watchdog="false"
            />
          </ul>
          <p v-else class="rounded-lg border border-dashed border-default p-4 text-center text-sm text-muted">Todavía no hay temporizadores abiertos en este tablero.</p>
        </section>
      </div>
    </template>
    <template #footer><div class="flex w-full justify-end"><UButton label="Cerrar" color="neutral" variant="outline" @click="emit('update:open', false)" /></div></template>
  </UModal>
</template>
