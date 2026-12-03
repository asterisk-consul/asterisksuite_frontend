<script setup lang="ts">
import * as z from 'zod'
import type { FormError, FormSubmitEvent } from '@nuxt/ui'
import { useAuthStore } from '~/modulos/auth/auth.store'
import type { ApiUpdateProfileDto } from '~/modulos/auth/auth.types'

definePageMeta({ middleware: ['auth'] })

const MAX_AVATAR_BYTES = 1024 * 1024
const imageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const auth = useAuthStore()
const toast = useToast()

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

onBeforeUnmount(clearPreview)
</script>

<template>
  <div class="flex w-full max-w-4xl flex-col gap-4">
    <UPageCard title="Mi perfil" variant="naked" />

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
  </div>
</template>
