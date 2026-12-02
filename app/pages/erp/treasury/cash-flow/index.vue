<script setup lang="ts">
import { useCashFlowService, type CashFlowData, type CashFlowEvent } from '~/modulos/erp/cash-flow/cash-flow.service'

definePageMeta({ middleware: ['auth'] })
const service = useCashFlowService()
const toast = useToast()
const today = new Date()
const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const monthStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1)
const from = ref(dayKey(today))
const to = ref(dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 89)))
const loading = ref(false)
const data = ref<CashFlowData | null>(null)
const view = ref<'agenda' | 'projection'>('agenda')
const directionFilter = ref<'ALL' | 'IN' | 'OUT'>('ALL')
const selectedCurrency = ref('ARS')
const selectedDay = ref(dayKey(today))
const calendarMonth = ref(monthStart(today))

const tabs = [{ label: 'Agenda', value: 'agenda', icon: 'i-lucide-calendar-days' }, { label: 'Proyección', value: 'projection', icon: 'i-lucide-chart-no-axes-combined' }]
const currencyOptions = computed(() => (data.value?.totals ?? []).map(row => ({ label: row.currency_code, value: row.currency_code })))
const currencyTotal = computed(() => data.value?.totals.find(row => row.currency_code === selectedCurrency.value) ?? null)
const money = (amount: number, currency = selectedCurrency.value) => {
  try { return new Intl.NumberFormat('es-AR', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount) }
  catch { return `${currency} ${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(amount)}` }
}
const formatDay = (key: string) => new Date(`${key}T00:00:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })
const periodLabel = computed(() => calendarMonth.value.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }))
const visibleEvents = computed(() => (data.value?.events ?? []).filter(event => event.currency_code === selectedCurrency.value && (directionFilter.value === 'ALL' || event.direction === directionFilter.value)))
const datedEvents = computed(() => visibleEvents.value.filter(event => event.date))
const undatedEvents = computed(() => visibleEvents.value.filter(event => !event.date))
const selectedDayEvents = computed(() => datedEvents.value.filter(event => event.date === selectedDay.value))
const eventsByDay = computed(() => {
  const map = new Map<string, CashFlowEvent[]>()
  for (const event of datedEvents.value) {
    if (!event.date) continue
    const events = map.get(event.date) ?? []
    events.push(event)
    map.set(event.date, events)
  }
  return map
})
const calendarDays = computed(() => {
  const first = monthStart(calendarMonth.value)
  const offset = (first.getDay() + 6) % 7
  const start = new Date(first); start.setDate(first.getDate() - offset)
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start); date.setDate(start.getDate() + index)
    const key = dayKey(date)
    const dayEvents = eventsByDay.value.get(key) ?? []
    const incoming = dayEvents.filter(event => event.direction === 'IN').reduce((sum, event) => sum + event.amount, 0)
    const outgoing = dayEvents.filter(event => event.direction === 'OUT').reduce((sum, event) => sum + event.amount, 0)
    return { key, number: date.getDate(), inMonth: date.getMonth() === calendarMonth.value.getMonth(), incoming, outgoing, count: dayEvents.length }
  })
})
const projectionDays = computed(() => Object.entries(data.value?.daily ?? {}).map(([date, currencies]) => ({ date, ...(currencies[selectedCurrency.value] ?? { incoming: 0, outgoing: 0, projected_balance: currencyTotal.value?.opening_balance ?? 0 }) })).filter(row => row.incoming || row.outgoing || row.date === from.value))

async function load() {
  loading.value = true
  try {
    data.value = await service.get(from.value, to.value)
    const available = data.value.totals.map(row => row.currency_code)
    if (!available.includes(selectedCurrency.value) && available.length) selectedCurrency.value = available[0]!
    if (!eventsByDay.value.has(selectedDay.value)) selectedDay.value = from.value
  } catch (error: any) {
    toast.add({ title: 'No se pudo cargar el flujo de caja', description: error?.data?.message ?? error?.message ?? 'Revisá que el módulo esté habilitado para esta empresa.', color: 'error' })
  } finally { loading.value = false }
}
function shiftMonth(offset: number) {
  const next = new Date(calendarMonth.value.getFullYear(), calendarMonth.value.getMonth() + offset, 1)
  calendarMonth.value = next
  from.value = dayKey(next < today ? today : next)
  to.value = dayKey(new Date(next.getFullYear(), next.getMonth() + 3, 0))
  selectedDay.value = from.value
  void load()
}
function eventLabel(event: CashFlowEvent) { return event.direction === 'IN' ? 'Ingreso previsto' : 'Egreso previsto' }
function certaintyLabel(event: CashFlowEvent) { return event.certainty === 'ESTIMATED' ? 'Estimado' : event.certainty === 'UNDATED' ? 'Sin vencimiento' : 'Comprometido' }
onMounted(load)
</script>

<template>
  <UPage class="flex flex-col gap-5 px-4">
    <AppPageHeader title="Flujo de caja" description="Agenda compromisos y consultá el saldo proyectado por moneda. Los importes previstos no crean movimientos contables." />

    <div v-if="currencyTotal" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <UCard><p class="text-xs text-muted">Saldo disponible · {{ selectedCurrency }}</p><p class="mt-1 text-xl font-semibold">{{ money(currencyTotal.opening_balance) }}</p></UCard>
      <UCard><p class="text-xs text-muted">Ingresos previstos</p><p class="mt-1 text-xl font-semibold text-success">{{ money(currencyTotal.expected_incoming) }}</p></UCard>
      <UCard><p class="text-xs text-muted">Egresos previstos</p><p class="mt-1 text-xl font-semibold text-warning">{{ money(currencyTotal.expected_outgoing) }}</p></UCard>
      <UCard><p class="text-xs text-muted">Saldo proyectado al {{ to }}</p><p class="mt-1 text-xl font-semibold" :class="currencyTotal.projected_balance < 0 ? 'text-error' : 'text-highlighted'">{{ money(currencyTotal.projected_balance) }}</p></UCard>
    </div>

    <UAlert v-if="data?.limits.undated_open_documents" icon="i-lucide-calendar-clock" color="warning" variant="subtle" title="Hay saldos de facturas sin fecha de vencimiento" :description="`${data.limits.undated_open_documents} documento(s) aparecen en “Sin fecha”. No se suman a la proyección diaria hasta que tengan vencimiento.`" />
    <UAlert v-if="data?.limits.limited_sources" icon="i-lucide-triangle-alert" color="warning" variant="subtle" title="Vista parcial" description="Una fuente alcanzó el límite de registros de esta consulta. Acotá el período o revisá los registros de origen." />

    <section class="flex flex-col gap-4 rounded-xl border border-default bg-default p-4">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div class="flex flex-wrap items-end gap-3">
          <UFormField label="Moneda"><USelect v-model="selectedCurrency" :items="currencyOptions" value-key="value" class="w-28" /></UFormField>
          <UFormField label="Desde"><UInput v-model="from" type="date" /></UFormField>
          <UFormField label="Hasta"><UInput v-model="to" type="date" /></UFormField>
          <UButton label="Actualizar" icon="i-lucide-refresh-cw" :loading="loading" @click="load" />
        </div>
        <UTabs v-model="view" :items="tabs" :content="false" variant="link" />
      </div>

      <template v-if="view === 'agenda'">
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2"><UButton icon="i-lucide-chevron-left" color="neutral" variant="ghost" aria-label="Mes anterior" @click="shiftMonth(-1)" /><h2 class="min-w-40 text-lg font-semibold capitalize">{{ periodLabel }}</h2><UButton icon="i-lucide-chevron-right" color="neutral" variant="ghost" aria-label="Mes siguiente" @click="shiftMonth(1)" /></div>
          <USelect v-model="directionFilter" :items="[{ label: 'Ingresos y egresos', value: 'ALL' }, { label: 'Ingresos', value: 'IN' }, { label: 'Egresos', value: 'OUT' }]" value-key="value" class="w-48" />
        </div>
        <div class="grid grid-cols-7 gap-1 text-center text-xs text-muted"><div v-for="day in ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']" :key="day" class="py-2">{{ day }}</div></div>
        <div class="grid grid-cols-7 gap-1">
          <button v-for="day in calendarDays" :key="day.key" type="button" :disabled="!day.inMonth" class="min-h-20 rounded-lg border p-2 text-left transition-colors" :class="[day.inMonth ? 'border-default hover:border-primary' : 'border-transparent opacity-30', selectedDay === day.key ? 'bg-primary/10 ring-1 ring-primary' : 'bg-elevated']" @click="selectedDay = day.key">
            <span class="text-sm">{{ day.number }}</span><span v-if="day.count" class="mt-2 flex flex-col gap-0.5 text-[10px]"><span v-if="day.incoming" class="truncate text-success">+{{ money(day.incoming) }}</span><span v-if="day.outgoing" class="truncate text-warning">−{{ money(day.outgoing) }}</span></span>
          </button>
        </div>
        <div class="flex flex-col gap-2">
          <h3 class="text-sm font-semibold capitalize">{{ formatDay(selectedDay) }}</h3>
          <p v-if="!selectedDayEvents.length" class="rounded-lg bg-elevated p-4 text-sm text-muted">No hay compromisos con fecha para este día.</p>
          <NuxtLink v-for="event in selectedDayEvents" :key="event.id" :to="event.href || undefined" class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-default p-3 hover:border-primary/50">
            <div class="flex min-w-0 items-center gap-3"><UIcon :name="event.direction === 'IN' ? 'i-lucide-arrow-down-left' : 'i-lucide-arrow-up-right'" :class="event.direction === 'IN' ? 'text-success' : 'text-warning'" class="size-5"/><div class="min-w-0"><p class="truncate font-medium">{{ event.title }}</p><p class="truncate text-xs text-muted">{{ event.party_name || event.detail || eventLabel(event) }} · {{ certaintyLabel(event) }}</p></div></div>
            <strong :class="event.direction === 'IN' ? 'text-success' : 'text-warning'">{{ event.direction === 'IN' ? '+' : '−' }}{{ money(event.amount, event.currency_code) }}</strong>
          </NuxtLink>
        </div>
        <div v-if="undatedEvents.length" class="flex flex-col gap-2 border-t border-default pt-4">
          <h3 class="text-sm font-semibold">Pendientes sin vencimiento</h3>
          <NuxtLink v-for="event in undatedEvents" :key="event.id" :to="event.href || undefined" class="flex items-center justify-between gap-3 rounded-lg border border-default p-3 hover:border-primary/50"><div class="min-w-0"><p class="truncate font-medium">{{ event.title }}</p><p class="truncate text-xs text-muted">{{ event.party_name || 'Sin parte interesada' }} · {{ event.detail }}</p></div><strong :class="event.direction === 'IN' ? 'text-success' : 'text-warning'">{{ money(event.amount, event.currency_code) }}</strong></NuxtLink>
        </div>
      </template>

      <template v-else>
        <div class="flex flex-col gap-2"><div class="grid grid-cols-[1fr_auto_auto_auto] gap-3 px-3 text-xs text-muted"><span>Fecha</span><span>Entra</span><span>Sale</span><span>Saldo estimado</span></div>
          <div v-for="row in projectionDays" :key="row.date" class="grid grid-cols-[1fr_auto_auto_auto] gap-3 rounded-lg border border-default px-3 py-2 text-sm"><span>{{ formatDay(row.date) }}</span><span class="text-success">{{ row.incoming ? money(row.incoming) : '—' }}</span><span class="text-warning">{{ row.outgoing ? money(row.outgoing) : '—' }}</span><strong :class="row.projected_balance < 0 ? 'text-error' : ''">{{ money(row.projected_balance) }}</strong></div>
          <p v-if="!projectionDays.length" class="p-4 text-sm text-muted">No hay movimientos previstos con fecha en el período.</p>
        </div>
      </template>
    </section>

    <section class="flex flex-col gap-3">
      <h2 class="text-lg font-semibold">Fondos incluidos en el saldo inicial</h2>
      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><UCard v-for="account in (data?.accounts ?? []).filter(item => item.currency_code === selectedCurrency)" :key="`${account.type}:${account.id}:${account.currency_code}`"><div class="flex items-center justify-between gap-3"><div><p class="text-xs text-muted">{{ account.type === 'BANK' ? 'Banco' : 'Caja' }}</p><p class="font-medium">{{ account.name }}</p></div><strong>{{ money(account.balance, account.currency_code) }}</strong></div></UCard><UAlert v-if="!(data?.accounts ?? []).some(item => item.currency_code === selectedCurrency)" title="No hay fondos visibles en esta moneda" color="neutral" variant="subtle" /></div>
    </section>
  </UPage>
</template>
