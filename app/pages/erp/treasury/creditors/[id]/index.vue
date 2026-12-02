<script setup lang="ts">
import { UButton } from '#components'
import AsteriskTable from '~/components/Tablas/AsteriskTable.vue'
import type { ExtendedColumn } from '~/components/Tablas/types/tablas.types'
import { useCreditorsService, creditorMoney, creditorDate as date, creditorStatus } from '~/modulos/erp/creditors/creditors.service'
import { useRoles } from '~/modulos/access-control/composables/useRoles'
import { useCompanyRole } from '~/composables/useCompanyRole'
import { useBankAccounts } from '~/modulos/erp/bank-accounts/composables/useBankAccounts'
import { useCashBoxes } from '~/modulos/erp/cash-boxes/composables/useCashBoxes'

definePageMeta({ middleware: ['auth'] })
const route = useRoute()
const service = useCreditorsService()
const toast = useToast()
const { hasPermission } = useRoles()
const { isOwner } = useCompanyRole()
const can = (permission: string) => isOwner.value || hasPermission(permission)
const id = String(route.params.id)
const loan = ref<any>(null)
const loading = ref(true)
const busy = ref(false)
const error = ref('')
const money = (amount: unknown) => creditorMoney(amount, loan.value?.currency_code)
const today = () => new Date().toLocaleDateString('en-CA')
const interestOpen = ref(false)
const paymentOpen = ref(false)
const confirmation = ref<'activate' | 'cancel' | null>(null)
const interestPreview = ref<any>(null)
const newInterestInstallment = ref(false)
const newInterestDue = ref(today())
const interestForm = reactive({ request_key: '', effective_date: today(), description: '', mode: 'FIXED', value: 0, months: 1, installment_ids: [] as string[] })
const payForm = reactive({ request_key: '', purpose: 'REPAYMENT', date: today(), payment_method: 'BANK_TRANSFER', bank_account_id: '', cash_box_id: '', exchange_rate: undefined as number | undefined })
const applications = ref<Array<{ installment_id: string; number: number; selected: boolean; capital: number; interest: number; capital_max: number; interest_max: number }>>([])
const payTotal = computed(() => payForm.purpose === 'DISBURSEMENT' ? Number(loan.value?.capital_amount ?? 0) : Math.round(applications.value.filter(row => row.selected).reduce((sum, row) => sum + Number(row.capital || 0) + Number(row.interest || 0), 0) * 100) / 100)
const { bankAccounts, init: initBanks } = useBankAccounts()
const { cashBoxes, init: initCash } = useCashBoxes()
const banks = computed(() => bankAccounts.value.filter(row => row.active && row.currency_code === loan.value?.currency_code).map(row => ({ label: `${row.name} · ${row.bank_name}`, value: row.id })))
const cash = computed(() => cashBoxes.value.filter(row => row.active && row.currency_code === loan.value?.currency_code).map(row => ({ label: row.name, value: row.id })))
async function load() {
  loading.value = true
  error.value = ''
  try { loan.value = await service.get(id) } catch (e: any) { error.value = e?.data?.message ?? 'No se pudo cargar el préstamo' }
  finally { loading.value = false }
}
async function action() {
  if (busy.value || !confirmation.value) return
  busy.value = true
  try { loan.value = await service[confirmation.value](id); confirmation.value = null }
  catch (e: any) { toast.add({ title: 'No se pudo completar la acción', description: e?.data?.message, color: 'error' }) }
  finally { busy.value = false }
}
function openInterest() {
  Object.assign(interestForm, { request_key: crypto.randomUUID(), effective_date: today(), description: '', mode: 'FIXED', value: 0, months: 1, installment_ids: loan.value.installments.filter((row: any) => row.pending > 0).map((row: any) => row.id) })
  interestPreview.value = null
  newInterestInstallment.value = loan.value.total_pending === 0
  interestOpen.value = true
}
watch(interestForm, () => { interestPreview.value = null }, { deep: true })
watch([newInterestInstallment, newInterestDue], () => { interestPreview.value = null })
async function interest(preview: boolean) {
  if (busy.value) return
  busy.value = true
  try {
    const result = await service.interest(id, { ...interestForm,
      installment_ids: newInterestInstallment.value ? [] : interestForm.installment_ids,
      new_due_date: newInterestInstallment.value ? newInterestDue.value : undefined,
      expected_before: preview ? undefined : interestPreview.value?.before,
      expected_amount: preview ? undefined : interestPreview.value?.amount
    }, preview)
    if (preview) interestPreview.value = result
    else { loan.value = result; interestOpen.value = false; toast.add({ title: 'Intereses actualizados', color: 'success' }) }
  } catch (e: any) { toast.add({ title: 'Revisá el ajuste de intereses', description: e?.data?.message, color: 'error' }) }
  finally { busy.value = false }
}
async function openPayment(purpose: string) {
  Object.assign(payForm, { request_key: crypto.randomUUID(), purpose, date: today(), bank_account_id: '', cash_box_id: '', exchange_rate: undefined })
  applications.value = loan.value.installments.filter((row: any) => row.pending > 0).map((row: any) => ({ installment_id: row.id, number: row.number, selected: false, capital: row.capital_pending, interest: row.interest_pending, capital_max: row.capital_pending, interest_max: row.interest_pending }))
  paymentOpen.value = true
  try { await Promise.all([initBanks(), initCash()]) } catch (e: any) { toast.add({ title: 'No se pudieron cargar los fondos', description: e?.data?.message, color: 'error' }) }
}
async function payment() {
  if (busy.value || payTotal.value <= 0) return
  busy.value = true
  try {
    const result = await service.payment(id, { ...payForm,
      bank_account_id: payForm.payment_method === 'BANK_TRANSFER' ? payForm.bank_account_id || undefined : undefined,
      cash_box_id: payForm.payment_method === 'CASH' ? payForm.cash_box_id || undefined : undefined,
      allocations: payForm.purpose === 'DISBURSEMENT' ? [] : applications.value.filter(row => row.selected).map(row => ({ installment_id: row.installment_id, capital: Number(row.capital), interest: Number(row.interest) }))
    })
    await navigateTo(`/erp/treasury/payments/${result.id}`)
  } catch (e: any) { toast.add({ title: 'No se pudo crear el movimiento', description: e?.data?.message, color: 'error' }) }
  finally { busy.value = false }
}
const columns: ExtendedColumn<any>[] = [
  { accessorKey: 'number', header: 'Cuota', meta: { label: 'Cuota', filter: { type: 'number' } } },
  { accessorKey: 'due_date', header: 'Vencimiento', cell: ({ row }) => date(row.original.due_date), meta: { label: 'Vencimiento', filter: { type: 'date-range' } } },
  ...['capital_amount', 'interest_amount', 'capital_paid', 'interest_paid', 'pending'].map((key, index) => ({ accessorKey: key, header: ['Capital', 'Interés acordado', 'Capital pagado', 'Interés pagado', 'Pendiente'][index], cell: ({ row }: any) => money(row.original[key]), meta: { label: ['Capital', 'Interés', 'Capital pagado', 'Interés pagado', 'Pendiente'][index], filter: { type: 'number' as const } } }))
]
const linksColumns: ExtendedColumn<any>[] = [
  { id: 'date', header: 'Fecha', accessorFn: row => row.payment.date, cell: ({ row }) => date(row.original.payment.date), meta: { label: 'Fecha', filter: { type: 'date-range' } } },
  { accessorKey: 'purpose', header: 'Operación', cell: ({ row }) => row.original.purpose === 'DISBURSEMENT' ? 'Ingreso de fondos' : 'Devolución', meta: { label: 'Operación', filter: { type: 'text' } } },
  { id: 'amount', header: 'Importe', accessorFn: row => Number(row.payment.amount), cell: ({ row }) => money(row.original.payment.amount), meta: { label: 'Importe', filter: { type: 'number' } } },
  { id: 'status', header: 'Estado del movimiento', accessorFn: row => row.payment.deleted_at ? 'Eliminado' : ({ DRAFT: 'Borrador', CONFIRMED: 'Confirmado', PAID: 'Pagado', CANCELLED: 'Anulado', REVERSED: 'Revertido' }[row.payment.status as string] ?? row.payment.status), meta: { label: 'Estado', filter: { type: 'text' } } },
  { id: 'action', header: '', cell: ({ row }) => h(UButton, { label: `Ver movimiento #${row.original.payment.number}`, variant: 'link', to: `/erp/treasury/payments/${row.original.payment_id}` }), meta: { label: 'Abrir' } }
]
const eventsColumns: ExtendedColumn<any>[] = [
  { accessorKey: 'effective_date', header: 'Fecha de aplicación', cell: ({ row }) => date(row.original.effective_date), meta: { label: 'Fecha', filter: { type: 'date-range' } } },
  { accessorKey: 'description', header: 'Motivo', meta: { label: 'Motivo', filter: { type: 'text' } } },
  { accessorKey: 'amount', header: 'Ajuste', cell: ({ row }) => money(row.original.amount), meta: { label: 'Ajuste', filter: { type: 'number' } } },
  { id: 'method', header: 'Cálculo', accessorFn: row => row.calculation.mode === 'FIXED' ? 'Importe pactado' : `${row.calculation.value}% mensual × ${row.calculation.months} mes(es) · base ${money(row.calculation.capital_base)}`, meta: { label: 'Cálculo' } }
]
onMounted(load)
</script>

