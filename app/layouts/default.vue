<script setup lang="ts">
import AppVersionBanner from '~/components/AppVersionBanner/AppVersionBanner.vue'
import DrilldownSidebar from '~/components/ui/DrilldownSidebar.vue'
import TaskTimerDock from '~/components/erp/tasks/TaskTimerDock.vue'

import { useAppVersion } from '~/composables/useAppVersion'
import { useDrilldownNavigation } from '~/composables/useDrilldownNavigation'

const { mainCollapsed } = useSidebarState()
const moduleCollapsed = useState('module-sidebar-collapsed', () => false)
provide('moduleSidebarCollapsed', moduleCollapsed)
const { items: breadcrumbs } = useBreadcrumbs()
const { isNotificationsSlideoverOpen } = useDashboard()
const isHelpAssistantOpen = ref(false)
const { unreadCount, companyAlertCount, refresh: refreshNotifications } = useNotifications()
const notificationBadgeCount = computed(() => unreadCount.value + companyAlertCount.value)
const open = useState('main-sidebar-open', () => false)
const cookieConsent = useCookie('cookie-consent')

const pageTitle = computed(() => {
  const current = [...breadcrumbs.value].reverse().find(item => item.label)
  return current?.label || 'Asterisk Suite'
})

useHead({ title: pageTitle })

const toast = useToast()
const refreshNotificationsOnFocus = () => {
  if (document.visibilityState === 'visible') void refreshNotifications()
}

const { init: initVersionCheck, showBanner, dismiss: dismissVersionBanner, currentVersion } = useAppVersion()

const { filteredTree: permittedNavigation } = useDrilldownNavigation()

function openNotifications() {
  isNotificationsSlideoverOpen.value = true
}

function openHelpAssistant() {
  isHelpAssistantOpen.value = true
}

const groups = computed(() => {
  const seenDestinations = new Set<string>()
  const navigationGroups = permittedNavigation.value.map((root, index) => {
    const items: Array<{ label: string; to: string; icon?: string; suffix?: string }> = []

    const visit = (node: typeof root, ancestors: string[]) => {
      if (node.to && !seenDestinations.has(node.to)) {
        seenDestinations.add(node.to)
        items.push({
          label: node.label,
          to: node.to,
          icon: node.icon,
          suffix: ancestors.slice(1).join(' / ') || undefined
        })
      }

      for (const child of node.children ?? []) {
        visit(child, [...ancestors, node.label])
      }
    }

    visit(root, [root.label])
    return { id: `navigation-${index}`, label: root.label, items }
  })

  const labelCounts = new Map<string, number>()
  for (const group of navigationGroups) {
    for (const item of group.items) {
      labelCounts.set(item.label, (labelCounts.get(item.label) ?? 0) + 1)
    }
  }

  return navigationGroups
    .map(group => ({
      ...group,
      items: group.items.map(item => labelCounts.get(item.label)! > 1
        ? { ...item, suffix: [group.label, item.suffix].filter(Boolean).join(' / ') }
        : item)
    }))
    .filter(group => group.items.length > 0)
})

onMounted(() => {
  void refreshNotifications()
  document.addEventListener('visibilitychange', refreshNotificationsOnFocus)
  initVersionCheck()

  if (cookieConsent.value === 'accepted') {
    return
  }

  toast.add({
    title: 'Este sitio utiliza cookies',
    duration: 0,
    close: false,
    actions: [
      {
        label: 'Aceptar',
        color: 'neutral',
        variant: 'outline',
        onClick: () => {
          cookieConsent.value = 'accepted'
        }
      },
      {
        label: 'Rechazar',
        color: 'neutral',
        variant: 'ghost'
      }
    ]
  })
})

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', refreshNotificationsOnFocus)
})
</script>

<template>
  <AppVersionBanner
    v-if="showBanner"
    :version="currentVersion"
    :changelog-url="'/changelog'"
    @dismiss="dismissVersionBanner"
  />
  <UDashboardGroup unit="rem">
    <DrilldownSidebar id="default" v-model:open="open" v-model:collapsed="mainCollapsed" resizable with-footer />

    <UDashboardSearch
      :groups="groups"
      :fuse="{ fuseOptions: { ignoreDiacritics: true, ignoreLocation: true } }"
      placeholder="Buscar páginas, módulos o configuración..."
    />
    <NotificationsSlideover />
    <TaskTimerDock />
    <HelpAssistantSlideover v-model:open="isHelpAssistantOpen" :page-title="pageTitle" />

    <UDashboardPanel>
      <template #header>
        <UDashboardNavbar :toggle="false">
          <template #title>
            <UBreadcrumb :items="breadcrumbs" />
          </template>
          <template #right>
            <GlobalBackShortcut />
            <GlobalCreateShortcut />
            <div class="relative">
              <UButton
                icon="i-lucide-bell"
                color="neutral"
                variant="ghost"
                aria-label="Abrir notificaciones"
                @click="openNotifications"
              />
              <span
                v-if="notificationBadgeCount > 0"
                :aria-label="`Notificaciones: ${notificationBadgeCount}`"
                title="Cantidad de avisos y alertas"
                class="absolute -right-1 -top-1 min-w-4 rounded-full bg-error px-1 text-center text-[10px] leading-4 text-white"
              >
                {{ notificationBadgeCount > 9 ? '9+' : notificationBadgeCount }}
              </span>
            </div>
            <UButton
              icon="i-lucide-message-circle-question"
              color="neutral"
              variant="ghost"
              aria-label="Preguntar a la ayuda"
              title="Preguntar a la ayuda"
              @click="openHelpAssistant"
            />
            <slot name="navbar-actions" />
          </template>
        </UDashboardNavbar>
      </template>
      <template #body>
        <slot />
      </template>
    </UDashboardPanel>
  </UDashboardGroup>
</template>
