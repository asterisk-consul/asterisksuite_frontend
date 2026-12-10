<script setup lang="ts">
import { reactive, watch, computed, onMounted, nextTick } from 'vue'
import type { SelectMenuItem } from '@nuxt/ui'

import type { BusinessPartyForm, BusinessPartyType } from '~/modulos/logistica/master-data/bussiness-parties/types/bussines-parties.types'
import type { Location } from '~/modulos/logistica/master-data/locations/types/locations.types'

import { mapBusinessPartyToForm } from '~/modulos/logistica/master-data/bussiness-parties/mapper/mapFormToBusines'
import { useLocationsStore } from '~/modulos/logistica/master-data/locations/store/locations.store'
import { useLocations } from '~/modulos/logistica/master-data/locations/composables/useLocations'
import LocationModal from '~/modulos/logistica/master-data/locations/components/LocationModal.vue'
import EmployeeLaborData from '~/modulos/erp/employees/components/EmployeeLaborData.vue'
import PartyFiscalProfileTab from '~/modulos/erp/fiscal/components/PartyFiscalProfileTab.vue'
import { useSupplierAccess } from '~/modulos/access-control/composables/useSupplierAccess'

export interface ExtraTab {
  label: string
  slot: string
}

const props = defineProps<{
  modelValue?: BusinessPartyForm
  loading?: boolean
  error?: string | null
  errors?: Record<string, string>
  extraTabs?: ExtraTab[]
  headerTitle?: string
  allowedTypes?: BusinessPartyType[]
}>()

const emit = defineEmits<{
  submit: [BusinessPartyForm]
  cancel: []
}>()

const form = reactive<BusinessPartyForm & { createUser?: boolean; user_name?: string; user_email?: string; user_password?: string; user_whatsapp_phone?: string }>({
  id: undefined,
  type: 'CUSTOMER',
  name: '',
  first_name: '',
  last_name: '',
  business_names: '',
  document_type: '',
  vat_condition: '',
  tax_id: '',
  exemption_rate: 0,
  email: '',
  locations: [],
  contacts: [],
  bank_accounts: [],
  active: true,
  position: '',
  department: '',
  hire_date: '',
  salary: '',
  currency_code: 'ARS',
  default_commission_rate: 0,
  is_salesperson: false,
  commission_base: 'INVOICED',
  partner_kind: 'PARTNER',
  customer_enabled: false,
  share_percentage: '',
  capital_contributed: '',
  createUser: false,
  user_name: '',
  user_email: '',
  user_password: '',
  user_whatsapp_phone: ''
})
const submitting = ref(false)
const activeTab = ref('taxes')
const vatConditionError = ref('')
const requiresVatCondition = computed(() =>
  form.type === 'CUSTOMER' || form.type === 'SUPPLIER' || ((form.type === 'EMPLOYEE' || form.type === 'PARTNER') && form.customer_enabled)
)
watch(() => props.loading, (loading) => {
  if (!loading) submitting.value = false
})
watch(() => form.vat_condition, (condition) => {
  if (condition) vatConditionError.value = ''
})

// Expose form state to slot content via slot props
// (provide/inject doesn't work parent→child, only ancestor→descendant)

const isPerson = computed(() => form.type === 'EMPLOYEE' || form.type === 'PARTNER')
const isInvestor = computed(() => form.type === 'PARTNER' && form.partner_kind === 'INVESTOR')

watch(() => form.partner_kind, (kind) => {
  if (kind === 'INVESTOR') {
    form.share_percentage = ''
    form.capital_contributed = ''
    form.is_salesperson = false
    form.default_commission_rate = 0
  }
})

