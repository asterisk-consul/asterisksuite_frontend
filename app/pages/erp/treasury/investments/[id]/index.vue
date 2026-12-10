<script setup lang="ts">
import { useFinancialInvestmentsService } from '~/modulos/erp/financial-investments/financial-investments.service'
import { useBankAccounts } from '~/modulos/erp/bank-accounts/composables/useBankAccounts'
import { useBankConcepts } from '~/modulos/erp/bank-concepts/composable/useBankConcepts'
import { useBankAccountsService } from '~/modulos/erp/bank-accounts/service/bank-accounts.service'
import { useCompanyRole } from '~/composables/useCompanyRole'
definePageMeta({ middleware: ['auth'] })
const route = useRoute(); const service = useFinancialInvestmentsService(); const toast = useToast()
const { bankAccounts, init: initBanks } = useBankAccounts()
const { isOwnerOrAdmin } = useCompanyRole()
const bankConcepts = useBankConcepts()
const row = ref<any>(null); const loading = ref(true); const valuationOpen = ref(false); const settleOpen = ref(false); const redeemOpen = ref(false); const cancelOpen = ref(false); const saving = ref(false)
const suggestionLoading = ref(false); const bankAccountService = useBankAccountsService()
const today = () => new Date().toISOString().slice(0, 10)
const valuation = reactive({ valuation_date: today(), unit_value: null as number | null, notes: '' })
const settlement = reactive<any>({ mode: 'CREDIT_ALL', date: today(), actual_amount: null, bank_account_id: '', new_annual_nominal_rate: null, new_maturity_date: '', reference: '', notes: '', charges: [] })
const redemption = reactive<any>({ date: today(), units: null, credited_amount: null, bank_account_id: '', reference: '', notes: '', charges: [] })
const detailTab = ref('overview')
const money = (value: any, currency = row.value?.currency_code || 'ARS') => new Intl.NumberFormat('es-AR', { style: 'currency', currency }).format(Number(value || 0))
const dateLabel = (value?: string) => value ? new Date(value).toLocaleDateString('es-AR', { timeZone: 'UTC' }) : '—'
const bankOptions = computed(() => bankAccounts.value.filter((b: any) => b.active && b.currency_code === row.value?.currency_code).map((b: any) => ({ label: `${b.bank_name} · ${b.name}`, value: b.id })))
const settlementConceptOptions = computed(() => bankConcepts.activeConcepts.value.filter((c: any) => c.available_settlements).map((c: any) => ({ label: `${c.code} · ${c.name}`, value: c.id })))
const bankConceptsLoading = computed(() => bankConcepts.loading.value)
const noSettlementConcepts = computed(() => !bankConceptsLoading.value && settlementConceptOptions.value.length === 0)
const bankConceptsSetupMessage = computed(() => isOwnerOrAdmin.value
  ? 'En Tesorería → Conceptos bancarios, activá la disponibilidad “Liquidaciones” para los conceptos que correspondan.'
  : 'Pedile a un administrador que habilite conceptos para “Liquidaciones” en Tesorería → Conceptos bancarios.')
