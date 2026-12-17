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
  <main class="flex min-h-screen items-center justify-center bg-neutral-950 px-4 py-10">
    <UCard class="w-full max-w-xl border border-default bg-default shadow-xl">
      <template #header>
        <div class="flex items-center gap-3">
          <div class="rounded-xl bg-primary/10 p-3 text-primary"><UIcon name="i-lucide-plug-zap" class="size-6" /></div>
          <div>
            <p class="text-xs font-semibold uppercase tracking-wide text-primary">Conexión segura</p>
            <h1 class="text-xl font-semibold">Conectar con una IA</h1>
          </div>
        </div>
      </template>

      <div v-if="errorMessage" class="space-y-4">
        <UAlert color="error" icon="i-lucide-circle-alert" title="No se puede autorizar" :description="errorMessage" />
        <UButton label="Volver al inicio" to="/" color="neutral" variant="outline" />
      </div>

      <div v-else-if="request" class="space-y-6">
        <div>
          <p class="text-sm text-muted">La aplicación</p>
          <p class="mt-1 text-lg font-semibold">{{ request.clientName }}</p>
          <p class="mt-2 text-sm text-muted">solicita acceso a Asterisk Suite. Elegí a qué empresa darle acceso.</p>
        </div>

        <UFormField label="Empresa" description="La conexión queda limitada a una empresa. Para otra, autorizala por separado.">
          <USelect v-model="selectedCompanyId" :items="companies" value-key="value" class="w-full" :disabled="companies.length < 2" />
        </UFormField>

        <div class="rounded-lg border border-default bg-elevated/40 p-4">
          <UFormField label="Acceso solicitado" description="Elegí qué autorizar. Asterisk Suite verifica también tus permisos en la empresa.">
            <UCheckboxGroup v-model="selectedScopes" :items="requestedScopes" class="mt-3" />
          </UFormField>
          <p v-if="missingActionLabels.length" class="mt-3 text-xs text-muted">
            Esta solicitud no incluye permisos para {{ missingActionLabels.join(' ni ') }}. Podés autorizarlos cuando la aplicación los solicite.
          </p>
          <p class="mt-3 text-xs text-muted">Podés revocar el acceso en Configuración → Conexiones de IA.</p>
        </div>

        <div class="flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <UButton label="Rechazar" color="neutral" variant="outline" :loading="loading" @click="() => { void (deny()) }" />
          <UButton label="Autorizar conexión" icon="i-lucide-shield-check" :disabled="!selectedCompanyId || !selectedScopes.length" :loading="loading" @click="approve" />
        </div>
      </div>
    </UCard>
  </main>
</template>
