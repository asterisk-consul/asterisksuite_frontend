<script setup lang="ts">
import type { BankAccount } from '~/modulos/erp/bank-accounts/types/bank-accounts.types'
import { formatCurrencyAmount } from '~/utils/formatMoneda'

const props = defineProps<{ accounts: BankAccount[] }>()
const accountId = defineModel<string>()

const options = computed(() => props.accounts.map(account => ({
  value: account.id,
  label: `${account.bank_name} · ${account.name}`,
  balance: formatCurrencyAmount(account.balance, account.currency_code)
})))

const selected = computed(() => options.value.find(option => option.value === accountId.value))
</script>

<template>
  <USelectMenu
    v-model="accountId"
    :items="options"
    value-key="value"
    placeholder="Seleccionar cuenta"
    class="w-full min-w-0"
    :ui="{ itemLabel: 'whitespace-normal break-words', itemDescription: 'whitespace-normal' }"
  >
    <template #default>
      <span v-if="selected" class="block min-w-0 flex-1 text-left">
        <span class="block truncate" :title="selected.label">{{ selected.label }}</span>
        <span class="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-xs text-muted">
          <span>Saldo disponible</span>
          <span class="whitespace-nowrap font-medium tabular-nums text-highlighted">{{ selected.balance }}</span>
        </span>
      </span>
      <span v-else class="text-dimmed">Seleccionar cuenta</span>
    </template>

    <template #item-description="{ item }">
      <span class="whitespace-nowrap font-medium tabular-nums text-highlighted">{{ item.balance }}</span>
    </template>
  </USelectMenu>
</template>