const settlementCharges = computed(() => settlement.charges.reduce((sum: number, charge: any) => sum + Number(charge.amount || 0), 0))
const settlementNet = computed(() => Number(settlement.actual_amount || 0) - settlementCharges.value)
const addSettlementCharge = () => settlement.charges.push({ concept_id: '', amount: null })
const redemptionCharges = computed(() => redemption.charges.reduce((sum: number, charge: any) => sum + Number(charge.amount || 0), 0))
const loadInvestmentSuggestions = async (target: any, trigger: 'INVESTMENT_REDEMPTION' | 'FIXED_TERM_EARLY_CANCEL', amount: number) => {
  if (!target.bank_account_id || !amount) return
  suggestionLoading.value = true
  try {
    const suggestions = await bankAccountService.getSuggestedCharges(target.bank_account_id, { trigger, amount, date: target.date, currency_code: row.value.currency_code })
    target.charges = [...target.charges.filter((charge:any) => !charge.suggested), ...suggestions.map(s => ({ concept_id: s.bank_concept_id, amount: s.total_amount, suggested: true, rule_name: s.rule_name }))]
  } catch (e:any) { toast.add({ title: 'No se pudieron calcular los cargos sugeridos', description: e?.data?.message, color: 'warning' }) }
  finally { suggestionLoading.value = false }
}
const typeLabel = computed(() => row.value?.type === 'FIXED_TERM' ? 'Plazo fijo' : row.value?.type === 'INVESTMENT_FUND' ? 'Fondo / FIMA' : 'Otra inversión')
const investmentStatus = computed(() => row.value?.display_status || row.value?.status || '')
const statusLabel = computed(() => ({ DRAFT: 'Borrador', ACTIVE: 'Activa', MATURED_PENDING_SETTLEMENT: 'Vencida por liquidar', REDEMPTION_REQUESTED: 'Rescate solicitado', REDEEMED: row.value?.type === 'FIXED_TERM' ? 'Liquidada' : 'Rescatada', RENEWED: 'Renovada', CANCELLED: 'Cancelada' }[investmentStatus.value] || investmentStatus.value))
const statusColor = computed(() => investmentStatus.value === 'ACTIVE' ? 'success' : investmentStatus.value === 'MATURED_PENDING_SETTLEMENT' ? 'warning' : investmentStatus.value === 'CANCELLED' ? 'error' : 'neutral')
const detailTabs = computed(() => [
  { label: 'Resumen', value: 'overview', icon: 'i-lucide-layout-dashboard' },
  { label: `Movimientos${row.value?.transactions?.length ? ` · ${row.value.transactions.length}` : ''}`, value: 'movements', icon: 'i-lucide-arrow-left-right' },
  ...(row.value?.type === 'INVESTMENT_FUND' ? [{ label: `Valuaciones${row.value?.valuations?.length ? ` · ${row.value.valuations.length}` : ''}`, value: 'valuations', icon: 'i-lucide-chart-no-axes-combined' }] : [])
])
const active = computed(() => ['ACTIVE', 'MATURED_PENDING_SETTLEMENT'].includes(row.value?.display_status || row.value?.status))
const canCancel = computed(() => Boolean(row.value?.can_cancel))
const isBeforeMaturity = computed(() => Boolean(row.value?.maturity_date && new Date(`${today()}T00:00:00Z`) < new Date(`${String(row.value.maturity_date).slice(0, 10)}T00:00:00Z`)))
const canSettleFixedTerm = computed(() => {
  if (!active.value || row.value?.type !== 'FIXED_TERM' || !row.value?.maturity_date) return false
  return !isBeforeMaturity.value || Boolean(row.value.can_early_cancel)
})
const openFixedTermSettlement = async () => {
  settlement.mode = 'CREDIT_ALL'
  settlement.date = today()
  settlement.actual_amount = Number(isBeforeMaturity.value ? row.value.early_cancel_value : row.value.expected_final_amount)
  settlement.charges = []
  await loadInvestmentSuggestions(settlement, isBeforeMaturity.value ? 'FIXED_TERM_EARLY_CANCEL' : 'INVESTMENT_REDEMPTION', Number(settlement.actual_amount || 0))
  settleOpen.value = true
}
const openRedemption = async () => { redemption.charges = []; redemption.credited_amount = Number(row.value.current_value || 0); await loadInvestmentSuggestions(redemption, 'INVESTMENT_REDEMPTION', Number(redemption.credited_amount)); redeemOpen.value = true }
const load = async () => { loading.value = true; try { row.value = await service.findOne(String(route.params.id)); settlement.actual_amount = Number(row.value.expected_final_amount || row.value.current_value); settlement.bank_account_id = row.value.destination_bank_account_id || row.value.source_bank_account_id; redemption.bank_account_id = row.value.destination_bank_account_id || row.value.source_bank_account_id } finally { loading.value = false } }
const saveValuation = async () => { if (saving.value) return; saving.value = true; try { row.value = await service.addValuation(row.value.id, valuation); valuationOpen.value = false; toast.add({ title: 'Valuación actualizada', color: 'success' }) } catch(e:any){ toast.add({ title:'No se pudo actualizar', description:e?.data?.message, color:'error' }) } finally { saving.value=false } }
const showBankConfirmation = async (title: string, accountId: string) => {
  const refreshed = await initBanks().then(() => true, () => false)
  const account = refreshed ? bankAccounts.value.find(item => item.id === accountId) : undefined
  toast.add({
    title,
    description: account ? `${account.name} · Saldo disponible ${money(account.balance, account.currency_code)}` : undefined,
    color: 'success',
    actions: [{ label: 'Ver cuenta de acreditación', to: `/erp/treasury/bank-accounts/${accountId}` }]
  })
}

