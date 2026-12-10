<script setup lang="ts">
definePageMeta({ middleware: ['auth'] })

import type { ButtonProps } from '@nuxt/ui'
import { useBankAccounts } from '~/modulos/erp/bank-accounts/composables/useBankAccounts'
import { useBankRefreshOnFocus } from '~/modulos/erp/bank-accounts/composables/useBankRefreshOnFocus'
import type {
  BankAccount,
  CreateBankAccountInput,
  BankAccountUserRole,
  BankAccountDeleteMode
} from '~/modulos/erp/bank-accounts/types/bank-accounts.types'
import { useExcelExport } from '~/composables/useExcelExport'
import { useCurrencies } from '~/modulos/erp/currencies/composables/useCurrencies'
import { useUsersService } from '~/modulos/access-control/services/users.service'
import { useAccountsService } from '~/modulos/contabilidad/service/accounts.service'
import type { Account } from '~/modulos/contabilidad/types/accounts.types'
import IntercompanyTreasuryShareButton from '~/components/erp/IntercompanyTreasuryShareButton.vue'

const { bankAccounts, loading, init, create, update, remove, getUserRoles, addUserRole, removeUserRole } =
  useBankAccounts()
const { exportToExcel } = useExcelExport()
const { init: initCurrencies, codeSelectItems: currencyOptions } = useCurrencies()
const router = useRouter()
const toast = useToast()
const usersService = useUsersService()
const accountsService = useAccountsService()

const modalOpen = ref(false)
const editingAccount = ref<BankAccount | null>(null)
const deleteModalOpen = ref(false)
const deletingAccount = ref<BankAccount | null>(null)
const deleteForm = reactive({
  confirmation: '',
  mode: 'TRANSFER' as BankAccountDeleteMode,
  delete_movements: false,
  target_bank_account_id: ''
})
const deletingAccountBusy = ref(false)
const searchQuery = ref('')

const form = reactive<CreateBankAccountInput>({
  name: '',
  bank_name: '',
  account_type: 'SAVINGS',
  cbu: '',
  alias: '',
  account_number: '',
  currency_code: 'ARS',
  accounting_account_id: null,
  balance: 0,
  active: true
})

const boxUsers = ref<{ userId: string; userName: string; userEmail: string; role: string }[]>([])
const pendingUsers = ref<{ userId: string; userName: string; userEmail: string; role: string }[]>([])
const userSearch = ref('')
const userResults = ref<{ id: string; name: string; email: string }[]>([])
const userSearchTimeout = ref<ReturnType<typeof setTimeout> | null>(null)
const showAllUsers = ref(false)
const allUsersList = ref<{ id: string; name: string; email: string }[]>([])
const showRemoveModal = ref(false)
const userToRemove = ref<{ userId: string; userName: string; userEmail: string; role: string } | null>(null)
const chartAccounts = ref<Account[]>([])

const userRoleOptions = [
  { label: 'Responsable', value: 'RESPONSIBLE' },
  { label: 'Operador', value: 'OPERATOR' },
  { label: 'Visor', value: 'VIEWER' }
]

const selectedUserRole = computed({
  get: () => userRoleOptions.find((o) => o.value === selectedUserRoleRaw.value) ?? userRoleOptions[1],
  set: (val: any) => {
    selectedUserRoleRaw.value = val?.value ?? 'OPERATOR'
  }
})
const selectedUserRoleRaw = ref('OPERATOR')

const accountingAccountOptions = computed(() => chartAccounts.value
  .filter((account) => account.account_type === 'ASSET' && account.active && !account.deleted_at)
  .map((account) => ({ label: `${account.code} · ${account.name}`, value: account.id })))

const selectedAccountingAccount = computed({
  get: () => accountingAccountOptions.value.find((option) => option.value === form.accounting_account_id) ?? null,
  set: (option: { label: string; value: string } | null) => { form.accounting_account_id = option?.value ?? null }
})

onMounted(async () => {
  await Promise.all([init(), initCurrencies(), accountsService.findAll().then((accounts) => { chartAccounts.value = accounts }).catch(() => { chartAccounts.value = [] })])
})

useBankRefreshOnFocus(init)

const formatCurrency = (amount: number | string | null | undefined, currency = 'ARS') => {
  const num = Number(amount) || 0
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2
  }).format(num)
}

const CURRENCY_CONFIG: Record<string, { label: string; color: string; icon: string; bg: string }> = {
  ARS: { label: 'Peso argentino', color: 'text-primary', icon: '🟢', bg: 'bg-primary/10' },
  USD: { label: 'Dólar', color: 'text-success', icon: '💵', bg: 'bg-success/10' },
  EUR: { label: 'Euro', color: 'text-info', icon: '💶', bg: 'bg-info/10' },
  BRL: { label: 'Real', color: 'text-warning', icon: '🇧🇷', bg: 'bg-warning/10' }
}

