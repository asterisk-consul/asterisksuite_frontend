import assert from 'node:assert/strict'
import test from 'node:test'
import { startSelectedTaskTimers } from '../app/modulos/erp/tasks/task-timer-board.ts'

test('starts selected tasks independently and keeps per-task failures visible', async () => {
  const calls: string[] = []
  const results = await startSelectedTaskTimers(['a', 'b', 'c'], async (taskId) => {
    calls.push(taskId)
    if (taskId === 'b') throw new Error('No permitido')
    return taskId
  })

  assert.deepEqual(calls, ['a', 'b', 'c'])
  assert.deepEqual(results, [
    { taskId: 'a', status: 'started', value: 'a' },
    { taskId: 'b', status: 'failed', error: 'No permitido' },
    { taskId: 'c', status: 'started', value: 'c' },
  ])
})