const settle = async () => {
  if (saving.value) return
  saving.value = true
  try {
    const payload = {
      ...settlement,
      bank_account_id: settlement.bank_account_id || undefined,
      charges: settlement.charges.filter((charge: any) => charge.concept_id && Number(charge.amount) > 0)
    }
    const settled = await service.settle(row.value.id, payload)
    row.value = settled
    settleOpen.value = false

    const title = payload.mode === 'CREDIT_ALL' ? 'Plazo fijo acreditado' : 'Plazo fijo renovado'
    const credited = settled.transactions?.some(item => item.type === 'MATURITY' && item.bank_account_movement_id)
    if (credited) {
      const accountId = payload.bank_account_id || settled.destination_bank_account_id || settled.source_bank_account_id
      await showBankConfirmation(title, accountId)
    } else {
      toast.add({ title, color: 'success' })
    }
  } catch (error: any) {
    toast.add({ title: 'No se pudo liquidar', description: error?.data?.message, color: 'error' })
  } finally {
    saving.value = false
  }
}

const redeem = async () => {
  if (saving.value) return
  saving.value = true
  try {
    const payload = {
      ...redemption,
      charges: redemption.charges.filter((charge: any) => charge.concept_id && Number(charge.amount) > 0)
    }
    row.value = await service.redeem(row.value.id, payload)
    redeemOpen.value = false
    await showBankConfirmation('Rescate registrado', payload.bank_account_id)
  } catch (error: any) {
    toast.add({ title: 'No se pudo rescatar', description: error?.data?.message, color: 'error' })
  } finally {
    saving.value = false
  }
}
const cancelInvestment = async () => { if (saving.value || !canCancel.value) return; saving.value=true; try { row.value=await service.cancel(row.value.id); cancelOpen.value=false; toast.add({ title:'Inversión anulada', description:'El capital se devolvió a la cuenta bancaria de origen.', color:'success' }) } catch(e:any){ toast.add({ title:'No se pudo anular', description:e?.data?.message || e?.message, color:'error' }) } finally { saving.value=false } }
const transactionLabel = (item: any) => item.type === 'SUBSCRIPTION' ? 'Constitución' : item.type === 'REDEMPTION' ? 'Rescate' : item.type === 'MATURITY' ? 'Liquidación' : item.type === 'RENEWAL' ? 'Renovación' : item.type === 'ADJUSTMENT' && String(item.notes || '').startsWith('Anulación:') ? 'Anulación · reverso' : item.type === 'ADJUSTMENT' ? 'Ajuste' : item.type
onMounted(async()=>{ await Promise.all([initBanks(), bankConcepts.init()]); await load() })
</script>

