<script setup lang="ts">
import * as z from 'zod'
import type { FormError, FormSubmitEvent } from '@nuxt/ui'
import type { InterfaceGuideResolution } from '~/composables/useInterfaceGuide'
import { useAuthStore } from '~/modulos/auth/auth.store'
import type { ApiUpdateProfileDto } from '~/modulos/auth/auth.types'

definePageMeta({ middleware: ['auth'] })

const MAX_AVATAR_BYTES = 1024 * 1024
const imageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const auth = useAuthStore()
const toast = useToast()
const {
  preferences,
  interfaceFontSizeOptions,
  interfacePrimaryColorOptions,
  interfaceNeutralColorOptions,
  interfaceSidebarModeOptions,
  setFontSize,
  setSidebarMode,
  setColorMode,
  setPrimaryColor,
  setNeutralColor,
  setCardStyle,
  setContentWidth,
} = useInterfacePreferences()
const { resolveGuide } = useInterfaceGuide()
const guideUserMenuOpen = useState('interface-guide-user-menu-open', () => false)
const sidebarOpen = useState('main-sidebar-open', () => false)
const route = useRoute()
const router = useRouter()
const guideOpen = ref(false)

function openInterfaceGuide() {
  guideOpen.value = true
}

const input = ref<HTMLInputElement>()
const pendingFile = shallowRef<File | null>(null)
const preview = ref<string>()
const removePhoto = ref(false)
const saving = ref(false)
const error = ref('')
const profile = reactive({ name: '', email: '', currentPassword: '' })

const emailFormat = z.string().email()
const schema = z.object({
  name: z.string().trim().min(1, 'Ingresá tu nombre.').max(255, 'El nombre admite hasta 255 caracteres.'),
  email: z.string().trim().max(255, 'El correo admite hasta 255 caracteres.').refine(
    value => value === auth.user?.email || emailFormat.safeParse(value).success,
    'Ingresá un correo electrónico válido.',
  ),
  currentPassword: z.string().max(1024, 'Ingresá una contraseña válida.'),
})
type ProfileSchema = z.output<typeof schema>

const savedPhoto = computed(() => auth.user?.avatar ?? undefined)
const photo = computed(() => removePhoto.value ? undefined : preview.value ?? savedPhoto.value)
const emailChanged = computed(() => {
  const email = profile.email.trim()
  return !!auth.user && email !== auth.user.email && email.toLowerCase() !== auth.user.email
})
const hasChanges = computed(() => !!auth.user && (
  profile.name.trim() !== auth.user.name || emailChanged.value || !!pendingFile.value || removePhoto.value
))
const selectedPrimaryColorName = computed(() => interfacePrimaryColorOptions.find(option => option.value === preferences.value.primaryColor)?.title ?? 'Verde')
const selectedNeutralColorName = computed(() => interfaceNeutralColorOptions.value.find(option => option.value === preferences.value.neutralColor)?.title ?? (preferences.value.colorMode === 'light' ? 'Gris' : 'Zinc'))

function clearPreview() {
  if (preview.value) URL.revokeObjectURL(preview.value)
  preview.value = undefined
  pendingFile.value = null
}

function restoreAccount() {
  profile.name = auth.user?.name ?? ''
  profile.email = auth.user?.email ?? ''
  profile.currentPassword = ''
}

function discardChanges() {
  restoreAccount()
  clearPreview()
  removePhoto.value = false
  error.value = ''
}

watch([() => auth.user?.id, () => auth.user?.name, () => auth.user?.email], restoreAccount, { immediate: true })
watch(emailChanged, (changed) => {
  if (!changed) profile.currentPassword = ''
})

function onFileChange(event: Event) {
  const field = event.target as HTMLInputElement
  const file = field.files?.[0]
  field.value = ''
  if (!file) return

  if (file.type ? !imageTypes.includes(file.type) : !/\.(jpe?g|png|webp|gif)$/i.test(file.name)) {
    error.value = 'Elegí una imagen JPG, PNG, WebP o GIF.'
    return
  }
  if (file.size === 0 || file.size > MAX_AVATAR_BYTES) {
    error.value = 'La imagen debe tener hasta 1 MB y no puede estar vacía.'
    return
  }

  clearPreview()
  error.value = ''
  removePhoto.value = false
  pendingFile.value = file
  preview.value = URL.createObjectURL(file)
}

