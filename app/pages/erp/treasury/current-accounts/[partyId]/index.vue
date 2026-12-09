<script setup lang="ts">
import AdvanceAvailabilityNotice from '~/modulos/erp/payments/components/AdvanceAvailabilityNotice.vue'
definePageMeta({ middleware: ['auth'] })

import { useCurrentAccounts } from '~/modulos/erp/current-accounts/composables/useCurrentAccounts'
import { ENTRY_TYPE_CONFIG } from '~/modulos/erp/current-accounts/columns'
import type { CurrentAccount, CurrentAccountCurrencyView, CurrentAccountEntry, UsdAccountStatement } from '~/modulos/erp/current-accounts/types/current-accounts.types'
import { getDisplayedEntryAmount, resolveEntrySide } from '~/modulos/erp/current-accounts/utils'

import CurrentAccountSummary from '~/components/current-account/CurrentAccountSummary.vue'
import CurrentAccountCurrencySwitch from '~/components/current-account/CurrentAccountCurrencySwitch.vue'
import CurrentAccountChart from '~/components/current-account/CurrentAccountChart.vue'
import CurrentAccountEntryTable from '~/components/current-account/CurrentAccountEntryTable.vue'
import CurrentAccountEntryDetailsModal from '~/components/current-account/CurrentAccountEntryDetailsModal.vue'
import CurrentAccountExport from '~/components/current-account/CurrentAccountExport.vue'
import AdjustBalanceModal from '~/components/current-account/AdjustBalanceModal.vue'
import CurrentAccountWithholdingModal from '~/components/current-account/CurrentAccountWithholdingModal.vue'
import ApplyExistingWithholdingsDialog from '~/components/current-account/ApplyExistingWithholdingsDialog.vue'
import SmallBalanceReconciliationDialog from '~/components/current-account/SmallBalanceReconciliationDialog.vue'
import { useCurrentAccountsService } from '~/modulos/erp/current-accounts/service/current-accounts.service'
import { useRoles } from '~/modulos/access-control/composables/useRoles'

const route = useRoute()
const router = useRouter()
const toast = useToast()
const { isOwnerOrAdmin } = useCompanyRole()
const { hasPermission } = useRoles()
const canLinkBalanceAdjustment = computed(() => isOwnerOrAdmin.value
  || ['treasury.current_accounts.create', 'payments.read', 'payments.update'].every(hasPermission))

const { statement, entries: storeEntries, loading, fetchStatement, fetchEntries } = useCurrentAccounts()

const partyId = route.params.partyId as string

const account = ref<CurrentAccount | null>(null)
const activeAccountTab = usePersistedViewTab('current-account-record', 'detail')
const accountTabs = [
  { label: 'Detalle de la cuenta', value: 'detail', slot: 'detail', icon: 'i-lucide-list' },
  { label: 'Análisis de la cuenta', value: 'analysis', slot: 'analysis', icon: 'i-lucide-chart-no-axes-combined' }
]

useBreadcrumbEntityLabel(
  `/erp/treasury/current-accounts/${partyId}`,
  computed(() => account.value?.party?.name)
)
const showAdjustBalance = ref(false)
const showWithholdingModal = ref(false)
const showApplyExistingWithholdings = ref(false)
const showSmallBalanceDialog = ref(false)
const showDeleteConfirmation = ref(false)
const deletingOpeningBalance = ref(false)
const pendingManualAdjustment = ref<any | null>(null)
const deletingManualAdjustment = ref(false)
const showDeleteAdjustmentConfirmation = ref(false)
const selectedEntry = ref<CurrentAccountEntry | null>(null)
const showEntryDetails = ref(false)
const currentAccountsService = useCurrentAccountsService()
const currencyView = ref<CurrentAccountCurrencyView>(route.query.moneda === 'USD' ? 'USD' : 'native')
const usdView = computed(() => currencyView.value === 'USD')
const nativeCurrency = computed(() => account.value?.currency_code ?? 'ARS')
const displayCurrency = computed(() => usdView.value ? 'USD' : nativeCurrency.value)
const usdStatement = shallowRef<UsdAccountStatement | null>(null)
const usdLoading = ref(false)
const usdError = ref(false)
let usdRequest = 0

