<script setup lang="ts">
import { balanceColorClass, balanceLabel, creditCardColor, debitCardColor, creditCardBg, debitCardBg, balanceIconBg, balanceIconColor } from '~/modulos/erp/current-accounts/balance-utils'

const props = defineProps<{
  balance: number | null
  totalDebit: number | null
  totalCredit: number | null
  partyType?: string
  partyTypeLabel?: string
  accountCount?: number
  currencyCode?: string
  compact?: boolean
}>()

const formatCurrency = (amount: number | null, currency = props.currencyCode || 'ARS') => {
  if (amount === null) return '—'
  const num = Number(amount) || 0
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2
  }).format(num)
}

const bColor = computed(() => balanceColorClass(props.balance ?? 0, props.partyType))
const bLabel = computed(() => props.balance === null ? 'Saldo no disponible' : balanceLabel(props.balance, props.partyType))
const badgeColor = computed(() => bColor.value === 'text-error' ? 'error' : bColor.value === 'text-success' ? 'success' : 'neutral')
const isPartner = computed(() => props.partyType === 'PARTNER')
const creditColor = computed(() => creditCardColor(props.partyType))
const debitColor = computed(() => debitCardColor(props.partyType))
const creditBg = computed(() => creditCardBg(props.partyType))
const debitBg = computed(() => debitCardBg(props.partyType))
const iconBg = computed(() => balanceIconBg(props.balance ?? 0, props.partyType))
const iconColor = computed(() => balanceIconColor(props.balance ?? 0, props.partyType))
const cardUi = computed(() => props.compact ? { container: 'p-3 sm:p-3.5' } : undefined)
</script>

<template>
  <div class="grid grid-cols-1 lg:grid-cols-12" :class="compact ? 'gap-2.5 sm:grid-cols-2' : 'gap-4'">
    <UPageCard variant="subtle" :ui="cardUi" class="relative overflow-hidden lg:col-span-6" :class="compact && 'sm:col-span-2'">
      <div v-if="!compact" class="absolute -right-12 -top-12 size-40 rounded-full" :class="iconBg" />
      <div class="relative flex items-center" :class="compact ? 'gap-3' : 'min-h-32 gap-5'">
        <div class="flex shrink-0 items-center justify-center" :class="[iconBg, compact ? 'size-9 rounded-lg' : 'size-14 rounded-2xl']">
          <UIcon name="i-lucide-scale" :class="[iconColor, compact ? 'size-5' : 'size-7']" />
        </div>
        <div class="min-w-0">
          <div class="flex flex-wrap items-center" :class="compact ? 'gap-1.5' : 'gap-2'">
            <p class="text-xs font-semibold uppercase tracking-wider text-muted">Saldo actual</p>
            <UBadge :label="bLabel" :color="badgeColor" variant="subtle" :size="compact ? 'xs' : 'sm'" />
          </div>
          <p class="font-bold tracking-tight" :class="[bColor, compact ? 'mt-0.5 text-2xl leading-tight tabular-nums' : 'mt-1 text-3xl']">{{ formatCurrency(balance) }}</p>
          <p class="text-muted" :class="compact ? 'mt-0.5 text-xs' : 'mt-1 text-sm'">
            {{ partyTypeLabel }}<span v-if="accountCount"> · {{ accountCount }} movimiento{{ accountCount === 1 ? '' : 's' }}</span>
          </p>
        </div>
      </div>
    </UPageCard>

    <UPageCard variant="subtle" :ui="cardUi" class="lg:col-span-3">
      <div class="flex flex-col" :class="compact ? 'justify-center gap-1' : 'min-h-32 justify-between gap-4'">
        <div class="flex items-center justify-between">
          <p class="text-xs font-semibold uppercase tracking-wider text-muted">{{ isPartner ? 'Reducciones de saldo' : 'Total débito' }}</p>
          <div class="flex shrink-0 items-center justify-center" :class="[debitBg, compact ? 'size-7 rounded-lg' : 'size-9 rounded-xl']">
            <UIcon name="i-lucide-arrow-up-right" class="size-4" :class="debitColor" />
          </div>
        </div>
        <div>
          <p class="text-xl font-bold" :class="[debitColor, compact && 'leading-tight tabular-nums']">{{ formatCurrency(totalDebit) }}</p>
          <p v-if="!compact || isPartner" class="mt-1 text-xs text-muted">{{ isPartner ? 'Retiros, pagos y otros débitos del socio' : 'Movimientos que incrementan el débito' }}</p>
        </div>
      </div>
    </UPageCard>

    <UPageCard variant="subtle" :ui="cardUi" class="lg:col-span-3">
      <div class="flex flex-col" :class="compact ? 'justify-center gap-1' : 'min-h-32 justify-between gap-4'">
        <div class="flex items-center justify-between">
          <p class="text-xs font-semibold uppercase tracking-wider text-muted">{{ isPartner ? 'Incrementos de saldo' : 'Total crédito' }}</p>
          <div class="flex shrink-0 items-center justify-center" :class="[creditBg, compact ? 'size-7 rounded-lg' : 'size-9 rounded-xl']">
            <UIcon name="i-lucide-arrow-down-left" class="size-4" :class="creditColor" />
          </div>
        </div>
        <div>
          <p class="text-xl font-bold" :class="[creditColor, compact && 'leading-tight tabular-nums']">{{ formatCurrency(totalCredit) }}</p>
          <p v-if="!compact || isPartner" class="mt-1 text-xs text-muted">{{ isPartner ? 'Aportes, remuneraciones y otros créditos' : 'Movimientos que incrementan el crédito' }}</p>
        </div>
      </div>
    </UPageCard>
  </div>
</template>
