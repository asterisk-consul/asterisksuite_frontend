<script setup lang="ts">
import ArcaNumberingPanel from '~/components/erp/ArcaNumberingPanel.vue'
import ArcaVepImport from '~/components/erp/ArcaVepImport.vue'
import { useAuthStore } from '~/modulos/auth/auth.store'
import { useCompanyRole } from '~/composables/useCompanyRole'
import { useCompanyNavigation } from '~/composables/useCompanyNavigation'
import { useRoles } from '~/modulos/access-control/composables/useRoles'
import { ArcaSettingsService, type ArcaSettings } from '~/modulos/erp/fiscal/services/arca-settings.service'
import { usePlatformModulesStore } from '~/modulos/platform-modules/platform-modules.store'

definePageMeta({ layout: 'default', middleware: ['auth'] })

const authStore = useAuthStore()
const modules = usePlatformModulesStore()
const { isOwnerOrAdmin } = useCompanyRole()
const { navigateToCompanyPath } = useCompanyNavigation()
const { hasPermission, fetchMyPermissionsIfNeeded } = useRoles()
const toast = useToast()
const companyId = computed(() => authStore.selectedCompany?.id ?? '')
const companyName = computed(() => authStore.selectedCompany?.name ?? '')
const companyOptions = computed(() => authStore.companies.map(company => ({ label: company.name, value: company.id })))
const isPlatformAdmin = computed(() => ['PLATFORM_OWNER', 'PLATFORM_ADMIN'].includes(authStore.user?.role ?? ''))
const moduleState = computed(() => modules.loadedCompanyId === companyId.value ? modules.moduleState('ARCA') : null)
const canManage = computed(() => moduleState.value === 'ENABLED'
  && (isOwnerOrAdmin.value || hasPermission('arca.connections.manage')))
const canViewVep = computed(() => modules.loadedCompanyId === companyId.value && modules.hasModule('TREASURY')
  && (isOwnerOrAdmin.value || hasPermission('payments.read')))
const canEditRoles = computed(() => isOwnerOrAdmin.value || hasPermission('roles.read'))

const sections = [
  { label: 'Conexión', value: 'connection', icon: 'i-lucide-plug-zap' },
  { label: 'VEP', value: 'vep', icon: 'i-lucide-landmark' },
  { label: 'Accesos', value: 'access', icon: 'i-lucide-shield-check' }
]
const section = ref('connection')
const production = ref(false)
const alias = ref('AsteriskSuite')
const importing = ref(false)
const showUpload = computed(() => importing.value || settings.value?.pending_certificate)

const settings = ref<ArcaSettings | null>(null)
const simulation = ref<ArcaSettings | null>(null)
const testResult = computed(() => simulation.value ?? settings.value)
const untrustedCertificate = computed(() => settings.value?.environment === 'HOMOLOGATION'
  && /certificado no emitido por AC de confianza/i.test(settings.value.last_test_message ?? ''))
const issuerCuit = ref('')
const companyCuit = ref('')
const vepCuit = computed(() => companyCuit.value || (production.value ? settings.value?.issuer_cuit : null))
const certificateFile = ref<File | null>(null)
const privateKeyFile = ref<File | null>(null)
const certificateInput = ref<HTMLInputElement | null>(null)
const privateKeyInput = ref<HTMLInputElement | null>(null)
const loading = ref(true)
const loadError = ref('')
const switchingCompany = ref(false)
type Action = 'csr' | 'credentials' | 'test' | 'simulate' | 'point' | 'invoices'
const action = ref<Action | null>(null)
const selectedPointOfSale = ref<number | undefined>(undefined)
let companyRevision = 0

const normalizedCuit = computed(() => issuerCuit.value.replace(/[\s-]/g, ''))
const validCuit = computed(() => /^\d{11}$/.test(normalizedCuit.value))
const canSaveCredentials = computed(() => Boolean(validCuit.value && certificateFile.value
  && (importing.value ? privateKeyFile.value : settings.value?.pending_certificate)))
const formatDate = (value: string | null) => value
  ? new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '—'

function errorMessage(error: any, fallback: string) {
  const message = error?.data?.message ?? error?.message
  return Array.isArray(message) ? message.join(' ') : message || fallback
}