const ACCOUNT_TYPE_CONFIG: Record<string, { label: string; icon: string }> = {
  SAVINGS: { label: 'Caja de ahorro', icon: 'i-lucide-piggy-bank' },
  CHECKING: { label: 'Cuenta corriente', icon: 'i-lucide-landmark' },
  SALARY: { label: 'Cuenta sueldo', icon: 'i-lucide-wallet' },
  VIRTUAL_WALLET: { label: 'Billetera virtual', icon: 'i-lucide-wallet-cards' },
  OTHER: { label: 'Otra', icon: 'i-lucide-circle-dot' }
}

const getCurrencyConfig = (code: string) =>
  CURRENCY_CONFIG[code] ?? { label: code, color: 'text-muted', icon: '💰', bg: 'bg-muted/10' }
const getAccountTypeConfig = (type: string) => ACCOUNT_TYPE_CONFIG[type] ?? { label: type, icon: 'i-lucide-circle-dot' }

const filteredAccounts = computed(() => {
  const q = searchQuery.value.toLowerCase().trim()
  if (!q) return bankAccounts.value
  return bankAccounts.value.filter(
    (a) =>
      a.name?.toLowerCase().includes(q) ||
      a.bank_name?.toLowerCase().includes(q) ||
      a.currency_code?.toLowerCase().includes(q)
  )
})

const totalByCurrency = computed(() => {
  const map = new Map<string, number>()
  for (const a of bankAccounts.value) {
    const code = a.currency_code || 'ARS'
    map.set(code, (map.get(code) || 0) + (Number(a.balance) || 0))
  }
  return Array.from(map.entries()).map(([currency, total]) => ({
    currency,
    total,
    config: getCurrencyConfig(currency)
  }))
})

const totalAll = computed(() => bankAccounts.value.reduce((sum, a) => sum + (Number(a.balance) || 0), 0))

const openCreate = () => {
  editingAccount.value = null
  Object.assign(form, {
    name: '',
    bank_name: '',
    account_type: 'SAVINGS',
    cbu: '',
    alias: '',
    account_number: '',
    currency_code: 'ARS',
    accounting_account_id: null,
    balance: 0,
    active: true
  })
  boxUsers.value = []
  pendingUsers.value = []
  modalOpen.value = true
}

const openEdit = async (account: BankAccount) => {
  editingAccount.value = account
  Object.assign(form, {
    name: account.name,
    bank_name: account.bank_name,
    account_type: account.account_type,
    cbu: account.cbu ?? '',
    alias: account.alias ?? '',
    account_number: account.account_number ?? '',
    currency_code: account.currency_code,
    accounting_account_id: account.accounting_account_id ?? null,
    balance: account.balance,
    active: account.active
  })
  pendingUsers.value = []

  try {
    const roles = await getUserRoles(account.id)
    if (roles?.length) {
      const ids = roles.map((r) => r.user_id).filter(Boolean)
      if (ids.length > 0) {
        const userDetails = await usersService.findBatch(ids)
        const userMap = new Map(userDetails.map((u) => [u.id, u]))
        boxUsers.value = roles.map((r) => {
          const detail = userMap.get(r.user_id)
          return {
            userId: r.user_id,
            userName: detail?.name ?? r.user_id,
            userEmail: detail?.email ?? '',
            role: r.role
          }
        })
      } else {
        boxUsers.value = roles.map((r) => ({
          userId: r.user_id,
          userName: r.user_id,
          userEmail: '',
          role: r.role
        }))
      }
    } else {
      boxUsers.value = []
    }
  } catch {
    boxUsers.value = []
  }

  modalOpen.value = true
}

const goToDetail = (account: BankAccount) => {
  router.push(`/erp/treasury/bank-accounts/${account.id}`)
}

const handleSubmit = async () => {
  try {
    const payload = {
      ...form,
      balance: Number(form.balance) || 0
    }
    let createdAccountId: string | undefined
    if (editingAccount.value) {
      await update(editingAccount.value.id, payload)
      toast.add({ title: 'Cuenta actualizada', color: 'success' })
    } else {
      const created = await create(payload)
      createdAccountId = created?.id
      if (created?.id && pendingUsers.value.length > 0) {
        for (const p of pendingUsers.value) {
          await addUserRole(created.id, p.userId, p.role)
        }
      }
      toast.add({ title: 'Cuenta creada', color: 'success' })
    }
    modalOpen.value = false
    if (createdAccountId) {
      toast.add({ title: 'Configurá el uso entre empresas', description: 'La cuenta quedó creada. Desde su ficha podés habilitarla para otras empresas.', color: 'info' })
      await router.push(`/erp/treasury/bank-accounts/${createdAccountId}`)
    }
  } catch (error) {
    console.error(error)
    toast.add({ title: 'Error al guardar', color: 'error', icon: 'i-lucide-alert-circle' })
  }
}

