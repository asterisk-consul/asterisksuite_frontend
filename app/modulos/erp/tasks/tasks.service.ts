export interface TaskMember {
  id: string
  name: string
  avatar?: string | null
}

export type TaskMemberRole = 'COLLABORATOR' | 'REVIEWER' | 'OBSERVER'

export interface TaskMemberAssignment {
  user_id: string
  name: string
  avatar?: string | null
  role: TaskMemberRole
}

export interface TaskMemberInput {
  user_id: string
  role: TaskMemberRole
}

export interface TaskParty {
  id: string
  name: string
}

export interface TaskLabel {
  id: string
  name: string | null
  color: string
}

export interface TaskCategory extends Omit<TaskLabel, 'name'> {
  name: string
  active: boolean
  board_id: string
  board?: { name: string }
}

export interface TaskBoardMember extends TaskMember {
  role: 'MANAGER' | 'MEMBER'
  created_by?: string | null
  created_at?: string
}

export type TaskPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'

export type TaskErpRecordType = 'SALES_QUOTE' | 'SALES_ORDER' | 'SALES_INVOICE' | 'PAYMENT' | 'CHECK'

export interface TaskErpRecord {
  id: string
  type: TaskErpRecordType
  title: string
  status: string
  date: string | null
  href: string | null
  party_id: string | null
  party_name: string | null
  amount?: string | null
  paid_amount?: string | null
  delivery_date?: string | null
  currency_code?: string | null
  linked_tasks?: TaskErpLinkedTask[]
  already_linked_to_current_task?: boolean
}

export interface TaskErpLink extends TaskErpRecord {
  link_id: string
  linked_at: string
}

export interface TaskErpLinkedTask {
  id: string
  title: string
  task_number: number
  task_key: string
  board_id: string
  board_name: string
  column_name: string
  completed: boolean
  linked_at: string
}

export interface TaskRelatedRecord {
  id: string
  task_number: number
  title: string
  board_id: string
  column_id: string
  priority: TaskPriority
  assigned_to: string | null
  completed_at: string | null
  board: { name: string; task_key_prefix: string }
  column: { name: string }
}

export interface TaskCommentReaction {
  emoji: string
  count: number
  reacted_by_me: boolean
}

export interface TaskComment {
  id: string
  content: string
  created_at: string
  edited_at: string | null
  created_by: string
  author: TaskMember | null
  reactions: TaskCommentReaction[]
}

export interface TaskRecord {
  id: string
  sales_stage?: import('./task-sales.service').SalesStage | null
  task_number?: number
  board_id?: string
  column_id?: string
  title: string
  description: string | null
  priority: TaskPriority
  assigned_to: string | null
  start_at?: string | null
  assignee?: TaskMember | null
  members?: TaskMemberAssignment[]
  due_at: string | null
  position: number
  created_at?: string
  updated_at?: string
  completed_at?: string | null
  party?: TaskParty | null
  labels?: TaskLabel[]
  category?: TaskCategory | null
  category_id?: string | null
  parent_task_id?: string | null
  parent_task?: TaskRelatedRecord | null
  subtasks?: Array<TaskRelatedRecord & { due_at: string | null }>
  relations?: TaskRelation[]
  comments_count?: number
  checklist_count?: number
  subtasks_count?: number
  relations_count?: number
  attachments_count?: number
  work_minutes_total?: number
  remaining_minutes?: number | null
  remaining_minutes_total?: number
  board?: { name: string; task_key_prefix?: string }
  column?: { name: string; is_closed: boolean }
}

export interface TaskMyTasksResponse {
  items: TaskRecord[]
  limited: boolean
}

export interface TaskFollowUpResponse {
  unassigned: TaskRecord[]
  mine: TaskRecord[]
  limited: boolean
  days: number
}

export interface TaskExternalShare {
  id: string
  include_subtasks: boolean
  created_at: string
  company: { id: string; name: string }
  users: TaskMember[]
}

export interface SharedTaskSubtask {
  id: string
  key: string
  title: string
  description: string | null
  priority: TaskPriority
  start_at: string | null
  due_at: string | null
  completed_at: string | null
  status: string
  status_closed: boolean
  work_minutes: number
  remaining_minutes: number | null
  depth?: number
  subtasks_count: number
  completed_subtasks_count: number
}

