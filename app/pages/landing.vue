<script setup lang="ts">
definePageMeta({ layout: 'landing', auth: false })

const modules = [
  { icon: 'i-lucide-shopping-cart', title: 'Ventas y compras', description: 'Gestioná pedidos, facturas, remitos y el seguimiento comercial.' },
  { icon: 'i-lucide-wallet', title: 'Tesorería', description: 'Consultá cuentas corrientes, pagos, cobros, bancos y cheques.' },
  { icon: 'i-lucide-boxes', title: 'Inventario', description: 'Controlá existencias, depósitos y movimientos de productos.' },
  { icon: 'i-lucide-truck', title: 'Logística', description: 'Organizá viajes, vehículos y operaciones de distribución.' },
  { icon: 'i-lucide-calculator', title: 'Contabilidad', description: 'Trabajá con cuentas, asientos y reportes contables.' },
  { icon: 'i-lucide-users', title: 'Recursos humanos', description: 'Administrá empleados, socios y comisiones.' }
]
const steps = [
  { title: 'Una venta', description: 'Registrá la orden y sus comprobantes.' },
  { title: 'El cobro', description: 'Consultá el saldo y aplicá el cobro.' },
  { title: 'La gestión', description: 'Revisá los movimientos y reportes.' }
]
useSeoMeta({
  title: 'Asterisk Suite | Gestión empresarial',
  description: 'Conectá ventas, compras, inventario, logística y tesorería con Asterisk Suite, el sistema de gestión de Asterisk.',
  ogTitle: 'Asterisk Suite | Gestión empresarial',
  ogDescription: 'Gestión empresarial conectada para equipos que necesitan información clara.',
  ogType: 'website'
})
</script>

