<script setup lang="ts">
defineProps<{ preview: boolean }>()
const emit = defineEmits<{ close: [] }>()
const replay = ref(0)
const colors = ['#2563eb', '#93c5fd', '#dbeafe', '#ffffff'] as const

// La geometría se calcula una vez. CSS se encarga de animar las partículas.
function burst(x: number, y: number, radius: number, count: number, delay: number) {
  return Array.from({ length: count }, (_, i) => {
    const angle = (i * 2 * Math.PI) / count + 0.07
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    const length = radius * (0.49 + Math.random() * 0.51)
    const inner = radius * (0.15 + Math.random() * 0.13)
    return {
      d: `M${x + dx * inner} ${y + dy * inner} Q${x + dx * length * 0.8} ${y + dy * length * 0.65} ${x + dx * length} ${y + dy * length + length * 0.15}`,
      x: x + dx * (length + 5),
      y: y + dy * (length + 5) + length * 0.15,
      color: colors[i % 6 < 3 ? 0 : (i % 3) + 1],
      width: Math.random() * 1.15 + 0.65,
      radius: Math.random() + 0.65,
      style: { '--origin': `${x}px ${y}px`, '--wait': `${delay + Math.random() * 0.34}s` }
    }
  })
}

const rays = [...burst(87, 259, 41, 25, 3.42), ...burst(137, 235, 17, 13, 3.84)]
const pieces = Array.from({ length: 54 }, (_, i) => ({
  left: `${Math.random() * 100}%`,
  backgroundColor: colors[i % colors.length],
  borderRadius: i % 4 === 0 ? '50%' : undefined,
  '--wait': `${3.28 + Math.random() * 1.12}s`,
  '--time': `${1.9 + Math.random() * 1.9}s`,
  '--turn': `${Math.random() * 760 - 380}deg`,
  '--drift': `${Math.random() * 32 - 16}cqw`
}))
</script>

