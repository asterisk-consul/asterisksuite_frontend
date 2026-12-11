<script setup lang="ts">
const props = withDefaults(defineProps<{
  variant?: 'brand' | 'control' | 'mobile'
}>(), {
  variant: 'control'
})

const sidebarOpen = useState('main-sidebar-open', () => false)
const { mainCollapsed } = useSidebarState()
const { preferences } = useInterfacePreferences()
const overlayMode = computed(() => preferences.value.sidebarMode === 'overlay')
const controlExpanded = computed(() => overlayMode.value ? sidebarOpen.value : !mainCollapsed.value)
const controlLabel = computed(() => overlayMode.value
  ? (sidebarOpen.value ? 'Cerrar menú lateral' : 'Abrir menú lateral')
  : (mainCollapsed.value ? 'Expandir menú lateral' : 'Contraer menú lateral'))
const controlIcon = computed(() => controlExpanded.value ? 'i-lucide-panel-left-close' : 'i-lucide-panel-left-open')
const brandTooltip = computed(() => sidebarOpen.value ? 'Menú abierto; usá el botón del título para cerrarlo' : 'Abrir menú lateral')

function toggleControl() {
  if (overlayMode.value) sidebarOpen.value = !sidebarOpen.value
  else mainCollapsed.value = !mainCollapsed.value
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
    <UTooltip :text="brandTooltip">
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
        <img src="/branding/asterisk-mark-light.svg" alt="" class="size-[36px] shrink-0 dark:hidden" aria-hidden="true">
        <img src="/branding/asterisk-mark-dark.svg" alt="" class="hidden size-[36px] shrink-0 dark:block" aria-hidden="true">
      </UButton>
    </UTooltip>
  </div>
  <UTooltip v-else-if="variant === 'mobile'" text="Abrir menú lateral">
    <UDashboardSidebarToggle
      color="neutral"
      variant="ghost"
      size="xs"
      class="shrink-0 lg:hidden"
    />
  </UTooltip>
  <UTooltip v-else :text="controlLabel">
    <UButton
      :icon="controlIcon"
      color="neutral"
      variant="ghost"
      square
      size="md"
      class="size-10 shrink-0"
      :class="overlayMode ? 'hidden' : 'hidden lg:inline-flex'"
      :aria-label="controlLabel"
      :aria-expanded="controlExpanded"
      @click="toggleControl"
    />
  </UTooltip>
</template>