<template><UPage class="flex flex-col gap-4">
  <AppPageHeader :title="row?.name || 'Inversión'" :description="row ? `${typeLabel} · ${row.institution_name || 'Sin institución'}` : 'Cargando inversión'">
    <template #headline v-if="row"><div class="flex flex-wrap items-center gap-2"><UBadge :label="typeLabel" color="neutral" variant="subtle"/><UBadge :label="statusLabel" :color="statusColor" variant="subtle"/><UBadge :label="row.currency_code" color="neutral" variant="outline"/></div></template>
    <template #links>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <UButton label="Cartera" icon="i-lucide-arrow-left" variant="ghost" size="sm" to="/erp/treasury/investments"/>
        <UButton v-if="canSettleFixedTerm" :label="isBeforeMaturity ? 'Precancelar' : 'Liquidar / renovar'" icon="i-lucide-landmark" size="sm" @click="openFixedTermSettlement"/>
        <UButton v-else-if="active && row?.type === 'INVESTMENT_FUND'" label="Registrar rescate" icon="i-lucide-circle-dollar-sign" size="sm" @click="openRedemption"/>
        <UButton v-if="active && row?.type === 'INVESTMENT_FUND'" label="Valuar" icon="i-lucide-chart-line" variant="outline" size="sm" @click="valuationOpen=true"/>
        <UButton v-if="canCancel" label="Anular" icon="i-lucide-ban" color="error" variant="outline" size="sm" @click="cancelOpen=true"/>
      </div>
    </template>
  </AppPageHeader>
  <div v-if="loading" class="grid gap-3 md:grid-cols-3"><USkeleton v-for="n in 3" :key="n" class="h-24"/></div>
  <UAlert v-else-if="!row" icon="i-lucide-circle-alert" color="error" variant="subtle" title="No se pudo cargar la inversión" description="Volvé a la cartera e intentá abrirla nuevamente." />
  <template v-else>
    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div class="rounded-xl border border-default bg-elevated p-4"><p class="text-xs font-medium uppercase tracking-wide text-muted">Capital invertido</p><p class="mt-1 text-xl font-semibold tabular-nums">{{ money(row.capital_amount) }}</p></div>
      <div class="rounded-xl border border-primary/30 bg-primary/5 p-4"><p class="text-xs font-medium uppercase tracking-wide text-muted">Valor actual</p><p class="mt-1 text-xl font-semibold tabular-nums">{{ money(row.current_value) }}</p></div>
      <div class="rounded-xl border border-success/30 bg-success/5 p-4"><p class="text-xs font-medium uppercase tracking-wide text-muted">Rendimiento devengado</p><p class="mt-1 text-xl font-semibold tabular-nums" :class="Number(row.accrued_return) >= 0 ? 'text-success' : 'text-error'">{{ money(row.accrued_return) }}</p></div>
      <div class="rounded-xl border border-default bg-elevated p-4"><p class="text-xs font-medium uppercase tracking-wide text-muted">{{ row.type === 'FIXED_TERM' ? 'Rendimiento al vencimiento' : 'Rendimiento realizado' }}</p><p class="mt-1 text-xl font-semibold tabular-nums">{{ row.type === 'FIXED_TERM' ? (row.projected_return == null ? '—' : money(row.projected_return)) : money(row.realized_return) }}</p></div>
    </div>

    <UAlert v-if="active && row.type === 'FIXED_TERM' && !canSettleFixedTerm" icon="i-lucide-calendar-clock" color="info" variant="subtle" title="Plazo fijo vigente" :description="row.liquidity_type === 'PRE_CANCELABLE' ? `Podrás precancelarlo desde el ${dateLabel(row.early_cancel_available_from)} o liquidarlo normalmente el ${dateLabel(row.maturity_date)}.` : `Podrás liquidarlo o renovarlo a partir del ${dateLabel(row.maturity_date)}. Mientras tanto, el valor actual seguirá calculándose diariamente.`" />
    <UAlert v-if="active && row.type === 'FIXED_TERM' && row.can_early_cancel" icon="i-lucide-unlock" color="warning" variant="subtle" title="La precancelación está disponible" :description="`Si retirás hoy, el importe estimado es ${money(row.early_cancel_value)} usando la TNA de precancelación del ${Number(row.early_cancel_annual_rate || 0).toLocaleString('es-AR')}%. Podrás corregirlo con el importe informado por el banco.`" />
    <UAlert v-if="row.type === 'OTHER'" icon="i-lucide-triangle-alert" color="warning" variant="subtle" title="Inversión de un tipo anterior" description="Este tipo ya no se ofrece al crear inversiones. Para cerrarlo, registrá el rescate o la liquidación con el banco y pedí la revisión del movimiento si fue cargado por error." />

    <UTabs v-model="detailTab" :items="detailTabs" :content="false" variant="link" class="w-full" />

    <section v-if="detailTab === 'overview'" class="rounded-xl border border-default bg-default">
      <div class="border-b border-default px-4 py-3"><h2 class="font-semibold">Datos de la inversión</h2><p class="text-sm text-muted">Condiciones, cuenta bancaria y fechas relevantes.</p></div>
      <dl class="grid gap-x-8 gap-y-4 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <div><dt class="text-xs text-muted">Institución</dt><dd class="mt-1 font-medium">{{ row.institution_name || 'Sin institución' }}</dd></div>
        <div><dt class="text-xs text-muted">Cuenta de origen</dt><dd class="mt-1 font-medium">{{ [row.source_bank_account?.bank_name, row.source_bank_account?.name].filter(Boolean).join(' · ') || 'Sin cuenta' }}</dd></div>
        <div><dt class="text-xs text-muted">Fecha de constitución</dt><dd class="mt-1 font-medium">{{ dateLabel(row.start_date) }}</dd></div>
        <template v-if="row.type === 'FIXED_TERM'">
          <div><dt class="text-xs text-muted">TNA / base de cálculo</dt><dd class="mt-1 font-medium">{{ Number(row.annual_nominal_rate).toLocaleString('es-AR') }}% · {{ row.day_count_basis }} días</dd></div>
          <div><dt class="text-xs text-muted">Vencimiento</dt><dd class="mt-1 font-medium">{{ dateLabel(row.maturity_date) }}<span v-if="active && row.days_remaining != null" class="text-muted"> · {{ row.days_remaining === 0 ? 'vencido' : `${row.days_remaining} días` }}</span></dd></div>
          <div><dt class="text-xs text-muted">Disponibilidad</dt><dd class="mt-1 font-medium">{{ row.liquidity_type === 'PRE_CANCELABLE' ? `Precancelable desde ${dateLabel(row.early_cancel_available_from)}` : 'Al vencimiento' }}</dd></div>
          <div><dt class="text-xs text-muted">Renovación automática</dt><dd class="mt-1 font-medium">{{ row.auto_renew ? 'Informada por el banco' : 'No informada' }}</dd></div>
        </template>
        <template v-if="row.type === 'INVESTMENT_FUND'">
          <div><dt class="text-xs text-muted">Cuotapartes</dt><dd class="mt-1 font-medium tabular-nums">{{ Number(row.units || 0).toLocaleString('es-AR',{maximumFractionDigits:8}) }}</dd></div>
          <div><dt class="text-xs text-muted">Último valor de cuotaparte</dt><dd class="mt-1 font-medium tabular-nums">{{ Number(row.current_unit_value || 0).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:8}) }} <span class="text-muted">· {{ dateLabel(row.current_unit_value_date) }}</span></dd></div>
        </template>
        <div v-if="row.reference"><dt class="text-xs text-muted">Referencia</dt><dd class="mt-1 font-medium">{{ row.reference }}</dd></div>
        <div v-if="row.notes" class="sm:col-span-2 xl:col-span-4"><dt class="text-xs text-muted">Notas</dt><dd class="mt-1 whitespace-pre-wrap font-medium">{{ row.notes }}</dd></div>
      </dl>
    </section>

    <section v-else-if="detailTab === 'movements'" class="rounded-xl border border-default bg-default">
      <div class="border-b border-default px-4 py-3"><h2 class="font-semibold">Movimientos de la inversión</h2><p class="text-sm text-muted">Constituciones, rescates, liquidaciones, renovaciones y ajustes.</p></div>
      <div v-if="row.transactions?.length" class="divide-y divide-default px-4">
        <div v-for="item in row.transactions" :key="item.id" class="flex flex-wrap items-center justify-between gap-3 py-3">
          <div class="flex min-w-0 items-start gap-3"><span class="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><UIcon :name="item.type === 'SUBSCRIPTION' ? 'i-lucide-arrow-down-to-line' : 'i-lucide-arrow-up-from-line'" /></span><div class="min-w-0"><p class="font-medium">{{ transactionLabel(item) }}</p><p class="truncate text-sm text-muted">{{ dateLabel(item.date) }}<span v-if="item.reference || item.notes"> · {{ item.reference || item.notes }}</span></p></div></div>
          <strong class="shrink-0 tabular-nums">{{ money(item.amount) }}</strong>
        </div>
      </div>
      <div v-else class="px-4 py-10 text-center text-sm text-muted">Todavía no hay movimientos registrados.</div>
    </section>

    <section v-else-if="detailTab === 'valuations'" class="rounded-xl border border-default bg-default">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default px-4 py-3"><div><h2 class="font-semibold">Historial de valuaciones</h2><p class="text-sm text-muted">Valores de cuotaparte registrados para este fondo.</p></div><UButton v-if="active" label="Nueva valuación" icon="i-lucide-plus" size="sm" variant="outline" @click="valuationOpen=true"/></div>
      <div v-if="row.valuations?.length" class="divide-y divide-default px-4">
        <div v-for="item in row.valuations" :key="item.id" class="grid gap-2 py-3 sm:grid-cols-[1fr_1fr_1fr] sm:items-center"><div><p class="text-xs text-muted">Fecha</p><strong>{{ dateLabel(item.valuation_date) }}</strong></div><div><p class="text-xs text-muted">Valor de cuotaparte</p><strong class="tabular-nums">{{ Number(item.unit_value).toLocaleString('es-AR',{maximumFractionDigits:8}) }}</strong></div><div class="sm:text-right"><p class="text-xs text-muted">Valor total · rendimiento</p><strong class="tabular-nums">{{ money(item.total_value) }}</strong><span class="ml-2 text-sm tabular-nums" :class="Number(item.unrealized_return) >= 0 ? 'text-success' : 'text-error'">{{ money(item.unrealized_return) }}</span></div></div>
      </div>
      <div v-else class="px-4 py-10 text-center"><UIcon name="i-lucide-chart-no-axes-combined" class="mx-auto size-7 text-muted"/><p class="mt-2 text-sm text-muted">Todavía no se registraron valuaciones para este fondo.</p><UButton v-if="active" label="Registrar primera valuación" icon="i-lucide-plus" size="sm" class="mt-3" @click="valuationOpen=true"/></div>
    </section>
  </template>

  <UModal v-model:open="cancelOpen" title="Anular inversión" :ui="{content:'sm:max-w-xl'}"><template #body><div class="space-y-4"><UAlert icon="i-lucide-triangle-alert" color="warning" variant="subtle" title="Se registrará un movimiento bancario inverso" :description="`El sistema acreditará ${money(row?.capital_amount)} en ${row?.source_bank_account?.bank_name} · ${row?.source_bank_account?.name}, cambiará la inversión a Anulada y conservará el débito original en el historial. Solo se permite si no hubo rescates, liquidaciones ni renovaciones.`"/><div class="flex justify-end gap-2"><UButton label="Volver" variant="ghost" :disabled="saving" @click="() => { cancelOpen=false }"/><UButton label="Confirmar anulación" color="error" icon="i-lucide-ban" :loading="saving" :disabled="saving" @click="cancelInvestment"/></div></div></template></UModal>
  <UModal v-model:open="valuationOpen" title="Actualizar valuación del fondo" :ui="{content:'sm:max-w-xl'}"><template #body><div class="space-y-4"><UFormField label="Fecha" required><UInput v-model="valuation.valuation_date" type="date" class="w-full"/></UFormField><UFormField label="Valor de cuotaparte" required><UInput v-model.number="valuation.unit_value" type="number" step="0.00000001" class="w-full"/></UFormField><UFormField label="Notas"><UTextarea v-model="valuation.notes" class="w-full"/></UFormField><div class="flex justify-end gap-2"><UButton label="Cancelar" variant="ghost" @click="() => { valuationOpen=false }"/><UButton label="Guardar valuación" :loading="saving" :disabled="!valuation.unit_value" @click="saveValuation"/></div></div></template></UModal>
  <UModal v-model:open="settleOpen" :title="isBeforeMaturity ? 'Precancelar plazo fijo' : 'Liquidar o renovar plazo fijo'" :ui="{ content: 'sm:max-w-3xl' }">
    <template #body>
      <div class="space-y-4">
        <UAlert :title="isBeforeMaturity ? 'Rescate anticipado' : 'Confirmación bancaria'" :description="isBeforeMaturity ? 'El importe sugerido incluye capital más el interés acumulado hasta hoy con la TNA de precancelación, no el interés total al vencimiento.' : 'El saldo del banco se modificará únicamente por el importe que realmente se acredite.'" color="info" variant="subtle" />
        <UFormField v-if="!isBeforeMaturity" label="Acción" required><USelect v-model="settlement.mode" :items="[{ label: 'Acreditar capital e intereses', value: 'CREDIT_ALL' }, { label: 'Renovar capital y acreditar intereses', value: 'RENEW_CAPITAL' }, { label: 'Renovar capital e intereses', value: 'RENEW_ALL' }]" value-key="value" class="w-full" /></UFormField>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField label="Fecha real"><UInput v-model="settlement.date" type="date" :min="isBeforeMaturity ? row.early_cancel_available_from?.slice(0, 10) : row.maturity_date?.slice(0, 10)" class="w-full" /></UFormField>
          <UFormField :label="isBeforeMaturity ? 'Importe bruto del rescate anticipado' : 'Importe bruto al vencimiento'"><UInput v-model.number="settlement.actual_amount" type="number" step="0.01" class="w-full" /></UFormField>
          <UFormField v-if="settlement.mode !== 'RENEW_ALL'" label="Cuenta de acreditación"><USelectMenu v-model="settlement.bank_account_id" :items="bankOptions" value-key="value" class="w-full" /></UFormField>
          <template v-if="!isBeforeMaturity && settlement.mode !== 'CREDIT_ALL'"><UFormField label="Nueva TNA %"><UInput v-model.number="settlement.new_annual_nominal_rate" type="number" step="0.0001" class="w-full" /></UFormField><UFormField label="Nuevo vencimiento" required><UInput v-model="settlement.new_maturity_date" type="date" class="w-full" /></UFormField></template>
        </div>
        <section v-if="settlement.mode !== 'RENEW_ALL'" class="space-y-3 rounded-xl border border-default bg-elevated/50 p-4">
          <div class="flex flex-wrap items-center justify-between gap-3"><div><h3 class="font-medium">Gastos y retenciones bancarias</h3><p class="text-sm text-muted">Se descuentan del importe acreditado.</p></div><UButton label="Agregar concepto" icon="i-lucide-plus" size="sm" variant="outline" @click="addSettlementCharge" /></div>
          <div v-if="noSettlementConcepts" class="flex flex-col gap-2 sm:flex-row sm:items-start"><UAlert class="min-w-0 flex-1" icon="i-lucide-circle-alert" color="warning" variant="subtle" title="No hay conceptos habilitados" :description="bankConceptsSetupMessage" /><UButton v-if="isOwnerOrAdmin" label="Configurar conceptos" icon="i-lucide-settings-2" size="sm" variant="outline" to="/erp/treasury/bank-concepts" /></div>
          <div v-for="(charge, index) in settlement.charges" :key="index" class="grid items-start gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_auto]">
            <USelectMenu v-model="charge.concept_id" :items="settlementConceptOptions" value-key="value" placeholder="Elegí un concepto habilitado" :disabled="!settlementConceptOptions.length" class="w-full" />
            <UInput v-model.number="charge.amount" type="number" step="0.01" placeholder="Importe" class="w-full" />
            <UButton icon="i-lucide-trash-2" color="error" variant="ghost" aria-label="Quitar gasto" @click="settlement.charges.splice(index, 1)" />
          </div>
          <div class="flex flex-wrap justify-between gap-2 border-t border-default pt-3 text-sm"><span>Bruto {{ money(settlement.actual_amount) }} · descuentos {{ money(settlementCharges) }}</span><strong>Neto bancario {{ money(settlementNet) }}</strong></div>
        </section>
        <UFormField label="Observaciones"><UTextarea v-model="settlement.notes" :rows="2" class="w-full" /></UFormField>
        <div class="flex justify-end gap-2 border-t border-default pt-4"><UButton label="Cancelar" variant="ghost" @click="settleOpen = false" /><UButton :label="isBeforeMaturity ? 'Confirmar precancelación' : 'Confirmar'" :loading="saving" @click="settle" /></div>
      </div>
    </template>
  </UModal>

  <UModal v-model:open="redeemOpen" title="Registrar rescate del fondo" :ui="{ content: 'sm:max-w-3xl' }">
    <template #body>
      <div class="space-y-4">
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField label="Fecha"><UInput v-model="redemption.date" type="date" class="w-full" /></UFormField>
          <UFormField label="Cuenta de acreditación"><USelectMenu v-model="redemption.bank_account_id" :items="bankOptions" value-key="value" class="w-full" /></UFormField>
          <UFormField label="Cuotapartes rescatadas"><UInput v-model.number="redemption.units" type="number" step="0.00000001" class="w-full" /></UFormField>
          <UFormField label="Importe bruto del rescate"><UInput v-model.number="redemption.credited_amount" type="number" step="0.01" class="w-full" /></UFormField>
        </div>
        <section class="space-y-3 rounded-xl border border-default bg-elevated/50 p-4">
          <div class="flex flex-wrap items-center justify-between gap-3"><div><h3 class="font-medium">Gastos y retenciones</h3><p class="text-sm text-muted">Se descuentan del importe bruto al acreditar.</p></div><UButton label="Agregar concepto" icon="i-lucide-plus" size="sm" variant="outline" @click="redemption.charges.push({ concept_id: '', amount: null })" /></div>
          <div v-if="noSettlementConcepts" class="flex flex-col gap-2 sm:flex-row sm:items-start"><UAlert class="min-w-0 flex-1" icon="i-lucide-circle-alert" color="warning" variant="subtle" title="No hay conceptos habilitados" :description="bankConceptsSetupMessage" /><UButton v-if="isOwnerOrAdmin" label="Configurar conceptos" icon="i-lucide-settings-2" size="sm" variant="outline" to="/erp/treasury/bank-concepts" /></div>
          <div v-for="(charge, index) in redemption.charges" :key="index" class="grid items-start gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_auto]">
            <USelectMenu v-model="charge.concept_id" :items="settlementConceptOptions" value-key="value" placeholder="Elegí un concepto habilitado" :disabled="!settlementConceptOptions.length" class="w-full" />
            <UInput v-model.number="charge.amount" type="number" step="0.01" placeholder="Importe" class="w-full" />
            <UButton icon="i-lucide-trash-2" color="error" variant="ghost" aria-label="Quitar gasto" @click="redemption.charges.splice(index, 1)" />
          </div>
          <div class="flex flex-wrap justify-between gap-2 border-t border-default pt-3 text-sm"><span>Descuentos {{ money(redemptionCharges) }}</span><strong>Neto bancario {{ money(Number(redemption.credited_amount || 0) - redemptionCharges) }}</strong></div>
        </section>
        <UFormField label="Observaciones"><UTextarea v-model="redemption.notes" :rows="2" class="w-full" /></UFormField>
        <div class="flex justify-end gap-2 border-t border-default pt-4"><UButton label="Cancelar" variant="ghost" @click="redeemOpen = false" /><UButton label="Confirmar rescate" :loading="saving" :disabled="!redemption.units || redemption.credited_amount == null || !redemption.bank_account_id" @click="redeem" /></div>
      </div>
    </template>
  </UModal>
  </UPage></template>