<template>
  <div class="flex flex-col gap-6">
    <UButton to="/erp/treasury/creditors" label="Volver a acreedores" icon="i-lucide-arrow-left" variant="link" class="self-start" />
    <UAlert v-if="error" :title="error" color="error" />
    <p v-if="loading">Cargando préstamo…</p>
    <template v-if="loan">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div><h1 class="text-2xl font-semibold">{{ loan.name }}</h1><NuxtLink :to="{ path: '/erp/treasury/creditors', query: { party_id: loan.party_id } }" class="text-primary">{{ loan.party.name }} · Ver su cuenta</NuxtLink><UBadge class="ml-3" variant="subtle">{{ creditorStatus[loan.display_status] }}</UBadge></div>
        <div class="flex flex-wrap gap-2">
          <UButton v-if="loan.status === 'SIMULATION' && can('creditors.confirm')" label="Registrar deuda" icon="i-lucide-check" @click="() => { confirmation = 'activate' }" />
          <template v-if="loan.status === 'ACTIVE'">
            <UButton v-if="can('creditors.interest')" label="Agregar / ajustar intereses" icon="i-lucide-percent" variant="outline" @click="openInterest" />
            <UButton v-if="can('creditors.pay') && can('payments.create') && !loan.funded" label="Registrar ingreso del préstamo" @click="openPayment('DISBURSEMENT')" />
            <UButton v-if="can('creditors.pay') && can('payments.create') && loan.funded && loan.total_pending > 0" label="Pagar cuotas" icon="i-lucide-hand-coins" @click="openPayment('REPAYMENT')" />
          </template>
          <UButton v-if="loan.status !== 'CANCELLED' && can('creditors.cancel')" label="Anular" color="error" variant="ghost" @click="() => { confirmation = 'cancel' }" />
        </div>
      </div>
      <UAlert v-if="loan.status === 'SIMULATION'" title="Esta propuesta todavía no genera deuda" description="Registrala cuando las condiciones estén acordadas. Los intereses pueden quedar en cero y cargarse después." color="info" variant="soft" />
      <UAlert v-else-if="!loan.funded && loan.status === 'ACTIVE'" title="Ingreso de fondos pendiente" description="Creá el ingreso y confirmalo desde Tesorería. Hasta entonces este préstamo no se incluye en la deuda consolidada ni permite devoluciones." color="warning" variant="soft" />
      <div class="grid gap-3 sm:grid-cols-3"><UCard><p class="text-sm text-muted">Capital pendiente</p><strong>{{ money(loan.capital_pending) }}</strong></UCard><UCard><p class="text-sm text-muted">Intereses pendientes</p><strong>{{ money(loan.interest_pending) }}</strong></UCard><UCard><p class="text-sm text-muted">Total {{ loan.status === 'SIMULATION' ? 'proyectado' : 'pendiente' }}</p><strong class="text-lg">{{ money(loan.total_pending) }}</strong></UCard></div>
      <UCard><div class="flex flex-col gap-2 text-sm"><p><strong>Origen:</strong> {{ loan.origin === 'EXISTING_DEBT' ? 'Deuda previa, sin mover caja o banco' : 'Fondos nuevos' }} · <strong>Inicio:</strong> {{ date(loan.start_date) }}</p><p>Capital amortizado en partes iguales, cada {{ loan.interval_months }} mes(es). Intereses iniciales: {{ loan.simulation_settings.interest_mode === 'NONE' ? 'Sin intereses / a definir' : loan.simulation_settings.interest_mode === 'FIXED' ? money(loan.simulation_settings.interest_value) : `${loan.simulation_settings.interest_value}% mensual` }}.</p><p v-if="loan.notes" class="whitespace-pre-wrap">{{ loan.notes }}</p></div></UCard>
      <section class="flex flex-col gap-3"><h2 class="text-lg font-semibold">Cuotas y saldos</h2><AsteriskTable :data="loan.installments" :columns="columns" storage-key="creditor-installments" :page-size="12" /></section>
      <section class="flex flex-col gap-3"><h2 class="text-lg font-semibold">Movimientos de Tesorería</h2><p class="text-xs text-muted">Borradores, anulados y eliminados se conservan para consulta. Solo los confirmados y pagados afectan el saldo del préstamo.</p><AsteriskTable :data="loan.payment_links" :columns="linksColumns" storage-key="creditor-payments" :page-size="12" /></section>
      <section class="flex flex-col gap-3"><h2 class="text-lg font-semibold">Historial de intereses</h2><p class="text-xs text-muted">Últimos 100 ajustes. Los intereses iniciales se muestran en las cuotas y en las condiciones originales.</p><AsteriskTable :data="loan.interest_events" :columns="eventsColumns" storage-key="creditor-interest-events" :page-size="12" /></section>
    </template>

    <UModal :open="confirmation !== null" :title="confirmation === 'activate' ? 'Registrar deuda' : 'Anular préstamo'" @update:open="value => { if (!value) confirmation = null }">
      <template #body><p>{{ confirmation === 'activate' ? loan?.origin === 'EXISTING_DEBT' ? 'Se registrará el capital pendiente y los intereses acordados como deuda previa. No se generará un ingreso de dinero.' : 'Se registrará el acuerdo y quedará pendiente de confirmar el ingreso del capital en caja o banco.' : 'Se conservará el historial y se retirará esta operación de la deuda activa. Si tiene movimientos de Tesorería vigentes, primero deberás anularlos.' }}</p></template>
      <template #footer><UButton label="Volver" variant="ghost" @click="() => { confirmation = null }" /><UButton :label="confirmation === 'activate' ? 'Registrar deuda' : 'Confirmar anulación'" :color="confirmation === 'activate' ? 'primary' : 'error'" :loading="busy" @click="action" /></template>
    </UModal>
    <UModal v-model:open="interestOpen" title="Agregar o ajustar intereses" description="El ajuste se aplica al saldo pendiente y conserva los pagos realizados." :ui="{ content: 'sm:max-w-2xl' }">
      <template #body><div class="flex flex-col gap-4">
        <div class="grid gap-4 sm:grid-cols-2"><UFormField label="Fecha de aplicación"><UInput v-model="interestForm.effective_date" type="date" class="w-full" /></UFormField><UFormField label="Forma de cálculo"><USelect v-model="interestForm.mode" :items="[{ label: 'Importe fijo (+ agregar / − reducir)', value: 'FIXED' }, { label: 'Tasa mensual sobre capital pendiente actual', value: 'OUTSTANDING_CAPITAL' }, { label: 'Tasa mensual sobre capital original', value: 'ORIGINAL_CAPITAL' }]" value-key="value" class="w-full" /></UFormField><UFormField :label="interestForm.mode === 'FIXED' ? 'Importe del ajuste' : 'Tasa mensual (%)'"><UInput v-model.number="interestForm.value" type="number" step="0.01" class="w-full" /></UFormField><UFormField v-if="interestForm.mode !== 'FIXED'" label="Meses del período"><UInput v-model.number="interestForm.months" type="number" min="1" max="120" class="w-full" /></UFormField><UFormField label="Motivo del ajuste" required class="sm:col-span-2"><UInput v-model="interestForm.description" maxlength="500" class="w-full" /></UFormField></div>
        <USwitch v-model="newInterestInstallment" label="Crear una cuota nueva solo por intereses" />
        <UFormField v-if="newInterestInstallment" label="Vencimiento de los intereses"><UInput v-model="newInterestDue" type="date" :min="interestForm.effective_date" class="w-full" /></UFormField>
        <UFormField v-else label="Distribuir entre estas cuotas"><USelectMenu v-model="interestForm.installment_ids" multiple :items="loan?.installments.filter((row: any) => row.pending > 0).map((row: any) => ({ label: `Cuota ${row.number} · pendiente ${money(row.pending)}`, value: row.id })) ?? []" value-key="value" class="w-full" /></UFormField>
        <p class="text-xs text-muted">La tasa usa la base indicada al momento del ajuste y los meses ingresados. La fecha registra a qué día corresponde; no reconstruye saldos históricos. Los intereses no se capitalizan.</p>
        <UButton label="Ver deuda recalculada" variant="outline" :loading="busy" @click="interest(true)" />
        <UAlert v-if="interestPreview" :title="`${money(interestPreview.before)} → ${money(interestPreview.after)}`" :description="`Ajuste de intereses: ${money(interestPreview.amount)}`" color="info" />
        <div v-if="interestPreview" class="flex max-h-48 flex-col gap-2 overflow-y-auto text-sm"><div v-for="row in interestPreview.distribution" :key="row.installment_id" class="flex flex-wrap justify-between gap-2 rounded border border-default p-2"><span>Cuota {{ row.number }}</span><span>Interés {{ money(row.before) }} → {{ money(row.after) }}</span></div></div>
      </div></template>
      <template #footer><UButton label="Cancelar" variant="ghost" @click="() => { interestOpen = false }" /><UButton label="Confirmar ajuste" :disabled="!interestPreview" :loading="busy" @click="interest(false)" /></template>
    </UModal>
    <UModal v-model:open="paymentOpen" :title="payForm.purpose === 'DISBURSEMENT' ? 'Ingreso del préstamo' : 'Pagar cuotas'" description="Se creará un borrador vinculado al préstamo para confirmar desde Tesorería." :ui="{ content: 'sm:max-w-3xl' }">
      <template #body><div class="flex flex-col gap-4">
        <div class="grid gap-4 sm:grid-cols-2"><UFormField label="Fecha"><UInput v-model="payForm.date" type="date" class="w-full" /></UFormField><UFormField label="Medio"><USelect v-model="payForm.payment_method" :items="[{ label: 'Transferencia bancaria', value: 'BANK_TRANSFER' }, { label: 'Efectivo', value: 'CASH' }]" value-key="value" class="w-full" /></UFormField><UFormField v-if="payForm.payment_method === 'BANK_TRANSFER'" label="Cuenta bancaria"><USelectMenu v-model="payForm.bank_account_id" :items="banks" value-key="value" class="w-full" /></UFormField><UFormField v-else label="Caja"><USelectMenu v-model="payForm.cash_box_id" :items="cash" value-key="value" class="w-full" /></UFormField><UFormField label="Cotización a moneda base (cuando corresponda)"><UInput v-model.number="payForm.exchange_rate" type="number" min="0.000001" step="0.000001" class="w-full" /></UFormField></div>
        <div v-if="payForm.purpose === 'REPAYMENT'" class="flex max-h-80 flex-col gap-3 overflow-y-auto">
          <div v-for="row in applications" :key="row.installment_id" class="grid grid-cols-1 gap-3 rounded-lg border border-default p-3 sm:grid-cols-3"><UCheckbox v-model="row.selected" :label="`Cuota ${row.number}`" /><UFormField label="Capital a pagar"><UInput v-model.number="row.capital" :disabled="!row.selected" type="number" min="0" :max="row.capital_max" step="0.01" class="w-full" /></UFormField><UFormField label="Interés a pagar"><UInput v-model.number="row.interest" :disabled="!row.selected" type="number" min="0" :max="row.interest_max" step="0.01" class="w-full" /></UFormField></div>
        </div>
        <p class="font-semibold">Total del movimiento: {{ money(payTotal) }}</p>
      </div></template>
      <template #footer><UButton label="Cancelar" variant="ghost" @click="() => { paymentOpen = false }" /><UButton label="Crear borrador en Tesorería" :disabled="payTotal <= 0 || (payForm.payment_method === 'BANK_TRANSFER' ? !payForm.bank_account_id : !payForm.cash_box_id)" :loading="busy" @click="payment" /></template>
    </UModal>
  </div>
</template>
