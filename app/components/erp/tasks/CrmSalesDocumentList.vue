<script setup lang="ts">
import type { Document } from '~/modulos/erp/facturas/types/factura.types'
import { getStatusColor, getStatusLabel } from '~/modulos/erp/documents/types/document-statuses'

defineProps<{ documents: Document[]; loading: boolean; error: boolean; available: boolean }>()

const dateFormatter = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', timeZone: 'UTC' })

function amount(document: Document) {
  if (document.amounts_visible === false || document.total == null || !document.currency_code) return ''
  const value = Number(document.total)
  if (!Number.isFinite(value)) return ''
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: document.currency_code,
    currencyDisplay: 'code',
  }).format(value)
}
</script>

<template>
  <div class="min-w-0 overflow-hidden rounded-xl border border-default bg-default">
    <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
      <h2 class="text-sm font-semibold">Comprobantes recientes</h2>
      <UButton v-if="available" to="/erp/sales/comprobantes" size="xs" color="neutral" variant="ghost" trailing-icon="i-lucide-arrow-up-right" label="Ver comprobantes" />
    </div>
    <div v-if="loading" class="flex flex-col gap-2 border-t border-default p-3"><USkeleton v-for="index in 3" :key="index" class="h-10" /></div>
    <p v-else-if="!available || error || !documents.length" class="border-t border-default px-4 py-5 text-sm text-muted">
      {{ !available ? 'Los comprobantes requieren acceso a Ventas del ERP.' : error ? 'No se pudieron cargar los comprobantes.' : 'No hay comprobantes para mostrar.' }}
    </p>
    <NuxtLink
      v-else
      v-for="document in documents"
      :key="document.id"
      :to="`/erp/sales/${document.id}`"
      class="flex min-w-0 items-center gap-2.5 border-t border-default px-3 py-2.5 hover:bg-elevated/50 sm:px-4"
    >
      <span class="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><UIcon name="i-lucide-file-text" class="size-4" /></span>
      <span class="min-w-0 flex-1">
        <span class="block truncate text-sm font-medium">{{ document.document_types?.code }} {{ document.number || '· Borrador' }}</span>
        <span class="block truncate text-xs text-muted">{{ document.business_parties?.name ?? 'Sin cliente' }} · {{ dateFormatter.format(new Date(document.date)) }}</span>
      </span>
      <UBadge :color="getStatusColor(document.document_types?.category, document.status)" variant="subtle" size="xs" class="hidden sm:inline-flex">
        {{ getStatusLabel(document.document_types?.category, document.status) }}
      </UBadge>
      <span v-if="amount(document)" class="shrink-0 text-right text-xs font-medium tabular-nums">{{ amount(document) }}</span>
      <UIcon name="i-lucide-chevron-right" class="hidden size-4 shrink-0 text-muted sm:block" />
    </NuxtLink>
  </div>
</template>
