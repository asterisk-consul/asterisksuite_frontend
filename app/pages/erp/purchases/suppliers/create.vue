<script setup lang="ts">
definePageMeta({ middleware: ['auth', 'supplier-access'] })
import BusinessPartyEditorPage from '~/modulos/logistica/master-data/bussiness-parties/components/BusinessPartyEditorPage.vue'
</script>

<template>
  <BusinessPartyEditorPage party-type="SUPPLIER" />
</template>
