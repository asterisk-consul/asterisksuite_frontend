<script setup lang="ts">
import TaskNavigationDock from '~/components/erp/tasks/TaskNavigationDock.vue'
import TaskWorkspaceHeader from '~/components/erp/tasks/TaskWorkspaceHeader.vue'
import CrmSalesWorkspace from '~/components/erp/tasks/CrmSalesWorkspace.vue'
import { useAuthStore } from '~/modulos/auth/auth.store'

definePageMeta({ middleware: ['auth'] })
useHead({ title: 'Ventas CRM | AsteriskSuite' })

const auth = useAuthStore()
const { canReadCrmTasks } = useDrilldownNavigation()
</script>

<template>
  <UPage class="!block w-full min-w-0 px-3 pb-24 sm:px-6" :ui="{ center: 'flex min-w-0 flex-col gap-4' }">
    <TaskWorkspaceHeader title="Ventas" />
    <CrmSalesWorkspace v-if="canReadCrmTasks" :key="auth.selectedCompany?.id" />
    <UAlert v-else color="neutral" variant="subtle" icon="i-lucide-lock-keyhole" title="Necesitás acceso a Tareas para abrir Ventas." />
  </UPage>
  <TaskNavigationDock active="sales" />
</template>
