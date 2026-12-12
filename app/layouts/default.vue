<script setup lang="ts">
import AppVersionBanner from '~/components/AppVersionBanner/AppVersionBanner.vue'
import DrilldownSidebar from '~/components/ui/DrilldownSidebar.vue'
import TaskTimerDock from '~/components/erp/tasks/TaskTimerDock.vue'

import { useAppVersion } from '~/composables/useAppVersion'
import { useDrilldownNavigation } from '~/composables/useDrilldownNavigation'
import { useAuthStore } from '~/modulos/auth/auth.store'

const { mainCollapsed } = useSidebarState()
const { preferences } = useInterfacePreferences()
const sidebarOverlayMode = computed(() => preferences.value.sidebarMode === 'overlay')
const moduleCollapsed = useState('module-sidebar-collapsed', () => false)
provide('moduleSidebarCollapsed', moduleCollapsed)
const { items: breadcrumbs } = useBreadcrumbs()
const { isNotificationsSlideoverOpen } = useDashboard()
const isHelpAssistantOpen = ref(false)
const { unreadCount, companyAlertCount, refresh: refreshNotifications } = useNotifications()
const notificationBadgeCount = computed(() => unreadCount.value + companyAlertCount.value)
const open = useState('main-sidebar-open', () => false)
watch(() => preferences.value.sidebarMode, (mode) => {
  open.value = false
  mainCollapsed.value = mode === 'collapsed'
}, { immediate: true, flush: 'sync' })
const route = useRoute()
const wasSidebarCollapsedBeforeTasks = ref<boolean | null>(null)
const wasSidebarOpenBeforeTasks = ref<boolean | null>(null)
const isTasksArea = computed(() => route.path === '/erp/tasks' || route.path.startsWith('/erp/tasks/'))
const cookieConsent = useCookie('cookie-consent')

function syncTasksSidebar(insideTasks: boolean) {
  if (insideTasks) {
    if (wasSidebarCollapsedBeforeTasks.value === null) {
      wasSidebarCollapsedBeforeTasks.value = mainCollapsed.value
      wasSidebarOpenBeforeTasks.value = open.value
    }
    // El CRM respeta la preferencia de menú, igual que el resto de las páginas.
    mainCollapsed.value = preferences.value.sidebarMode === 'collapsed'
    open.value = false
    return
  }

  if (wasSidebarCollapsedBeforeTasks.value !== null) {
    mainCollapsed.value = wasSidebarCollapsedBeforeTasks.value
    open.value = wasSidebarOpenBeforeTasks.value ?? false
    wasSidebarCollapsedBeforeTasks.value = null
    wasSidebarOpenBeforeTasks.value = null
  }
}

watch(isTasksArea, syncTasksSidebar, { flush: 'sync' })
onMounted(() => syncTasksSidebar(isTasksArea.value))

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

const auth = useAuthStore()
const { filteredTree: permittedNavigation, hasSharedTasks } = useDrilldownNavigation()
const taskBoardSearchLinks = useState<{ companyId: string | null; items: Array<{ id: string; name: string }> }>(
  'task-board-search-links',
  () => ({ companyId: null, items: [] })
)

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
    if (root.to === '/erp/tasks') {
      if (hasSharedTasks.value) {
        visit({ label: 'Tareas compartidas', icon: 'i-lucide-share-2', to: '/erp/tasks/shared' }, [root.label])
      }
      if (taskBoardSearchLinks.value.companyId === auth.selectedCompany?.id) {
        for (const board of taskBoardSearchLinks.value.items) {
          visit({ label: board.name, icon: 'i-lucide-kanban', to: `/erp/tasks?board_id=${encodeURIComponent(board.id)}` }, [root.label])
        }
      }
    }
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
    <DrilldownSidebar id="default" v-model:open="open" v-model:collapsed="mainCollapsed" :resizable="!sidebarOverlayMode" :overlay-display="sidebarOverlayMode" :class="sidebarOverlayMode ? '!hidden' : undefined" with-footer />

    <UDashboardSearch
      :groups="groups"
      :fuse="{ fuseOptions: { ignoreDiacritics: true, ignoreLocation: true } }"
      placeholder="Buscar páginas, módulos o configuración..."
    />
    <NotificationsSlideover />
    <TaskTimerDock />
    <HelpAssistantSlideover v-model:open="isHelpAssistantOpen" :page-title="pageTitle" />

    <UDashboardPanel class="group/main-panel">
      <template #header>
        <UDashboardNavbar
          :toggle="false"
          :ui="sidebarOverlayMode ? { root: 'ps-0 sm:ps-0', left: 'gap-6' } : undefined"
        >
          <template #leading>
            <AppSidebarToggle v-if="sidebarOverlayMode" variant="brand" />
            <AppSidebarToggle v-else variant="navbar" />
          </template>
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
        <div class="interface-page-content min-w-0 w-full" :data-content-width="preferences.contentWidth">
          <slot />
        </div>
      </template>
    </UDashboardPanel>
  </UDashboardGroup>
</template>
