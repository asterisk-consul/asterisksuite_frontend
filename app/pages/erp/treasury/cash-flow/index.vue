<script setup lang="ts">
import { useCashFlowService, type CashFlowData, type CashFlowEvent } from '~/modulos/erp/cash-flow/cash-flow.service'
import { useCashFlowAccess } from '~/modulos/erp/cash-flow/useCashFlowAccess'
import CashFlowCommitmentDialog from '~/modulos/erp/cash-flow/CashFlowCommitmentDialog.vue'
import AsteriskTable from '~/components/Tablas/AsteriskTable.vue'
import { formatCheckDate, getArgentinaDateKey } from '~/modulos/erp/checks/utils/check-dates'
import { reportTableFilter } from '~/modulos/erp/management-reports/report-table-filter'
import type { ExtendedColumn } from '~/components/Tablas/types/tablas.types'
import { UButton } from '#components'

definePageMeta({ middleware: ['auth'] })
const service = useCashFlowService()
const toast = useToast()
const { companyId, canRead, canSchedule, checkingModule } = useCashFlowAccess()
const todayKey = getArgentinaDateKey()
const today = new Date(`${todayKey}T00:00:00`)
const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const monthStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1)
const from = ref(dayKey(today))
const to = ref(dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 89)))
const loading = ref(false)
const data = ref<CashFlowData | null>(null)
const view = ref<'agenda' | 'projection' | 'review'>('agenda')
const directionFilter = ref<'ALL' | 'IN' | 'OUT'>('ALL')
const selectedCurrency = ref('ARS')
const selectedDay = ref(dayKey(today))
const calendarMonth = ref(monthStart(today))
const activeCommitment = ref<CashFlowEvent | null>(null)
const commitmentOpen = ref(false)
const reviewLimit = ref(25)
const expandedProjectionDays = ref<Record<string, boolean>>({})
const calendarHeading = useTemplateRef<HTMLElement>('calendar-heading')
const agendaDayDetail = useTemplateRef<HTMLElement>('agenda-day-detail')