export interface SharedTaskItem {
  id: string
  key: string
  title: string
  description: string | null
  priority: TaskPriority
  start_at: string | null
  due_at: string | null
  completed_at: string | null
  status: string
  status_closed: boolean
  work_minutes: number
  total_work_minutes: number
  remaining_minutes: number | null
  total_remaining_minutes: number
  subtasks_count: number
  completed_subtasks_count: number
  subtasks: SharedTaskSubtask[]
}

export interface SharedTaskRecord {
  share_id: string
  source_company: { id: string; name: string }
  task: SharedTaskItem
}

export type TaskRelationInputType = 'BLOCKS' | 'BLOCKED_BY' | 'RELATES_TO' | 'COMPLEMENTS'
export type TaskRelationStoredType = Extract<TaskRelationInputType, 'BLOCKS' | 'RELATES_TO' | 'COMPLEMENTS'>

export interface TaskRelation {
  relation_type: TaskRelationStoredType
  direction: 'OUTGOING' | 'INCOMING'
  task: TaskRelatedRecord
}

export interface TaskRelationCandidate {
  id: string
  task_number: number
  title: string
  board: { name: string; task_key_prefix: string }
  column: { name: string }
}

export interface TaskColumn {
  id: string
  name: string
  position: number
  color: string | null
  is_closed: boolean
  is_pinned?: boolean
  is_watching?: boolean
  total_tasks?: number
  tasks: TaskRecord[]
  limited?: boolean
}

export interface TaskBoardColumnOption {
  id: string
  name: string
  position: number
  is_closed: boolean
}

export interface TaskBoard {
  id: string
  name: string
  task_key_prefix: string
  description: string | null
  party_id?: string | null
  category_id?: string | null
  party?: TaskParty | null
  is_default: boolean
  require_work_log_on_transition?: boolean
  allow_task_timer?: boolean
  task_timer_max_hours?: number
  columns?: TaskColumn[]
  _count?: { columns: number; tasks: number }
  created_by?: string | null
  members?: Array<{ role: 'MANAGER' | 'MEMBER' }>
}

export interface TaskBoardTimeSummary {
  period_start: string
  total_minutes: number
  without_time_count: number
  without_time_limited: boolean
  without_time_tasks: Array<{
    id: string
    task_number: number
    title: string
    assigned_to: string | null
    completed_at: string | null
    column: { id: string; name: string }
  }>
}

export type TaskRecurrenceFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'
export interface TaskRecurrenceRuleInput {
  frequency: TaskRecurrenceFrequency
  interval: number
  weekdays?: number[]
  monthly_mode?: 'DAY_OF_MONTH' | 'LAST_DAY' | 'LAST_WEEKDAY'
  starts_at: string
  due_offset_minutes?: number | null
  ends_at?: string | null
  occurrence_limit?: number | null
}
export interface TaskRecurrenceSeries extends TaskRecurrenceRuleInput {
  id: string
  board_id: string
  title: string
  description?: string | null
  source_task_id: string | null
  destination_column_id: string
  status: 'ACTIVE' | 'PAUSED' | 'FINISHED' | 'CANCELLED'
  next_run_at: string | null
  occurrences_created: number
  summary: string
  destination_column?: { id: string; name: string }
  source_task?: { id: string; task_number: number; board: { task_key_prefix: string } } | null
}
export interface TaskRecurrenceProjection {
  id: string
  series_id: string
  source_task_id: string | null
  board_id: string
  title: string
  description?: string | null
  party_id: string | null
  category_id: string | null
  assigned_to: string | null
  priority: TaskRecord['priority']
  start_at: string
  due_at: string | null
  destination_column_id: string
  destination_column_name: string
  frequency: TaskRecurrenceFrequency
  interval: number
  status: 'SCHEDULED'
}

export interface TaskWorkLog {
  id: string
  user_id: string
  user_name: string
  user_avatar?: string | null
  minutes: number
  description: string | null
  created_at: string
}

export interface TaskWorkLogInput {
  minutes: number
  remaining_minutes?: number | null
  description?: string
}

export type TaskHistoryAuthor = TaskMember

export interface TaskHistoryEntry {
  id: string
  occurred_at: string
  author: TaskHistoryAuthor | null
  message: string
  details: string | null
  minutes: number | null
  changes: Array<{ label: string; before: string | null; after: string | null }>
}

export interface TaskHistoryPage {
  creation: { occurred_at: string; author: TaskHistoryAuthor | null }
  items: TaskHistoryEntry[]
  next_cursor: string | null
}

