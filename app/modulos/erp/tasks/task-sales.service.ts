export const salesStages = [
  { value: 'NEW', label: 'Sin clasificar', color: 'neutral' },
  { value: 'CONTACT', label: 'Contacto', color: 'info' },
  { value: 'PROPOSAL', label: 'Propuesta', color: 'secondary' },
  { value: 'NEGOTIATION', label: 'Negociación', color: 'warning' },
  { value: 'WON', label: 'Ganada', color: 'success' },
  { value: 'LOST', label: 'Perdida', color: 'error' },
] as const

export type SalesStage = typeof salesStages[number]['value']

export interface SalesTask {
  id: string
  board_id: string
  task_number: number
  title: string
  due_at: string | null
  completed_at: string | null
  sales_stage: SalesStage | null
  board: { name: string; task_key_prefix: string }
  party?: { id: string; name: string } | null
  column: { name: string }
}

export interface SalesTaskGroup {
  stage: SalesStage
  total: number
  items: SalesTask[]
}

export interface SalesPipelineFilters {
  search?: string
  party_id?: string
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'
  member_ids?: string
  due_status?: 'NO_DUE' | 'OVERDUE' | 'TODAY' | 'TOMORROW'
  category_ids?: string
  label_ids?: string
}

const url = '/api/backend/erp/tasks'

export function useTaskSalesService() {
  return {
    getPipeline: (stage?: SalesStage, page?: number, filters?: SalesPipelineFilters) =>
      $fetch<{ groups: SalesTaskGroup[] }>(`${url}/sales/pipeline`, { query: { stage, page, ...filters } }),
    searchTasks: (search: string, signal: AbortSignal) =>
      $fetch<SalesTask[]>(`${url}/sales/candidates`, { query: { search }, signal }),
    updateStage: (id: string, stage: SalesStage | null) =>
      $fetch<SalesTask>(`${url}/${id}/sales-stage`, { method: 'PATCH', body: { stage } }),
    getClientTasks: (id: string, signal: AbortSignal) =>
      $fetch<SalesTask[]>(`${url}/by-party/${id}`, { query: { limit: 100 }, signal }),
  }
}

export function salesTaskRoute(task: Pick<SalesTask, 'id' | 'board_id'>) {
  return { path: '/erp/tasks', query: { board_id: task.board_id, task_id: task.id } }
}

export function salesTaskCode(task: Pick<SalesTask, 'board' | 'task_number'>) {
  return `${task.board.task_key_prefix}${task.task_number}`
}
