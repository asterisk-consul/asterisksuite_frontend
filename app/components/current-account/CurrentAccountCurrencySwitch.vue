<script setup lang="ts">
import type { CurrentAccountCurrencyView } from '~/modulos/erp/current-accounts/types/current-accounts.types'

const currency = defineModel<CurrentAccountCurrencyView>({ default: 'native' })

const props = defineProps<{ nativeCode?: string; nativeLabel?: string }>()

function selectCurrency(view: CurrentAccountCurrencyView) {
  currency.value = view
}
</script>

<template>
  <div
    role="group"
    aria-label="Moneda de visualización"
    class="inline-flex w-fit shrink-0 items-center gap-0.5 rounded-lg bg-elevated/40 p-0.5 ring-1 ring-inset ring-default"
  >
    <UButton
      :label="props.nativeLabel ?? 'Moneda nativa'"
      :title="props.nativeCode ? `${props.nativeLabel ?? 'Moneda base'} (${props.nativeCode})` : props.nativeLabel ?? 'Moneda base de la empresa'"
      color="neutral"
      :variant="currency === 'native' ? 'soft' : 'ghost'"
      :aria-pressed="currency === 'native'"
      size="xs"
      class="min-h-6 cursor-pointer px-2.5 focus-visible:outline-2 focus-visible:outline-primary aria-pressed:font-semibold"
      :class="currency === 'native' ? 'text-highlighted' : 'text-muted hover:text-default'"
      @click="selectCurrency('native')"
    />
    <UButton
      label="Dólares"
      color="neutral"
      :variant="currency === 'USD' ? 'soft' : 'ghost'"
      :aria-pressed="currency === 'USD'"
      size="xs"
      class="min-h-6 cursor-pointer px-2.5 focus-visible:outline-2 focus-visible:outline-primary aria-pressed:font-semibold"
      :class="currency === 'USD' ? 'text-highlighted' : 'text-muted hover:text-default'"
      @click="selectCurrency('USD')"
    />
  </div>
</template>