const searchUsers = () => {
  if (userSearchTimeout.value) clearTimeout(userSearchTimeout.value)
  userSearchTimeout.value = setTimeout(async () => {
    const q = userSearch.value.trim()
    if (q.length < 2) {
      userResults.value = []
      return
    }
    try {
      const users = await usersService.search(q)
      const existingIds = new Set([...boxUsers.value.map((u) => u.userId), ...pendingUsers.value.map((u) => u.userId)])
      userResults.value = users.filter((u) => !existingIds.has(u.id))
    } catch {
      userResults.value = []
    }
  }, 300)
}

const loadAllUsers = async () => {
  try {
    allUsersList.value = await usersService.findAll()
  } catch {
    allUsersList.value = []
  }
}

watch(showAllUsers, async (val) => {
  if (val && allUsersList.value.length === 0) {
    await loadAllUsers()
  }
})

const filteredAllUsers = computed(() => {
  const q = userSearch.value.toLowerCase().trim()
  const existingIds = new Set([...boxUsers.value.map((u) => u.userId), ...pendingUsers.value.map((u) => u.userId)])
  let users = allUsersList.value.filter((u) => !existingIds.has(u.id))
  if (q) {
    users = users.filter((u) => u.name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q))
  }
  return users
})

const addUser = async (user: { id: string; name: string; email: string }) => {
  const newUser = {
    userId: user.id,
    userName: user.name,
    userEmail: user.email,
    role: selectedUserRoleRaw.value
  }

  if (editingAccount.value) {
    try {
      await addUserRole(editingAccount.value.id, user.id, selectedUserRoleRaw.value)
      boxUsers.value.push(newUser)
      toast.add({ title: `${user.name || user.email} agregado`, color: 'success' })
    } catch (e: any) {
      toast.add({
        title: 'Error al agregar usuario',
        description: e?.data?.message || e?.message,
        color: 'error',
        icon: 'i-lucide-alert-circle'
      })
    }
  } else {
    pendingUsers.value.push(newUser)
    toast.add({ title: `${user.name || user.email} agregado`, color: 'success' })
  }
  userSearch.value = ''
  userResults.value = []
}

const confirmRemoveUser = (user: { userId: string; userName: string; userEmail: string; role: string }) => {
  userToRemove.value = user
  showRemoveModal.value = true
}

const executeRemoveUser = async () => {
  if (!userToRemove.value) return

  const user = userToRemove.value

  if (editingAccount.value) {
    try {
      await removeUserRole(editingAccount.value.id, user.userId)
      boxUsers.value = boxUsers.value.filter((u) => u.userId !== user.userId)
      toast.add({ title: `${user.userName || user.userEmail} removido`, color: 'success' })
    } catch (e: any) {
      toast.add({
        title: 'Error al remover usuario',
        description: e?.data?.message || e?.message,
        color: 'error',
        icon: 'i-lucide-alert-circle'
      })
    }
  } else {
    pendingUsers.value = pendingUsers.value.filter((u) => u.userId !== user.userId)
    toast.add({ title: `${user.userName || user.userEmail} removido`, color: 'success' })
  }

  showRemoveModal.value = false
  userToRemove.value = null
}

const confirmDelete = (account: BankAccount) => {
  deletingAccount.value = account
  deleteForm.confirmation = ''
  deleteForm.mode = 'TRANSFER'
  deleteForm.delete_movements = false
  deleteForm.target_bank_account_id = ''
  deleteModalOpen.value = true
}

const deleteModeOptions = [
  {
    value: 'TRANSFER',
    label: 'Transferir el saldo a otra cuenta',
    description: 'El saldo y los cheques activos pasan a la cuenta destino. Los movimientos se conservan.'
  },
  {
    value: 'DISCARD',
    label: 'Eliminar igual (descartar el saldo)',
    description: 'Se pone el saldo en 0, ideal si el saldo no es real. Podés eliminar también los movimientos.'
  }
]

const deleteBalance = computed(() => Number(deletingAccount.value?.balance || 0))
const deletePendingChecks = computed(() => Number(deletingAccount.value?.pending_checks_count || 0))
const deleteRequiresTarget = computed(
  () => deletePendingChecks.value > 0 || (deleteForm.mode === 'TRANSFER' && deleteBalance.value !== 0)
)
const canConfirmDelete = computed(
  () => deleteForm.confirmation === 'ELIMINAR' && (!deleteRequiresTarget.value || Boolean(deleteForm.target_bank_account_id))
)