const currencyOptions = computed(() => (data.value?.totals ?? []).map(row => ({ label: row.currency_code, value: row.currency_code })))
const currencyTotal = computed(() => data.value?.totals.find(row => row.currency_code === selectedCurrency.value) ?? null)
const money = (amount: number, currency = selectedCurrency.value) => {
  try { return new Intl.NumberFormat('es-AR', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount) }
  catch { return `${currency} ${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(amount)}` }
}
const formatDay = (key: string) => new Date(`${key}T00:00:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })
const periodLabel = computed(() => calendarMonth.value.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }))
const canGoBack = computed(() => {
  const start = data.value?.period.from
  const oldest = start && start < todayKey ? new Date(`${start}T00:00:00`) : today
  return calendarMonth.value > monthStart(oldest)
})
const currencyEvents = computed(() => (data.value?.events ?? []).filter(event => event.currency_code === selectedCurrency.value))
const matchesDirection = (event: CashFlowEvent) => directionFilter.value === 'ALL' || event.direction === directionFilter.value
const visibleEvents = computed(() => currencyEvents.value.filter(matchesDirection))
const datedCurrencyEvents = computed(() => {
  const period = data.value?.period
  return period
    ? currencyEvents.value.filter(event => event.date && event.date >= period.from && event.date <= period.to)
    : []
})
const datedEvents = computed(() => datedCurrencyEvents.value.filter(matchesDirection))
function isOverdueCommitment(event: CashFlowEvent) {
  return event.source_type === 'OPEN_DOCUMENT' && Boolean(event.date && event.date < todayKey)
}
const reviewEvents = computed(() => visibleEvents.value.filter(event => reviewReasonLabels(event).length > 0))
const undatedCount = computed(() => reviewEvents.value.filter(event => !event.date).length)
const unassociatedCount = computed(() => reviewEvents.value.filter(event => !event.party_name && event.source_type !== 'CHECK').length)
const overdueCount = computed(() => reviewEvents.value.filter(isOverdueCommitment).length)
watch([selectedCurrency, directionFilter], () => { reviewLimit.value = 25 })
const tabs = computed(() => [
  { label: 'Agenda', value: 'agenda', icon: 'i-lucide-calendar-days' },
  { label: 'Proyección', value: 'projection', icon: 'i-lucide-chart-no-axes-combined' },
  { label: `Por revisar${reviewEvents.value.length ? ` · ${reviewEvents.value.length}` : ''}`, value: 'review', icon: 'i-lucide-inbox' }
])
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
type ProjectionDay = {
  date: string
  openingBalance: number
  incoming: number
  outgoing: number
  projected_balance: number
}
const projectionDays = computed<ProjectionDay[]>(() => {
  let openingBalance = currencyTotal.value?.opening_balance ?? 0
  const days: ProjectionDay[] = []
  for (const [date, currencies] of Object.entries(data.value?.daily ?? {})) {
    const row = currencies[selectedCurrency.value]
    if (!row) continue
    if (row.incoming || row.outgoing || date === data.value?.period.from) {
      days.push({ date, openingBalance, ...row })
    }
    openingBalance = row.projected_balance
  }
  return days
})
const projectionEventsByDay = computed(() => {
  const days = new Map<string, Record<CashFlowEvent['direction'], CashFlowEvent[]>>()
  for (const event of datedCurrencyEvents.value) {
    if (!event.date) continue
    const groups = days.get(event.date) ?? { IN: [], OUT: [] }
    groups[event.direction].push(event)
    days.set(event.date, groups)
  }
  return days
})
const projectionGroups = [
  { direction: 'IN', label: 'Ingresos previstos', amount: 'incoming', icon: 'i-lucide-arrow-down-left', color: 'text-success' },
  { direction: 'OUT', label: 'Egresos previstos', amount: 'outgoing', icon: 'i-lucide-arrow-up-right', color: 'text-warning' }
] as const

watch([companyId, selectedCurrency], () => { expandedProjectionDays.value = {} })

function toggleProjectionDay(row: ProjectionDay) {
  expandedProjectionDays.value = expandedProjectionDays.value[row.date] ? {} : { [row.date]: true }
}

function projectionSourceHref(event: CashFlowEvent) {
  if (event.source_id && event.source_type === 'OBLIGATION') {
    return `/erp/treasury/taxes-services?obligation_id=${encodeURIComponent(event.source_id)}`
  }
  if (event.source_id && event.source_type === 'CHECK') {
    return `/erp/treasury/checks/${encodeURIComponent(event.source_id)}/edit`
  }
  return event.href || undefined
}

const firstNegativeDay = computed(() => projectionDays.value.find(row => row.projected_balance < 0))
const projectionColumns: ExtendedColumn<ProjectionDay>[] = [
  {
    accessorKey: 'date', header: 'Fecha', filterFn: reportTableFilter,
    enableHiding: false,
    meta: { label: 'Fecha', filter: { type: 'date-range', operators: ['between'] } },
    cell: ({ row }) => {
      const { date } = row.original
      const expanded = Boolean(expandedProjectionDays.value[date])
      return h(UButton, {
        label: formatDay(date),
        icon: expanded ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right',
        color: 'neutral',
        variant: 'ghost',
        size: 'sm',
        class: 'max-w-full whitespace-normal text-left first-letter:uppercase',
        'aria-expanded': expanded,
        'aria-controls': expanded ? `projection-detail-${date}` : undefined,
        onClick: (event: MouseEvent) => {
          event.stopPropagation()
          toggleProjectionDay(row.original)
        }
      })
    }
  },
  ...([
    ['incoming', 'Ingresos previstos', 'text-success'],
    ['outgoing', 'Egresos previstos', 'text-warning'],
    ['projected_balance', 'Saldo proyectado', 'font-semibold text-highlighted']
  ] as const).map(([key, label, color]): ExtendedColumn<ProjectionDay> => ({
    accessorKey: key, header: label, filterFn: reportTableFilter,
    meta: { label, filter: { type: 'number', operators: ['equals', 'gt', 'lt'] }, class: { th: 'text-right', td: 'text-right' } },
    cell: ({ row }) => {
      const value = row.original[key]
      const tone = key === 'projected_balance' && value < 0 ? 'font-semibold text-error' : color
      return h('span', { class: ['whitespace-nowrap tabular-nums', tone] }, value || key === 'projected_balance' ? money(value) : '—')
    }
  }))
]

let loadRequest = 0
async function load() {
  if (!canRead.value) return
  const request = ++loadRequest
  const company = companyId.value
  loading.value = true
  try {
    const result = await service.get(from.value, to.value)
    if (request !== loadRequest || company !== companyId.value || !canRead.value) return
    data.value = result
    const available = result.totals.map(row => row.currency_code)
    if (!available.includes(selectedCurrency.value) && available.length) selectedCurrency.value = available[0]!
    if (selectedDay.value < result.period.from || selectedDay.value > result.period.to) selectedDay.value = result.period.from
    const day = new Date(`${selectedDay.value}T00:00:00`)
    calendarMonth.value = monthStart(day)
  } catch (error: any) {
    if (request === loadRequest && company === companyId.value) {
      toast.add({ title: 'No se pudo cargar el flujo de caja', description: error?.data?.message ?? error?.message ?? 'Volvé a intentar.', color: 'error' })
    }
  } finally {
    if (request === loadRequest) loading.value = false
  }
}
function shiftMonth(offset: number) {
  if (loading.value || (offset < 0 && !canGoBack.value)) return
  const next = new Date(calendarMonth.value.getFullYear(), calendarMonth.value.getMonth() + offset, 1)
  const start = dayKey(next)
  const end = dayKey(new Date(next.getFullYear(), next.getMonth() + 1, 0))
  const period = data.value?.period
  if (period && start <= period.to && end >= period.from) {
    calendarMonth.value = next
    selectedDay.value = start < period.from ? period.from : start
    return
  }
  from.value = start === dayKey(monthStart(today)) ? todayKey : start
  to.value = dayKey(new Date(next.getFullYear(), next.getMonth() + 3, 0))
  selectedDay.value = from.value
  void load()
}

function scrollToAgendaSection(element: HTMLElement | null, block: ScrollLogicalPosition = 'start') {
  if (!element) return
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  element.focus({ preventScroll: true })
  element.scrollIntoView({ block, behavior: reducedMotion ? 'instant' : 'smooth' })
}

async function selectAgendaDay(day: string) {
  selectedDay.value = day
  await nextTick()
  scrollToAgendaSection(agendaDayDetail.value, 'center')
}

function eventLabel(event: CashFlowEvent) { return event.direction === 'IN' ? 'Ingreso previsto' : 'Egreso previsto' }
function certaintyLabel(event: CashFlowEvent) {
  if (event.source_type === 'OPEN_DOCUMENT' && event.date) return 'Programado'
  return event.certainty === 'ESTIMATED' ? 'Estimado' : event.certainty === 'UNDATED' ? 'Sin vencimiento' : 'Comprometido'
}
function reviewReasonLabels(event: CashFlowEvent) {
  return [
    !event.date ? 'Sin fecha' : '',
    isOverdueCommitment(event) ? 'Compromiso vencido' : '',
    !event.party_name && event.source_type !== 'CHECK' ? 'Sin parte asociada' : ''
  ].filter(Boolean)
}
function editCommitment(event: CashFlowEvent) {
  activeCommitment.value = event
  commitmentOpen.value = true
}
if (import.meta.client) {
  watch([companyId, canRead], () => {
    loadRequest++
    data.value = null
    loading.value = false
    commitmentOpen.value = false
    if (canRead.value) void load()
  }, { immediate: true })
}
</script>

<template>
  <UPage class="px-4">
    <div class="flex min-w-0 flex-col gap-5 pb-6">
      <AppPageHeader title="Flujo de caja" description="Agenda compromisos y consultá el saldo proyectado por moneda." />
      <USkeleton v-if="checkingModule || (loading && !data)" class="h-24 w-full" />
      <UAlert v-else-if="!canRead" color="neutral" variant="soft" title="Flujo de caja requiere el módulo activo y permiso para ver pagos." />
      <template v-if="canRead && (!loading || data)">

    <div v-if="currencyTotal" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <UCard class="overflow-hidden border-primary/20 bg-gradient-to-br from-primary/10 to-default">
        <div class="flex items-center gap-3"><span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><UIcon name="i-lucide-landmark" class="size-5" /></span><div class="min-w-0"><p class="text-xs text-muted">Saldo disponible · {{ selectedCurrency }}</p><p class="mt-1 truncate text-xl font-semibold tabular-nums text-highlighted">{{ money(currencyTotal.opening_balance) }}</p><p class="mt-0.5 text-xs text-muted">Cajas y bancos visibles</p></div></div>
      </UCard>
      <UCard class="overflow-hidden border-success/20 bg-gradient-to-br from-success/10 to-default">
        <div class="flex items-center gap-3"><span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-success/10 text-success"><UIcon name="i-lucide-arrow-down-left" class="size-5" /></span><div class="min-w-0"><p class="text-xs text-muted">Ingresos previstos</p><p class="mt-1 truncate text-xl font-semibold tabular-nums text-success">{{ money(currencyTotal.expected_incoming) }}</p><p class="mt-0.5 text-xs text-muted">En el período seleccionado</p></div></div>
      </UCard>
      <UCard class="overflow-hidden border-warning/20 bg-gradient-to-br from-warning/10 to-default">
        <div class="flex items-center gap-3"><span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning/10 text-warning"><UIcon name="i-lucide-arrow-up-right" class="size-5" /></span><div class="min-w-0"><p class="text-xs text-muted">Egresos previstos</p><p class="mt-1 truncate text-xl font-semibold tabular-nums text-warning">{{ money(currencyTotal.expected_outgoing) }}</p><p class="mt-0.5 text-xs text-muted">En el período seleccionado</p></div></div>
      </UCard>
      <UCard class="overflow-hidden" :class="currencyTotal.projected_balance < 0 ? 'border-error/30 bg-gradient-to-br from-error/10 to-default' : 'border-default bg-gradient-to-br from-elevated to-default'">
        <div class="flex items-center gap-3"><span class="flex size-10 shrink-0 items-center justify-center rounded-xl" :class="currencyTotal.projected_balance < 0 ? 'bg-error/10 text-error' : 'bg-elevated text-highlighted'"><UIcon name="i-lucide-wallet-cards" class="size-5" /></span><div class="min-w-0"><p class="text-xs text-muted">Saldo proyectado al {{ data ? formatCheckDate(data.period.to) : '' }}</p><p class="mt-1 truncate text-xl font-semibold tabular-nums" :class="currencyTotal.projected_balance < 0 ? 'text-error' : 'text-highlighted'">{{ money(currencyTotal.projected_balance) }}</p><p class="mt-0.5 text-xs text-muted">Disponible + ingresos − egresos</p></div></div>
      </UCard>
    </div>

    <UAlert v-if="data?.limits.limited_sources" icon="i-lucide-triangle-alert" color="warning" variant="subtle" title="Vista parcial" description="Una fuente alcanzó el límite de registros de esta consulta. Acotá el período o revisá los registros de origen." />

    <section class="flex flex-col gap-4 rounded-2xl border border-default bg-elevated/20 p-3 sm:p-4">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div class="flex flex-wrap items-end gap-3">
          <UFormField label="Moneda"><USelect v-model="selectedCurrency" :items="currencyOptions" value-key="value" class="w-28" /></UFormField>
          <UFormField label="Desde"><UInput v-model="from" type="date" /></UFormField>
          <UFormField label="Hasta"><UInput v-model="to" type="date" /></UFormField>
          <UButton label="Actualizar" icon="i-lucide-refresh-cw" :loading="loading" :disabled="!from || !to || from > to" @click="load" />
        </div>
        <UTabs v-model="view" :items="tabs" :content="false" variant="link" class="max-w-full overflow-x-auto" />
      </div>

      <template v-if="view === 'agenda'">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2 rounded-xl border border-default bg-default/60 p-1">
            <UButton icon="i-lucide-chevron-left" color="neutral" variant="ghost" aria-label="Mes anterior" :disabled="loading || !canGoBack" @click="shiftMonth(-1)" />
            <h2 ref="calendar-heading" tabindex="-1" class="min-w-40 scroll-mt-4 text-center text-base font-semibold capitalize text-highlighted">{{ periodLabel }}</h2>
            <UButton icon="i-lucide-chevron-right" color="neutral" variant="ghost" aria-label="Mes siguiente" :disabled="loading" @click="shiftMonth(1)" />
          </div>
          <USelect v-model="directionFilter" :items="[{ label: 'Ingresos y egresos', value: 'ALL' }, { label: 'Ingresos', value: 'IN' }, { label: 'Egresos', value: 'OUT' }]" value-key="value" class="w-48" />
        </div>
        <div class="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium uppercase tracking-wide text-muted"><div v-for="day in ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']" :key="day" class="py-2">{{ day }}</div></div>
        <div class="grid grid-cols-7 gap-1.5">
          <button
            v-for="day in calendarDays"
            :key="day.key"
            type="button"
            :disabled="!day.inMonth"
            :aria-label="formatDay(day.key)"
            :aria-pressed="selectedDay === day.key"
            aria-controls="cash-flow-agenda-detail"
            class="min-h-20 rounded-xl border p-1.5 text-left transition-all sm:min-h-24 sm:p-2"
            :class="[day.inMonth ? 'border-default bg-default/70 hover:border-primary/50 hover:bg-primary/5' : 'border-transparent bg-transparent opacity-30', selectedDay === day.key ? 'border-primary/50 bg-primary/10 ring-1 ring-primary/40' : '']"
            @click="selectAgendaDay(day.key)"
          >
            <div class="flex items-center justify-between"><span class="flex size-6 items-center justify-center rounded-full text-xs font-medium" :class="selectedDay === day.key ? 'bg-primary text-inverted' : 'text-muted'">{{ day.number }}</span><UBadge v-if="day.count" color="neutral" variant="subtle" size="xs" class="hidden sm:inline-flex">{{ day.count }}</UBadge></div><span v-if="day.count" class="mt-2 flex flex-col gap-0.5 text-[9px] font-medium sm:text-[10px]"><span v-if="day.incoming" class="truncate text-success">+{{ money(day.incoming) }}</span><span v-if="day.outgoing" class="truncate text-warning">−{{ money(day.outgoing) }}</span></span>
          </button>
        </div>
        <section
          id="cash-flow-agenda-detail"
          ref="agenda-day-detail"
          tabindex="-1"
          aria-labelledby="cash-flow-agenda-day"
          class="flex scroll-mt-4 flex-col gap-2"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 id="cash-flow-agenda-day" class="text-sm font-semibold capitalize">{{ formatDay(selectedDay) }}</h3>
            <UButton
              label="Volver al calendario"
              icon="i-lucide-arrow-up"
              color="neutral"
              variant="ghost"
              size="xs"
              @click="scrollToAgendaSection(calendarHeading)"
            />
          </div>
          <p v-if="!selectedDayEvents.length" class="rounded-lg bg-elevated p-4 text-sm text-muted">No hay compromisos con fecha para este día.</p>
          <div v-for="event in selectedDayEvents" :key="event.id" class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-default p-3">
            <NuxtLink :to="event.href || undefined" class="flex min-w-0 flex-1 items-center gap-3 hover:text-primary">
              <UIcon :name="event.direction === 'IN' ? 'i-lucide-arrow-down-left' : 'i-lucide-arrow-up-right'" :class="event.direction === 'IN' ? 'text-success' : 'text-warning'" class="size-5 shrink-0" />
              <div class="min-w-0"><p class="truncate font-medium">{{ event.title }}</p><p class="truncate text-xs text-muted">{{ event.party_name || event.detail || eventLabel(event) }} · {{ certaintyLabel(event) }}</p></div>
            </NuxtLink>
            <div class="ml-auto flex items-center gap-3">
              <strong class="tabular-nums" :class="event.direction === 'IN' ? 'text-success' : 'text-warning'">{{ event.direction === 'IN' ? '+' : '−' }}{{ money(event.amount, event.currency_code) }}</strong>
              <UButton v-if="canSchedule && event.source_type === 'OPEN_DOCUMENT'" label="Reprogramar" icon="i-lucide-calendar-clock" size="xs" color="neutral" variant="outline" @click="editCommitment(event)" />
            </div>
          </div>
        </section>
      </template>

      <template v-else-if="view === 'projection'">
        <div class="flex min-w-0 flex-col gap-3 border-t border-default pt-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="font-semibold text-highlighted">Proyección diaria</h2>
              <p class="text-xs text-muted">Seleccioná un día para ver qué movimientos componen sus importes.</p>
            </div>
            <UBadge v-if="firstNegativeDay" color="error" variant="subtle" icon="i-lucide-triangle-alert">
              Primer saldo negativo · {{ formatCheckDate(firstNegativeDay.date) }}
            </UBadge>
          </div>
          <AsteriskTable
            v-if="projectionDays.length"
            v-model:expanded="expandedProjectionDays"
            compact
            :columns="projectionColumns"
            :data="projectionDays"
            :get-row-id="(row: ProjectionDay) => row.date"
            :on-row-click="toggleProjectionDay"
            :expanded-options="{ getRowCanExpand: () => true }"
            :loading="loading"
            :page-size="15"
            storage-key="cash-flow-projection"
          >
            <template #expanded="{ row }">
              <div :id="`projection-detail-${row.original.date}`" class="flex flex-col gap-3 rounded-xl border border-default bg-default p-3 sm:p-4">
                <div class="flex flex-wrap justify-between gap-2 text-sm">
                  <p class="text-muted">Saldo al inicio del día <strong class="ml-1 tabular-nums text-highlighted">{{ money(row.original.openingBalance) }}</strong></p>
                  <p class="text-muted">Saldo al cierre previsto <strong class="ml-1 tabular-nums" :class="row.original.projected_balance < 0 ? 'text-error' : 'text-highlighted'">{{ money(row.original.projected_balance) }}</strong></p>
                </div>
                <div class="grid min-w-0 gap-3 lg:grid-cols-2">
                  <section v-for="group in projectionGroups" :key="group.direction" class="min-w-0 rounded-lg border border-default">
                    <div class="flex flex-wrap items-center justify-between gap-2 bg-elevated/50 px-3 py-2 text-sm">
                      <h3 class="flex items-center gap-2 font-medium text-highlighted">
                        <UIcon :name="group.icon" :class="group.color" class="size-4 shrink-0" />
                        {{ group.label }}
                      </h3>
                      <strong :class="group.color" class="tabular-nums">{{ money(row.original[group.amount]) }}</strong>
                    </div>
                    <ul v-if="projectionEventsByDay.get(row.original.date)?.[group.direction].length" class="divide-y divide-default">
                      <li v-for="event in projectionEventsByDay.get(row.original.date)?.[group.direction]" :key="event.id" class="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-3 py-2 text-sm">
                        <div class="min-w-0 flex-1">
                          <NuxtLink v-if="projectionSourceHref(event)" :to="projectionSourceHref(event)" class="inline-flex max-w-full items-start gap-1 font-medium text-primary hover:underline" @click.stop>
                            <span class="break-words">{{ event.title }}</span>
                            <UIcon name="i-lucide-arrow-up-right" class="mt-0.5 size-3.5 shrink-0" />
                          </NuxtLink>
                          <p v-else class="break-words font-medium text-highlighted">{{ event.title }}</p>
                          <p v-if="event.party_name || event.detail" class="break-words text-xs text-muted">{{ [event.party_name, event.detail].filter(Boolean).join(' · ') }}</p>
                        </div>
                        <strong class="whitespace-nowrap tabular-nums" :class="group.color">{{ money(event.amount, event.currency_code) }}</strong>
                      </li>
                    </ul>
                    <p v-else class="px-3 py-3 text-sm text-muted">{{ group.direction === 'IN' ? 'Sin ingresos previstos.' : 'Sin egresos previstos.' }}</p>
                  </section>
                </div>
              </div>
            </template>
          </AsteriskTable>
          <p v-else class="rounded-lg border border-dashed border-default p-4 text-sm text-muted">No hay una proyección para la moneda seleccionada.</p>
        </div>
      </template>

      <template v-else>
        <div class="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-warning/20 bg-warning/5 p-4">
          <div class="flex min-w-0 items-start gap-3"><span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning/10 text-warning"><UIcon name="i-lucide-list-todo" class="size-5" /></span><div><h3 class="font-semibold text-highlighted">Compromisos por revisar</h3><p class="mt-1 text-sm text-muted">Programá cobros y pagos o actualizá las fechas acordadas.</p></div></div>
          <div class="flex flex-wrap gap-2">
            <UBadge v-if="overdueCount" color="error" variant="subtle">{{ overdueCount }} vencidos</UBadge>
            <UBadge v-if="undatedCount" color="warning" variant="subtle">{{ undatedCount }} sin fecha</UBadge>
            <UBadge v-if="unassociatedCount" color="neutral" variant="outline">{{ unassociatedCount }} sin tercero</UBadge>
          </div>
          <USelect v-model="directionFilter" :items="[{ label: 'Ingresos y egresos', value: 'ALL' }, { label: 'Ingresos', value: 'IN' }, { label: 'Egresos', value: 'OUT' }]" value-key="value" class="w-48" aria-label="Filtrar pendientes por dirección" />
        </div>
        <div v-if="reviewEvents.length" class="flex flex-col gap-2">
          <div v-for="event in reviewEvents.slice(0, reviewLimit)" :key="event.id" class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-default bg-default/60 p-3">
            <NuxtLink :to="event.href || undefined" class="flex min-w-0 flex-1 items-center gap-3 hover:text-primary">
              <span class="flex size-9 shrink-0 items-center justify-center rounded-lg" :class="event.direction === 'IN' ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'"><UIcon :name="event.direction === 'IN' ? 'i-lucide-arrow-down-left' : 'i-lucide-arrow-up-right'" class="size-4" /></span>
              <div class="min-w-0">
                <p class="truncate font-medium">{{ event.title }}</p>
                <p v-if="event.party_name" class="truncate text-xs text-muted">{{ event.party_name }}</p>
                <div class="mt-1 flex flex-wrap gap-1"><UBadge v-for="reason in reviewReasonLabels(event)" :key="reason" color="warning" variant="subtle" size="xs">{{ reason }}</UBadge></div>
              </div>
            </NuxtLink>
            <div class="ml-auto flex items-center gap-3">
              <div class="text-right">
                <p class="font-semibold tabular-nums" :class="event.direction === 'IN' ? 'text-success' : 'text-warning'">{{ event.direction === 'IN' ? '+' : '−' }}{{ money(event.amount, event.currency_code) }}</p>
                <p v-if="event.date" class="text-xs text-muted">{{ formatCheckDate(event.date) }}</p>
              </div>
              <UButton v-if="canSchedule && event.source_type === 'OPEN_DOCUMENT'" :label="event.date ? 'Reprogramar' : 'Programar'" icon="i-lucide-calendar-clock" color="neutral" variant="outline" size="xs" @click="editCommitment(event)" />
            </div>
          </div>
          <UButton v-if="reviewLimit < reviewEvents.length" label="Ver más pendientes" color="neutral" variant="ghost" class="self-center" @click="() => { reviewLimit += 25 }" />
        </div>
        <div v-else class="flex flex-col items-center rounded-xl border border-dashed border-default bg-default/40 px-4 py-12 text-center"><span class="flex size-12 items-center justify-center rounded-2xl bg-success/10 text-success"><UIcon name="i-lucide-check" class="size-6" /></span><p class="mt-3 font-medium text-highlighted">Todo está listo para la agenda</p><p class="mt-1 text-sm text-muted">No hay movimientos pendientes de fecha o de asociar en esta moneda y filtro.</p></div>
      </template>
    </section>

    <section class="flex flex-col gap-3">
      <h2 class="text-lg font-semibold">Fondos incluidos en el saldo inicial</h2>
      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><UCard v-for="account in (data?.accounts ?? []).filter(item => item.currency_code === selectedCurrency)" :key="`${account.type}:${account.id}:${account.currency_code}`"><div class="flex items-center justify-between gap-3"><div><p class="text-xs text-muted">{{ account.type === 'BANK' ? 'Banco' : 'Caja' }}</p><p class="font-medium">{{ account.name }}</p></div><strong>{{ money(account.balance, account.currency_code) }}</strong></div></UCard><UAlert v-if="!(data?.accounts ?? []).some(item => item.currency_code === selectedCurrency)" title="No hay fondos visibles en esta moneda" color="neutral" variant="subtle" /></div>
    </section>
      </template>
    </div>
    <CashFlowCommitmentDialog
      v-if="commitmentOpen && activeCommitment?.source_id && canSchedule"
      v-model:open="commitmentOpen"
      :document-id="activeCommitment.source_id"
      :direction="activeCommitment.direction"
      :can-schedule="canSchedule"
      @saved="load"
    />
  </UPage>
</template>