<template>
  <UModal
    :open="true"
    title="¡Feliz Año Nuevo 2027!"
    description="Gracias por ser parte de Asterisk Suite."
    :ui="{
      content: 'max-w-[448px] rounded-3xl bg-transparent ring-0 overflow-y-auto',
      overlay: 'bg-black/70 backdrop-blur-sm'
    }"
    @update:open="
      (value) => {
        if (!value) emit('close')
      }
    "
  >
    <template #content>
      <div class="as-scene">
        <section class="as-modal">
          <div class="as-head">
            <img class="as-logo" src="/branding/logo-dark.svg" alt="Asterisk Suite" />
            <button
              v-if="preview"
              type="button"
              class="as-close as-preview"
              aria-label="Repetir animación"
              @click="replay++"
            >
              <UIcon name="i-lucide-rotate-ccw" class="size-5" />
            </button>
            <button type="button" class="as-close" aria-label="Cerrar saludo" @click="emit('close')">
              <UIcon name="i-lucide-x" class="size-5" />
            </button>
          </div>
          <div :key="replay" class="as-art">
            <h2 aria-hidden="true" class="as-before">
              Despedimos
              <br />
              el año…
            </h2>
            <h2 id="as-title">
              ¡Feliz
              <br />
              Año Nuevo!
              <span class="as-sr">2027</span>
            </h2>
            <svg class="as-year" aria-hidden="true" viewBox="0 0 440 304" fill="none">
              <defs>
                <path
                  id="as-five"
                  d="M8 2H81V24H28L26 45C32 41 39 38 50 38C75 38 89 54 89 77C89 101 72 118 45 118C19 118 2 105 0 82H25C27 92 33 97 45 97C56 97 63 89 63 78C63 66 56 59 44 59C35 59 29 62 25 68L2 64Z"
                />
                <linearGradient id="as-digit-blue" x1="0" y1="0" x2="0" y2="1">
                  <stop stop-color="#609aff" />
                  <stop offset="1" stop-color="var(--as-blue)" />
                </linearGradient>
                <linearGradient id="as-flare" x1="0" y1="0" x2="1" y2=".25">
                  <stop stop-color="#fff" stop-opacity="0" />
                  <stop offset=".5" stop-color="#eff6ff" stop-opacity=".95" />
                  <stop offset="1" stop-color="#fff" stop-opacity="0" />
                </linearGradient>
                <clipPath id="as-shape">
                  <use href="#as-two" x="225" y="94" />
                  <use href="#as-seven" x="321" y="94" />
                </clipPath>
                <path
                  id="as-two"
                  d="M1 39C1 14 18 0 44 0C69 0 86 14 86 36C86 55 75 65 55 78L32 94H87V116H1V96C1 84 14 76 28 66L46 54C56 47 61 43 61 35C61 26 55 21 44 21C32 21 26 29 26 39Z"
                />
                <path
                  id="as-zero"
                  fill-rule="evenodd"
                  d="M46 0C77 0 92 22 92 59S77 118 46 118S0 96 0 59S15 0 46 0ZM46 22C31 22 26 36 26 59S31 96 46 96S66 82 66 59S61 22 46 22Z"
                />
                <path id="as-seven" d="M0 2H86V22C59 54 48 82 46 116H18C20 80 35 48 57 25H0Z" />
                <path
                  id="as-six"
                  fill-rule="evenodd"
                  d="M87 33H62Q59 21 46 21Q25 21 25 53Q33 41 53 41C76 41 89 57 89 78C89 102 71 118 46 118C16 118 0 98 0 61Q0 0 46 0Q81 0 87 33ZM45 60A18.5 18.5 0 1 0 45 97A18.5 18.5 0 1 0 45 60"
                />
                <path
                  id="as-eight"
                  fill-rule="evenodd"
                  d="M44 0C68 0 84 12 84 31Q84 47 69 55Q89 62 89 84C89 105 70 118 44 118S0 105 0 84Q0 63 19 55Q4 46 4 31C4 12 20 0 44 0ZM44 19A16 14 0 1 0 44 47A16 14 0 1 0 44 19ZM44 65A19 16 0 1 0 44 97A19 16 0 1 0 44 65Z"
                />
                <linearGradient id="as-fade" x1="0" y1="0" x2="0" y2="1">
                  <stop stop-color="white" stop-opacity="0" />
                  <stop offset=".26" stop-color="white" stop-opacity=".27" />
                  <stop offset=".307" stop-color="white" />
                  <stop offset=".696" stop-color="white" />
                  <stop offset=".74" stop-color="white" stop-opacity=".27" />
                  <stop offset="1" stop-color="white" stop-opacity="0" />
                </linearGradient>
                <mask id="as-reel" maskUnits="userSpaceOnUse" x="210" y="0" width="215" height="304">
                  <rect x="210" width="215" height="304" fill="url(#as-fade)" />
                </mask>
                <path id="as-glint" d="M0 -13Q1 -1 11 0Q1 1 0 13Q-1 1 -11 0Q-1 -1 0 -13" />
              </defs>
              <g fill="#ffffff">
                <use href="#as-two" x="33" y="94" />
                <use href="#as-zero" x="126" y="93" />
              </g>
              <g mask="url(#as-reel)" fill="url(#as-digit-blue)">
                <g class="as-roll">
                  <use href="#as-two" x="225" y="-168" />
                  <use href="#as-five" x="319" y="-169" />
                  <use href="#as-two" x="225" y="-37" />
                  <use href="#as-six" x="319" y="-38" />
                  <use href="#as-two" x="225" y="94" />
                  <use href="#as-seven" x="321" y="94" />
                  <use href="#as-two" x="225" y="225" />
                  <use href="#as-eight" x="319" y="224" />
                </g>
              </g>
              <g clip-path="url(#as-shape)">
                <rect class="as-shine" x="0" y="82" width="94" height="140" fill="url(#as-flare)" />
              </g>
              <g transform="translate(92,257)">
                <g class="as-count">
                  <circle r="30" stroke="#1e365f" stroke-width="2.5" />
                  <circle
                    class="as-ring"
                    r="30"
                    stroke="#60a5fa"
                    stroke-linecap="round"
                    stroke-width="2.5"
                    pathLength="1"
                    stroke-dasharray="1"
                    transform="rotate(-90)"
                  />
                  <g
                    text-anchor="middle"
                    fill="#fff"
                    font-family="Outfit,Arial,sans-serif"
                    font-weight="600"
                    font-size="36"
                  >
                    <text y="12">3</text>
                    <text y="12">2</text>
                    <text y="12">1</text>
                  </g>
                </g>
              </g>
              <g class="as-fireworks">
                <g v-for="(ray, index) in rays" :key="index" :style="ray.style">
                  <path
                    :d="ray.d"
                    :stroke="ray.color"
                    :stroke-width="ray.width"
                    stroke-linecap="round"
                    pathLength="1"
                    stroke-dasharray="1"
                  />
                  <circle :cx="ray.x" :cy="ray.y" :r="ray.radius" :fill="ray.color" />
                </g>
              </g>
              <g fill="#dbeafe">
                <use href="#as-glint" transform="translate(179 22) scale(.58)" />
                <use href="#as-glint" transform="translate(416 72) scale(.48)" />
                <use href="#as-glint" transform="translate(161 263) scale(.75)" />
              </g>
              <g fill="var(--as-blue)">
                <use href="#as-glint" transform="translate(198 34) scale(.96)" />
                <use href="#as-glint" transform="translate(28 225) scale(.56)" />
                <use href="#as-glint" transform="translate(419 216) scale(.77)" />
              </g>
            </svg>
          </div>
          <div class="as-thanks">
            <h3>Gracias por ser parte</h3>
            <p id="as-copy">
              Cada idea que compartís nos ayuda a mejorar Asterisk Suite. ¡Que este año te traiga grandes proyectos
              y muchos motivos para celebrar!
            </p>
            <button class="as-enter" @click="emit('close')" type="button">
              Entrar a Asterisk Suite
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M4 12h16m-7-7 7 7-7 7" />
              </svg>
            </button>
          </div>
          <div :key="'confetti-' + replay" class="as-pieces" aria-hidden="true">
            <i v-for="(piece, index) in pieces" :key="index" class="as-piece" :style="piece" />
          </div>
        </section>
      </div>
    </template>
  </UModal>
