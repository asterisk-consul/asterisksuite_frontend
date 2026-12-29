<script setup lang="ts">
import { useCreditorsService, creditorMoney } from '~/modulos/erp/creditors/creditors.service'
import { useBankAccounts } from '~/modulos/erp/bank-accounts/composables/useBankAccounts'
import { useCashBoxes } from '~/modulos/erp/cash-boxes/composables/useCashBoxes'
import { useAccountsStore } from '~/modulos/contabilidad/store/accounts.store'

type Purpose = 'REPAYMENT' | 'DISBURSEMENT'
type Application = {
  installment_id: string
  number: number
  due_date: string
  selected: boolean
  capital: number
  interest: number
  capital_max: number
  interest_max: number
}

const service = useCreditorsService()
const router = useRouter()
const toast = useToast()
const props = defineProps<{
  operationType: 'PAYMENT' | 'COLLECTION'
  canCreateMovement: boolean
  date: string
  accountId?: string
  currencyCode: string
  exchangeRate?: number | null
}>()

const { bankAccounts, init: initBanks } = useBankAccounts()
const { cashBoxes, init: initCash } = useCashBoxes()
const accountsStore = useAccountsStore()
const accountingAccountOptions = computed(() => accountsStore.activeItems.map(account => ({ label: `${account.code} — ${account.name}`, value: account.id })))

const search = ref('')
const page = ref(1)
const total = ref(0)
const rows = ref<Array<{
  id: string
  name: string
  party: { name: string }
  currency_code: string
  debt_total: number
  paid_amount: number
  pending_amount: number
  capital_amount: number | string
}>>([])
const listLoading = ref(false)
const listError = ref('')
let listSequence = 0