async function loadUsdStatement() {
  const request = ++usdRequest
  usdLoading.value = true
  usdError.value = false
  try {
    const result = await currentAccountsService.getUsdStatement(partyId)
    if (request === usdRequest) usdStatement.value = result
  } catch {
    if (request === usdRequest) usdError.value = true
  } finally {
    if (request === usdRequest) usdLoading.value = false
  }
}

watch(usdView, (selected) => {
  if (selected && !usdStatement.value && !usdLoading.value) void loadUsdStatement()
})

function viewEntryDetails(entry: CurrentAccountEntry) {
  selectedEntry.value = entry
  showEntryDetails.value = true
}

function requestDeleteManualAdjustment(entry: any) {
  pendingManualAdjustment.value = entry
  showDeleteAdjustmentConfirmation.value = true
}

async function deleteManualAdjustment() {
  if (!pendingManualAdjustment.value || deletingManualAdjustment.value) return
  try {
    deletingManualAdjustment.value = true
    await currentAccountsService.deleteManualAdjustment(partyId, pendingManualAdjustment.value.id)
    showDeleteAdjustmentConfirmation.value = false
    pendingManualAdjustment.value = null
    await reloadAccount()
    toast.add({ title: 'Ajuste eliminado', description: 'El movimiento quedó en la papelera y el saldo fue recalculado.', color: 'success' })
  } catch (error: any) {
    toast.add({ title: 'No se pudo eliminar el ajuste', description: error?.data?.message ?? error.message, color: 'error' })
  } finally {
    deletingManualAdjustment.value = false
  }
}