// Sync name ↔ first_name/last_name for person types
watch(() => form.type, (newType, oldType) => {
  if (newType === 'TAX_AUTHORITY') {
    // Tax authorities (e.g. ARCA) are identified by their name, not a counterparty CUIT.
    form.document_type = ''
    form.tax_id = ''
  }

  const becamePerson = newType === 'EMPLOYEE' || newType === 'PARTNER'
  const wasPerson = oldType === 'EMPLOYEE' || oldType === 'PARTNER'

  // When switching TO person type, split name into first/last
  if (becamePerson && !wasPerson && form.name && !form.first_name) {
    const parts = form.name.split(' ')
    form.first_name = parts[0] || ''
    form.last_name = parts.slice(1).join(' ')
  }

  // When switching FROM person type, merge first/last into name
  if (!becamePerson && wasPerson && form.first_name) {
    form.name = [form.first_name, form.last_name].filter(Boolean).join(' ')
  }

  // Default document type for person types
  if (becamePerson && !form.document_type) {
    form.document_type = 'DNI'
  }
})

// Merge first_name/last_name into name before submit for person types
const mergePersonName = () => {
  if (isPerson.value && form.first_name) {
    form.name = [form.first_name, form.last_name].filter(Boolean).join(' ')
  }
}

watch(
  () => props.modelValue,
  (val) => {
    if (!val) return
    if ('locations' in val) {
      Object.assign(form, val)
    } else {
      Object.assign(form, mapBusinessPartyToForm(val))
    }
    if (props.allowedTypes?.length && !props.allowedTypes.includes(form.type)) {
      form.type = props.allowedTypes[0]!
    }
    // If loading a person type, split name into first/last
    if (isPerson.value && form.name && !form.first_name) {
      const parts = form.name.split(' ')
      form.first_name = parts[0] || ''
      form.last_name = parts.slice(1).join(' ')
    }
  },
  { immediate: true }
)

type BusinessPartyTypeOption = { label: string; value: BusinessPartyType }

const typeOptions: BusinessPartyTypeOption[] = [
  { label: 'Acreedor', value: 'CREDITOR' },
  { label: 'Cliente', value: 'CUSTOMER' },
  { label: 'Proveedor', value: 'SUPPLIER' },
  { label: 'Empleado', value: 'EMPLOYEE' },
  { label: 'Socio', value: 'PARTNER' },
  { label: 'Ente Impositivo', value: 'TAX_AUTHORITY' },
  { label: 'Servicio Público', value: 'UTILITY' },
  { label: 'Entidad Financiera', value: 'FINANCIAL' },
  { label: 'Proveedor de Servicios', value: 'SERVICE_PROVIDER' }
]

const { canReadSuppliers } = useSupplierAccess()
const availableTypeOptions = computed(() => typeOptions.filter(option =>
  (!props.allowedTypes?.length || props.allowedTypes.includes(option.value))
  && (option.value !== 'SUPPLIER' || canReadSuppliers.value)
))

const typeLabels: Record<BusinessPartyType, string> = {
  CREDITOR: 'Acreedor',
  CUSTOMER: 'Cliente',
  SUPPLIER: 'Proveedor',
  EMPLOYEE: 'Empleado',
  PARTNER: 'Socio',
  TAX_AUTHORITY: 'Ente impositivo',
  UTILITY: 'Servicio público',
  FINANCIAL: 'Entidad financiera',
  SERVICE_PROVIDER: 'Proveedor de servicios'
}

watch(availableTypeOptions, (options) => {
  const allowed = options.map(option => option.value)
  if (allowed.length && !allowed.includes(form.type)) form.type = allowed[0]!
}, { immediate: true })

const documentTypeOptions: SelectMenuItem[] = [
  { label: 'CUIT', value: 'CUIT' },
  { label: 'DNI', value: 'DNI' },
  { label: 'CUIL', value: 'CUIL' },
  { label: 'LE', value: 'LE' },
  { label: 'LC', value: 'LC' },
  { label: 'Pasaporte', value: 'PASAPORTE' }
]

// ─── Document validation ──────────────────────────────────
const toast = useToast()

const documentPattern: Record<string, { regex: RegExp; length: string; placeholder: string }> = {
  CUIT:      { regex: /^\d{11}$/,  length: '11 dígitos',  placeholder: '20123456789' },
  CUIL:      { regex: /^\d{11}$/,  length: '11 dígitos',  placeholder: '20123456789' },
  DNI:       { regex: /^\d{7,8}$/, length: '7 u 8 dígitos', placeholder: '12345678' },
  LE:        { regex: /^\d{7,8}$/, length: '7 u 8 dígitos', placeholder: '12345678' },
  LC:        { regex: /^\d{7,8}$/, length: '7 u 8 dígitos', placeholder: '12345678' },
  PASAPORTE: { regex: /^[A-Za-z0-9]{5,20}$/, length: '5-20 caracteres', placeholder: 'AB123456' }
}