async function selectCredential(event: Event, kind: 'certificate' | 'key') {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  const target = kind === 'certificate' ? certificateFile : privateKeyFile
  const revision = companyRevision
  target.value = null
  if (!file) return
  const header = await file.slice(0, 256).text().catch(() => '')
  if (revision !== companyRevision || input.files?.[0] !== file) return
  let error = ''
  if (/\.csr$/i.test(file.name) || /-----BEGIN (?:NEW )?CERTIFICATE REQUEST-----/.test(header)) {
    error = 'El CSR es la solicitud que se entrega a ARCA. Elegí el certificado que te devolvió ARCA.'
  } else if (file.size > 64 * 1024) {
    error = 'Cada archivo admite hasta 64 KB.'
  } else if (kind === 'key' && (!/-----BEGIN (?:RSA |EC |DSA )?PRIVATE KEY-----/.test(header) || /Proc-Type:\s*4,ENCRYPTED/i.test(header))) {
    error = 'Elegí la clave privada en formato PEM sin contraseña (.key o .pem).'
  } else if (kind === 'certificate' && !header.includes('-----BEGIN CERTIFICATE-----')) {
    error = 'Elegí el certificado X.509 en formato PEM (.crt, .cer o .pem).'
  }
  if (error) {
    input.value = ''
    toast.add({ title: 'Revisá el archivo seleccionado', description: error, color: 'error' })
    return
  }
  target.value = file
}

async function loadSettings() {
  if (!companyId.value) return
  const revision = companyRevision
  const activeCompanyId = companyId.value
  loading.value = true
  loadError.value = ''
  try {
    const [result] = await Promise.all([
      ArcaSettingsService.get(production.value),
      modules.fetchEffective(activeCompanyId),
      fetchMyPermissionsIfNeeded(activeCompanyId, authStore.user?.id).catch(() => null)
    ])
    if (revision !== companyRevision) return
    companyCuit.value = result.company_cuit ?? ''
    applySettings(result)
  } catch (error) {
    if (revision !== companyRevision) return
    settings.value = null
    loadError.value = errorMessage(error, 'Revisá tu acceso a la empresa.')
  } finally {
    if (revision === companyRevision) loading.value = false
  }
}

function applySettings(result: ArcaSettings) {
  simulation.value = null
  settings.value = result
  issuerCuit.value = result.pending_cuit ?? result.issuer_cuit ?? companyCuit.value
  alias.value = result.pending_alias || 'AsteriskSuite'
  selectedPointOfSale.value = result.point_of_sale ?? undefined
}

function clearFiles() {
  certificateFile.value = null
  privateKeyFile.value = null
  if (certificateInput.value) certificateInput.value.value = ''
  if (privateKeyInput.value) privateKeyInput.value.value = ''
}

async function openCompany(id: string | undefined) {
  if (!id || id === companyId.value || switchingCompany.value || action.value) return
  switchingCompany.value = true
  try {
    if (await navigateToCompanyPath(id, '/settings/arca')) return
  } catch (error) {
    toast.add({ title: 'No se pudo cambiar de empresa', description: errorMessage(error, 'Intentá nuevamente.'), color: 'error' })
  }
  switchingCompany.value = false
}

function toggleInvoiceTests(enabled: boolean) {
  if (production.value || simulation.value) return
  return runAction('invoices', () => ArcaSettingsService.enableInvoiceTests(enabled),
    enabled ? 'Pruebas de facturación habilitadas' : 'Pruebas de facturación desactivadas',
    'No se pudo cambiar la configuración de facturación')
}

async function runAction(
  kind: Action,
  request: () => Promise<ArcaSettings>,
  title: string,
  errorTitle: string
) {
  if (!canManage.value || action.value) return
  const revision = companyRevision
  action.value = kind
  try {
    const result = await request()
    if (companyRevision !== revision) return
    if (kind === 'simulate') simulation.value = result
    else applySettings(result)
    if (kind === 'credentials') {
      importing.value = false
      clearFiles()
    }
    toast.add({ title, color: kind === 'simulate' ? 'warning' : 'success' })
  } catch (error) {
    if (companyRevision !== revision) return
    toast.add({ title: errorTitle, description: errorMessage(error, 'Intentá nuevamente.'), color: 'error' })
    if (kind === 'test') await loadSettings()
  } finally {
    if (companyRevision === revision) action.value = null
  }
}

function saveCredentials() {
  const cuit = normalizedCuit.value
  const certificate = certificateFile.value
  const privateKey = privateKeyFile.value
  if (!certificate || !canSaveCredentials.value) return
  return runAction('credentials', () => ArcaSettingsService.saveCredentials(cuit, certificate, privateKey, production.value),
    'Credenciales guardadas', 'No se pudieron guardar las credenciales')
}

