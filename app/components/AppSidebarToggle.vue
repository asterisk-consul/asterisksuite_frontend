<script setup lang="ts">
withDefaults(defineProps<{
  variant?: 'brand' | 'control' | 'navbar'
}>(), {
  variant: 'control'
})

const sidebarOpen = useState('main-sidebar-open', () => false)
const { mainCollapsed } = useSidebarState()
const { preferences } = useInterfacePreferences()
const overlayMode = computed(() => preferences.value.sidebarMode === 'overlay')
const controlLabel = computed(() => mainCollapsed.value ? 'Expandir menú lateral' : 'Contraer menú lateral')
const controlIcon = computed(() => mainCollapsed.value ? 'i-lucide-panel-left-open' : 'i-lucide-panel-left-close')

function toggleControl() {
  mainCollapsed.value = !mainCollapsed.value
}

function openOnHover(event: PointerEvent) {
  if (!overlayMode.value || event.pointerType === 'touch') return
  sidebarOpen.value = true
}

function openFromClick() {
  if (overlayMode.value) sidebarOpen.value = true
}
</script>

<template>
  <div v-if="variant === 'brand'" class="h-(--ui-header-height) w-[64px] shrink-0 border-e border-default bg-elevated/25">
    <UTooltip text="Abrir menú lateral">
      <UButton
        color="neutral"
        variant="ghost"
        square
        class="flex size-full items-center justify-center rounded-none p-0"
        aria-label="Abrir menú lateral"
        :aria-expanded="sidebarOpen"
        title="Menú Asterisk"
        @pointerenter="openOnHover"
        @click="openFromClick"
      >
        <span class="block size-[36px] shrink-0" data-interface-guide-target="sidebar-overlay" aria-hidden="true">
          <img src="/branding/asterisk-mark-light.svg" alt="" class="size-full dark:hidden">
          <img src="/branding/asterisk-mark-dark.svg" alt="" class="hidden size-full dark:block">
        </span>
      </UButton>
    </UTooltip>
  </div>
  <template v-else-if="!overlayMode">
    <UTooltip v-if="variant === 'navbar'" text="Abrir menú lateral">
      <UDashboardSidebarToggle
        color="neutral"
        variant="ghost"
        size="xs"
        class="shrink-0 lg:hidden"
        data-interface-guide-target="sidebar-fixed"
      />
    </UTooltip>
    <UTooltip :text="controlLabel">
      <UButton
        :icon="controlIcon"
        color="neutral"
        variant="ghost"
        square
        size="md"
        class="hidden size-10 shrink-0 lg:inline-flex"
        :class="variant === 'navbar' && 'group-has-[[data-page-sidebar-control]]/main-panel:hidden'"
        :data-page-sidebar-control="variant === 'control' ? '' : undefined"
        data-interface-guide-target="sidebar-fixed"
        :aria-label="controlLabel"
        :aria-expanded="!mainCollapsed"
        @click="toggleControl"
      />
    </UTooltip>
  </template>
</template>