const docPlaceholder = computed(() => {
  const rule = documentPattern[form.document_type ?? '']
  return rule?.placeholder || '20123456789'
})

const docMaxLength = computed(() => {
  const rule = documentPattern[form.document_type ?? '']
  if (!rule) return 20
  if (rule.length.includes('11')) return 11
  if (rule.length.includes('8')) return 8
  return 20
})

const isPassport = computed(() => form.document_type === 'PASAPORTE')

function sanitizeDocumentInput(e: Event) {
  if (isPassport.value) return // Allow alphanumeric for passport
  const input = e.target as HTMLInputElement
  input.value = input.value.replace(/\D/g, '')
  form.tax_id = input.value
}

function validateDocument(): boolean {
  if (form.type === 'TAX_AUTHORITY') return true
  if (!form.document_type) {
    toast.add({ title: 'Seleccioná un tipo de documento primero', color: 'warning', icon: 'i-lucide-alert-circle' })
    return false
  }
  if (!form.tax_id) return true // Optional field, skip if empty
  const rule = documentPattern[form.document_type]
  if (!rule) return true
  if (!rule.regex.test(form.tax_id)) {
    toast.add({
      title: `El ${form.document_type} debe tener ${rule.length}`,
      description: `Ejemplo: ${rule.placeholder}`,
      color: 'error',
      icon: 'i-lucide-alert-circle'
    })
    return false
  }
  return true
}

// ─── Locations ──────────────────────────────────────────
const locationsStore = useLocationsStore()
const showLocationModal = ref(false)

onMounted(async () => {
  await locationsStore.fetchAll()
})

const { items: locationOptions } = useLocations(computed(() => locationsStore.items))

function onLocationCreated(location: Location) {
  // Esperar a que el store actualice locationOptions antes de crear la entrada
  nextTick(() => {
    form.locations.push({
      location_id: location.id,
      label: [location.address, location.city].filter(Boolean).join(' - ')
    })
  })
}

const addLocation = () => {
  form.locations.push({ location_id: '', label: '' })
}

const removeLocation = (i: number) => {
  form.locations.splice(i, 1)
}

const addContact = () => {
  form.contacts.push({ first_name: '', last_name: '', role: '', phone: '', email: '' })
}

const removeContact = (i: number) => {
  form.contacts.splice(i, 1)
}

const addBankAccount = () => {
  form.bank_accounts.push({
    cbu: '', alias: '', bank_name: '', account_type: '',
    currency: '', description: '', holder_name: '', is_default: false
  })
}

const removeBankAccount = (i: number) => {
  form.bank_accounts.splice(i, 1)
}

const submit = () => {
  if (props.loading || submitting.value) return
  mergePersonName()
  form.name = form.name.trim().replace(/\s+/g, ' ')
  if (!form.name) {
    toast.add({ title: 'Ingresá el nombre o la razón social', color: 'warning', icon: 'i-lucide-alert-circle' })
    return
  }
  if (requiresVatCondition.value && !form.vat_condition) {
    vatConditionError.value = 'Seleccioná la condición real del cliente o proveedor.'
    activeTab.value = 'taxes'
    toast.add({
      title: 'Falta la condición frente al IVA',
      description: 'Elegí Responsable Inscripto, Monotributista, Consumidor Final o Exento en la pestaña Impuestos.',
      color: 'warning',
      icon: 'i-lucide-alert-circle'
    })
    return
  }
  if (!validateDocument()) return

  // Build submit data with create_user if enabled
  const submitData: any = { ...form }

  if (form.createUser && form.user_name && form.user_email && form.user_password) {
    submitData.create_user = {
      name: form.user_name,
      email: form.user_email,
      password: form.user_password,
      whatsapp_phone: form.user_whatsapp_phone
    }
  }

  // Remove internal UI fields
  delete submitData.createUser
  delete submitData.user_name
  delete submitData.user_email
  delete submitData.user_password
  delete submitData.user_whatsapp_phone

  submitting.value = true
  emit('submit', submitData)
}

