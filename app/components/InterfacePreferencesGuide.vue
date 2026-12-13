<script setup lang="ts">
import type { InterfaceGuideResolution } from '~/composables/useInterfaceGuide'
import type { SidebarDisplayMode } from '~/composables/useInterfacePreferences'

const props = defineProps<{ sidebarMode: SidebarDisplayMode }>()
const emit = defineEmits<{ resolve: [resolution: InterfaceGuideResolution] }>()

const stepIndex = ref(0)
const heading = useTemplateRef<HTMLHeadingElement>('heading')
const sidebarOpen = useState('main-sidebar-open', () => false)
const profileMenuOpen = useState('interface-guide-user-menu-open', () => false)
const targetElement = shallowRef<HTMLElement>()
const { width: viewportWidth, height: viewportHeight } = useWindowSize()
const { left, top, width, height } = useElementBounding(targetElement, { updateTiming: 'next-frame' })
const steps = computed(() => [
  {
    title: 'Encontrá tu nombre',
    description: 'Al pie del menú lateral están tu foto y tu nombre. Desde ahí se abren las opciones de tu usuario.',
    target: 'user-menu',
  },
  {
    title: 'Entrá a Apariencia',
    description: 'En las opciones de tu usuario, elegí Apariencia para ir directamente a las preferencias de interfaz.',
    target: 'appearance-entry',
  },
  {
    title: 'Ajustá el tamaño de la interfaz',
    description: 'Probá XS, S, M, L o XL. La vista previa muestra cómo quedan los textos, los botones y las etiquetas.',
    target: 'font-size',
  },
  {
    title: 'Elegí tema y colores',
    description: 'Probá el tema claro u oscuro y elegí los tonos de acento y de las superficies.',
    target: 'appearance',
  },
  {
    title: 'Definí tarjetas y ancho',
    description: 'Las tarjetas pueden conservar sus bordes o verse elevadas con una sombra suave. También podés centrar el contenido o usar todo el ancho.',
    target: 'surface-width',
  },
  {
    title: 'Elegí cómo se muestra el menú',
    description: 'Normal queda abierto al costado. Colapsado empieza compacto, pero lo podés expandir. Superpuesto se abre sobre la página.',
    target: 'sidebar-mode',
  },
  {
    title: 'Abrí y cerrá el menú',
    description: props.sidebarMode === 'overlay'
      ? 'Pasá el cursor por el logo de Asterisk o tocálo para abrir el menú. Cerralo con la X o tocando fuera del panel.'
      : 'Usá el ícono de panel junto al título para abrir o colapsar el menú. En pantallas chicas, el control está en la barra superior.',
    target: props.sidebarMode === 'overlay' ? 'sidebar-overlay' : 'sidebar-fixed',
  },
])
const currentStep = computed(() => steps.value[stepIndex.value]!)
const currentTarget = computed(() => currentStep.value.target)
const isLastStep = computed(() => stepIndex.value === steps.value.length - 1)
const isProfileAccessStep = computed(() => ['user-menu', 'appearance-entry'].includes(currentTarget.value))
const pauseWhileSidebarOpen = computed(() => sidebarOpen.value && !isProfileAccessStep.value)

const spotlightStyle = computed(() => {
  const x = left.value
  const y = top.value
  const right = x + width.value
  const bottom = y + height.value
  if (!width.value || !height.value || right <= 0 || bottom <= 0 || x >= viewportWidth.value || y >= viewportHeight.value) return

  const padding = 4
  if (currentTarget.value.startsWith('sidebar-') && currentTarget.value !== 'sidebar-mode') {
    const diameter = Math.max(width.value, height.value) + padding * 2
    return {
      left: `${x + (width.value - diameter) / 2}px`,
      top: `${y + (height.value - diameter) / 2}px`,
      width: `${diameter}px`,
      height: `${diameter}px`,
      borderRadius: '50%',
    }
  }

  const visibleLeft = Math.max(0, x - padding)
  const visibleTop = Math.max(0, y - padding)
  return {
    left: `${visibleLeft}px`,
    top: `${visibleTop}px`,
    width: `${Math.min(viewportWidth.value, right + padding) - visibleLeft}px`,
    height: `${Math.min(viewportHeight.value, bottom + padding) - visibleTop}px`,
    borderRadius: '0.75rem',
  }
})