const availableDeleteTargets = computed(() => bankAccounts.value.filter((account) =>
  account.id !== deletingAccount.value?.id &&
  account.active &&
  account.currency_code === deletingAccount.value?.currency_code
))

const handleDelete = async () => {
  if (!deletingAccount.value) return
  deletingAccountBusy.value = true
  try {
    await remove(deletingAccount.value.id, {
      confirmation: deleteForm.confirmation,
      mode: deleteForm.mode,
      ...(deleteForm.mode === 'DISCARD' ? { delete_movements: deleteForm.delete_movements } : {}),
      ...(deleteForm.target_bank_account_id ? { target_bank_account_id: deleteForm.target_bank_account_id } : {})
    })
    toast.add({ title: 'Cuenta bancaria eliminada', color: 'success' })
    deleteModalOpen.value = false
    deletingAccount.value = null
  } catch (e: any) {
    toast.add({ title: 'No se pudo eliminar la cuenta', description: e?.data?.message || e?.message, color: 'error' })
  } finally {
    deletingAccountBusy.value = false
  }
}

const handleExport = () => {
  exportToExcel({
    filename: 'cuentas_bancarias',
    sheetName: 'Cuentas Bancarias',
    columns: [
      { key: 'name', label: 'Nombre', width: 25 },
      { key: 'bank_name', label: 'Banco', width: 20 },
      { key: 'account_type', label: 'Tipo', width: 20 },
      { key: 'currency_code', label: 'Moneda', width: 10 },
      { key: 'balance', label: 'Saldo', width: 15, format: (v) => Number(v || 0).toLocaleString('es-AR') },
      { key: 'cbu', label: 'CBU', width: 25 },
      { key: 'alias', label: 'Alias', width: 20 },
      { key: 'account_number', label: 'N° Cuenta', width: 20 },
      { key: 'active', label: 'Activa', width: 10, format: (v) => (v ? 'Sí' : 'No') }
    ],
    data: filteredAccounts.value
  })
}

const links: ButtonProps[] = [
  {
    label: 'Exportar cuentas',
    icon: 'i-lucide-download',
    variant: 'ghost',
    onClick: handleExport
  },
  { label: 'Nueva cuenta', icon: 'i-heroicons-plus', color: 'primary', variant: 'solid', onClick: openCreate }
]

const accountTypes = [
  { label: 'Caja de ahorro', value: 'SAVINGS' },
  { label: 'Cuenta corriente', value: 'CHECKING' },
  { label: 'Cuenta sueldo', value: 'SALARY' },
  { label: 'Billetera virtual', value: 'VIRTUAL_WALLET' },
  { label: 'Otra', value: 'OTHER' }
]

const selectedCurrency = computed({
  get: () => currencyOptions.value.find((o) => o.value === form.currency_code) ?? currencyOptions.value[0],
  set: (val: any) => {
    form.currency_code = val?.value ?? 'ARS'
  }
})

const selectedAccountType = computed({
  get: () => accountTypes.find((o) => o.value === form.account_type) ?? accountTypes[0],
  set: (val: any) => {
    form.account_type = val?.value ?? 'SAVINGS'
  }
})
</script>

