<script setup lang="ts">
const props = defineProps<{
  title: string
  description?: string
  now?: number
}>()

const timeZone = 'America/Argentina/Buenos_Aires'
const timeFormatter = new Intl.DateTimeFormat('es-AR', { timeZone, hour: 'numeric', minute: '2-digit' })
const dateFormatter = new Intl.DateTimeFormat('es-AR', { timeZone, weekday: 'long', day: 'numeric', month: 'long' })
const workspaceLinksClass = 'min-w-0 flex-wrap gap-2 overflow-visible lg:justify-end'
const localTime = ref(Date.now())
let timer: ReturnType<typeof setTimeout> | undefined

const clock = computed(() => {
  const date = new Date(props.now ?? localTime.value)
  const parts = timeFormatter.formatToParts(date)
  return {
    time: parts.filter(part => part.type !== 'dayPeriod').map(part => part.value).join('').trim(),
    period: parts.find(part => part.type === 'dayPeriod')?.value,
    date: dateFormatter.format(date),
    datetime: date.toISOString(),
  }
})

function updateClock() {
  const now = Date.now()
  localTime.value = now
  timer = setTimeout(updateClock, 60_000 - now % 60_000)
}

onMounted(() => {
  if (props.now === undefined) updateClock()
})

onUnmounted(() => clearTimeout(timer))
</script>

<template>
  <AppPageHeader
    :title="title"
    :description="description"
    :ui="{ root: 'py-3', wrapper: 'gap-2', links: workspaceLinksClass }"
    :compact-links-class="workspaceLinksClass"
  >
    <template #links>
      <ClientOnly>
        <time
          :datetime="clock.datetime"
          title="Hora de Buenos Aires"
          class="mr-1 inline-flex max-w-full flex-wrap items-center gap-x-3 gap-y-1"
        >
          <span class="inline-flex shrink-0 items-baseline gap-1.5">
            <span class="text-3xl font-semibold leading-none tracking-tight tabular-nums text-highlighted lg:text-[2rem]">{{ clock.time }}</span>
            <span v-if="clock.period" class="whitespace-nowrap text-xs font-medium text-muted">{{ clock.period }}</span>
          </span>
          <span class="border-s border-default ps-3 text-sm font-medium leading-tight text-default first-letter:uppercase sm:text-base">{{ clock.date }}</span>
        </time>
        <template #fallback>
          <USkeleton aria-hidden="true" class="mr-1 h-8 w-56 max-w-full shrink-0" />
        </template>
      </ClientOnly>
      <slot name="links" />
    </template>
  </AppPageHeader>
</template>