const paymentOpen = ref(false)
const loanLoading = ref(false)
const saving = ref(false)
const selectedLoan = ref<any>(null)
const purpose = ref<Purpose>('REPAYMENT')
const applications = ref<Application[]>([])
const applicationMonth = ref(new Date().toLocaleDateString('en-CA').slice(0, 7))
const payForm = reactive({
  request_key: '',
  date: props.date || today(),
  payment_method: 'BANK_TRANSFER',
  currency_code: '',
  bank_account_id: '',
  cash_box_id: '',
  account_id: '',
  exchange_rate: undefined as number | undefined,
})

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / 25)))
const applicationMonthItems = computed(() => {
  const months = new Set(applications.value.map(row => String(row.due_date).slice(0, 7)).filter(value => /^\d{4}-\d{2}$/.test(value)))
  months.add(new Date().toLocaleDateString('en-CA').slice(0, 7))
  return [
    { label: 'Todos los meses', value: 'ALL' },
    ...[...months].sort().map(value => {
      const label = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}-01T00:00:00Z`))
      return { label: label.charAt(0).toLocaleUpperCase('es-AR') + label.slice(1), value }
    }),
  ]
})
const monthApplications = computed(() => applicationMonth.value === 'ALL'
  ? applications.value
  : applications.value.filter(row => String(row.due_date).slice(0, 7) === applicationMonth.value))
const paymentFunds = computed(() => payForm.payment_method === 'BANK_TRANSFER' ? bankAccounts.value : cashBoxes.value)
const paymentCurrencyItems = computed(() => [...new Set(paymentFunds.value
  .filter(row => row.active)
  .map(row => String(row.currency_code).toUpperCase()))]
  .sort()
  .map(code => ({ label: code, value: code })))
const banks = computed(() => bankAccounts.value
  .filter(row => row.active && String(row.currency_code).toUpperCase() === payForm.currency_code.toUpperCase())
  .map(row => ({ label: `${row.name} · ${row.bank_name}`, value: row.id })))
const cash = computed(() => cashBoxes.value
  .filter(row => row.active && String(row.currency_code).toUpperCase() === payForm.currency_code.toUpperCase())
  .map(row => ({ label: row.name, value: row.id })))
const selectedAccountingAccount = computed({
  get: () => accountingAccountOptions.value.find(option => option.value === payForm.account_id) ?? undefined,
  set: (option: any) => { payForm.account_id = option?.value ?? '' },
})
const crossCurrency = computed(() => Boolean(selectedLoan.value
  && payForm.currency_code
  && payForm.currency_code.toUpperCase() !== selectedLoan.value.currency_code.toUpperCase()))
const supportedCurrencyPair = computed(() => Boolean(selectedLoan.value
  && ['ARS', 'USD'].includes(selectedLoan.value.currency_code.toUpperCase())
  && ['ARS', 'USD'].includes(payForm.currency_code.toUpperCase())))
const amountInLoanCurrency = computed(() => purpose.value === 'DISBURSEMENT'
  ? Number(selectedLoan.value?.capital_amount ?? 0)
  : Math.round(applications.value.filter(row => row.selected)
      .reduce((sum, row) => sum + Number(row.capital || 0) + Number(row.interest || 0), 0) * 100) / 100)
const payTotal = computed(() => {
  if (!selectedLoan.value) return 0
  if (!crossCurrency.value) return amountInLoanCurrency.value
  if (!supportedCurrencyPair.value) return 0
  const quote = Number(payForm.exchange_rate)
  if (!Number.isFinite(quote) || quote <= 0) return 0
  const loanCurrency = selectedLoan.value.currency_code.toUpperCase()
  const paymentCurrency = payForm.currency_code.toUpperCase()
  const amount = loanCurrency === 'USD' && paymentCurrency === 'ARS'
    ? amountInLoanCurrency.value * quote
    : amountInLoanCurrency.value / quote
  return Math.round((amount + Number.EPSILON) * 100) / 100
})
const hasValidApplications = computed(() => {
  if (purpose.value === 'DISBURSEMENT') return true
  const selected = applications.value.filter(row => row.selected)
  return selected.length > 0 && selected.every(row => Number.isFinite(Number(row.capital))
    && Number.isFinite(Number(row.interest))
    && Number(row.capital) >= 0
    && Number(row.interest) >= 0
    && Number(row.capital) <= row.capital_max
    && Number(row.interest) <= row.interest_max
    && Number(row.capital) + Number(row.interest) > 0)
})
const hasSelectedFund = computed(() => payForm.payment_method === 'BANK_TRANSFER'
  ? Boolean(payForm.bank_account_id)
  : Boolean(payForm.cash_box_id))
const canSubmit = computed(() => props.canCreateMovement
  && Boolean(payForm.date)
  && !loanLoading.value
  && payTotal.value > 0
  && hasSelectedFund.value
  && hasValidApplications.value
  && (!crossCurrency.value || (supportedCurrencyPair.value && Number(payForm.exchange_rate) > 0)))

function money(value: unknown, currency = selectedLoan.value?.currency_code ?? 'ARS') {
  return creditorMoney(value, currency)
}

function formatDate(value?: string | null) {
  if (!value) return '—'
  const [year, month, day] = String(value).slice(0, 10).split('-')
  return year && month && day ? `${day}/${month}/${year}` : '—'
}

async function loadLoans() {
  const sequence = ++listSequence
  listLoading.value = true
  listError.value = ''
  try {
    const result = await service.list({ page: page.value, search: search.value.trim(), operation_type: props.operationType })
    if (sequence !== listSequence) return
    total.value = Number(result.total ?? 0)
    if (page.value > pageCount.value) {
      page.value = pageCount.value
      return
    }
    rows.value = result.rows ?? []
  } catch (error: any) {
    if (sequence === listSequence) listError.value = error?.data?.message ?? 'No se pudieron cargar los saldos de acreedores.'
  } finally {
    if (sequence === listSequence) listLoading.value = false
  }
}

function ensurePaymentCurrency() {
  if (!paymentCurrencyItems.value.some(item => item.value === payForm.currency_code.toUpperCase())) {
    payForm.currency_code = paymentCurrencyItems.value[0]?.value ?? ''
  }
}

watch(search, (value, _, onCleanup) => {
  listSequence++
  listLoading.value = true
  listError.value = ''
  const timer = setTimeout(() => {
    if (page.value === 1) void loadLoans()
    else page.value = 1
  }, value.trim() ? 300 : 0)
  onCleanup(() => clearTimeout(timer))
})
watch(page, loadLoans, { immediate: true })
onBeforeUnmount(() => { listSequence++ })
watch(() => payForm.payment_method, () => {
  payForm.bank_account_id = ''
  payForm.cash_box_id = ''
  ensurePaymentCurrency()
})
watch(() => payForm.currency_code, () => {
  payForm.bank_account_id = ''
  payForm.cash_box_id = ''
})

async function openPayment(loanId: string, nextPurpose: Purpose) {
  if (!props.canCreateMovement || loanLoading.value || saving.value) return
  purpose.value = nextPurpose
  selectedLoan.value = null
  applications.value = []
  Object.assign(payForm, {
    request_key: crypto.randomUUID(),
    date: props.date || today(),
    payment_method: 'BANK_TRANSFER',
    currency_code: '',
    bank_account_id: '',
    cash_box_id: '',
    account_id: props.accountId || '',
    exchange_rate: props.exchangeRate ?? undefined,
  })
  paymentOpen.value = true
  loanLoading.value = true
  try {
    const [loan] = await Promise.all([
      service.get(loanId),
      initBanks(),
      initCash(),
      accountsStore.fetchAll(),
    ])
    selectedLoan.value = loan
    payForm.currency_code = props.currencyCode.toUpperCase()
    if (!paymentCurrencyItems.value.some(item => item.value === payForm.currency_code)) {
      payForm.currency_code = String(loan.currency_code).toUpperCase()
    }
    applications.value = (loan.installments ?? [])
      .filter((row: any) => Number(row.pending) > 0)
      .map((row: any) => ({
        installment_id: row.id,
        number: row.number,
        due_date: row.due_date,
        selected: false,
        capital: Number(row.capital_pending),
        interest: Number(row.interest_pending),
        capital_max: Number(row.capital_pending),
        interest_max: Number(row.interest_pending),
      }))
    applicationMonth.value = new Date().toLocaleDateString('en-CA').slice(0, 7)
    ensurePaymentCurrency()
  } catch (error: any) {
    paymentOpen.value = false
    toast.add({ title: 'No se pudo preparar el movimiento', description: error?.data?.message ?? error?.message, color: 'error' })
  } finally {
    loanLoading.value = false
  }
}

function toggleAllApplications() {
  const selectAll = monthApplications.value.some(row => !row.selected)
  for (const row of monthApplications.value) row.selected = selectAll
}

async function submitPayment() {
  if (!selectedLoan.value || !canSubmit.value || saving.value) return
  saving.value = true
  try {
    const payment = await service.payment(selectedLoan.value.id, {
      request_key: payForm.request_key,
      purpose: purpose.value,
      date: payForm.date,
      payment_method: payForm.payment_method,
      currency_code: payForm.currency_code,
      bank_account_id: payForm.payment_method === 'BANK_TRANSFER' ? payForm.bank_account_id || undefined : undefined,
      cash_box_id: payForm.payment_method === 'CASH' ? payForm.cash_box_id || undefined : undefined,
      account_id: payForm.account_id || undefined,
      exchange_rate: crossCurrency.value ? Number(payForm.exchange_rate) : undefined,
      allocations: purpose.value === 'DISBURSEMENT' ? [] : applications.value
        .filter(row => row.selected)
        .map(row => ({ installment_id: row.installment_id, capital: Number(row.capital), interest: Number(row.interest) })),
    })
    paymentOpen.value = false
    await router.push(`/erp/treasury/payments/${payment.id}`)
  } catch (error: any) {
    toast.add({ title: 'No se pudo crear el movimiento', description: error?.data?.message ?? error?.message, color: 'error' })
  } finally {
    saving.value = false
  }
}

</script>

<template>
  <section class="flex min-w-0 flex-col gap-3 rounded-xl border border-default p-3 sm:p-4">
    <div class="flex flex-wrap items-center gap-2">
      <h4 class="font-semibold">{{ operationType === 'PAYMENT' ? 'Préstamos con saldo pendiente' : 'Ingresos de préstamos pendientes' }}</h4>
      <UBadge v-if="!listLoading && !listError" :label="String(total)" color="neutral" variant="soft" size="xs" />
      <UBadge v-if="!canCreateMovement" label="Solo consulta" color="neutral" variant="outline" size="xs" />
    </div>
    <UInput
      v-model="search"
      class="w-full"
      icon="i-lucide-search"
      placeholder="Buscar por acreedor o descripción del préstamo..."
      size="sm"
      :loading="listLoading"
      @keydown.enter.prevent
    />

    <UAlert v-if="listError" color="error" variant="soft" :title="listError">
      <template #actions>
        <UButton label="Reintentar" variant="outline" size="xs" @click="loadLoans" />
      </template>
    </UAlert>
    <div v-else-if="listLoading" class="py-8 text-center text-sm text-muted" role="status">Cargando préstamos…</div>
    <div v-else-if="rows.length" class="max-h-[26rem] space-y-1.5 overflow-y-auto pr-1">
      <article
        v-for="loan in rows"
        :key="loan.id"
        class="flex flex-col gap-2 rounded-lg border border-default px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="flex min-w-0 items-start gap-3">
          <div class="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
            <UIcon name="i-lucide-landmark" class="size-4 text-primary" />
          </div>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <UBadge label="Acreedor" color="primary" variant="subtle" size="xs" />
              <p class="break-words text-sm font-semibold">{{ loan.party.name }}</p>
            </div>
            <p class="break-words text-sm">{{ loan.name }}</p>
            <p v-if="operationType === 'PAYMENT'" class="mt-0.5 text-xs text-muted">
              Total {{ money(loan.debt_total, loan.currency_code) }} · Pagado {{ money(loan.paid_amount, loan.currency_code) }}
            </p>
          </div>
        </div>
        <div class="flex items-center justify-between gap-3 border-t border-default/70 pt-2 sm:justify-end sm:border-0 sm:pt-0">
          <div class="sm:text-right">
            <p class="text-xs text-muted">{{ operationType === 'PAYMENT' ? 'Saldo a devolver' : 'Importe del ingreso' }} · {{ loan.currency_code }}</p>
            <p class="font-semibold text-warning">{{ money(operationType === 'PAYMENT' ? loan.pending_amount : loan.capital_amount, loan.currency_code) }}</p>
          </div>
          <UButton
            v-if="canCreateMovement"
            :label="operationType === 'PAYMENT' ? 'Pagar cuotas' : 'Registrar ingreso'"
            :icon="operationType === 'PAYMENT' ? 'i-lucide-wallet-cards' : 'i-lucide-arrow-down-left'"
            size="sm"
            :disabled="loanLoading || saving"
            @click="openPayment(loan.id, operationType === 'PAYMENT' ? 'REPAYMENT' : 'DISBURSEMENT')"
          />
        </div>
      </article>
    </div>
    <div v-else class="rounded-lg border border-dashed border-default px-4 py-8 text-center text-sm text-muted">
      {{ search.trim() ? 'No se encontraron préstamos con esa búsqueda.' : operationType === 'PAYMENT' ? 'No hay préstamos con cuotas pendientes.' : 'No hay préstamos pendientes de ingreso.' }}
    </div>
    <div v-if="!listError && !listLoading && pageCount > 1" class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
      <span>Página {{ page }} de {{ pageCount }}</span>
      <div class="flex gap-2">
        <UButton label="Anterior" icon="i-lucide-chevron-left" variant="ghost" size="xs" :disabled="page <= 1" @click="page--" />
        <UButton label="Siguiente" trailing-icon="i-lucide-chevron-right" variant="ghost" size="xs" :disabled="page >= pageCount" @click="page++" />
      </div>
    </div>
  </section>

  <UModal
    v-model:open="paymentOpen"
    :title="purpose === 'DISBURSEMENT' ? 'Registrar ingreso del préstamo' : 'Pagar cuotas del acreedor'"
    description="El movimiento se vincula al préstamo y no se aplica a la cuenta corriente comercial ni a facturas."
    :ui="{ content: 'sm:max-w-3xl' }"
  >
    <template #body>
      <div v-if="loanLoading" class="py-8 text-center text-sm text-muted">Cargando cuotas y saldos…</div>
      <div v-else-if="selectedLoan" class="flex max-h-[70vh] flex-col gap-4 overflow-y-auto pr-1">
        <div class="rounded-lg border border-default bg-elevated/30 p-3">
          <p class="font-semibold">{{ selectedLoan.name }}</p>
          <p class="text-sm text-muted">{{ selectedLoan.party?.name }} · {{ selectedLoan.currency_code }}</p>
          <p v-if="purpose === 'REPAYMENT'" class="mt-2 text-sm">
            Capital pendiente {{ money(selectedLoan.capital_pending) }} · Interés pendiente {{ money(selectedLoan.interest_pending) }} ·
            <strong>Saldo total {{ money(selectedLoan.total_pending) }}</strong>
          </p>
          <p v-else class="mt-2 text-sm">Ingreso acordado <strong>{{ money(selectedLoan.capital_amount) }}</strong></p>
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <UFormField label="Fecha del movimiento">
            <UInput v-model="payForm.date" type="date" class="w-full" />
          </UFormField>
          <UFormField label="Medio">
            <USelect v-model="payForm.payment_method" :items="[{ label: 'Transferencia bancaria', value: 'BANK_TRANSFER' }, { label: 'Efectivo', value: 'CASH' }]" value-key="value" class="w-full" />
          </UFormField>
          <UFormField label="Moneda del fondo">
            <USelect v-model="payForm.currency_code" :items="paymentCurrencyItems" value-key="value" class="w-full" />
          </UFormField>
          <UFormField v-if="payForm.payment_method === 'BANK_TRANSFER'" label="Cuenta bancaria">
            <USelectMenu v-model="payForm.bank_account_id" :items="banks" value-key="value" class="w-full" />
          </UFormField>
          <UFormField v-else label="Caja">
            <USelectMenu v-model="payForm.cash_box_id" :items="cash" value-key="value" class="w-full" />
          </UFormField>
          <UFormField label="Cuenta contable (opcional)">
            <USelectMenu v-model="selectedAccountingAccount" :items="accountingAccountOptions" placeholder="Sin asignar" searchable clearable class="w-full" />
          </UFormField>
          <UFormField v-if="crossCurrency && supportedCurrencyPair" label="Cotización ARS por USD" required>
            <UInput v-model.number="payForm.exchange_rate" type="number" min="0.000001" step="0.000001" class="w-full" />
            <p class="mt-1 text-xs text-muted">La conversión cambia el importe de caja o banco, sin modificar la aplicación a las cuotas.</p>
          </UFormField>
        </div>

        <UAlert
          v-if="crossCurrency && !supportedCurrencyPair"
          color="warning"
          variant="soft"
          title="Conversión no disponible"
          description="La conversión entre monedas diferentes está disponible para ARS y USD. Elegí un fondo en la moneda del préstamo para otras monedas."
        />

        <div v-if="purpose === 'REPAYMENT'" class="flex flex-col gap-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p class="font-medium">Aplicación por cuota</p>
              <p class="text-xs text-muted">Se muestran primero las cuotas del mes actual; podés elegir otro mes o todos los vencimientos. {{ applications.filter(row => row.selected).length }} seleccionadas.</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <USelect v-model="applicationMonth" :items="applicationMonthItems" value-key="value" size="sm" class="min-w-44" aria-label="Mes de vencimiento" />
              <UButton
                :label="monthApplications.some(row => !row.selected) ? 'Seleccionar visibles' : 'Limpiar visibles'"
                size="xs"
                variant="outline"
                :disabled="monthApplications.length === 0"
                @click="toggleAllApplications"
              />
            </div>
          </div>
          <div v-if="monthApplications.length" class="flex max-h-72 flex-col gap-2 overflow-y-auto">
            <div v-for="row in monthApplications" :key="row.installment_id" class="grid grid-cols-1 gap-2 rounded-lg border border-default p-3 sm:grid-cols-[minmax(7rem,1fr)_1fr_1fr] sm:items-end">
              <div>
                <UCheckbox v-model="row.selected" :label="`Cuota ${row.number}`" />
                <p class="mt-1 text-xs text-muted">Vence {{ formatDate(row.due_date) }}</p>
                <p class="text-xs text-muted">Saldo {{ money(row.capital_max + row.interest_max) }}</p>
              </div>
              <UFormField :label="`Capital (${selectedLoan.currency_code})`">
                <UInput v-model.number="row.capital" :disabled="!row.selected" type="number" min="0" :max="row.capital_max" step="0.01" class="w-full" />
              </UFormField>
              <UFormField :label="`Interés (${selectedLoan.currency_code})`">
                <UInput v-model.number="row.interest" :disabled="!row.selected" type="number" min="0" :max="row.interest_max" step="0.01" class="w-full" />
              </UFormField>
            </div>
          </div>
          <p v-else class="rounded border border-dashed border-default p-4 text-center text-sm text-muted">{{ applications.length ? 'No hay cuotas pendientes en este mes. Elegí otro mes o Todos los meses.' : 'No hay cuotas pendientes para aplicar.' }}</p>
        </div>

        <div class="grid gap-3 rounded-lg border border-default bg-elevated/30 p-3 sm:grid-cols-2">
          <div>
            <p class="text-xs text-muted">{{ purpose === 'REPAYMENT' ? 'Aplicado al préstamo' : 'Ingreso acordado' }} · {{ selectedLoan.currency_code }}</p>
            <p class="text-lg font-semibold">{{ money(amountInLoanCurrency, selectedLoan.currency_code) }}</p>
          </div>
          <div class="sm:text-right">
            <p class="text-xs text-muted">{{ purpose === 'REPAYMENT' ? 'Egreso' : 'Ingreso' }} en caja o banco · {{ payForm.currency_code || '—' }}</p>
            <p class="text-lg font-semibold">{{ money(payTotal, payForm.currency_code || selectedLoan.currency_code) }}</p>
          </div>
        </div>
      </div>
    </template>
    <template #footer>
      <UButton label="Cancelar" variant="ghost" :disabled="saving" @click="paymentOpen = false" />
      <UButton
        :label="purpose === 'DISBURSEMENT' ? 'Crear cobro' : 'Crear pago'"
        icon="i-lucide-landmark"
        :disabled="!canSubmit"
        :loading="saving"
        @click="submitPayment"
      />
    </template>
  </UModal>
</template>
