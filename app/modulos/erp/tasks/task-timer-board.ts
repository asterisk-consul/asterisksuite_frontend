export type TaskTimerStartResult<T> =
  | { taskId: string; status: 'started'; value: T }
  | { taskId: string; status: 'failed'; error: string }

export async function startSelectedTaskTimers<T>(
  taskIds: string[],
  start: (taskId: string) => Promise<T | undefined>,
): Promise<TaskTimerStartResult<T>[]> {
  const results = await Promise.allSettled(taskIds.map(async taskId => ({ taskId, value: await start(taskId) })))
  return results.map((result, index) => {
    const taskId = taskIds[index]!
    if (result.status === 'rejected') {
      const reason = result.reason as { data?: { message?: string }; message?: string }
      return { taskId, status: 'failed', error: reason?.data?.message ?? reason?.message ?? 'No se pudo iniciar el temporizador.' }
    }
    if (result.value.value === undefined) return { taskId, status: 'failed', error: 'No se pudo iniciar el temporizador.' }
    return { taskId, status: 'started', value: result.value.value }
  })
}