<template>
  <div>
    <section class="hero">
      <div class="shell hero-grid">
        <div class="hero-copy">
          <span class="eyebrow"><span class="dot" /> Producto de Asterisk</span>
          <h1>La gestión de tu empresa, <span>conectada.</span></h1>
          <p class="lead">Asterisk Suite reúne las operaciones comerciales, financieras y logísticas para que tu equipo trabaje con información compartida.</p>
          <div class="actions">
            <NuxtLink to="/register" class="primary">Crear mi empresa <UIcon name="i-lucide-arrow-right" /></NuxtLink>
            <a href="#recorrido" class="secondary">Conocer la plataforma <UIcon name="i-lucide-arrow-down" /></a>
          </div>
          <p class="caption">¿Ya usás Suite? <NuxtLink to="/login">Ingresá a tu cuenta</NuxtLink></p>
        </div>
        <div class="preview" aria-label="Vista ilustrativa de la plataforma">
          <div class="preview-top"><span class="window-dots"><i /><i /><i /></span><span>Vista ilustrativa</span></div>
          <div class="preview-body">
            <div class="preview-side">
              <img src="/branding/asterisk-mark-dark.svg" alt="" width="30" height="30">
              <UIcon v-for="icon in ['i-lucide-layout-dashboard', 'i-lucide-shopping-cart', 'i-lucide-wallet', 'i-lucide-boxes']" :key="icon" :name="icon" />
            </div>
            <div class="preview-main">
              <div class="preview-kicker">GESTIÓN EMPRESARIAL</div>
              <h2>Resumen de operaciones</h2>
              <div class="mini-grid">
                <div><UIcon name="i-lucide-shopping-cart" /><small>Ventas</small><strong>Comercial</strong></div>
                <div><UIcon name="i-lucide-wallet" /><small>Tesorería</small><strong>Finanzas</strong></div>
              </div>
              <div class="preview-flow">
                <small>Flujo de trabajo</small>
                <div v-for="(step, index) in steps" :key="step.title" class="flow-row">
                  <span class="step-number">{{ index + 1 }}</span><span>{{ step.title }}</span><UIcon name="i-lucide-check" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section id="modulos" class="section shell">
      <span class="eyebrow">La plataforma</span>
      <h2>Áreas que trabajan juntas</h2>
      <p class="intro">Explorá las principales áreas de gestión de Asterisk Suite.</p>
      <div class="module-grid">
        <article v-for="item in modules" :key="item.title" class="module">
          <span class="icon-box"><UIcon :name="item.icon" /></span>
          <h3>{{ item.title }}</h3>
          <p>{{ item.description }}</p>
        </article>
      </div>
    </section>

    <section id="recorrido" class="band">
      <div class="shell section">
        <span class="eyebrow">Un ejemplo</span>
        <h2>De la venta al cobro</h2>
        <p class="intro">Seguí el circuito comercial y consultá su impacto en la cuenta corriente.</p>
        <div class="steps">
          <article v-for="(step, index) in steps" :key="step.title">
            <span class="step-number">{{ index + 1 }}</span>
            <h3>{{ step.title }}</h3><p>{{ step.description }}</p>
          </article>
        </div>
      </div>
    </section>

    <section id="costos" class="section shell">
      <span class="eyebrow">Manufactura</span>
      <h2>Costos de productos</h2>
      <p class="intro">Consultá la estructura de materiales, componentes y costos de fabricación de tus productos.</p>
      <div class="steps">
        <article>
          <span class="icon-box"><UIcon name="i-lucide-git-branch" /></span>
          <h3>Árbol de componentes</h3><p>Recorré la estructura del producto y sus componentes.</p>
        </article>
        <article>
          <span class="icon-box"><UIcon name="i-lucide-ruler" /></span>
          <h3>Medidas y materiales</h3><p>Considerá dimensiones y desperdicios en la estructura de costos.</p>
        </article>
        <article>
          <span class="icon-box"><UIcon name="i-lucide-calculator" /></span>
          <h3>Costos adicionales</h3><p>Organizá materiales, mano de obra y costos indirectos.</p>
        </article>
      </div>
    </section>

    <section id="seguridad" class="section shell">
      <span class="eyebrow">Control de acceso</span>
      <h2>Información organizada por empresa</h2>
      <p class="intro">Suite permite gestionar empresas y definir roles y permisos para el acceso a sus funciones.</p>
    </section>

    <section class="shell closing">
      <div>
        <span class="eyebrow">Asterisk Suite</span>
        <h2>Empezá a explorar Suite</h2>
        <p>Creá tu empresa o ingresá si ya tenés una cuenta.</p>
      </div>
      <NuxtLink to="/register" class="primary">Crear mi empresa <UIcon name="i-lucide-arrow-right" /></NuxtLink>
    </section>
  </div>
</template>