function stageRemoval() {
  clearPreview()
  error.value = ''
  removePhoto.value = !!savedPhoto.value
}

function validate(): FormError[] {
  return emailChanged.value && !profile.currentPassword
    ? [{ name: 'currentPassword', message: 'Ingresá tu contraseña actual para cambiar el correo.' }]
    : []
}

async function save(event: FormSubmitEvent<ProfileSchema>) {
  const user = auth.user
  if (!user || !hasChanges.value || saving.value) return

  const changes: ApiUpdateProfileDto = {}
  if (event.data.name !== user.name) changes.name = event.data.name
  if (emailChanged.value) {
    changes.email = event.data.email
    changes.currentPassword = event.data.currentPassword
  }
  if (removePhoto.value) changes.removeAvatar = true

  saving.value = true
  error.value = ''
  try {
    await auth.updateProfile(changes, pendingFile.value)
    discardChanges()
    toast.add({
      title: 'Perfil actualizado',
      description: changes.email ? 'En tu próximo inicio de sesión, usá el nuevo correo.' : undefined,
      color: 'success',
    })
  } catch (cause) {
    type ErrorBody = { message?: string | string[] }
    const response = cause as { statusCode?: number; data?: ErrorBody & { data?: ErrorBody } }
    const message = response.data?.data?.message ?? response.data?.message
    error.value = response.statusCode === 413
      ? 'La imagen de perfil admite hasta 1 MB.'
      : (Array.isArray(message) ? message.join(' ') : message) || 'No se pudo guardar el perfil. Intentá de nuevo.'
  } finally {
    profile.currentPassword = ''
    saving.value = false
  }
}

function scrollToAppearance() {
  if (route.hash !== '#apariencia') return
  void nextTick(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById('apariencia')?.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'instant' : 'smooth' })
  })
}

watch(() => route.hash, scrollToAppearance, { flush: 'post' })

onMounted(() => {
  if (route.query.recorrido === 'interfaz') {
    guideOpen.value = true
    const query = { ...route.query }
    delete query.recorrido
    void router.replace({ query, hash: route.hash })
    return
  }
  scrollToAppearance()
})

async function finishInterfaceGuide(resolution: InterfaceGuideResolution) {
  resolveGuide(resolution)
  guideUserMenuOpen.value = false
  if (preferences.value.sidebarMode === 'overlay') sidebarOpen.value = false
  guideOpen.value = false
  await nextTick()
  document.getElementById('interface-guide-trigger')?.focus()
}

onBeforeUnmount(clearPreview)
</script>