const cancel = () => {
  emit('cancel')
}

const baseTabs = [
  { label: 'Impuestos', slot: 'taxes' },
  { label: 'Direcciones', slot: 'locations' },
  { label: 'Contactos', slot: 'contacts' },
  { label: 'Cuentas Bancarias', slot: 'bankAccounts' }
]

// Tabs internos según el tipo seleccionado
const internalExtraTabs = computed(() => {
  if (form.type === 'EMPLOYEE') {
    return [{ label: 'Datos Laborales', slot: 'employeeData' }]
  }
  if (form.type === 'PARTNER') {
    return [{ label: 'Participación', slot: 'partnerData' }]
  }
  return []
})

// Combinar tabs internos + tabs del padre (backward compat)
const allExtraTabs = computed(() => [
  ...internalExtraTabs.value,
  ...(props.extraTabs || [])
])

const tabs = computed(() => {
  const hideTaxes = (form.type === 'PARTNER' || form.type === 'EMPLOYEE') && !form.customer_enabled
  const filtered = hideTaxes ? baseTabs.filter(t => t.slot !== 'taxes') : baseTabs
  const createUserTab = (form.type === 'EMPLOYEE' || form.type === 'PARTNER')
    ? [{ label: 'Usuario de Acceso', slot: 'createUser' }]
    : []
  return [...filtered, ...allExtraTabs.value, ...createUserTab].map(tab => ({ ...tab, value: tab.slot }))
})
watch(tabs, items => {
  if (!items.some(item => item.value === activeTab.value)) activeTab.value = items[0]?.value ?? ''
}, { immediate: true })

const displayTitle = computed(() => {
  if (props.headerTitle) return props.headerTitle
  const typeLabels: Record<string, string> = {
    CREDITOR: 'Acreedor',
    CUSTOMER: 'Cliente',
    SUPPLIER: 'Proveedor',
    EMPLOYEE: 'Empleado',
    PARTNER: 'Socio',
    TAX_AUTHORITY: 'Ente Impositivo',
    UTILITY: 'Servicio Público',
    FINANCIAL: 'Entidad Financiera',
    SERVICE_PROVIDER: 'Proveedor de Servicios'
  }
  return `Nuevo ${typeLabels[form.type] || 'Registro'}`
})
</script>

