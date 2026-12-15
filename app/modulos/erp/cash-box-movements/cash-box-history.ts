import type { CashBoxMovement } from './types/cash-box-movements.types'

const cents = (value: number | string | null | undefined) => Math.round(Number(value ?? 0) * 100)

export function movementDeltaInCents(movement: Pick<CashBoxMovement, 'balance_before' | 'balance_after'>) {
  return cents(movement.balance_after) - cents(movement.balance_before)
}

// Los saldos guardados corresponden al momento de registro. Para el histórico
// se reconstruye la secuencia por fecha de impacto desde el saldo actual.
export function buildCashBoxHistory(
  movements: CashBoxMovement[],
  balances: Array<{ currency_code: string; balance: number }>
) {
  const running = new Map(balances.map(balance => [balance.currency_code, cents(balance.balance)]))
  const result = new Map<string, { before: number; after: number }>()
  const descending = [...movements].sort((a, b) =>
    b.date.localeCompare(a.date)
    || (b.created_at ?? '').localeCompare(a.created_at ?? '')
    || b.id.localeCompare(a.id)
  )
  for (const movement of descending) {
    const after = running.get(movement.currency_code)
    if (after == null) continue
    const before = after - movementDeltaInCents(movement)
    result.set(movement.id, { before: before / 100, after: after / 100 })
    running.set(movement.currency_code, before)
  }
  return result
}

export function summarizeCashBoxSession(movements: CashBoxMovement[], sessionId: string, currency: string) {
  let income = 0
  let expenses = 0
  for (const movement of movements) {
    if (movement.session_id !== sessionId || movement.currency_code !== currency || movement.deleted_at) continue
    const delta = movementDeltaInCents(movement)
    if (delta > 0) income += delta
    else expenses -= delta
  }
  return { income: income / 100, expenses: expenses / 100 }
}

export function cashBoxDifference(a: number, b: number) {
  return (cents(a) - cents(b)) / 100
}
