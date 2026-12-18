<script setup lang="ts">
import { useCompanyRole } from '~/composables/useCompanyRole'
import { useRoles } from '~/modulos/access-control/composables/useRoles'

const props = withDefaults(defineProps<{ active: 'home' | 'mine' | 'shared' | 'projects' | 'followup' | 'sales' }>(), { active: 'home' })
const route = useRoute()
const { canReadCrmTasks, hasSharedTasks } = useDrilldownNavigation()
const { isOwner } = useCompanyRole()
const { hasPermission } = useRoles()

const links = [
  { id: 'home', label: 'Inicio', to: '/erp/tasks', icon: 'i-lucide-house', color: 'from-violet-400 to-violet-700' },
  { id: 'mine', label: 'Mis tareas', to: '/erp/tasks?view=my', icon: 'i-lucide-list-checks', color: 'from-emerald-400 to-green-600' },
  { id: 'shared', label: 'Compartidas', to: '/erp/tasks/shared', icon: 'i-lucide-mail', color: 'from-sky-400 to-blue-700' },
  { id: 'projects', label: 'Proyectos', to: '/erp/tasks?view=projects', icon: 'i-lucide-folder-kanban', color: 'from-amber-300 to-orange-500' },
  { id: 'followup', label: 'Seguimiento', to: '/erp/tasks/follow-up', icon: 'i-lucide-list-todo', color: 'from-rose-400 to-red-600' },
  { id: 'sales', label: 'Ventas', to: '/erp/tasks/sales', icon: 'i-lucide-chart-no-axes-combined', color: 'from-cyan-400 to-teal-700' },
] as const

const visibleLinks = computed(() => {
  const items = links.filter(link => canReadCrmTasks.value
    || (link.id === 'shared' && (hasSharedTasks.value || props.active === 'shared')))
  if (!canReadCrmTasks.value || (!isOwner.value && !hasPermission('tasks.create'))) return items

  const query = route.path === '/erp/tasks' ? { ...route.query, new_board: '1' } : { new_board: '1' }
  return [...items, {
    id: 'create' as const,
    label: 'Nuevo tablero',
    to: { path: '/erp/tasks', query },
    icon: 'i-lucide-plus',
    color: 'from-teal-500 to-emerald-700',
  }]
})
</script>

<template>
  <nav
    v-if="visibleLinks.length"
    aria-label="Navegación de tareas CRM"
    class="fixed inset-x-0 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-[80] mx-auto flex w-max max-w-[calc(100vw-1.25rem)] items-center gap-0.5 rounded-xl border border-default bg-elevated/95 px-1.5 py-0.5 shadow-xl backdrop-blur-xl"
  >
    <NuxtLink
      v-for="link in visibleLinks"
      :key="link.id"
      :to="link.to"
      :replace="link.id === 'create' && route.path === '/erp/tasks'"
      :aria-label="link.label"
      :title="link.label"
      :aria-current="active === link.id ? 'page' : undefined"
      class="dock-link relative grid h-9 w-9 shrink-0 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:h-8 sm:w-10"
    >
      <span
        aria-hidden="true"
        class="dock-icon pointer-events-none grid h-7 w-8 origin-bottom place-items-center rounded-lg bg-linear-to-br text-white shadow-sm"
        :class="[link.color, active === link.id ? 'ring-2 ring-white/90' : 'opacity-90']"
      >
        <UIcon :name="link.icon" class="size-[18px]" />
      </span>
    </NuxtLink>
  </nav>
</template>

<style scoped>
@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .dock-icon {
    transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 150ms ease-out;
  }

  .dock-link:hover {
    z-index: 2;
  }

  .dock-link:hover .dock-icon {
    transform: translateY(-0.4rem) scale(1.28);
    opacity: 1;
  }

  .dock-link:hover + .dock-link .dock-icon,
  .dock-link:has(+ .dock-link:hover) .dock-icon {
    transform: translateY(-0.15rem) scale(1.1);
  }
}
</style>