const entries = computed<CurrentAccountEntry[]>(() => {
  const fromStatement = statement.value?.entries ?? []
  const fromStore = storeEntries.value ?? []
  const list = fromStatement.length > 0 ? fromStatement : fromStore
  return list
    .map((entry): CurrentAccountEntry => {
      if (entry.reference_type === 'order_invoice_replacement') {
        return { ...entry, type: 'ORDER_INVOICE_REPLACEMENT' }
      }
      if (entry.reference_type === 'order_invoice_replacement_reversal') {
        return { ...entry, type: 'ORDER_INVOICE_REPLACEMENT_REVERSAL' }
      }
      return entry
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
})

const balance = computed(() => Number(statement.value?.balance ?? 0))
const displayedBalance = computed(() => usdView.value ? usdStatement.value?.balance ?? null : balance.value)
const displayedEntries = computed(() => {
  if (!usdView.value) return entries.value
  const amounts = new Map(usdStatement.value?.entries.map(entry => [entry.id, entry]))
  return entries.value.map(entry => ({
    ...entry,
    display: amounts.get(entry.id) ?? { amount: null, balance_before: null, balance_after: null }
  }))
})
const displayedSelection = computed(() => displayedEntries.value.find(entry => entry.id === selectedEntry.value?.id) ?? null)
const usdWarning = computed(() => {
  const result = usdStatement.value
  if (!result) return ''
  const messages = []
  if (result.missing_rates) messages.push(`Movimientos sin cotización histórica: ${result.missing_rates}.`)
  if (result.unrepresented_balance) messages.push('Parte del saldo no está respaldada por los movimientos visibles.')
  return messages.join(' ')
})
const canDeleteOpeningBalance = computed(() =>
  entries.value.length === 1 && entries.value[0]?.type === 'OPENING_BALANCE'
)

async function reloadAccount() {
  usdRequest++
  usdStatement.value = null
  usdLoading.value = false
  await Promise.all([fetchStatement(partyId), fetchEntries(partyId)])
  if (statement.value?.account) account.value = statement.value.account
  if (usdView.value) await loadUsdStatement()
}

async function deleteOpeningBalance() {
  if (deletingOpeningBalance.value) return
  try {
    deletingOpeningBalance.value = true
    await currentAccountsService.deleteOpeningBalance(partyId)
    showDeleteConfirmation.value = false
    await reloadAccount()
    toast.add({ title: 'Saldo inicial eliminado', description: 'La cuenta quedó con saldo cero.', color: 'success' })
  } catch (error: any) {
    toast.add({ title: 'No se pudo eliminar', description: error?.data?.message ?? error.message, color: 'error' })
  } finally {
    deletingOpeningBalance.value = false
  }
}

const activeReplacementAmount = computed(() => {
  const replacements = displayedEntries.value
    .filter((e) => e.type === 'ORDER_INVOICE_REPLACEMENT')
    .reduce((sum, e) => sum + Number(getDisplayedEntryAmount(e) ?? 0), 0)
  const reversals = displayedEntries.value
    .filter((e) => e.type === 'ORDER_INVOICE_REPLACEMENT_REVERSAL')
    .reduce((sum, e) => sum + Number(getDisplayedEntryAmount(e) ?? 0), 0)
  return Math.max(0, replacements - reversals)
})

const totalDebit = computed(() =>
  displayedBalance.value === null ? null : Math.max(0,
    displayedEntries.value
      .filter((e) => e.type !== 'ORDER_INVOICE_REPLACEMENT_REVERSAL')
      .filter((e) => resolveEntrySide(e, account.value?.party_type ?? '') === 'debit')
      .reduce((sum, e) => sum + Number(getDisplayedEntryAmount(e) ?? 0), 0)
      - activeReplacementAmount.value
  )
)

const totalCredit = computed(() =>
  displayedBalance.value === null ? null : displayedEntries.value
    .filter((e) => e.type !== 'ORDER_INVOICE_REPLACEMENT')
    .filter((e) => resolveEntrySide(e, account.value?.party_type ?? '') === 'credit')
    .reduce((sum, e) => sum + Number(getDisplayedEntryAmount(e) ?? 0), 0)
)

const partyTypeLabel = computed(() => {
  const labels: Record<string, string> = {
    CUSTOMER: 'Cliente',
    SUPPLIER: 'Proveedor',
    EMPLOYEE: 'Empleado',
    PARTNER: 'Socio'
  }
  return labels[account.value?.party_type ?? ''] ?? account.value?.party_type ?? ''
})

onMounted(async () => {
  try {
    await reloadAccount()
  } catch (e: any) {
    toast.add({ title: 'Error al cargar cuenta', color: 'error', icon: 'i-lucide-alert-circle' })
    router.push('/erp/treasury/current-accounts')
  }
})

const goBack = () => {
  router.push({ path: '/erp/treasury/current-accounts', query: usdView.value ? { moneda: 'USD' } : {} })
}

const nuevoMovimientoItems = computed(() => {
  const partyType = account.value?.party_type

  if (partyType === 'CUSTOMER') {
    return [
      {
        label: 'Venta',
        icon: 'i-lucide-receipt',
        onSelect() {
          router.push(`/erp/sales/new?party_id=${partyId}`)
        }
      },
      {
        label: 'Cobro',
        icon: 'i-lucide-wallet',
        onSelect() {
          router.push(`/erp/treasury/payments/create?party_id=${partyId}`)
        }
      },
    ]
  }

  if (partyType === 'SUPPLIER') {
    return [
      {
        label: 'Compra',
        icon: 'i-lucide-shopping-cart',
        onSelect() {
          router.push(`/erp/purchases/purchases-documents/new?party_id=${partyId}`)
        }
      },
      {
        label: 'Pago',
        icon: 'i-lucide-wallet',
        onSelect() {
          router.push(`/erp/treasury/payments/create?party_id=${partyId}`)
        }
      },
    ]
  }

  return []
})

const accountActionItems = computed(() => [
  [
    ...(account.value && ['CUSTOMER', 'SUPPLIER'].includes(account.value.party_type)
      && (isOwnerOrAdmin.value || hasPermission('payments.update'))
      ? [{
          label: 'Cerrar diferencias de comprobantes',
          description: 'Ajustá saldos iniciales, facturas y órdenes de venta',
          icon: 'i-lucide-circle-dollar-sign',
          onSelect: () => { showSmallBalanceDialog.value = true },
        }]
      : []),
    ...(account.value && ['CUSTOMER', 'SUPPLIER', 'SERVICE_PROVIDER', 'UTILITY', 'FINANCIAL', 'TAX_AUTHORITY'].includes(account.value.party_type)
      ? [{
          label: 'Registrar retención',
          description: 'Impacta la cuenta corriente y el registro fiscal, sin crear un pago',
          icon: 'i-lucide-hand-coins',
          onSelect: () => { showWithholdingModal.value = true },
        }]
      : []),
    ...(account.value && ['CUSTOMER', 'SUPPLIER'].includes(account.value.party_type)
      && (isOwnerOrAdmin.value || hasPermission('treasury.current_accounts.create'))
      ? [{
          label: 'Imputar retenciones existentes',
          description: 'Aplicá retenciones ya registradas a facturas o saldos iniciales pendientes',
          icon: 'i-lucide-list-checks',
          onSelect: () => { showApplyExistingWithholdings.value = true },
        }]
      : []),
    {
      label: 'Registrar ajuste de saldo',
      description: 'Agrega un movimiento sin modificar el historial',
      icon: 'i-lucide-scale',
      onSelect: () => { showAdjustBalance.value = true },
    },
  ],
  ...(canDeleteOpeningBalance.value
    ? [[{
        label: 'Eliminar saldo inicial',
        description: 'Disponible porque es el único movimiento',
        icon: 'i-lucide-trash-2',
        color: 'error' as const,
        onSelect: () => { showDeleteConfirmation.value = true },
      }]]
    : []),
])
</script>

<template>
  <UPage class="mx-auto w-full max-w-[1600px] px-4 pb-10 sm:px-6">
    <AppPageHeader
      :title="account?.party?.name ?? 'Cuenta corriente'"
      :description="`Estado de cuenta · ${partyTypeLabel}`"
    >
      <template #links>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <CurrentAccountExport
            icon-only
            :entries="displayedEntries"
            :account="account"
            :party-type-label="partyTypeLabel"
            :currency-code="displayCurrency"
            :projected="usdView"
            :display-balance="displayedBalance"
            :disabled="usdView && (usdLoading || usdError || !usdStatement)"
          />
          <UDropdownMenu :items="accountActionItems">
            <UButton
              label="Acciones de cuenta"
              icon="i-lucide-ellipsis"
              variant="outline"
              trailing-icon="i-lucide-chevron-down"
              size="sm"
              class="h-7"
            />
          </UDropdownMenu>
          <UDropdownMenu :items="nuevoMovimientoItems">
            <ShortcutButton
              data-global-create-shortcut
              label="Nuevo movimiento"
              icon="i-heroicons-plus"
              color="primary"
              variant="solid"
              size="sm"
              class="h-7"
              :shortcut-keys="['Alt', 'N']"
            />
          </UDropdownMenu>
          <UButton label="Volver" icon="i-lucide-arrow-left" variant="ghost" size="sm" class="h-7" @click="goBack" />
        </div>
      </template>
    </AppPageHeader>

    <section aria-label="Resumen de la cuenta" class="flex flex-col gap-2.5 py-3">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span v-if="usdView && usdLoading" role="status" class="text-xs text-muted">Calculando saldos en dólares…</span>
        <CurrentAccountCurrencySwitch v-model="currencyView" :native-code="nativeCurrency" class="ml-auto" />
      </div>
      <UAlert v-if="usdView && usdError" color="error" variant="soft" title="No se pudo cargar la vista en dólares">
        <template #actions>
          <UButton size="xs" variant="ghost" label="Reintentar" @click="loadUsdStatement" />
        </template>
      </UAlert>
      <UAlert v-else-if="usdView && usdWarning" color="warning" variant="soft" title="El saldo en dólares no está disponible" :description="usdWarning" />

      <CurrentAccountSummary
        compact
        :balance="displayedBalance"
        :total-debit="totalDebit"
        :total-credit="totalCredit"
        :party-type="account?.party_type"
        :party-type-label="partyTypeLabel"
        :currency-code="displayCurrency"
        :account-count="entries.length"
      />
    </section>

    <AdvanceAvailabilityNotice v-if="account" :party-id="String(route.params.partyId)" :type="account.party_type === 'CUSTOMER' ? 'COLLECTION' : 'PAYMENT'" include-unassigned-payments @resolved="reloadAccount" />

    <UTabs
      v-model="activeAccountTab"
      :items="accountTabs"
      variant="link"
      :ui="{ trigger: 'cursor-pointer' }"
      class="w-full"
    >
      <template #detail>
        <div class="space-y-4 pt-4">
          <div>
            <p class="text-base font-semibold">Detalle de la cuenta</p>
            <p class="text-sm text-muted">Consultá, filtrá y ordená todos los movimientos</p>
          </div>

          <CurrentAccountEntryTable
            v-if="account"
            :entries="displayedEntries"
            :loading="loading || (usdView && usdLoading)"
            :currency-code="displayCurrency"
            :projected="usdView"
            :party-type="account.party_type"
            :on-view-details="viewEntryDetails"
            :can-delete-manual-adjustments="isOwnerOrAdmin"
            :on-delete-manual-adjustment="requestDeleteManualAdjustment"
          />
        </div>
      </template>

      <template #analysis>
        <div class="space-y-4 pt-4">
          <div>
            <p class="text-base font-semibold">Análisis de la cuenta</p>
            <p class="text-sm text-muted">Evolución y composición de los movimientos</p>
          </div>

          <CurrentAccountChart
            v-if="displayedBalance !== null"
            :entries="displayedEntries"
            :balance="displayedBalance"
            :party-type="account?.party_type"
            :currency-code="displayCurrency"
            :projected="usdView"
          />
        </div>
      </template>
    </UTabs>

    <AdjustBalanceModal
      v-if="account"
      v-model:open="showAdjustBalance"
      :account="account"
      :balance="balance"
      :can-associate="['CUSTOMER', 'SUPPLIER'].includes(account.party_type) && canLinkBalanceAdjustment"
      @saved="reloadAccount"
    />

    <CurrentAccountWithholdingModal
      v-if="account && ['CUSTOMER', 'SUPPLIER', 'SERVICE_PROVIDER', 'UTILITY', 'FINANCIAL', 'TAX_AUTHORITY'].includes(account.party_type)"
      v-model:open="showWithholdingModal"
      :account="account"
      :balance="balance"
      @saved="reloadAccount"
    />

    <ApplyExistingWithholdingsDialog
      v-if="account && ['CUSTOMER', 'SUPPLIER'].includes(account.party_type)"
      v-model:open="showApplyExistingWithholdings"
      :party-id="partyId"
      :party-name="account.party?.name"
      :party-type="account.party_type"
      @saved="reloadAccount"
    />

    <SmallBalanceReconciliationDialog
      v-if="account && ['CUSTOMER', 'SUPPLIER'].includes(account.party_type)"
      v-model:open="showSmallBalanceDialog"
      :party-id="partyId"
      :party-name="account.party?.name"
      :can-configure="isOwnerOrAdmin"
      @saved="reloadAccount"
    />

    <CurrentAccountEntryDetailsModal
      v-model:open="showEntryDetails"
      :entry="displayedSelection"
      :party-name="account?.party?.name"
      :base-currency="displayCurrency"
    />

    <UModal
      v-model:open="showDeleteConfirmation"
      title="Eliminar saldo inicial"
      description="Esta acción dejará la cuenta corriente con saldo cero."
      :ui="{ content: 'w-[calc(100vw-2rem)] max-w-lg' }"
    >
      <template #body>
        <div class="rounded-xl border border-warning/30 bg-warning/5 p-4">
          <p class="font-medium">{{ account?.party?.name }}</p>
          <p class="mt-1 text-sm text-muted">
            Se eliminará el único movimiento de saldo inicial. Esta opción deja de estar disponible cuando la cuenta registra otro movimiento.
          </p>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton label="Cancelar" variant="ghost" :disabled="deletingOpeningBalance" @click="() => { showDeleteConfirmation = false }" />
          <UButton
            label="Eliminar saldo inicial"
            icon="i-lucide-trash-2"
            color="error"
            :loading="deletingOpeningBalance"
            :disabled="deletingOpeningBalance"
            @click="deleteOpeningBalance"
          />
        </div>
      </template>
    </UModal>

    <UModal
      v-model:open="showDeleteAdjustmentConfirmation"
      title="Eliminar ajuste manual"
      description="El movimiento se conservará en la papelera y se recalculará el saldo de la cuenta."
      :ui="{ content: 'w-[calc(100vw-2rem)] max-w-lg' }"
    >
      <template #body>
        <div class="rounded-xl border border-warning/30 bg-warning/5 p-4">
          <p class="font-medium">{{ account?.party?.name }}</p>
          <p class="mt-1 text-sm text-muted">
            {{ pendingManualAdjustment?.description || 'Ajuste manual' }} · {{ pendingManualAdjustment?.date ? new Date(pendingManualAdjustment.date).toLocaleDateString('es-AR') : '' }}
          </p>
          <p class="mt-2 text-sm">Si el ajuste está vinculado a un comprobante, se restituirá el pendiente correspondiente.</p>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton label="Cancelar" variant="ghost" :disabled="deletingManualAdjustment" @click="() => { showDeleteAdjustmentConfirmation = false }" />
          <UButton label="Eliminar ajuste" icon="i-lucide-trash-2" color="error" :loading="deletingManualAdjustment" :disabled="deletingManualAdjustment" @click="deleteManualAdjustment" />
        </div>
      </template>
    </UModal>
  </UPage>
</template>
