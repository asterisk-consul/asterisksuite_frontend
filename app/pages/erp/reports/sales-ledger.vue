<script setup lang="ts">
import SalesLedgerCompanyReport from '~/components/erp/reports/SalesLedgerCompanyReport.vue'

definePageMeta({ middleware: ['auth', 'management-reports'] })
useHead({ title: 'Comisiones de venta | AsteriskSuite' })
</script>

<template>
  <SalesLedgerCompanyReport />
</template>
