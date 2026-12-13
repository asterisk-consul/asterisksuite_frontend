<script setup lang="ts">
import { useAuthStore } from '~/modulos/auth/auth.store'
import type { DropdownMenuItem } from '@nuxt/ui'

defineProps<{
  collapsed?: boolean
}>()
const auth = useAuthStore()
const profileMenuOpen = useState('interface-guide-user-menu-open', () => false)

const user = computed(() => ({
  name: auth.user?.name || 'Usuario',
  avatar: {
    src: auth.user?.avatar || '',
    alt: auth.user?.name || 'Usuario'
  }
}))

const items = computed<DropdownMenuItem[][]>(() => [
  [
    {
      type: 'label',
      label: user.value.name,
      avatar: user.value.avatar
    }
  ],
  [
    {
      label: 'Mi perfil',
      icon: 'i-lucide-user',
      to: '/settings/profile',
      class: 'interface-guide-profile-entry',
    },
    {
      label: 'Apariencia',
      icon: 'i-lucide-palette',
      to: '/settings/profile#apariencia',
      class: 'interface-guide-appearance-entry',
    },
    {
      label: 'Configuración',
      icon: 'i-lucide-settings',
      to: '/settings'
    }
    // ,
    // {
    //   label: 'Crear nueva empresa',
    //   icon: 'i-lucide-building',
    //   to: '/create-company'
    // }
  ],

  [
    {
      label: 'Documentación',
      icon: 'i-lucide-book-open',
      to: 'https://docs.asterisksuite.cloud/',
      target: '_blank'
    },
    {
      label: 'Cerrar sesión',
      icon: 'i-lucide-log-out',
      onSelect: () => {
        const auth = useAuthStore()
        auth.logout()
        navigateTo('/login')
      }
    }
  ]
])
</script>

<template>
  <UDropdownMenu
    v-model:open="profileMenuOpen"
    :items="items"
    :content="{ align: 'center', collisionPadding: 12 }"
    :ui="{
      content: collapsed ? 'w-48' : 'w-(--reka-dropdown-menu-trigger-width)'
    }"
  >
    <UButton
      v-bind="{
        label: collapsed ? undefined : user?.name,
        trailingIcon: collapsed ? undefined : 'i-lucide-chevrons-up-down'
      }"
      color="neutral"
      variant="ghost"
      block
      :square="collapsed"
      :aria-label="collapsed ? 'Menú de usuario' : undefined"
      data-interface-guide-target="user-menu"
      class="data-[state=open]:bg-elevated"
      :ui="{
        trailingIcon: 'text-dimmed'
      }"
    >
      <template #leading>
        <UAvatar v-bind="user.avatar" size="2xs" />
      </template>
    </UButton>

    <template #chip-leading="{ item }">
      <div class="inline-flex items-center justify-center shrink-0 size-5">
        <span
          class="rounded-full ring ring-bg bg-(--chip-light) dark:bg-(--chip-dark) size-2"
          :style="{
            '--chip-light': `var(--color-${(item as any).chip}-500)`,
            '--chip-dark': `var(--color-${(item as any).chip}-400)`
          }"
        />
      </div>
    </template>
  </UDropdownMenu>
</template>