function pointToTarget(scroll: boolean) {
  if (!import.meta.client) return

  const target = currentTarget.value
  const selector = target === 'appearance-entry'
    ? '.interface-guide-appearance-entry'
    : `[data-interface-guide-target="${target}"]`
  const elements = [...document.querySelectorAll<HTMLElement>(selector)]
  // El botón de escritorio y el de móvil pueden estar montados a la vez.
  targetElement.value = elements.find(element => element.getClientRects().length > 0)

  if (!scroll || !['font-size', 'appearance', 'surface-width', 'sidebar-mode'].includes(target)) return

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  targetElement.value?.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'instant' : 'smooth' })
}

watch([currentTarget, viewportWidth, () => props.sidebarMode], async ([target], [previousTarget]) => {
  if (target === 'user-menu' || target === 'appearance-entry') {
    if (props.sidebarMode === 'overlay') sidebarOpen.value = true
    profileMenuOpen.value = target === 'appearance-entry'
  } else {
    profileMenuOpen.value = false
    if (previousTarget === 'user-menu' || previousTarget === 'appearance-entry') sidebarOpen.value = false
  }
  await nextTick()
  pointToTarget(target !== previousTarget)
}, { flush: 'post' })

onMounted(() => {
  pointToTarget(true)
  heading.value?.focus({ preventScroll: true })
})

async function goToStep(index: number) {
  stepIndex.value = index
  await nextTick()
  heading.value?.focus({ preventScroll: true })
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="spotlightStyle && !pauseWhileSidebarOpen"
      aria-hidden="true"
      class="interface-guide-spotlight pointer-events-none fixed z-[70] border-2 border-primary"
      :style="spotlightStyle"
    />
    <section
      v-show="!pauseWhileSidebarOpen"
      class="fixed left-1/2 bottom-3 z-[71] flex h-fit max-h-[46dvh] -translate-x-1/2 flex-col gap-3 overflow-y-auto rounded-xl border border-primary/50 bg-default p-4 shadow-xl sm:bottom-5"
      :style="{ width: 'min(28rem, calc(100vw - 1.5rem))' }"
      :class="isProfileAccessStep && sidebarOpen && 'top-3 bottom-auto sm:top-5'"
      aria-label="Recorrido de preferencias de interfaz"
    >
      <div class="flex items-center justify-between gap-2">
        <p class="flex items-center gap-1.5 text-xs font-medium text-primary">
          <UIcon name="i-lucide-compass" class="size-4" />
          Paso {{ stepIndex + 1 }} de {{ steps.length }}
        </p>
        <UButton color="neutral" variant="ghost" size="xs" label="Descartar" @click="emit('resolve', 'dismissed')" />
      </div>

      <div>
        <h2 ref="heading" tabindex="-1" aria-describedby="interface-guide-step-description" class="text-base font-semibold text-highlighted">{{ currentStep.title }}</h2>
        <p id="interface-guide-step-description" class="mt-1 break-words text-sm text-muted">{{ currentStep.description }}</p>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2">
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-arrow-left"
          label="Anterior"
          :disabled="stepIndex === 0"
          @click="goToStep(stepIndex - 1)"
        />
        <UButton v-if="isLastStep" size="sm" icon="i-lucide-check" label="Finalizar" @click="emit('resolve', 'completed')" />
        <UButton v-else size="sm" trailing-icon="i-lucide-arrow-right" label="Siguiente" @click="goToStep(stepIndex + 1)" />
      </div>
    </section>
  </Teleport>
</template>

<style scoped>
.interface-guide-spotlight {
  box-shadow:
    0 0 1rem color-mix(in srgb, var(--ui-primary) 40%, transparent),
    0 0 0 150vmax rgb(0 0 0 / 0.65);
}
</style>