<template>
  <UPage class="space-y-6 px-4">
    <AppPageHeader title="Cuentas Bancarias" description="Gestión de cuentas bancarias de la empresa" :links="links" />

    <!-- SUMMARY BY CURRENCY -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 py-4">
      <div
        v-for="item in totalByCurrency"
        :key="item.currency"
        class="flex items-center gap-4 p-4 rounded-xl border border-default bg-default"
      >
        <div class="size-12 rounded-xl flex items-center justify-center text-2xl shrink-0" :class="item.config.bg">
          {{ item.config.icon }}
        </div>
        <div class="min-w-0">
          <p class="text-xs text-muted font-medium uppercase">{{ item.config.label }}</p>
          <p class="text-lg font-bold truncate" :class="item.config.color">
            {{ formatCurrency(item.total, item.currency) }}
          </p>
          <p class="text-xs text-muted">
            {{ bankAccounts.filter((a) => a.currency_code === item.currency).length }} cuentas
          </p>
        </div>
      </div>
      <div
        v-if="totalByCurrency.length === 0 && !loading"
        class="flex items-center gap-4 p-4 rounded-xl border border-default bg-default"
      >
        <div class="size-12 rounded-xl bg-muted/10 flex items-center justify-center text-2xl shrink-0">💰</div>
        <div>
          <p class="text-xs text-muted font-medium uppercase">Sin cuentas</p>
          <p class="text-lg font-bold text-muted">$0.00</p>
        </div>
      </div>
    </div>

    <!-- SEARCH -->
    <UInput
      v-model="searchQuery"
      placeholder="Buscar por nombre, banco o moneda..."
      icon="i-lucide-search"
      class="max-w-md"
    />

    <!-- ACCOUNTS GRID -->
    <div v-if="loading" class="flex justify-center py-12">
      <ULoader />
    </div>

    <div v-else-if="filteredAccounts.length === 0" class="text-center py-12 text-muted">
      <UIcon name="i-lucide-landmark" class="size-12 mx-auto mb-3 opacity-30" />
      <p>No hay cuentas bancarias registradas</p>
    </div>

    <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 py-4">
      <div
        v-for="account in filteredAccounts"
        :key="account.id"
        class="group relative p-5 rounded-xl border border-default bg-default hover:border-primary/50 hover:shadow-md transition-all cursor-pointer"
        @click="goToDetail(account)"
      >
        <!-- Header -->
        <div class="flex items-start justify-between mb-4">
          <div class="flex items-center gap-3">
            <div
              class="size-10 rounded-lg flex items-center justify-center shrink-0"
              :class="getCurrencyConfig(account.currency_code).bg"
            >
              <UIcon
                :name="getAccountTypeConfig(account.account_type).icon"
                class="size-5"
                :class="getCurrencyConfig(account.currency_code).color"
              />
            </div>
            <div class="min-w-0">
              <p class="text-sm font-semibold truncate">{{ account.name }}</p>
              <p class="text-xs text-muted truncate">{{ account.bank_name }}</p>
            </div>
          </div>
          <UBadge
            :label="account.currency_code"
            :color="account.currency_code === 'USD' ? 'success' : account.currency_code === 'EUR' ? 'info' : 'primary'"
            variant="soft"
            size="xs"
          />
        </div>

        <!-- Balance -->
        <div class="mb-4">
          <p class="text-xs text-muted font-medium uppercase mb-1">Saldo disponible</p>
          <p class="text-2xl font-bold" :class="Number(account.balance) >= 0 ? 'text-foreground' : 'text-error'">
            {{ formatCurrency(account.balance, account.currency_code) }}
          </p>
        </div>

        <!-- Details -->
        <div class="space-y-2 text-xs text-muted">
          <div class="flex items-center gap-2">
            <UIcon :name="getAccountTypeConfig(account.account_type).icon" class="size-3.5" />
            <span>{{ getAccountTypeConfig(account.account_type).label }}</span>
          </div>
          <div v-if="account.alias" class="flex items-center gap-2">
            <UIcon name="i-lucide-tag" class="size-3.5" />
            <span>{{ account.alias }}</span>
          </div>
          <div v-if="account.cbu" class="flex items-center gap-2">
            <UIcon name="i-lucide-hash" class="size-3.5" />
            <span class="font-mono">{{ account.cbu }}</span>
          </div>
        </div>

        <!-- Actions -->
        <div
          class="flex items-center gap-1 mt-4 pt-3 border-t border-default opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <UButton icon="i-lucide-eye" variant="ghost" size="xs" @click.stop="goToDetail(account)" />
          <UButton icon="i-lucide-pencil" variant="ghost" size="xs" @click.stop="openEdit(account)" />
          <UButton
            icon="i-lucide-trash-2"
            color="error"
            variant="ghost"
            size="xs"
            @click.stop="confirmDelete(account)"
          />
        </div>
      </div>
    </div>

    <!-- CREATE/EDIT MODAL -->
    <UModal
      v-model:open="modalOpen"
      :title="editingAccount ? 'Editar cuenta' : 'Nueva cuenta bancaria'"
      :ui="{ content: 'max-w-3xl' }"
    >
      <template #body>
        <UForm :state="form" class="space-y-6" @submit="handleSubmit">
          <!-- Datos de la cuenta -->
          <UPageCard>
            <div class="space-y-6">
              <div class="flex items-start gap-3">
                <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <UIcon name="i-lucide-landmark" class="size-5" />
                </div>
                <div>
                  <h2 class="font-semibold text-highlighted">Datos de la cuenta</h2>
                  <p class="mt-0.5 text-sm text-muted">Información bancaria y configuración de la cuenta.</p>
                </div>
              </div>

              <div class="grid gap-5 sm:grid-cols-2">
                <UFormField label="Nombre" name="name" required description="Nombre descriptivo de la cuenta.">
                  <UInput
                    v-model="form.name"
                    placeholder="Ej: Caja Buenos Aires"
                    class="w-full"
                    icon="i-lucide-wallet"
                  />
                </UFormField>
                <UFormField :label="form.account_type === 'VIRTUAL_WALLET' ? 'Plataforma' : 'Banco'" name="bank_name" required :description="form.account_type === 'VIRTUAL_WALLET' ? 'Ej.: Mercado Pago, Ualá o la billetera que uses.' : 'Entidad bancaria.'">
                  <UInput
                    v-model="form.bank_name"
                    :placeholder="form.account_type === 'VIRTUAL_WALLET' ? 'Ej: Mercado Pago' : 'Ej: Banco Nación'"
                    class="w-full"
                    icon="i-lucide-building-2"
                  />
                </UFormField>
                <UFormField label="Tipo" name="account_type" description="Tipo de cuenta bancaria.">
                  <USelectMenu v-model="selectedAccountType" :items="accountTypes" class="w-full" />
                </UFormField>
                <UFormField label="Moneda" name="currency_code" description="Moneda de la cuenta.">
                  <USelectMenu
                    v-model="selectedCurrency"
                    :items="currencyOptions"
                    placeholder="Seleccionar moneda"
                    class="w-full"
                  />
                </UFormField>
                <UFormField label="CBU" name="cbu" description="Clave Bancaria Uniforme.">
                  <UInput v-model="form.cbu" placeholder="0000000000000000000000" class="w-full" icon="i-lucide-hash" />
                </UFormField>
                <UFormField label="Alias" name="alias" description="Alias CBU (opcional).">
                  <UInput v-model="form.alias" placeholder="Ej: MI.CUENTA.BNA" class="w-full" icon="i-lucide-tag" />
                </UFormField>
                <UFormField label="Número de cuenta" name="account_number" description="Número de cuenta bancaria.">
                  <UInput
                    v-model="form.account_number"
                    placeholder="Número de cuenta"
                    class="w-full"
                    icon="i-lucide-credit-card"
                  />
                </UFormField>
                <UFormField label="Cuenta contable del banco" name="accounting_account_id" description="Necesaria para importar movimientos con asiento contable. Usá una cuenta activa de tipo Activo.">
                  <USelectMenu
                    v-model="selectedAccountingAccount"
                    :items="accountingAccountOptions"
                    value-key="value"
                    placeholder="Seleccionar cuenta del plan"
                    class="w-full"
                    :disabled="!accountingAccountOptions.length"
                  />
                </UFormField>
                <UFormField
                  label="Saldo inicial"
                  name="balance"
                  :description="editingAccount && !editingAccount.can_set_initial_balance
                    ? 'Bloqueado porque la cuenta ya tiene saldo inicial o movimientos.'
                    : 'Importe con el que inicia la cuenta. Sólo puede establecerse una vez.'"
                >
                  <UInput
                    v-model.number="form.balance"
                    type="number"
                    step="0.01"
                    min="0"
                    :readonly="Boolean(editingAccount && !editingAccount.can_set_initial_balance)"
                    class="w-full"
                    icon="i-lucide-banknote"
                  />
                </UFormField>
              </div>
            </div>
          </UPageCard>

          <div v-if="editingAccount" class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-default bg-elevated/30 p-3">
            <div>
              <p class="text-sm font-medium">Uso entre empresas</p>
              <p class="text-xs text-muted">Elegí qué empresas pueden usar esta cuenta para pagos, cobros o vales.</p>
            </div>
            <IntercompanyTreasuryShareButton fund-type="BANK_ACCOUNT" :fund-id="editingAccount.id" :fund-name="editingAccount.name" />
          </div>
          <UAlert
            v-else
            color="info"
            variant="subtle"
            icon="i-lucide-info"
            title="Compartir después de crear"
            description="Guardá la cuenta; al terminar vas a poder habilitar su uso desde la ficha bancaria."
          />

          <!-- USER ROLES -->
          <UPageCard>
            <div class="space-y-5">
              <div class="flex items-start gap-3">
                <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-info/10 text-info">
                  <UIcon name="i-lucide-users" class="size-5" />
                </div>
                <div>
                  <h2 class="font-semibold text-highlighted">Usuarios con acceso</h2>
                  <p class="mt-0.5 text-sm text-muted">
                    Asigná quién puede administrar, operar o consultar esta cuenta.
                  </p>
                </div>
              </div>

              <!-- Existing users -->
              <div v-if="boxUsers.length > 0" class="space-y-2">
                <div
                  v-for="ur in boxUsers"
                  :key="ur.userId"
                  class="flex items-center gap-3 p-2 rounded border border-default"
                >
                  <div class="flex-1 min-w-0">
                    <span class="text-sm font-medium">{{ ur.userName || ur.userEmail || ur.userId }}</span>
                    <span v-if="ur.userEmail && ur.userName" class="text-xs text-muted ml-1">({{ ur.userEmail }})</span>
                    <UBadge
                      :label="userRoleOptions.find((o) => o.value === ur.role)?.label ?? ur.role"
                      :color="ur.role === 'RESPONSIBLE' ? 'success' : ur.role === 'OPERATOR' ? 'primary' : 'neutral'"
                      size="xs"
                      class="ml-2"
                    />
                  </div>
                  <UButton
                    icon="i-heroicons-x-mark"
                    color="error"
                    variant="ghost"
                    size="xs"
                    @click="confirmRemoveUser(ur)"
                  />
                </div>
              </div>

              <!-- Pending users (creating) -->
              <div v-if="pendingUsers.length > 0" class="space-y-2">
                <div
                  v-for="p in pendingUsers"
                  :key="p.userId"
                  class="flex items-center gap-3 p-2 rounded border border-dashed border-primary"
                >
                  <div class="flex-1 min-w-0">
                    <span class="text-sm font-medium">{{ p.userName || p.userEmail || p.userId }}</span>
                    <span v-if="p.userEmail && p.userName" class="text-xs text-muted ml-1">({{ p.userEmail }})</span>
                    <UBadge
                      :label="userRoleOptions.find((o) => o.value === p.role)?.label ?? p.role"
                      :color="p.role === 'RESPONSIBLE' ? 'success' : p.role === 'OPERATOR' ? 'primary' : 'neutral'"
                      size="xs"
                      class="ml-2"
                    />
                    <UBadge label="Pendiente" color="info" size="xs" class="ml-1" />
                  </div>
                  <UButton
                    icon="i-heroicons-x-mark"
                    color="error"
                    variant="ghost"
                    size="xs"
                    @click="confirmRemoveUser(p)"
                  />
                </div>
              </div>

              <div
                v-if="boxUsers.length === 0 && pendingUsers.length === 0"
                class="rounded-lg border border-dashed border-default px-4 py-6 text-center"
              >
                <UIcon name="i-lucide-user-plus" class="mx-auto mb-2 size-6 text-dimmed" />
                <p class="text-sm font-medium text-highlighted">Todavía no hay usuarios asignados</p>
                <p class="mt-1 text-xs text-muted">Podés agregarlos ahora o hacerlo más adelante.</p>
              </div>

              <!-- Add user section -->
              <div class="border-t border-default pt-3 space-y-2">
                <div class="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
                  <UFormField label="Buscar usuario" class="flex-1">
                    <UInput
                      v-model="userSearch"
                      placeholder="Nombre o email..."
                      class="w-full"
                      icon="i-lucide-search"
                      @input="searchUsers"
                    />
                  </UFormField>
                  <UFormField label="Rol">
                    <USelectMenu v-model="selectedUserRole" :items="userRoleOptions" class="w-full" />
                  </UFormField>
                </div>

                <div
                  v-if="userResults.length > 0"
                  class="border border-default rounded p-2 space-y-1 max-h-40 overflow-y-auto"
                >
                  <div
                    v-for="u in userResults"
                    :key="u.id"
                    class="flex items-center gap-2 p-2 rounded hover:bg-muted cursor-pointer"
                    @click="addUser(u)"
                  >
                    <span class="text-sm font-medium">{{ u.name || u.email }}</span>
                    <span v-if="u.name" class="text-xs text-muted">{{ u.email }}</span>
                  </div>
                </div>

                <UButton
                  v-if="userResults.length === 0 && !showAllUsers"
                  label="Ver todos los usuarios"
                  variant="ghost"
                  size="xs"
                  icon="i-lucide-users"
                  @click="
                    () => {
                      showAllUsers = true
                    }
                  "
                />
                <UButton
                  v-if="showAllUsers"
                  label="Ocultar lista"
                  variant="ghost"
                  size="xs"
                  icon="i-lucide-chevron-up"
                  @click="
                    () => {
                      showAllUsers = false
                    }
                  "
                />

                <div
                  v-if="showAllUsers && allUsersList.length > 0"
                  class="border border-default rounded p-2 space-y-1 max-h-48 overflow-y-auto"
                >
                  <div
                    v-for="u in filteredAllUsers"
                    :key="u.id"
                    class="flex items-center gap-2 p-2 rounded hover:bg-muted cursor-pointer"
                    @click="addUser(u)"
                  >
                    <span class="text-sm font-medium">{{ u.name || u.email }}</span>
                    <span v-if="u.name" class="text-xs text-muted">{{ u.email }}</span>
                  </div>
                  <div v-if="filteredAllUsers.length === 0" class="text-xs text-muted p-2 text-center">
                    No hay más usuarios disponibles
                  </div>
                </div>
              </div>
            </div>
          </UPageCard>

          <div
            class="sticky bottom-0 z-20 -mx-2 flex flex-col-reverse gap-3 border-t border-default bg-default/95 px-2 py-4 shadow-[0_-8px_24px_-18px_rgba(0,0,0,0.45)] backdrop-blur sm:flex-row sm:justify-end"
          >
            <UButton
              label="Cancelar"
              variant="ghost"
              color="neutral"
              class="justify-center"
              @click="() => { modalOpen = false }"
            />
            <UButton
              :label="editingAccount ? 'Guardar cambios' : 'Crear cuenta'"
              type="submit"
              icon="i-lucide-check"
              class="justify-center"
            />
          </div>
        </UForm>
      </template>
    </UModal>

    <!-- DELETE MODAL -->
    <UModal v-model:open="deleteModalOpen" title="Eliminar cuenta bancaria">
      <template #body>
        <div class="space-y-4">
          <UAlert icon="i-lucide-triangle-alert" color="error" variant="subtle" title="Esta acción requiere confirmación" description="La cuenta dejará de estar disponible para nuevas operaciones y podrá restaurarse desde la papelera." />
          <div class="rounded-lg border border-default bg-muted/30 p-3">
            <p class="font-medium">{{ deletingAccount?.name }}</p>
            <p class="text-sm text-muted">Saldo: {{ formatCurrency(deletingAccount?.balance, deletingAccount?.currency_code) }}</p>
            <p v-if="deletePendingChecks > 0" class="text-sm text-muted">Cheques pendientes: {{ deletePendingChecks }}</p>
          </div>

          <UFormField label="¿Qué hacer con el saldo?">
            <URadioGroup
              v-model="deleteForm.mode"
              :items="deleteModeOptions"
              value-key="value"
              label-key="label"
              description-key="description"
              class="grid grid-cols-1 gap-3"
            />
          </UFormField>

          <template v-if="deleteForm.mode === 'TRANSFER'">
            <UFormField label="Cuenta de reemplazo" :required="deleteRequiresTarget" description="Recibirá el saldo y los cheques pendientes. Solo se muestran cuentas activas de la misma moneda.">
              <USelectMenu v-model="deleteForm.target_bank_account_id" :items="availableDeleteTargets.map(account => ({ label: `${account.name} · ${formatCurrency(account.balance, account.currency_code)}`, value: account.id }))" value-key="value" class="w-full" placeholder="Seleccionar cuenta destino" />
            </UFormField>
          </template>

          <template v-else>
            <UAlert icon="i-lucide-info" color="warning" variant="subtle" title="El saldo se descartará" description="La cuenta quedará en 0 y no se transferirá nada a otra cuenta." />
            <UCheckbox v-model="deleteForm.delete_movements" label="Eliminar también los movimientos históricos" description="Se enviarán a la papelera junto con la cuenta." />
            <UFormField label="Cuenta de reemplazo (opcional)" description="Elegila solo si querés reasignar pagos, cheques y caja vinculados.">
              <USelectMenu v-model="deleteForm.target_bank_account_id" :items="availableDeleteTargets.map(account => ({ label: `${account.name} · ${formatCurrency(account.balance, account.currency_code)}`, value: account.id }))" value-key="value" class="w-full" placeholder="Sin reasignar" />
            </UFormField>
          </template>

          <UAlert v-if="deleteRequiresTarget && availableDeleteTargets.length === 0" color="warning" variant="subtle" title="No hay una cuenta destino compatible" description="Creá o activá otra cuenta con la misma moneda antes de eliminar esta cuenta." />
          <UFormField label="Confirmación" description="Escribí ELIMINAR para continuar." required>
            <UInput v-model="deleteForm.confirmation" autocomplete="off" placeholder="ELIMINAR" class="w-full" />
          </UFormField>
        </div>
        <div class="flex justify-end gap-2 pt-4">
          <UButton label="Cancelar" variant="ghost" @click="() => { deleteModalOpen = false }" />
          <UButton :label="deleteForm.mode === 'TRANSFER' ? 'Transferir y eliminar' : 'Eliminar igual'" color="error" :loading="deletingAccountBusy" :disabled="!canConfirmDelete" @click="handleDelete" />
        </div>
      </template>
    </UModal>

    <!-- REMOVE USER MODAL -->
    <UModal v-model:open="showRemoveModal" title="Remover usuario">
      <template #body>
        <p class="text-sm">
          Vas a remover a
          <strong>{{ userToRemove?.userName || userToRemove?.userEmail }}</strong>
          de esta cuenta bancaria.
        </p>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton label="Cancelar" variant="ghost" @click="() => { showRemoveModal = false }" />
          <UButton label="Confirmar" color="error" @click="executeRemoveUser" />
        </div>
      </template>
    </UModal>
  </UPage>
</template>