function testConnection() {
  return runAction('test', () => ArcaSettingsService.test(production.value), 'Conexión comprobada', 'Falló la prueba de ARCA')
}

function simulateConnection() {
  return runAction('simulate', ArcaSettingsService.simulateTest, 'Simulación completada', 'No se pudo iniciar la simulación')
}

function clearSimulation() {
  simulation.value = null
}

function savePointOfSale() {
  return runAction('point', () => ArcaSettingsService.selectPointOfSale(selectedPointOfSale.value ?? null, production.value),
    'Punto de venta guardado', 'No se pudo guardar el punto de venta')
}

async function downloadRequest() {
  if (!canManage.value || action.value || !validCuit.value) return
  action.value = 'csr'
  const revision = companyRevision
  try {
    const { request } = await ArcaSettingsService.generateRequest(normalizedCuit.value, alias.value.trim(), production.value)
    if (revision !== companyRevision) return
    const url = URL.createObjectURL(new Blob([request], { type: 'application/pkcs10' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `arca_${production.value ? 'produccion' : 'homologacion'}_${normalizedCuit.value}.csr`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    await loadSettings()
  } catch (error) {
    if (revision !== companyRevision) return
    toast.add({ title: 'No se pudo generar la solicitud', description: errorMessage(error, 'Intentá nuevamente.'), color: 'error' })
  } finally {
    if (revision === companyRevision) action.value = null
  }
}

watch([companyId, production], () => {
  companyRevision++
  importing.value = false
  action.value = null
  settings.value = null
  simulation.value = null
  issuerCuit.value = ''
  companyCuit.value = ''
  selectedPointOfSale.value = undefined
  clearFiles()
  if (!switchingCompany.value) void loadSettings()
}, { immediate: true })

onUnmounted(() => { companyRevision++ })
</script>

<template>
  <div class="flex w-full min-w-0 flex-col gap-6 p-4 sm:p-6">
    <AppPageHeader title="ARCA" description="Configurá la conexión y consultá los accesos fiscales de la empresa activa.">
      <template #actions>
        <UButton
          v-if="isPlatformAdmin"
          label="Administrar módulo"
          icon="i-lucide-blocks"
          variant="outline"
          :to="{ path: '/settings/platform-plans', query: { company: companyId, module: 'ARCA' } }"
        />
      </template>
    </AppPageHeader>

    <div v-if="loading || switchingCompany" class="py-10 text-center text-muted">Cargando configuración de ARCA…</div>
    <UAlert v-else-if="loadError" color="error" variant="subtle" title="No se pudo abrir ARCA" :description="loadError">
      <template #actions><UButton label="Reintentar" variant="outline" color="neutral" @click="loadSettings" /></template>
    </UAlert>

    <template v-else-if="settings">
      <div class="grid gap-3 rounded-xl border border-default bg-elevated/30 p-4 sm:grid-cols-3">
        <div class="min-w-0">
          <UFormField v-if="companyOptions.length > 1" label="Empresa activa">
            <USelectMenu
              :model-value="companyId"
              :items="companyOptions"
              value-key="value"
              :disabled="!!action"
              size="sm"
              class="w-full"
              @update:model-value="openCompany"
            />
          </UFormField>
          <template v-else>
            <p class="text-xs text-muted">Empresa activa</p>
            <p class="mt-1 break-words font-semibold">{{ companyName }}</p>
          </template>
        </div>
        <div>
          <p class="text-xs text-muted">Conexión</p>
          <p class="mt-1 font-semibold">{{ settings.issuer_cuit || 'Sin configurar' }}</p>
        </div>
        <div>
          <p class="text-xs text-muted">Estado del módulo</p>
          <UBadge class="mt-1" :color="moduleState === 'READ_ONLY' ? 'warning' : 'success'" variant="subtle">
            {{ moduleState === 'READ_ONLY' ? 'Solo lectura' : 'Habilitado' }}
          </UBadge>
        </div>
      </div>

      <UTabs v-model="section" :items="sections" :content="false" variant="link" />

      <div v-show="section === 'connection'" class="flex min-w-0 flex-col gap-4">
        <UFormField label="Ambiente de ARCA">
          <div class="flex gap-2">
            <UButton label="Homologación" :variant="production ? 'outline' : 'soft'" :disabled="!!action" @click="production = false" />
            <UButton label="Producción" :variant="production ? 'soft' : 'outline'" :disabled="!!action" @click="production = true" />
          </div>
        </UFormField>
        <UAlert
          color="info"
          variant="subtle"
          icon="i-lucide-flask-conical"
          :title="production ? 'Producción' : 'Homologación'"
          :description="production ? 'Configurá las credenciales reales y consultá los puntos de venta de ARCA.' : 'Probá la conexión de facturación en el entorno de pruebas de ARCA.'"
        />
        <UAlert v-if="!canManage" color="neutral" variant="subtle" icon="i-lucide-lock" title="Acceso de consulta" />
        <UCard v-if="canManage">
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 class="font-semibold">Credenciales de {{ production ? 'producción' : 'homologación' }}</h2>
                <p class="mt-1 text-sm text-muted">Cada ambiente conserva sus propias credenciales.</p>
              </div>
              <UBadge color="info" variant="subtle">{{ production ? 'Producción' : 'Homologación' }}</UBadge>
            </div>
          </template>

          <div class="flex flex-col gap-5">
            <div class="flex flex-wrap items-end gap-4">
              <UFormField label="CUIT emisor o representado" :error="issuerCuit && !validCuit ? 'Ingresá los 11 dígitos del CUIT.' : undefined" required>
                <UInput v-model="issuerCuit" :disabled="!!action || (!!settings.pending_certificate && !importing)" inputmode="numeric" maxlength="13" placeholder="30123456789" class="w-full" />
              </UFormField>
              <UFormField v-if="!importing && !settings.pending_certificate" label="Alias de la solicitud" required>
                <UInput v-model="alias" :disabled="!!action" maxlength="64" />
              </UFormField>
            </div>

            <div v-if="!importing" class="flex flex-col items-start gap-3 rounded-lg border border-default p-4">
              <p class="font-medium">{{ settings.configured ? 'Renovar certificado' : '1. Solicitar el certificado' }}</p>
              <p class="text-sm text-muted">
                Presentá el CSR en {{ production ? 'Administración de Certificados Digitales de ARCA' : 'WSASS para homologación' }}.
                La clave privada queda cifrada en AsteriskSuite.
                <template v-if="settings.configured">El certificado actual sigue activo hasta que guardes el nuevo.</template>
              </p>
              <UButton :label="settings.pending_certificate ? 'Volver a descargar CSR' : 'Generar y descargar CSR'" icon="i-lucide-download"
                :loading="action === 'csr'" :disabled="!validCuit || !!action || !alias.trim()" @click="downloadRequest" />
            </div>

            <div v-if="showUpload" class="grid gap-5 md:grid-cols-2">
              <UFormField :label="importing ? 'Certificado X.509' : '2. Subir el certificado que emitió ARCA'" description="CRT, CER o PEM en formato PEM. Máximo 64 KB." required>
                <input ref="certificateInput" type="file" accept=".pem,.crt,.cer" class="block w-full text-sm text-muted file:mr-3 file:rounded-md file:border-0 file:bg-elevated file:px-3 file:py-2 file:text-default" @change="selectCredential($event, 'certificate')">
              </UFormField>
              <UFormField v-if="importing" label="Clave privada original" description="Archivo KEY o PEM sin contraseña. Máximo 64 KB." required>
                <input ref="privateKeyInput" type="file" accept=".key,.pem" class="block w-full text-sm text-muted file:mr-3 file:rounded-md file:border-0 file:bg-elevated file:px-3 file:py-2 file:text-default" @change="selectCredential($event, 'key')">
              </UFormField>
            </div>
            <UButton class="self-start" variant="link" color="neutral" :disabled="!!action"
              :label="importing ? 'Volver a la solicitud CSR' : 'Ya tengo un certificado y su clave privada'"
              @click="clearFiles(); importing = !importing; issuerCuit = settings.pending_cuit ?? settings.issuer_cuit ?? issuerCuit" />
            <p v-if="importing && settings.pending_certificate" class="text-sm text-warning">Al guardar la importación se reemplaza la solicitud pendiente.</p>

            <div v-if="settings?.configured" class="rounded-lg border border-default bg-elevated/40 p-4 text-sm">
              <div class="flex flex-wrap items-center gap-2">
                <UIcon name="i-lucide-key-round" class="size-4 text-primary" />
                <span class="font-medium">Certificado configurado</span>
                <UBadge color="neutral" variant="subtle">{{ settings.issuer_cuit }}</UBadge>
              </div>
              <p class="mt-2 break-all text-muted">{{ settings.certificate_subject || 'Sujeto del certificado disponible' }}</p>
              <p class="mt-1 text-xs text-muted">Vence: {{ formatDate(settings.certificate_valid_to) }}</p>
            </div>

            <div class="flex flex-wrap justify-end gap-3">
              <UButton v-if="settings.simulation_enabled" label="Simular con datos ficticios" icon="i-lucide-flask-conical" color="warning" variant="soft" :loading="action === 'simulate'" :disabled="!!action" @click="simulateConnection" />
              <UButton v-if="showUpload" label="Guardar certificado" icon="i-lucide-lock-keyhole" :loading="action === 'credentials'" :disabled="!canSaveCredentials || !!action" @click="saveCredentials" />
              <UButton label="Probar conexión con ARCA" icon="i-lucide-plug-zap" color="neutral" variant="outline" :loading="action === 'test'" :disabled="!settings.configured || !!action" @click="testConnection" />
            </div>
          </div>
        </UCard>

        <UCard>
          <template #header>
            <h2 class="font-semibold">Resultado y punto de venta</h2>
          </template>
          <div class="flex flex-col gap-4">
            <div v-if="testResult?.last_test_status === 'READY'" class="flex items-start gap-3 rounded-lg border p-4" :class="testResult.simulated ? 'border-warning/30 bg-warning/5' : 'border-success/30 bg-success/5'">
              <UIcon :name="testResult.simulated ? 'i-lucide-flask-conical' : 'i-lucide-circle-check'" class="mt-0.5 size-5" :class="testResult.simulated ? 'text-warning' : 'text-success'" />
              <div>
                <p class="font-medium">{{ testResult.simulated ? 'Resultado simulado' : 'Conexión comprobada' }}</p>
                <p class="text-sm text-muted">{{ testResult.last_test_message }}</p>
                <p class="mt-1 text-xs text-muted">Última prueba: {{ formatDate(testResult.last_tested_at) }}</p>
              </div>
            </div>
            <div v-else-if="settings?.last_test_status === 'ERROR'" class="flex items-start gap-3 rounded-lg border border-error/30 bg-error/5 p-4">
              <UIcon name="i-lucide-circle-x" class="mt-0.5 size-5 text-error" />
              <div>
                <p class="font-medium">{{ untrustedCertificate ? 'ARCA no reconoce el certificado en homologación' : 'No se pudo validar el acceso' }}</p>
                <template v-if="untrustedCertificate">
                  <p class="mt-1 text-sm">Para probar la conexión, usá un certificado de pruebas emitido por WSASS. Los certificados de producción solo funcionan en producción.</p>
                  <a class="mt-2 inline-flex items-center gap-1 text-sm text-primary underline" href="https://www.arca.gob.ar/ws/programadores/certificados-digitales.asp" target="_blank" rel="noopener noreferrer">
                    Cómo obtener el certificado de homologación
                    <UIcon name="i-lucide-external-link" class="size-4" />
                  </a>
                </template>
                <p class="text-sm text-muted" :class="{ 'mt-2': untrustedCertificate }">{{ settings.last_test_message }}</p>
                <p class="mt-1 text-xs text-muted">Última prueba: {{ formatDate(settings.last_tested_at) }}</p>
              </div>
            </div>
            <p v-else class="text-sm text-muted">{{ canManage ? 'Guardá las credenciales y probá la conexión para consultar los puntos de venta habilitados.' : 'Todavía no hay una prueba de conexión registrada.' }}</p>

            <div v-if="simulation" class="flex flex-wrap gap-2">
              <span class="w-full text-sm text-muted">Puntos de venta de muestra:</span>
              <UBadge v-for="point in simulation.points_of_sale" :key="point.number" color="warning" variant="subtle">{{ String(point.number).padStart(5, '0') }} · {{ point.emissionType }}</UBadge>
              <UButton label="Volver al resultado guardado" size="xs" color="neutral" variant="ghost" @click="clearSimulation" />
            </div>
            <div v-else-if="canManage && settings.last_test_status === 'READY' && settings.points_of_sale.length" class="flex flex-col gap-3 sm:flex-row sm:items-end">
              <UFormField label="Punto de venta" description="Se elige entre los puntos que devolvió ARCA." class="w-full sm:max-w-sm">
                <USelect
                  v-model="selectedPointOfSale"
                  :items="settings.points_of_sale.map(point => ({ label: `${String(point.number).padStart(5, '0')} · ${point.emissionType}`, value: point.number }))"
                  value-key="value"
                  placeholder="Seleccionar punto de venta"
                  class="w-full"
                />
              </UFormField>
              <UButton label="Guardar punto de venta" icon="i-lucide-save" variant="outline" :loading="action === 'point'" :disabled="!!action || selectedPointOfSale === settings.point_of_sale || selectedPointOfSale === undefined" @click="savePointOfSale" />
            </div>
            <p v-if="settings?.point_of_sale" class="text-sm text-muted">Punto de venta seleccionado: <strong>{{ String(settings.point_of_sale).padStart(5, '0') }}</strong></p>
          </div>
        </UCard>
        <UCard v-if="!production && !simulation && canManage">
          <USwitch :model-value="!!settings.invoice_tests_enabled" :loading="action === 'invoices'"
            :disabled="!!action || (!settings.invoice_tests_enabled && (settings.last_test_status !== 'READY' || !settings.point_of_sale || selectedPointOfSale !== settings.point_of_sale))"
            label="Probar facturas de venta en homologación"
            description="Habilita la solicitud manual de un CAE sin valor fiscal para facturas A, B y C confirmadas de productos en pesos. La numeración interna queda intacta."
            @update:model-value="toggleInvoiceTests" />
          <p class="mt-2 text-sm text-muted">Requiere conexión verificada y un punto de venta guardado. Al cambiar el certificado o el punto de venta, volvé a habilitar las pruebas.</p>
        </UCard>
        <ArcaNumberingPanel
          v-if="canManage && !simulation && !action && settings.last_test_status === 'READY' && settings.point_of_sale && selectedPointOfSale === settings.point_of_sale"
          :key="[companyId, production, settings.point_of_sale, settings.certificate_serial].join('-')"
          :production="production" :point="settings.point_of_sale"
        />
      </div>

      <UCard v-if="section === 'vep'">
        <template #header><h2 class="font-semibold">Volantes electrónicos de pago</h2></template>
        <div class="flex flex-col items-start gap-3">
          <template v-if="canViewVep">
            <ArcaVepImport v-if="vepCuit" :key="companyId + vepCuit" :company-id="companyId"
              :cuit="vepCuit" :read-only="moduleState !== 'ENABLED' || modules.moduleState('TREASURY') !== 'ENABLED' || !(isOwnerOrAdmin || hasPermission('payments.create'))" />
            <UButton v-else-if="!production" label="Consultar CUIT de producción" :disabled="!!action" icon="i-lucide-building-2" @click="production = true" />
            <UButton v-else label="Configurar CUIT y certificado de producción" variant="outline" @click="section = 'connection'" />
            <p class="text-sm text-muted">En Tesorería podés consultar los VEP de retenciones registrados y sus pagos.</p>
          </template>
          <UButton v-if="canViewVep" variant="outline" label="Abrir VEP en Tesorería" icon="i-lucide-arrow-up-right" to="/erp/treasury/taxes-services?section=vep" />
          <p v-else class="text-sm text-muted">Este acceso requiere Tesorería habilitada y permiso para ver pagos.</p>
        </div>
      </UCard>

      <UCard v-if="section === 'access'">
        <template #header><h2 class="font-semibold">Permisos de ARCA</h2></template>
        <dl class="flex flex-col gap-4">
          <div>
            <dt class="text-sm font-medium">Consultar el estado y la configuración de ARCA</dt>
            <dd class="text-sm text-muted">Ver el CUIT, el resultado de la prueba y el punto de venta de la empresa.</dd>
          </div>
          <div>
            <dt class="text-sm font-medium">Administrar credenciales, pruebas y punto de venta de ARCA</dt>
            <dd class="text-sm text-muted">Incluye la consulta y permite guardar credenciales y validar la conexión.</dd>
          </div>
          <div>
            <dt class="text-sm font-medium">Solicitar y consultar CAE de prueba</dt>
            <dd class="text-sm text-muted">Requiere Ver ventas y el permiso arca.invoices.authorize. El administrador habilita las pruebas en Homologación.</dd>
          </div>
        </dl>
        <template v-if="canEditRoles" #footer>
          <UButton label="Abrir Roles y permisos" icon="i-lucide-arrow-up-right" variant="outline" to="/settings/roles" />
        </template>
      </UCard>
    </template>
  </div>
</template>