</template>

<style scoped>
.as-scene {
  position: relative;
  width: 100%;
  container-type: inline-size;
  --as-blue: #2563eb;
  font-family: 'Public Sans', Arial, sans-serif;
}
.as-modal {
  isolation: isolate;
  position: relative;
  border-radius: 6cqw;
  background:
    radial-gradient(ellipse 63% 45% at 91% 32%, #2563eb40, transparent),
    radial-gradient(ellipse 60% 32% at 0 59%, #1d4ed833, transparent), #080f20;
  color: #ffffff;
  box-shadow:
    0 14px 34px #0003,
    0 3px 8px #0002,
    inset 0 0 0 1px #ffffff1c;
  overflow: hidden;
}
.as-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
  overflow: hidden;
}
.as-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 3.6cqw 4.3cqw 0 6.8cqw;
  position: relative;
  z-index: 3;
}
.as-logo {
  margin-right: auto;
  width: clamp(138px, 37cqw, 168px);
  height: auto;
}
button {
  cursor: pointer;
  font:
    600 15px/1.25 'Public Sans',
    Arial,
    sans-serif;
  border: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  transition:
    background-color 0.18s,
    transform 0.18s;
}
button:focus-visible {
  outline: 2px solid #93c5fd;
  outline-offset: 2px;
}
.as-close {
  background: transparent;
  width: 44px;
  height: 44px;
  color: #cbd5e1;
  border-radius: 50%;
  padding: 0;
}
.as-close:hover {
  background: #ffffff18;
  color: white;
}
.as-art {
  position: relative;
}
.as-year {
  display: block;
  width: 100%;
  height: auto;
  overflow: hidden;
  clip-path: inset(1px 0);
  animation: as-beat 0.75s 3.54s both;
  transform-origin: 50% 50%;
}
.as-art h2 {
  position: absolute;
  top: 5.9cqw;
  left: 7.7cqw;
  z-index: 1;
  font:
    600 6.65cqw/0.99 Outfit,
    Arial,
    sans-serif;
  color: #fff;
  letter-spacing: -0.045em;
  margin: 0;
}
.as-art .as-before {
  font-size: 6.1cqw;
  line-height: 1.05;
  opacity: 0;
  animation: as-farewell 0.36s 2.85s both;
}
#as-title {
  animation: as-wish 0.54s 3.29s cubic-bezier(0.15, 0.86, 0.28, 1.25) both;
}
.as-roll {
  animation: as-year-up 1.04s 2.87s both;
}
.as-shine {
  opacity: 0;
  animation: as-gloss 7.6s 3.94s linear infinite;
}
.as-count {
  opacity: 0;
  animation: as-countdown 2.95s 0.22s both;
}
.as-ring {
  animation: as-clock 2.7s 0.32s linear both;
}
.as-count text {
  transform-origin: 0 0;
  opacity: 0;
  animation: as-digit 0.9s 0.32s both;
}
.as-count text:nth-child(2) {
  animation-delay: 1.22s;
}
.as-count text:nth-child(3) {
  animation-delay: 2.12s;
}
.as-fireworks {
  animation: as-lights 0.3s 3.37s both;
}
.as-thanks {
  position: relative;
  padding: 0 7.7cqw 7.5cqw;
  z-index: 2;
}
.as-thanks h3 {
  margin: 0;
  color: #ffffff;
  font:
    600 clamp(21px, 5.75cqw, 27px)/1.22 Outfit,
    Arial,
    sans-serif;
  letter-spacing: -0.034em;
}
.as-thanks p {
  margin: 2.5cqw 0 5.8cqw;
  font:
    400 clamp(14px, 3.49cqw, 16px)/1.5 'Public Sans',
    Arial,
    sans-serif;
  color: #cbd5e1;
  letter-spacing: -0.01em;
  text-wrap: pretty;
}
.as-enter {
  min-height: 48px;
  width: 100%;
  background: var(--as-blue);
  color: #ffffff;
  border-radius: 12px;
}
.as-enter:hover {
  background: #1d4ed8;
  transform: translateY(-1px);
}
.as-enter svg {
  transition: transform 0.2s;
}
.as-enter:hover svg {
  transform: translateX(4px);
}
.as-pieces {
  position: absolute;
  inset: 0;
  mask-image: linear-gradient(to bottom, black 65cqw, transparent 85cqw);
  overflow: hidden;
  pointer-events: none;
  z-index: 4;
}
.as-piece {
  position: absolute;
  top: -4%;
  width: 1.05cqw;
  height: 2.4cqw;
  animation: as-drop var(--time) linear var(--wait) both;
  border-radius: 1px;
}
.as-fireworks path {
  animation: as-burst 1.18s var(--wait) cubic-bezier(0.1, 0.72, 0.21, 1) both;
}
.as-fireworks circle {
  animation: as-sparks 1.45s var(--wait) ease-out both;
  transform-origin: var(--origin);
}
.as-year use[href='#as-glint'] {
  animation: as-twinkle 3.8s ease-in-out 1.2s infinite;
}
.as-year use[href='#as-glint']:nth-child(2) {
  animation-delay: 2.45s;
}
.as-year use[href='#as-glint']:nth-child(3) {
  animation-delay: 3.65s;
}
@keyframes as-farewell {
  from {
    opacity: 1;
    transform: none;
  }
  to {
    opacity: 0;
    transform: translateY(-10px);
  }
}
@keyframes as-wish {
  from {
    opacity: 0;
    transform: translateY(14px) scale(0.94);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes as-countdown {
  0%,
  100% {
    opacity: 0;
  }
  5%,
  92% {
    opacity: 1;
  }
}
@keyframes as-clock {
  from {
    stroke-dashoffset: 0;
  }
  to {
    stroke-dashoffset: 1;
  }
}
@keyframes as-digit {
  0% {
    opacity: 0;
    transform: scale(0.6);
  }
  22% {
    opacity: 1;
    transform: scale(1.16);
  }
  42%,
  77% {
    opacity: 1;
    transform: scale(1);
  }
  100% {
    opacity: 0;
    transform: scale(0.78) translateY(-7px);
  }
}
@keyframes as-year-up {
  0% {
    transform: translateY(131px);
    animation-timing-function: ease-out;
  }
  17% {
    transform: translateY(138px);
    animation-timing-function: cubic-bezier(0.59, 0.02, 0.16, 1);
  }
  75% {
    transform: translateY(-6px);
    animation-timing-function: ease-out;
  }
  100% {
    transform: translateY(0);
  }
}
@keyframes as-beat {
  0%,
  100% {
    transform: scale(1);
  }
  34% {
    transform: scale(1.038);
  }
}
@keyframes as-gloss {
  0% {
    opacity: 0;
    transform: translateX(112px) skewX(-13deg);
  }
  4%,
  11% {
    opacity: 0.85;
  }
  16%,
  100% {
    opacity: 0;
    transform: translateX(475px) skewX(-13deg);
  }
}
@keyframes as-lights {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
@keyframes as-sparks {
  0% {
    opacity: 0;
    transform: scale(0.15);
  }
  34% {
    opacity: 1;
    transform: scale(1.15);
  }
  66% {
    opacity: 0.34;
  }
  100% {
    opacity: 1;
    transform: scale(1);
  }
}
@keyframes as-twinkle {
  0%,
  100% {
    opacity: 1;
  }
  45% {
    opacity: 0.25;
  }
}
@keyframes as-drop {
  0% {
    opacity: 0;
    transform: translate(0, 0) rotate(0);
  }
  10% {
    opacity: 0.95;
  }
  70% {
    opacity: 0.85;
  }
  100% {
    opacity: 0;
    transform: translate(var(--drift), 116cqw) rotate(var(--turn)) rotateY(540deg);
  }
}
@keyframes as-burst {
  0% {
    stroke-dashoffset: 1;
    opacity: 0.06;
  }
  100% {
    stroke-dashoffset: 0;
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .as-modal,
  .as-modal * {
    animation: none !important;
    transition: none !important;
  }
  .as-pieces,
  .as-preview {
    display: none;
  }
}
</style>