<template>
  <div class="flex w-full min-w-0 flex-col gap-4" :class="guideOpen && 'pb-[46dvh]'">
    <AppPageHeader title="Mi perfil" />

    <UForm v-if="auth.user" :schema="schema" :state="profile" :validate="validate" @submit="save">
      <UPageCard variant="outline">
        <div class="grid gap-6 md:grid-cols-[13rem_minmax(0,1fr)]">
          <section aria-labelledby="profile-photo-title" class="flex min-w-0 items-start gap-4 rounded-xl bg-elevated/45 p-4 md:flex-col">
            <UAvatar :src="photo" :alt="profile.name.trim() || auth.user.name" size="3xl" class="size-16 shrink-0 md:size-20" />

            <div class="min-w-0 space-y-2">
              <h2 id="profile-photo-title" class="text-sm font-semibold text-highlighted">Foto de perfil</h2>
              <p class="text-xs text-muted">JPG, PNG, WebP o GIF de hasta 1 MB.</p>

              <div class="flex flex-wrap items-center gap-1.5">
                <UButton
                  type="button"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  icon="i-lucide-image-up"
                  :label="photo ? 'Cambiar foto' : 'Elegir foto'"
                  :disabled="saving"
                  @click="input?.click()"
                />
                <UButton
                  v-if="photo"
                  type="button"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  label="Quitar"
                  aria-label="Quitar foto"
                  :disabled="saving"
                  @click="stageRemoval"
                />
              </div>
              <input
                ref="input"
                type="file"
                class="hidden"
                accept="image/jpeg,image/png,image/webp,image/gif"
                @change="onFileChange"
              />

              <p v-if="pendingFile" class="truncate text-xs text-muted" :title="pendingFile.name">{{ pendingFile.name }}</p>
              <p v-else-if="removePhoto" class="text-xs text-muted">La foto se quitará al guardar.</p>
            </div>
          </section>

          <section aria-labelledby="profile-details-title" class="min-w-0 space-y-4">
            <h2 id="profile-details-title" class="font-semibold text-highlighted">Datos de la cuenta</h2>

            <UFormField name="name" label="Nombre" required>
              <UInput v-model="profile.name" icon="i-lucide-user-round" autocomplete="name" :maxlength="255" :disabled="saving" class="w-full" />
            </UFormField>
            <UFormField name="email" label="Correo electrónico" hint="Para iniciar sesión" required>
              <UInput v-model="profile.email" icon="i-lucide-mail" type="email" autocomplete="email" :maxlength="255" :disabled="saving" class="w-full" />
            </UFormField>
            <UFormField v-if="emailChanged" name="currentPassword" label="Contraseña actual" required>
              <UInput v-model="profile.currentPassword" icon="i-lucide-lock-keyhole" type="password" autocomplete="current-password" :disabled="saving" class="w-full" />
            </UFormField>
          </section>
        </div>

        <UAlert v-if="error" color="error" variant="subtle" :title="error" class="mt-4" />

        <div class="mt-5 flex flex-wrap justify-end gap-2 border-t border-default pt-4">
          <UButton v-if="hasChanges" type="button" color="neutral" variant="ghost" label="Descartar" :disabled="saving" @click="discardChanges" />
          <UButton type="submit" icon="i-lucide-check" label="Guardar cambios" :disabled="!hasChanges" :loading="saving" />
        </div>
      </UPageCard>
    </UForm>

    <UPageCard variant="outline">
      <div class="flex flex-col gap-5">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="font-semibold text-highlighted">Preferencias de interfaz</h2>
            <p class="mt-1 text-sm text-muted">Los cambios se guardan automáticamente para tu usuario en este navegador.</p>
          </div>
          <UButton
            id="interface-guide-trigger"
            label="Ver recorrido"
            icon="i-lucide-compass"
            color="neutral"
            variant="outline"
            size="sm"
            :disabled="guideOpen"
            @click="openInterfaceGuide"
          />
        </div>
        <section aria-labelledby="interface-font-size-title" data-interface-guide-target="font-size" class="scroll-mt-20 space-y-3">
          <div>
            <h2 id="interface-font-size-title" class="text-sm font-semibold text-highlighted">Tamaño de texto e interfaz</h2>
            <p class="mt-1 text-xs text-muted">Los botones, etiquetas y otros controles acompañan el tamaño elegido.</p>
          </div>
          <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" role="group" aria-label="Tamaño de texto e interfaz">
            <button
              v-for="option in interfaceFontSizeOptions"
              :key="option.value"
              type="button"
              class="flex min-h-16 flex-col items-start justify-center rounded-lg border px-3 py-2 text-left transition-colors hover:border-primary/60 hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              :class="preferences.fontSize === option.value ? 'border-primary bg-primary/10 dark:bg-primary/20' : 'border-default bg-elevated/20 dark:bg-elevated/40'"
              :aria-pressed="preferences.fontSize === option.value"
              @click="setFontSize(option.value)"
            >
              <span class="flex w-full items-center justify-between gap-2"><span class="font-semibold">{{ option.title }}</span><UBadge :label="option.value" color="neutral" variant="subtle" size="xs" /></span>
              <span class="mt-1 text-xs text-muted">{{ option.description }}</span>
            </button>
          </div>
          <div class="flex flex-wrap items-center gap-2 rounded-lg border border-default bg-elevated/20 px-3 py-2.5">
            <span class="mr-1 text-xs text-muted">Vista previa</span>
            <UButton label="Botón" size="sm" color="neutral" variant="outline" />
            <UBadge label="Etiqueta" color="success" variant="subtle" />
            <span class="text-sm">Texto de ejemplo</span>
          </div>
        </section>

        <section id="apariencia" aria-labelledby="appearance-title" data-interface-guide-target="appearance" class="scroll-mt-20 space-y-4 border-t border-default pt-4">
          <div>
            <h2 id="appearance-title" class="text-sm font-semibold text-highlighted">Tema y colores</h2>
            <p class="mt-1 text-xs text-muted">Elegí el tema y los tonos que identifican la interfaz.</p>
          </div>

          <div class="grid gap-3 lg:grid-cols-3">
            <div class="space-y-2 rounded-xl border border-default bg-elevated/25 p-3 dark:bg-elevated/40">
              <div>
                <p class="text-xs font-semibold text-toned">Tema</p>
                <p class="mt-0.5 text-xs text-muted">Claro u oscuro</p>
              </div>
              <div class="grid grid-cols-2 gap-2" role="group" aria-label="Tema de la interfaz">
                <UButton
                  v-for="option in [{ value: 'dark', title: 'Oscuro', icon: 'i-lucide-moon' }, { value: 'light', title: 'Claro', icon: 'i-lucide-sun' }]"
                  :key="option.value"
                  type="button"
                  :icon="option.icon"
                  :label="option.title"
                  color="primary"
                  :variant="preferences.colorMode === option.value ? 'solid' : 'outline'"
                  :aria-pressed="preferences.colorMode === option.value"
                  @click="setColorMode(option.value as 'dark' | 'light')"
                />
              </div>
            </div>

            <div class="space-y-2 rounded-xl border border-default bg-elevated/25 p-3 dark:bg-elevated/40">
              <div>
                <p class="text-xs font-semibold text-toned">Color principal</p>
                <p class="mt-0.5 text-xs text-muted">Acentos, selección y acciones</p>
              </div>
              <div class="flex flex-wrap gap-2" role="group" aria-label="Color principal">
                <UTooltip v-for="option in interfacePrimaryColorOptions" :key="option.value" :text="option.title">
                  <button
                    type="button"
                    class="flex size-8 items-center justify-center rounded-full border transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    :class="preferences.primaryColor === option.value ? 'scale-110 border-primary ring-2 ring-primary ring-offset-2 ring-offset-default' : 'border-default'"
                    :style="{ backgroundColor: `var(--color-${option.value}-${preferences.colorMode === 'dark' ? '400' : '500'})` }"
                    :aria-label="`Usar color ${option.title}`"
                    :aria-pressed="preferences.primaryColor === option.value"
                    @click="setPrimaryColor(option.value)"
                  >
                    <UIcon v-if="preferences.primaryColor === option.value" name="i-lucide-check" class="size-4 text-neutral-950 dark:text-white" />
                  </button>
                </UTooltip>
              </div>
              <p class="text-xs text-muted">Seleccionado: <span class="font-medium text-highlighted">{{ selectedPrimaryColorName }}</span></p>
            </div>

            <div class="space-y-2 rounded-xl border border-default bg-elevated/25 p-3 dark:bg-elevated/40">
              <div>
                <p class="text-xs font-semibold text-toned">Fondo y superficies</p>
                <p class="mt-0.5 text-xs text-muted">{{ preferences.colorMode === 'light' ? 'Fondos claros con matices distintos' : 'Neutros oscuros y negro' }}</p>
              </div>
              <div class="flex flex-wrap gap-3 px-1 py-1" role="group" aria-label="Color de fondo y superficies">
                <UTooltip v-for="option in interfaceNeutralColorOptions" :key="option.value" :text="option.title">
                  <button
                    type="button"
                    class="flex size-8 items-center justify-center rounded-full border transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    :class="preferences.neutralColor === option.value ? 'scale-110 border-primary ring-2 ring-primary ring-offset-2 ring-offset-default' : 'border-default'"
                    :style="{ backgroundColor: option.swatchColor }"
                    :aria-label="`Usar fondo ${option.title}`"
                    :aria-pressed="preferences.neutralColor === option.value"
                    @click="setNeutralColor(option.value)"
                  >
                    <UIcon v-if="preferences.neutralColor === option.value" name="i-lucide-check" class="size-4 text-neutral-950 dark:text-white" />
                  </button>
                </UTooltip>
              </div>
              <p class="text-xs text-muted">Seleccionado: <span class="font-medium text-highlighted">{{ selectedNeutralColorName }}</span></p>
            </div>
          </div>
        </section>

        <section aria-labelledby="surface-width-title" data-interface-guide-target="surface-width" class="scroll-mt-20 space-y-3 border-t border-default pt-4">
          <div>
            <h2 id="surface-width-title" class="text-sm font-semibold text-highlighted">Tarjetas y ancho de página</h2>
            <p class="mt-1 text-xs text-muted">Ajustá la profundidad visual de las tarjetas y cuánto espacio usa el contenido.</p>
          </div>
          <div class="grid gap-4 md:grid-cols-2">
            <div class="space-y-2">
              <p class="text-xs font-medium text-toned">Tarjetas</p>
              <div class="grid grid-cols-2 gap-2" role="group" aria-label="Estilo de tarjetas">
                <button
                  v-for="option in [{ value: 'bordered', title: 'Delimitadas', description: 'Con el borde actual', icon: 'i-lucide-square' }, { value: 'raised', title: 'Elevadas', description: 'Con sombra sutil', icon: 'i-lucide-layers-2' }]"
                  :key="option.value"
                  type="button"
                  class="flex min-h-16 items-start gap-2 rounded-lg border p-3 text-left transition-colors hover:border-primary/60 hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  :class="preferences.cardStyle === option.value ? 'border-primary bg-primary/10 dark:bg-primary/20' : 'border-default bg-elevated/20 dark:bg-elevated/40'"
                  :aria-pressed="preferences.cardStyle === option.value"
                  @click="setCardStyle(option.value as 'bordered' | 'raised')"
                >
                  <UIcon :name="option.icon" class="mt-0.5 size-4 shrink-0 text-primary" />
                  <span><span class="block text-sm font-medium">{{ option.title }}</span><span class="mt-0.5 block text-xs text-muted">{{ option.description }}</span></span>
                </button>
              </div>
            </div>

            <div class="space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-xs font-medium text-toned">Ancho del contenido</p>
                <span class="rounded-md bg-muted px-2 py-0.5 text-xs text-toned">Vista actual: {{ preferences.contentWidth === 'centered' ? 'Centrada' : 'Expandida' }}</span>
              </div>
              <div class="grid grid-cols-2 gap-2" role="group" aria-label="Ancho del contenido">
                <button
                  v-for="option in [{ value: 'centered', title: 'Centrado', description: 'Máximo 64 rem, alineado al centro', icon: 'i-lucide-panel-top' }, { value: 'wide', title: 'Expandido', description: 'Usa todo el ancho disponible', icon: 'i-lucide-panels-top-left' }]"
                  :key="option.value"
                  type="button"
                  class="flex min-h-16 items-start gap-2 rounded-lg border p-3 text-left transition-colors hover:border-primary/60 hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  :class="preferences.contentWidth === option.value ? 'border-primary bg-primary/10 dark:bg-primary/20 shadow-sm ring-1 ring-primary/40' : 'border-default bg-elevated/20 dark:bg-elevated/40'"
                  :aria-pressed="preferences.contentWidth === option.value"
                  @click="setContentWidth(option.value as 'centered' | 'wide')"
                >
                  <UIcon :name="option.icon" class="mt-0.5 size-4 shrink-0 text-primary" />
                  <span><span class="block text-sm font-medium">{{ option.title }}</span><span class="mt-0.5 block text-xs text-muted">{{ option.description }}</span></span>
                </button>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="sidebar-mode-title" data-interface-guide-target="sidebar-mode" class="scroll-mt-20 space-y-3 border-t border-default pt-4">
          <div>
            <h2 id="sidebar-mode-title" class="text-sm font-semibold text-highlighted">Menú lateral</h2>
            <p class="mt-1 text-xs text-muted">Elegí cómo querés navegar. El modo colapsado deja más espacio y se puede expandir desde el encabezado.</p>
          </div>
          <div class="grid gap-2 sm:grid-cols-3" role="group" aria-label="Modo del menú lateral">
            <button
              v-for="option in interfaceSidebarModeOptions"
              :key="option.value"
              type="button"
              class="flex min-h-16 items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:border-primary/60 hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              :class="preferences.sidebarMode === option.value ? 'border-primary bg-primary/10 dark:bg-primary/20' : 'border-default bg-elevated/20 dark:bg-elevated/40'"
              :aria-pressed="preferences.sidebarMode === option.value"
              @click="setSidebarMode(option.value)"
            >
              <UIcon :name="option.icon" class="mt-0.5 size-4 shrink-0 text-primary" />
              <span><span class="block text-sm font-medium">{{ option.title }}</span><span class="mt-0.5 block text-xs text-muted">{{ option.description }}</span></span>
            </button>
          </div>
        </section>
      </div>
    </UPageCard>
    <InterfacePreferencesGuide v-if="guideOpen" :sidebar-mode="preferences.sidebarMode" @resolve="finishInterfaceGuide" />
  </div>
</template>
