<script setup lang="ts">
import { useAuthStore } from '~/modulos/auth/auth.store'
import { useMcpAuthorizationService } from '~/modulos/erp/mcp/mcp-authorization.service'

definePageMeta({ layout: 'public', auth: false })

interface AuthorizationRequest {
  id: string
  clientName: string
  scopes: string[]
  expiresAt: string
}

const route = useRoute()
const auth = useAuthStore()
const toast = useToast()
const authorizationService = useMcpAuthorizationService()
const request = ref<AuthorizationRequest | null>(null)
const selectedCompanyId = ref('')
const selectedScopes = ref<string[]>([])
const loading = ref(false)
const errorMessage = ref('')
const requestId = typeof route.query.request_id === 'string' ? route.query.request_id : ''

await auth.init()

if (!auth.isLogged) {
  const redirect = encodeURIComponent(route.fullPath)
  await navigateTo(`/login?redirect=${redirect}`)
} else if (!requestId) {
  errorMessage.value = 'La solicitud de conexión no contiene un identificador válido.'
} else {
  try {
    const pending = await authorizationService.getRequest(requestId)
    request.value = pending
    selectedScopes.value = [...pending.scopes]
    selectedCompanyId.value = auth.selectedCompany?.id || auth.companies[0]?.id || ''
  } catch (error: any) {
    errorMessage.value = error?.data?.message || error?.statusMessage || 'La solicitud venció o ya fue utilizada.'
  }
}

const companies = computed(() => auth.companies.map((company) => ({ label: company.name, value: company.id })))
const scopeLabels: Record<string, string> = {
  'erp:read': 'Consultar datos según tus permisos de ERP.',
  'intake:files.read': 'Leer facturas que cargues en tus capturas de Asterisk Suite.',
  'sales:drafts.write': 'Crear borradores de órdenes de venta para que los revises.',
  'purchases:drafts.write': 'Crear borradores de facturas de compra para que los revises.',
  'crm:tasks.write': 'Crear, editar y mover tareas en el CRM según tus permisos.',
}
const requestedScopes = computed(() => request.value?.scopes.map(scope => ({
  value: scope,
  label: scopeLabels[scope] || scope,
})) ?? [])
const missingActionLabels = computed(() => {
  const scopes = request.value?.scopes ?? []
  return [
    { scope: 'sales:drafts.write', label: 'crear órdenes de venta' },
    { scope: 'crm:tasks.write', label: 'gestionar tareas del CRM' },
  ].filter(({ scope }) => !scopes.includes(scope)).map(({ label }) => label)
})

async function continueToClient(response: { redirect_url: string }) {
  await navigateTo(response.redirect_url, { external: true, replace: true })
}

async function approve() {
  if (!requestId || !selectedCompanyId.value || !selectedScopes.value.length) return
  loading.value = true
  try {
    const result = await authorizationService.approve(requestId, selectedCompanyId.value, selectedScopes.value)
    await continueToClient(result)
  } catch (error: any) {
    toast.add({ title: 'No se pudo autorizar', description: error?.data?.message || error?.statusMessage || 'Intentá de nuevo.', color: 'error' })
  } finally {
    loading.value = false
  }
}

async function deny() {
  if (!requestId) return navigateTo('/')
  loading.value = true
  try {
    const result = await authorizationService.deny(requestId)
    await continueToClient(result)
  } catch (error: any) {
    toast.add({ title: 'No se pudo rechazar la conexión', description: error?.data?.message || error?.statusMessage || 'La solicitud pudo haber vencido.', color: 'error' })
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="flex min-h-screen items-center justify-center bg-[#101113] px-4 py-8 text-[#e8e9ed] sm:py-12">
    <section class="w-full max-w-lg overflow-hidden rounded-2xl border border-[#34363b] bg-[#1b1d21] shadow-2xl">
      <header class="flex items-center gap-3 border-b border-[#34363b] px-5 py-5 sm:px-7">
          <div class="rounded-xl bg-[#103a30] p-3 text-[#00d99a]"><UIcon name="i-lucide-plug-zap" class="size-6" /></div>
          <div>
            <p class="text-xs font-medium text-[#00d99a]">Conexión segura</p>
            <h1 class="text-xl font-semibold">Autorizar conexión</h1>
          </div>
      </header>

      <div v-if="errorMessage" class="space-y-4 p-6">
        <UAlert color="error" icon="i-lucide-circle-alert" title="No se puede autorizar" :description="errorMessage" />
        <UButton label="Volver al inicio" to="/" color="neutral" variant="outline" />
      </div>

      <div v-else-if="request" class="flex flex-col gap-5 px-5 py-6 sm:px-7">
        <div class="flex items-center gap-3 rounded-xl border border-[#383b42] bg-[#24272d] p-4">
          <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#343840] text-[#c7cbd4]">
            <UIcon name="i-lucide-box" class="size-5" />
          </div>
          <div class="min-w-0">
            <p class="text-xs text-[#a6aab5]">Aplicación que solicita acceso</p>
            <p class="break-words text-lg font-semibold">{{ request.clientName }}</p>
          </div>
        </div>

        <UFormField label="Empresa" description="Cada conexión tiene acceso a una empresa.">
          <USelect v-model="selectedCompanyId" :items="companies" value-key="value" class="w-full" :disabled="companies.length < 2" />
        </UFormField>

        <div class="rounded-xl border border-[#383b42] bg-[#222429] p-4">
          <UFormField label="Permisos" description="Seleccioná los accesos que querés conceder.">
            <UCheckboxGroup v-model="selectedScopes" :items="requestedScopes" class="mt-4 space-y-3" />
          </UFormField>
          <p v-if="missingActionLabels.length" class="mt-3 text-xs text-muted">
            Esta solicitud no incluye permisos para {{ missingActionLabels.join(' ni ') }}. Podés autorizarlos cuando la aplicación los solicite.
          </p>
          <p class="mt-3 text-xs text-muted">Podés revocar el acceso en Configuración → Conexiones de IA.</p>
        </div>

        <div class="flex flex-col-reverse justify-end gap-2 border-t border-[#34363b] pt-4 sm:flex-row">
          <UButton label="Rechazar" color="neutral" variant="outline" :loading="loading" @click="() => { void (deny()) }" />
          <UButton label="Autorizar conexión" icon="i-lucide-shield-check" :disabled="!selectedCompanyId || !selectedScopes.length" :loading="loading" @click="approve" />
        </div>
      </div>
    </section>
  </main>
</template>