export interface TaskActiveTimer {
  task_id: string
  task_title: string
  board_id: string
  board_name: string
  board_allows_timer: boolean
  max_timer_hours: number
  timer_key: string
  continuation_confirmed: boolean
  started_at: string | null
  elapsed_seconds: number
  paused: boolean
}

export interface SaveTaskInput {
  sales_stage?: import('./task-sales.service').SalesStage
  title?: string
  description?: string | null
  column_id?: string
  party_id?: string | null
  assigned_to?: string | null
  start_at?: string | null
  due_at?: string | null
  priority?: TaskRecord['priority']
  position?: number
  label_ids?: string[]
  members?: TaskMemberInput[]
  work_log?: TaskWorkLogInput
}

export interface TaskChecklistItem {
  id: string
  content: string
  completed: boolean
  position: number
  assigned_to: string | null
  due_at: string | null
}

export interface TaskNotificationSettings {
  in_app_enabled: boolean
  task_changes_enabled: boolean
}

export interface TaskChecklist {
  id: string
  title: string
  position: number
  items: TaskChecklistItem[]
}

export const useTasksService = () => ({
  hasSharedTasks: () => $fetch<boolean>('/api/backend/erp/tasks/shared/available'),
  getSharedTasks: () => $fetch<SharedTaskRecord[]>('/api/backend/erp/tasks/shared'),
  getTaskShareCandidates: (taskId: string) => $fetch<Array<{ id: string; name: string }>>(`/api/backend/erp/tasks/${taskId}/share-candidates`),
  getTaskShareUsers: (taskId: string, companyId: string) => $fetch<TaskMember[]>(`/api/backend/erp/tasks/${taskId}/share-candidates/${companyId}/users`),
  getTaskExternalShares: (taskId: string) => $fetch<TaskExternalShare[]>(`/api/backend/erp/tasks/${taskId}/shares`),
  createTaskExternalShare: (taskId: string, body: { recipient_company_id: string; user_ids: string[]; include_subtasks: boolean }) => $fetch<TaskExternalShare>(`/api/backend/erp/tasks/${taskId}/shares`, { method: 'POST', body }),
  deleteTaskExternalShare: (shareId: string) => $fetch<{ success: boolean }>(`/api/backend/erp/tasks/shares/${shareId}`, { method: 'DELETE' }),
  getNotificationSettings: () => $fetch<TaskNotificationSettings>('/api/backend/erp/tasks/notification-settings'),
  saveNotificationSettings: (body: TaskNotificationSettings) => $fetch<TaskNotificationSettings>('/api/backend/erp/tasks/notification-settings', { method: 'PUT', body }),
  getBoards: (skip = 0, take = 100) => $fetch<TaskBoard[]>('/api/backend/erp/tasks/boards', { query: { skip, take } }),
  getMyTasks: (date: string) => $fetch<TaskMyTasksResponse>('/api/backend/erp/tasks/my', { query: { date } }),
  getFollowUpTasks: (days = 7) => $fetch<TaskFollowUpResponse>('/api/backend/erp/tasks/follow-up', { query: { days } }),
  createBoard: (body: { name: string; task_key_prefix?: string; description?: string; party_id?: string | null; columns?: string[] }) =>
    $fetch<TaskBoard>('/api/backend/erp/tasks/boards', { method: 'POST', body }),
  updateBoard: (id: string, body: { name: string; description: string | null; party_id: string | null; columns: Array<{ id?: string; name: string }> }) =>
    $fetch<TaskBoard & { columns: TaskColumn[] }>(`/api/backend/erp/tasks/boards/${id}`, { method: 'PATCH', body }),
  updateBoardSettings: (id: string, body: { require_work_log_on_transition: boolean; allow_task_timer: boolean; task_timer_max_hours: number }) => $fetch<Pick<TaskBoard, 'id' | 'require_work_log_on_transition' | 'allow_task_timer' | 'task_timer_max_hours'>>(`/api/backend/erp/tasks/boards/${id}/settings`, { method: 'PATCH', body }),
  getBoardMembers: (id: string) => $fetch<TaskBoardMember[]>(`/api/backend/erp/tasks/boards/${id}/members`),
  updateBoardMembers: (id: string, members: Array<{ user_id: string; role: 'MANAGER' | 'MEMBER' }>) => $fetch<TaskBoardMember[]>(`/api/backend/erp/tasks/boards/${id}/members`, { method: 'PUT', body: { members } }),
  getBoard: (id: string, query?: Record<string, string | undefined>) => $fetch<TaskBoard & { columns: TaskColumn[] }>(`/api/backend/erp/tasks/boards/${id}`, {
    query,
  }),
  getBoardColumns: (id: string) => $fetch<TaskBoardColumnOption[]>(`/api/backend/erp/tasks/boards/${id}/columns`),
  getBoardTimeSummary: (id: string, query?: Record<string, string | undefined>) =>
    $fetch<TaskBoardTimeSummary>(`/api/backend/erp/tasks/boards/${id}/time-summary`, { query }),
  getTask: (id: string, signal?: AbortSignal) => $fetch<TaskRecord>(`/api/backend/erp/tasks/${id}`, { signal }),
  previewTaskRecurrence: (body: TaskRecurrenceRuleInput & { count?: number }) => $fetch<{ timezone: string; dates: string[] }>('/api/backend/erp/tasks/recurrences/preview', { method: 'POST', body }),
  getTaskRecurrence: (taskId: string) => $fetch<TaskRecurrenceSeries | null>(`/api/backend/erp/tasks/${taskId}/recurrence`),
  createTaskRecurrence: (taskId: string, body: TaskRecurrenceRuleInput & { destination_column_id: string }) => $fetch<TaskRecurrenceSeries>(`/api/backend/erp/tasks/${taskId}/recurrence`, { method: 'POST', body }),
  updateTaskRecurrence: (id: string, body: Partial<TaskRecurrenceRuleInput> & { destination_column_id?: string; status?: TaskRecurrenceSeries['status'] }) => $fetch<TaskRecurrenceSeries>(`/api/backend/erp/tasks/recurrences/${id}`, { method: 'PATCH', body }),
  getBoardRecurrences: (boardId: string, status = 'ALL') => $fetch<{ items: TaskRecurrenceSeries[]; next_cursor: string | null }>(`/api/backend/erp/tasks/boards/${boardId}/recurrences`, { query: { status } }),
  getBoardRecurrenceOccurrences: (boardId: string, from: string, to: string) => $fetch<{ items: TaskRecurrenceProjection[]; truncated: boolean }>(`/api/backend/erp/tasks/boards/${boardId}/recurrences/occurrences`, { query: { from, to } }),
  createColumn: (boardId: string, name: string) => $fetch<TaskColumn>(`/api/backend/erp/tasks/boards/${boardId}/columns`, { method: 'POST', body: { name } }),
  moveColumn: (id: string, position: number) => $fetch<{ success: boolean }>(`/api/backend/erp/tasks/columns/${id}/position`, { method: 'PATCH', body: { position } }),
  copyColumn: (id: string) => $fetch<TaskColumn & { copied_tasks: number }>(`/api/backend/erp/tasks/columns/${id}/copy`, { method: 'POST' }),
  moveAllTasks: (id: string, targetColumnId: string) => $fetch<{ moved_tasks: number }>(`/api/backend/erp/tasks/columns/${id}/move-tasks`, { method: 'POST', body: { target_column_id: targetColumnId } }),
  updateColumnPreferences: (id: string, body: { is_pinned?: boolean; is_watching?: boolean }) =>
    $fetch<{ is_pinned: boolean; is_watching: boolean }>(`/api/backend/erp/tasks/columns/${id}/preferences`, { method: 'PATCH', body }),
  getMembers: () => $fetch<TaskMember[]>('/api/backend/erp/tasks/members'),
  getLabels: () => $fetch<TaskLabel[]>('/api/backend/erp/tasks/labels'),
  getWorkLogs: (taskId: string) => $fetch<{ items: TaskWorkLog[]; direct_minutes: number; subtasks_minutes: number; total_minutes: number; direct_remaining_minutes: number; subtasks_remaining_minutes: number; total_remaining_minutes: number; limited: boolean }>(`/api/backend/erp/tasks/${taskId}/work-logs`),
  addWorkLog: (taskId: string, body: TaskWorkLogInput) => $fetch<TaskWorkLog>(`/api/backend/erp/tasks/${taskId}/work-logs`, { method: 'POST', body }),
  listTimers: (cursor?: string) => $fetch<{ timers: TaskActiveTimer[]; next_cursor: string | null }>('/api/backend/erp/tasks/timers', { query: { cursor } }),
  startTimer: (taskId: string) => $fetch<TaskActiveTimer>(`/api/backend/erp/tasks/${taskId}/timers/start`, { method: 'POST' }),
  pauseTimer: (taskId: string, timerKey: string) => $fetch<TaskActiveTimer | null>(`/api/backend/erp/tasks/${taskId}/timers/pause`, { method: 'PATCH', body: { timer_key: timerKey } }),
  resumeTimer: (taskId: string, timerKey: string) => $fetch<TaskActiveTimer | null>(`/api/backend/erp/tasks/${taskId}/timers/resume`, { method: 'PATCH', body: { timer_key: timerKey } }),
  confirmTimerContinuation: (taskId: string, timerKey: string) => $fetch<TaskActiveTimer | null>(`/api/backend/erp/tasks/${taskId}/timers/continuation/confirm`, { method: 'PATCH', body: { timer_key: timerKey } }),
  finishTimer: (taskId: string, timerKey: string, description?: string) => $fetch<{ success: boolean; work_log: { id: string; task_id: string; user_id: string; minutes: number; description: string | null; created_at: string } }>(`/api/backend/erp/tasks/${taskId}/timers/finish`, { method: 'POST', body: { timer_key: timerKey, description } }),
  createLabel: (body: { name?: string; color: string }) => $fetch<TaskLabel>('/api/backend/erp/tasks/labels', { method: 'POST', body }),
  updateLabel: (id: string, body: { name?: string | null; color?: string }) => $fetch<TaskLabel>(`/api/backend/erp/tasks/labels/${id}`, { method: 'PATCH', body }),
  getCategories: (boardId?: string) => $fetch<TaskCategory[]>(boardId ? `/api/backend/erp/tasks/boards/${boardId}/categories` : '/api/backend/erp/tasks/categories'),
  createCategory: (boardId: string, body: { name: string; color: string }) => $fetch<TaskCategory>(`/api/backend/erp/tasks/boards/${boardId}/categories`, { method: 'POST', body }),
  copyCategoriesToBoard: (boardId: string, categories: Array<{ name: string; color: string }>) => $fetch<{ created: number; reactivated: number; existing: number; total: number }>(`/api/backend/erp/tasks/boards/${boardId}/categories/copy`, { method: 'POST', body: { categories } }),
  updateCategory: (id: string, body: Partial<Pick<TaskCategory, 'name' | 'color' | 'active'>>) => $fetch<TaskCategory>(`/api/backend/erp/tasks/categories/${id}`, { method: 'PATCH', body }),
  getComments: (taskId: string, signal?: AbortSignal) => $fetch<TaskComment[]>(`/api/backend/erp/tasks/${taskId}/comments`, { signal }),
  getCommentReactionUsers: (taskId: string, commentId: string, emoji: string) => $fetch<{ users: string[] }>(`/api/backend/erp/tasks/${taskId}/comments/${commentId}/reactions/users`, { query: { emoji } }),
  updateComment: (taskId: string, commentId: string, body: { content: string }) => $fetch<TaskComment>(`/api/backend/erp/tasks/${taskId}/comments/${commentId}`, { method: 'PATCH', body }),
  deleteComment: (taskId: string, commentId: string) => $fetch<{ success: boolean }>(`/api/backend/erp/tasks/${taskId}/comments/${commentId}`, { method: 'DELETE' }),
  setCommentReaction: (taskId: string, commentId: string, emoji: string) => $fetch(`/api/backend/erp/tasks/${taskId}/comments/${commentId}/reactions`, { method: 'POST', body: { emoji } }),
  removeCommentReaction: (taskId: string, commentId: string) => $fetch<{ success: boolean }>(`/api/backend/erp/tasks/${taskId}/comments/${commentId}/reactions`, { method: 'DELETE' }),
  getTaskHistory: (taskId: string, cursor?: string, signal?: AbortSignal) =>
    $fetch<TaskHistoryPage>(`/api/backend/erp/tasks/${taskId}/history`, { query: cursor ? { cursor } : undefined, signal }),
  createComment: (taskId: string, body: { content: string }) => $fetch<TaskComment>(`/api/backend/erp/tasks/${taskId}/comments`, { method: 'POST', body }),
  getChecklists: (taskId: string) => $fetch<TaskChecklist[]>(`/api/backend/erp/tasks/${taskId}/checklists`),
  createChecklist: (taskId: string, title: string) => $fetch<TaskChecklist>(`/api/backend/erp/tasks/${taskId}/checklists`, { method: 'POST', body: { title } }),
  deleteChecklist: (id: string) => $fetch<{ success: boolean }>(`/api/backend/erp/tasks/checklists/${id}`, { method: 'DELETE' }),
  createChecklistItem: (id: string, content: string) => $fetch<TaskChecklistItem>(`/api/backend/erp/tasks/checklists/${id}/items`, { method: 'POST', body: { content } }),
  updateChecklistItem: (id: string, body: Partial<Pick<TaskChecklistItem, 'content' | 'completed' | 'assigned_to' | 'due_at'>>) => $fetch<TaskChecklistItem>(`/api/backend/erp/tasks/checklist-items/${id}`, { method: 'PATCH', body }),
  deleteChecklistItem: (id: string) => $fetch<{ success: boolean }>(`/api/backend/erp/tasks/checklist-items/${id}`, { method: 'DELETE' }),
  convertChecklistItemToTask: (id: string) => $fetch<{ id: string }>(`/api/backend/erp/tasks/checklist-items/${id}/convert-to-task`, { method: 'POST' }),
  createSubtask: (taskId: string, body: { title: string; category_id?: string | null }) => $fetch<{ id: string; title: string; board_id: string; column_id: string; parent_task_id: string; task_number: number; completed_at: string | null }>(`/api/backend/erp/tasks/${taskId}/subtasks`, { method: 'POST', body }),
  getSubtaskCandidates: (taskId: string, search = '') => $fetch<TaskRelationCandidate[]>(`/api/backend/erp/tasks/${taskId}/subtasks/candidates`, { query: search ? { search } : undefined }),
  attachSubtasks: (taskId: string, task_ids: string[]) => $fetch<{ attached: number; task_ids: string[] }>(`/api/backend/erp/tasks/${taskId}/subtasks/attach`, { method: 'POST', body: { task_ids } }),
  getTaskRelationCandidates: (taskId: string, search = '') => $fetch<TaskRelationCandidate[]>(`/api/backend/erp/tasks/${taskId}/relations/candidates`, { query: search ? { search } : undefined }),
  getTaskErpLinks: (taskId: string) => $fetch<TaskErpLink[]>(`/api/backend/erp/tasks/${taskId}/erp-links`),
  getTasksForErpRecord: (type: TaskErpRecordType, recordId: string) => $fetch<TaskErpLinkedTask[]>(`/api/backend/erp/tasks/erp-links/record/${type}/${recordId}/tasks`),
  getTaskErpLinkCandidates: (taskId: string, type: TaskErpRecordType, search = '') => $fetch<TaskErpRecord[]>(`/api/backend/erp/tasks/${taskId}/erp-links/candidates`, { query: { type, ...(search ? { search } : {}) } }),
  createTaskErpLink: (taskId: string, type: TaskErpRecordType, record_id: string) => $fetch<TaskErpLink>(`/api/backend/erp/tasks/${taskId}/erp-links`, { method: 'POST', body: { type, record_id } }),
  deleteTaskErpLink: (taskId: string, linkId: string) => $fetch<{ success: boolean }>(`/api/backend/erp/tasks/${taskId}/erp-links/${linkId}`, { method: 'DELETE' }),
  createTaskRelation: (taskId: string, related_task_id: string, relation_type: TaskRelationInputType) => $fetch(`/api/backend/erp/tasks/${taskId}/relations`, { method: 'POST', body: { related_task_id, relation_type } }),
  deleteTaskRelation: (taskId: string, relatedTaskId: string) => $fetch<{ success: boolean }>(`/api/backend/erp/tasks/${taskId}/relations/${relatedTaskId}`, { method: 'DELETE' }),
  getByParty: (partyId: string, limit = 100) => $fetch<TaskRecord[]>(`/api/backend/erp/tasks/by-party/${partyId}`, { query: { limit } }),
  createTask: (boardId: string, body: SaveTaskInput & { title: string; column_id: string }) => $fetch<{ id: string }>(`/api/backend/erp/tasks/boards/${boardId}/tasks`, { method: 'POST', body }),
  updateTask: (id: string, body: SaveTaskInput) => $fetch<{ id: string }>(`/api/backend/erp/tasks/${id}`, { method: 'PATCH', body }),
  setTaskCompletion: (id: string, completed: boolean, work_log?: TaskWorkLogInput) => $fetch<{ success: boolean; completed: boolean; column_id: string; position?: number; completed_at: string | null }>(`/api/backend/erp/tasks/${id}/completion`, { method: 'PATCH', body: { completed, ...(work_log ? { work_log } : {}) } }),
  deleteTask: (id: string) => $fetch<{ success: boolean }>(`/api/backend/erp/tasks/${id}`, { method: 'DELETE' }),
})
