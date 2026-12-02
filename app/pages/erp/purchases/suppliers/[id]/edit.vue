<script setup lang="ts">
definePageMeta({ middleware: ['auth', 'supplier-access'] })
import { useRoute } from 'vue-router'
import BusinessPartyEditorPage from '~/modulos/logistica/master-data/bussiness-parties/components/BusinessPartyEditorPage.vue'

const route = useRoute()
</script>

<template>
  <BusinessPartyEditorPage party-type="SUPPLIER" :party-id="String(route.params.id)" />
</template>