<style scoped>
.shell { width: min(1180px, calc(100% - 48px)); margin-inline: auto; }
.hero { background: radial-gradient(ellipse at 85% 15%, #dbeafe 0, transparent 42%), linear-gradient(180deg, #f5f8ff, #fff); border-bottom: 1px solid #e2e8f0; }
.hero-grid { display: grid; grid-template-columns: 1fr 1fr; align-items: center; gap: 64px; padding-block: 100px 90px; }
.eyebrow { display: inline-flex; align-items: center; gap: 8px; color: #1d4ed8; font-size: .78rem; font-weight: 700; letter-spacing: .09em; text-transform: uppercase; }
.dot { width: 8px; height: 8px; background: #2563eb; border-radius: 50%; }
h1, h2, h3, p { margin: 0; }
h1 { margin-top: 22px; font-size: clamp(2.8rem, 5.4vw, 5rem); line-height: 1.04; font-weight: 800; letter-spacing: -.055em; color: #111827; }
h1 span { color: #2563eb; }
.lead, .intro, .closing p { color: #475569; line-height: 1.65; }
.lead { margin-top: 24px; font-size: 1.15rem; max-width: 540px; }
.actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 30px; }
.primary, .secondary { display: inline-flex; align-items: center; justify-content: center; gap: 10px; padding: 13px 20px; border-radius: 10px; font-weight: 650; text-decoration: none; }
.primary { color: white; background: #2563eb; }
.primary:hover { background: #1d4ed8; }
.secondary { color: #1e293b; border: 1px solid #cbd5e1; background: white; }
.secondary:hover { border-color: #2563eb; }
.caption { margin-top: 20px; font-size: .9rem; color: #64748b; }
.caption a { color: #1d4ed8; font-weight: 650; text-decoration: underline; }
.preview { border: 1px solid #cbd5e1; border-radius: 18px; overflow: hidden; background: white; box-shadow: 0 24px 65px #1e40af20; }
.preview-top { display: flex; align-items: center; justify-content: space-between; background: #f8fafc; border-bottom: 1px solid #e2e8f0; padding: 13px 18px; color: #64748b; font-size: .75rem; }
.window-dots { display: flex; gap: 5px; }
.window-dots i { width: 8px; height: 8px; border-radius: 50%; background: #cbd5e1; }
.preview-body { display: flex; min-height: 300px; }
.preview-side { display: flex; align-items: center; flex-direction: column; gap: 22px; width: 58px; flex-shrink: 0; padding: 18px 0; background: #111827; color: #cbd5e1; }
.preview-side img { background: #2563eb; border-radius: 8px; padding: 3px; }
.preview-main { flex: 1; min-width: 0; padding: 24px; }
.preview-kicker { color: #64748b; font-size: .65rem; font-weight: 700; letter-spacing: .08em; }
.preview-main h2 { font-size: 1.3rem; margin-top: 5px; letter-spacing: -.03em; }
.mini-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 18px; }
.mini-grid > div, .preview-flow { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; }
.mini-grid > div { display: flex; flex-direction: column; gap: 3px; background: #f8fafc; }
.mini-grid svg, .mini-grid span { color: #2563eb; }
small { color: #64748b; }
.mini-grid strong { color: #1e293b; }
.preview-flow { margin-top: 12px; }
.flow-row { display: flex; align-items: center; gap: 9px; margin-top: 9px; font-size: .85rem; color: #334155; }
.flow-row > :last-child { margin-left: auto; color: #2563eb; }
.step-number { display: inline-grid; place-items: center; width: 25px; height: 25px; border-radius: 50%; color: #1d4ed8; background: #dbeafe; font-weight: 700; font-size: .8rem; }
.section { padding-block: 76px; scroll-margin-top: 80px; }
h2 { margin-top: 10px; color: #111827; font-size: clamp(1.8rem, 3.2vw, 2.7rem); line-height: 1.15; font-weight: 750; letter-spacing: -.04em; }
.intro { margin-top: 12px; max-width: 680px; }
.module-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-top: 30px; }
.module, .steps article { border: 1px solid #e2e8f0; border-radius: 15px; padding: 24px; background: white; }
.icon-box { display: inline-grid; place-items: center; width: 42px; height: 42px; border-radius: 11px; color: #1d4ed8; background: #eff6ff; font-size: 1.25rem; }
h3 { color: #111827; font-weight: 700; font-size: 1.15rem; margin-top: 14px; }
.module p, .steps p { color: #475569; line-height: 1.6; margin-top: 6px; }
.band { background: #f8fafc; border-block: 1px solid #e2e8f0; scroll-margin-top: 72px; }
.steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-top: 26px; }
.closing { display: flex; align-items: center; justify-content: space-between; gap: 20px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 18px; padding: 32px; margin-bottom: 70px; }
.closing p { margin-top: 8px; }
@media (max-width: 800px) {
  .hero-grid { grid-template-columns: 1fr; gap: 35px; padding-block: 58px; }
  .module-grid { grid-template-columns: repeat(2, 1fr); }
  .steps { grid-template-columns: 1fr; }
}
@media (max-width: 520px) {
  .shell { width: calc(100% - 32px); }
  .module-grid { grid-template-columns: 1fr; }
  .section { padding-block: 46px; }
  .preview-main { padding: 15px; }
  .closing { align-items: flex-start; flex-direction: column; padding: 22px; }
}
</style>
