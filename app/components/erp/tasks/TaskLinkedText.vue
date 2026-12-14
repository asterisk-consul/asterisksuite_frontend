<script setup lang="ts">
import { splitTaskLinks } from '~/modulos/erp/tasks/task-links.utils'

const props = defineProps<{ text: string }>()
const parts = computed(() => splitTaskLinks(props.text))
</script>

<template>
  <p class="whitespace-pre-wrap text-sm wrap-anywhere"><template v-for="(part, index) in parts" :key="index"><a v-if="part.href" :href="part.href" target="_blank" rel="noopener noreferrer" class="text-primary underline underline-offset-2">{{ part.text }}</a><template v-else>{{ part.text }}</template></template></p>
</template>