<template>
  <UForm :state="form" class="mx-auto space-y-6" @submit="submit">
    <!-- HEADER -->
    <div>
      <h2 class="text-2xl font-semibold">{{ displayTitle }}</h2>
      <p class="text-sm text-gray-500">Completá la información</p>
      <UAlert
        v-if="props.error"
        class="rounded-none"
        color="error"
        variant="soft"
        :title="props.error"
      />
    </div>

    <!-- DATOS BASICOS -->
    <UCard>
      <template #header>
        <h3 class="font-semibold">Datos básicos</h3>
      </template>

      <div class="space-y-4">
        <div class="grid grid-cols-2 gap-4">
          <UFormField label="Tipo" name="type">
            <USelectMenu
              v-if="availableTypeOptions.length > 1"
              v-model="form.type"
              :items="availableTypeOptions"
              value-key="value"
              class="w-full"
            />
            <div v-else class="flex min-h-9 items-center">
              <UBadge color="primary" variant="subtle">{{ typeLabels[form.type] }}</UBadge>
            </div>
          </UFormField>

          <!-- Person type: Nombre + Apellido -->
          <template v-if="isPerson">
            <UFormField label="Nombre" name="first_name">
              <UInput v-model="form.first_name" class="w-full" />
            </UFormField>

            <UFormField label="Apellido" name="last_name">
              <UInput v-model="form.last_name" class="w-full" />
            </UFormField>
          </template>

          <!-- Company type: Razón Social -->
          <template v-else>
            <UFormField label="Razón Social" name="name" :error="props.errors?.name">
              <UInput v-model="form.name" class="w-full" />
            </UFormField>

            <UFormField label="Nombre Fantasía" name="business_names">
              <UInput v-model="form.business_names" class="w-full" />
            </UFormField>
          </template>

          <UFormField label="Email" name="email">
            <UInput v-model="form.email" type="email" class="w-full" />
          </UFormField>

          <template v-if="form.type !== 'TAX_AUTHORITY'">
            <UFormField label="Tipo Documento" name="document_type">
              <USelectMenu
                v-model="form.document_type"
                :items="documentTypeOptions"
                value-key="value"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Número de Documento" name="tax_id">
              <UInput
                v-model="form.tax_id"
                :placeholder="docPlaceholder"
                :maxlength="docMaxLength"
                class="w-full"
                @input="sanitizeDocumentInput"
              />
            </UFormField>
          </template>

          <UFormField label="Activo" name="active">
            <USwitch v-model="form.active" />
          </UFormField>
        </div>
      </div>
    </UCard>

    <!-- TABS -->
    <UTabs v-model="activeTab" :items="tabs" variant="link" class="w-full">
      <!-- TAXES -->
      <template #taxes>
        <PartyFiscalProfileTab
          v-model:vat-condition="form.vat_condition"
          v-model:exemption-rate="form.exemption_rate"
          :vat-condition-required="requiresVatCondition"
          :vat-condition-error="vatConditionError"
          :party-id="form.id"
        />
      </template>

      <!-- LOCATIONS -->
      <template #locations>
        <UCard>
          <template #header>
            <div class="flex items-center justify-between">
              <h3 class="font-semibold">Direcciones</h3>
              <div class="flex gap-2">
                <UButton size="sm" icon="i-heroicons-plus" @click="addLocation">
                  Agregar
                </UButton>
                <UButton size="sm" icon="i-lucide-map-pin-plus" variant="outline" @click="() => { showLocationModal = true }">
                  Crear nueva
                </UButton>
              </div>
            </div>
          </template>

          <div class="space-y-3">
            <div
              v-for="(l, i) in form.locations"
              :key="i"
              class="flex items-center gap-3"
            >
              <USelectMenu
                v-model="l.location_id"
                :items="locationOptions"
                value-key="value"
                placeholder="Seleccionar ubicación"
                searchable
                class="flex-1"
              />
              <UInput v-model="l.label" placeholder="Etiqueta" class="flex-1" />
              <UButton
                icon="i-heroicons-trash"
                color="error"
                variant="soft"
                @click="removeLocation(i)"
              />
            </div>

            <UAlert
              v-if="!form.locations.length"
              color="neutral"
              variant="soft"
              title="Sin direcciones"
              description="Aggregá una ubicación existente o creá una nueva"
            />
          </div>
        </UCard>

        <LocationModal v-model:open="showLocationModal" @success="onLocationCreated" />
      </template>

      <!-- CONTACTS -->
      <template #contacts>
        <UCard>
          <template #header>
            <div class="flex items-center justify-between">
              <h3 class="font-semibold">Contactos</h3>
              <UButton size="sm" icon="i-heroicons-plus" @click="addContact">
                Agregar
              </UButton>
            </div>
          </template>

          <div class="space-y-4">
            <div
              v-for="(c, i) in form.contacts"
              :key="i"
              class="space-y-3 rounded-lg border p-4"
            >
              <div class="grid grid-cols-2 gap-3">
                <UInput v-model="c.first_name" placeholder="Nombre" />
                <UInput v-model="c.last_name" placeholder="Apellido" />
              </div>
              <div class="grid grid-cols-3 gap-3">
                <UInput v-model="c.role" placeholder="Cargo" />
                <UInput v-model="c.phone" placeholder="Teléfono" />
                <UInput v-model="c.email" placeholder="Email" />
              </div>
              <div class="flex justify-end">
                <UButton
                  size="xs"
                  color="error"
                  variant="soft"
                  icon="i-heroicons-trash"
                  @click="removeContact(i)"
                >
                  Eliminar
                </UButton>
              </div>
            </div>

            <UAlert
              v-if="!form.contacts.length"
              color="neutral"
              variant="soft"
              title="Sin contactos"
            />
          </div>
        </UCard>
      </template>

      <!-- BANK ACCOUNTS -->
      <template #bankAccounts>
        <UCard>
          <template #header>
            <div class="flex items-center justify-between">
              <h3 class="font-semibold">Cuentas Bancarias</h3>
              <UButton size="sm" icon="i-heroicons-plus" @click="addBankAccount">
                Agregar
              </UButton>
            </div>
          </template>

          <div class="space-y-4">
            <div
              v-for="(b, i) in form.bank_accounts"
              :key="i"
              class="space-y-3 rounded-lg border p-4"
            >
              <div class="grid grid-cols-2 gap-3">
                <UInput v-model="b.cbu" placeholder="CBU" />
                <UInput v-model="b.alias" placeholder="Alias" />
              </div>
              <div class="grid grid-cols-2 gap-3">
                <UInput v-model="b.bank_name" placeholder="Banco" />
                <USelectMenu
                  v-model="b.account_type"
                  :items="[
                    { label: 'Cuenta Corriente', value: 'CUENTA_CORRIENTE' },
                    { label: 'Caja de Ahorro', value: 'CAJA_AHORRO' }
                  ]"
                  value-key="value"
                  placeholder="Tipo de cuenta"
                />
              </div>
              <div class="grid grid-cols-2 gap-3">
                <USelectMenu
                  v-model="b.currency"
                  :items="[
                    { label: 'Pesos (ARS)', value: 'ARS' },
                    { label: 'Dólares (USD)', value: 'USD' }
                  ]"
                  value-key="value"
                  placeholder="Moneda"
                />
                <UInput v-model="b.holder_name" placeholder="Nombre titular" />
              </div>
              <div class="grid grid-cols-2 gap-3">
                <UInput v-model="b.description" placeholder="Descripción" />
                <UCheckbox v-model="b.is_default" label="Cuenta principal" />
              </div>
              <div class="flex justify-end">
                <UButton
                  size="xs"
                  color="error"
                  variant="soft"
                  icon="i-heroicons-trash"
                  @click="removeBankAccount(i)"
                >
                  Eliminar
                </UButton>
              </div>
            </div>

            <UAlert
              v-if="!form.bank_accounts.length"
              color="neutral"
              variant="soft"
              title="Sin cuentas bancarias"
            />
          </div>
        </UCard>
      </template>

      <!-- INTERNAL TABS: Employee -->
      <template v-if="form.type === 'EMPLOYEE'" #employeeData>
        <div class="space-y-4">
          <UCard>
            <div class="flex items-start justify-between gap-4">
              <div>
                <p class="font-medium">Habilitar como cliente interno</p>
                <p class="mt-1 text-sm text-muted">
                  Permite seleccionar al empleado en presupuestos, órdenes, remitos y facturas sin duplicar su DNI o CUIT.
                </p>
              </div>
              <USwitch v-model="form.customer_enabled" aria-label="Habilitar como cliente interno" />
            </div>
          </UCard>
          <EmployeeLaborData :form="form" />
        </div>
      </template>

      <!-- INTERNAL TABS: Partner -->
      <template v-if="form.type === 'PARTNER'" #partnerData>
        <UCard>
          <template #header>
            <h3 class="font-semibold">Socio o inversionista</h3>
          </template>
          <div class="space-y-4">
            <div class="flex items-start justify-between gap-4">
              <div>
                <p class="font-medium">Habilitar como cliente interno</p>
                <p class="mt-1 text-sm text-muted">Permite usar la misma ficha en ventas y cobros. Completá su condición frente al IVA.</p>
              </div>
              <USwitch v-model="form.customer_enabled" aria-label="Habilitar socio como cliente interno" />
            </div>
            <USeparator />
            <UFormField label="Perfil" name="partner_kind">
              <USelectMenu
                v-model="form.partner_kind"
                :items="[
                  { label: 'Socio', value: 'PARTNER' },
                  { label: 'Inversionista', value: 'INVESTOR' }
                ]"
                value-key="value"
                class="w-full"
              />
            </UFormField>
            <UAlert
              v-if="isInvestor"
              color="info"
              variant="subtle"
              icon="i-lucide-landmark"
              title="Aporte de capital"
              description="Los ingresos se registran como Aporte en RRHH → Vales. Podés devolverlos con retiros parciales o programar cuotas; el sistema no asigna participación en ventas ni comisiones a este perfil."
            />
            <div v-else class="grid grid-cols-2 gap-4">
              <UFormField label="% Participación societaria" name="share_percentage">
                <UInput v-model="form.share_percentage" placeholder="0.00" type="number" min="0" max="100" step="0.01" class="w-full" />
              </UFormField>
              <UFormField label="Capital Aportado" name="capital_contributed">
                <UInput v-model="form.capital_contributed" placeholder="0.00" type="number" class="w-full" />
              </UFormField>
            </div>
            <USeparator />
            <div v-if="!isInvestor" class="flex items-start justify-between gap-4">
              <div>
                <p class="font-medium">Habilitar como vendedor</p>
                <p class="mt-1 text-sm text-muted">Permite asignar al socio a órdenes de venta y definir una comisión independiente de su participación societaria.</p>
              </div>
              <USwitch v-model="form.is_salesperson" aria-label="Habilitar socio como vendedor" />
            </div>
            <div v-if="!isInvestor && form.is_salesperson" class="grid gap-4 sm:grid-cols-2">
              <UFormField label="Comisión por defecto (%)" name="default_commission_rate">
                <UInput v-model.number="form.default_commission_rate" type="number" min="0" max="100" step="0.01" class="w-full" />
              </UFormField>
              <UFormField label="Calcular comisión sobre" name="commission_base">
                <USelectMenu
                  v-model="form.commission_base"
                  :items="[
                    { label: 'Facturar', value: 'INVOICED' },
                    { label: 'Cobrar', value: 'PAID' }
                  ]"
                  value-key="value"
                  class="w-full"
                />
              </UFormField>
            </div>
          </div>
        </UCard>
      </template>

      <!-- CREATE USER (Employee/Partner only) -->
      <template v-if="form.type === 'EMPLOYEE' || form.type === 'PARTNER'" #createUser>
        <UCard>
          <template #header>
            <div class="flex items-center justify-between">
              <h3 class="font-semibold">Usuario de Acceso</h3>
              <UToggle v-model="form.createUser" label="Crear usuario" />
            </div>
          </template>
          <div v-if="form.createUser" class="space-y-4">
            <UFormField label="Nombre del usuario" name="user_name">
              <UInput v-model="form.user_name" placeholder="Nombre completo" class="w-full" />
            </UFormField>
            <UFormField label="Email" name="user_email">
              <UInput v-model="form.user_email" placeholder="usuario@empresa.com" type="email" class="w-full" />
            </UFormField>
            <UFormField label="Contraseña" name="user_password">
              <UInput v-model="form.user_password" placeholder="Mínimo 6 caracteres" type="password" class="w-full" />
            </UFormField>
            <UFormField
              label="Teléfono de WhatsApp (opcional)"
              name="user_whatsapp_phone"
              description="El usuario debe aceptar los avisos desde Notificaciones antes de recibir mensajes."
            >
              <UInput v-model="form.user_whatsapp_phone" type="tel" autocomplete="tel" placeholder="+54911XXXXXXXX" class="w-full" />
            </UFormField>
          </div>
          <div v-else class="text-center py-4 text-muted text-sm">
            Activa esta opción para crear un usuario de acceso vinculado a este {{ form.type === 'EMPLOYEE' ? 'empleado' : 'socio' }}
          </div>
        </UCard>
      </template>

      <!-- EXTRA TABS (injected by parent) -->
      <template v-for="tab in extraTabs" #[tab.slot]="slotProps">
        <slot :name="tab.slot" :form="form" v-bind="slotProps" />
      </template>
    </UTabs>

    <!-- ACTIONS -->
    <div class="flex justify-end gap-3">
      <UButton variant="soft" :disabled="loading || submitting" @click="cancel">Cancelar</UButton>
      <UButton type="submit" color="primary" :loading="loading" :disabled="loading || submitting">Guardar</UButton>
    </div>
  </UForm>
</template>
