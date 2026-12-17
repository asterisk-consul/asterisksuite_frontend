<script setup lang="ts">
const route = useRoute()
const mobileOpen = ref(false)
const links = [
  { label: 'Módulos', href: '#modulos' },
  { label: 'Cómo funciona', href: '#recorrido' },
  { label: 'Costos', href: '#costos' },
  { label: 'Seguridad', href: '#seguridad' }
]
watch(() => route.fullPath, () => { mobileOpen.value = false })
</script>

<template>
  <div class="landing-layout">
    <header class="header">
      <nav class="nav" aria-label="Navegación principal">
        <NuxtLink to="/landing" class="brand" aria-label="Asterisk Suite, inicio">
          <img src="/branding/logo-light.svg" alt="Asterisk Suite">
        </NuxtLink>
        <div class="desktop-links">
          <a v-for="link in links" :key="link.href" :href="link.href">{{ link.label }}</a>
        </div>
        <div class="desktop-actions">
          <NuxtLink to="/login" class="login">Ingresar</NuxtLink>
          <NuxtLink to="/register" class="register">Crear empresa</NuxtLink>
        </div>
        <button class="menu-toggle" type="button" :aria-expanded="mobileOpen" aria-controls="mobile-nav" :aria-label="mobileOpen ? 'Cerrar menú' : 'Abrir menú'" @click="mobileOpen = !mobileOpen">
          <UIcon :name="mobileOpen ? 'i-lucide-x' : 'i-lucide-menu'" />
        </button>
      </nav>
      <div v-if="mobileOpen" id="mobile-nav" class="mobile-nav">
        <a v-for="link in links" :key="link.href" :href="link.href" @click="mobileOpen = false">{{ link.label }}</a>
        <NuxtLink to="/login" @click="mobileOpen = false">Ingresar</NuxtLink>
        <NuxtLink to="/register" class="register" @click="mobileOpen = false">Crear empresa</NuxtLink>
      </div>
    </header>
    <main><slot /></main>
    <footer class="footer">
      <div class="footer-inner">
        <div>
          <img src="/branding/logo-light.svg" alt="Asterisk Suite" class="footer-logo">
          <p>Un producto de Asterisk.</p>
        </div>
        <div class="footer-links">
          <a v-for="link in links" :key="link.href" :href="link.href">{{ link.label }}</a>
          <NuxtLink to="/login">Ingresar</NuxtLink>
        </div>
      </div>
      <div class="copyright">© {{ new Date().getFullYear() }} Asterisk Suite</div>
    </footer>
  </div>
</template>

<style scoped>
.landing-layout { min-height: 100vh; background: #fff; color: #111827; }
.header { position: sticky; top: 0; z-index: 40; background: #ffffffed; backdrop-filter: blur(14px); border-bottom: 1px solid #e2e8f0; }
.nav, .footer-inner, .copyright, .mobile-nav { width: min(1180px, calc(100% - 48px)); margin-inline: auto; }
.nav { min-height: 72px; display: flex; align-items: center; justify-content: space-between; gap: 22px; }
.brand img { width: 190px; height: auto; display: block; }
.desktop-links, .desktop-actions, .footer-links { display: flex; align-items: center; gap: 22px; }
a { text-decoration: none; }
.desktop-links a, .login, .footer-links a, .mobile-nav a { color: #475569; font-size: .94rem; font-weight: 600; }
a:hover { color: #1d4ed8; }
.register { display: inline-flex; align-items: center; justify-content: center; border-radius: 9px; padding: 11px 17px; background: #2563eb; color: white !important; font-weight: 650; }
.register:hover { background: #1d4ed8; }
.menu-toggle { display: none; border: 1px solid #cbd5e1; border-radius: 8px; padding: 9px; color: #111827; }
.footer { border-top: 1px solid #e2e8f0; background: #f8fafc; padding: 36px 0 20px; }
.footer-inner { display: flex; align-items: center; justify-content: space-between; gap: 20px; }
.footer-logo { width: 165px; }
.footer p, .copyright { color: #64748b; font-size: .85rem; margin-top: 6px; }
.copyright { border-top: 1px solid #e2e8f0; margin-top: 24px; padding-top: 16px; }
.mobile-nav { display: none; }
@media (max-width: 800px) {
  .desktop-links, .desktop-actions { display: none; }
  .menu-toggle { display: inline-flex; }
  .mobile-nav { display: flex; flex-direction: column; gap: 14px; padding-bottom: 18px; }
  .footer-inner { align-items: flex-start; flex-direction: column; }
  .footer-links { flex-wrap: wrap; }
}
@media (max-width: 520px) { .nav, .footer-inner, .copyright, .mobile-nav { width: calc(100% - 32px); } }
</style>
