<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { icones } from "@/app/icons";
import { formatarMoedaCopia } from "@/composables/useCalculadoraMotor";
import { useCalculadoraStore } from "@/stores/calculadora";
import { useToastStore } from "@/stores/toast";

const calc = useCalculadoraStore();
const toast = useToastStore();

const painelRef = ref<HTMLElement | null>(null);
const arrastando = ref(false);
let offsetX = 0;
let offsetY = 0;

function limitarPosicao(x: number, y: number): { x: number; y: number } {
  const largura = painelRef.value?.offsetWidth ?? (calc.minimizada ? 240 : 284);
  const altura = painelRef.value?.offsetHeight ?? (calc.minimizada ? 48 : 420);
  const maxX = Math.max(8, window.innerWidth - largura - 8);
  const maxY = Math.max(8, window.innerHeight - altura - 8);
  return {
    x: Math.min(Math.max(8, x), maxX),
    y: Math.min(Math.max(8, y), maxY),
  };
}

function garantirPosicaoInicial() {
  if (typeof window === "undefined") return;
  if (calc.posicao === null) {
    const largura = 284;
    const altura = 420;
    const x = Math.max(12, window.innerWidth - largura - 24);
    const y = Math.max(76, window.innerHeight - altura - 24);
    calc.definirPosicao(x, y);
  } else {
    const ajustada = limitarPosicao(calc.posicao.x, calc.posicao.y);
    if (ajustada.x !== calc.posicao.x || ajustada.y !== calc.posicao.y) {
      calc.definirPosicao(ajustada.x, ajustada.y);
    }
  }
}

watch(
  () => [calc.aberta, calc.minimizada] as const,
  ([aberta]) => {
    if (aberta) garantirPosicaoInicial();
  },
  { immediate: true },
);

function aoRedimensionar() {
  if (!calc.aberta || !calc.posicao) return;
  const ajustada = limitarPosicao(calc.posicao.x, calc.posicao.y);
  calc.definirPosicao(ajustada.x, ajustada.y);
}

onMounted(() => window.addEventListener("resize", aoRedimensionar));
onUnmounted(() => window.removeEventListener("resize", aoRedimensionar));

function iniciarArraste(e: PointerEvent) {
  if (e.button !== 0 && e.pointerType === "mouse") return;
  const alvo = e.currentTarget as HTMLElement | null;
  if (!alvo) return;
  const atual = calc.posicao ?? { x: 24, y: 80 };
  offsetX = e.clientX - atual.x;
  offsetY = e.clientY - atual.y;
  arrastando.value = true;
  alvo.setPointerCapture(e.pointerId);
}

function moverArraste(e: PointerEvent) {
  if (!arrastando.value) return;
  const prox = limitarPosicao(e.clientX - offsetX, e.clientY - offsetY);
  calc.definirPosicao(prox.x, prox.y);
}

function encerrarArraste(e: PointerEvent) {
  if (!arrastando.value) return;
  arrastando.value = false;
  const alvo = e.currentTarget as HTMLElement | null;
  if (alvo && alvo.hasPointerCapture(e.pointerId)) {
    alvo.releasePointerCapture(e.pointerId);
  }
}

const estiloPosicao = computed(() => {
  const pos = calc.posicao ?? { x: 24, y: 80 };
  return {
    left: `${pos.x}px`,
    top: `${pos.y}px`,
  };
});

async function copiarResultado() {
  const texto = formatarMoedaCopia(calc.valorNumericoAtual());
  try {
    await navigator.clipboard.writeText(texto);
    toast.mostrar(`Copiado: ${texto}`, "sucesso");
  } catch {
    toast.mostrar("Não foi possível copiar automaticamente.", "erro");
  }
}

function aoTeclar(e: KeyboardEvent) {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (/^\d$/.test(e.key)) {
    e.preventDefault();
    calc.digitarNumero(e.key);
    return;
  }
  if (e.key === "," || e.key === ".") {
    e.preventDefault();
    calc.digitarVirgula();
    return;
  }
  if (e.key === "+" || e.key === "-" || e.key === "*" || e.key === "/") {
    e.preventDefault();
    calc.escolherOperador(e.key);
    return;
  }
  if (e.key === "%") {
    e.preventDefault();
    calc.aplicarPorcento();
    return;
  }
  if (e.key === "Enter" || e.key === "=") {
    e.preventDefault();
    calc.igual();
    return;
  }
  if (e.key === "Backspace") {
    e.preventDefault();
    calc.apagarUltimo();
    return;
  }
  if (e.key === "Delete") {
    e.preventDefault();
    calc.limparTudo();
  }
}
</script>

<template>
  <aside
    v-if="calc.aberta"
    ref="painelRef"
    tabindex="0"
    aria-label="Calculadora flutuante"
    class="fixed z-[60] rounded-2xl border-2 border-zinc-900 bg-[#faf7f0] shadow-[4px_4px_0_0_#18181b] outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
    :class="calc.minimizada ? 'w-60' : 'w-[284px]'"
    :style="estiloPosicao"
    @keydown="aoTeclar"
  >
    <!-- Barra arrastável -->
    <div
      class="flex cursor-grab select-none touch-none items-center justify-between gap-2 rounded-t-[14px] border-b-2 border-zinc-900 bg-[#fde68a] px-3 py-2 active:cursor-grabbing"
      @pointerdown="iniciarArraste"
      @pointermove="moverArraste"
      @pointerup="encerrarArraste"
      @pointercancel="encerrarArraste"
    >
      <div class="flex min-w-0 items-center gap-1.5">
        <component :is="icones.calculadora" class="h-4 w-4 shrink-0 text-zinc-900" aria-hidden="true" />
        <span class="truncate text-xs font-bold text-zinc-950">
          {{ calc.minimizada ? calc.visorFormatado : "Calculadora" }}
        </span>
      </div>

      <div class="flex items-center gap-1" @pointerdown.stop>
        <button
          type="button"
          class="rounded-md border border-zinc-900/40 bg-white/80 p-1 text-zinc-900 transition hover:bg-white"
          :aria-label="calc.minimizada ? 'Expandir calculadora' : 'Minimizar calculadora'"
          @click="calc.alternarMinimizada()"
        >
          <component :is="icones.minimizar" class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="rounded-md border border-zinc-900/40 bg-white/80 p-1 text-zinc-900 transition hover:bg-rose-100"
          aria-label="Fechar calculadora"
          @click="calc.fechar()"
        >
          <component :is="icones.fechar" class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>

    <!-- Corpo completo -->
    <div v-if="!calc.minimizada" class="space-y-2.5 p-3">
      <!-- Mini fita de histórico -->
      <div
        v-if="calc.historico.length > 0"
        class="max-h-16 space-y-0.5 overflow-y-auto rounded-lg border border-zinc-900/25 bg-white/60 px-2 py-1 text-[11px]"
      >
        <button
          v-for="(item, idx) in calc.historico"
          :key="idx"
          type="button"
          class="flex w-full items-center justify-between gap-2 rounded px-1 py-0.5 text-left transition hover:bg-[#f2ede1]"
          title="Clique para usar este resultado"
          @click="calc.usarResultado(item.resultado)"
        >
          <span class="truncate text-zinc-600">{{ item.expressao }} =</span>
          <span class="shrink-0 font-mono-num font-bold text-zinc-900">{{ item.formatado }}</span>
        </button>
      </div>

      <!-- Visor -->
      <div class="rounded-xl border-2 border-zinc-900 bg-white px-3 py-2 text-right">
        <p class="min-h-[16px] truncate font-mono-num text-[11px] font-semibold text-zinc-500">
          {{ calc.expressaoAtiva }}
        </p>
        <p
          class="truncate font-mono-num text-2xl font-bold leading-tight"
          :class="calc.erro ? 'text-rose-700 text-base' : 'text-zinc-950'"
        >
          {{ calc.visorFormatado }}
        </p>
      </div>

      <!-- Barra de utilidades: Copiar e Apagar -->
      <div class="flex items-center justify-between gap-2">
        <button
          type="button"
          class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1.5 text-[11px] font-bold text-zinc-900 transition hover:bg-[#f2ede1] active:translate-y-px"
          @click="copiarResultado"
        >
          <component :is="icones.copiar" class="h-3.5 w-3.5" aria-hidden="true" />
          Copiar resultado
        </button>
        <button
          type="button"
          class="inline-flex items-center justify-center rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1.5 text-zinc-900 transition hover:bg-[#f2ede1] active:translate-y-px"
          aria-label="Apagar último dígito"
          @click="calc.apagarUltimo()"
        >
          <component :is="icones.apagar" class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <!-- Teclado 4x5 -->
      <div class="grid grid-cols-4 gap-1.5 font-mono-num text-sm font-bold">
        <button type="button" class="calc-btn bg-rose-100 text-rose-950" @click="calc.limparTudo()">C</button>
        <button type="button" class="calc-btn bg-[#f2ede1] text-zinc-900" @click="calc.limparEntrada()">CE</button>
        <button type="button" class="calc-btn bg-[#f2ede1] text-zinc-900" @click="calc.aplicarPorcento()">%</button>
        <button type="button" class="calc-btn bg-[#e9d5ff] text-purple-950" @click="calc.escolherOperador('/')">÷</button>

        <button type="button" class="calc-btn bg-white" @click="calc.digitarNumero('7')">7</button>
        <button type="button" class="calc-btn bg-white" @click="calc.digitarNumero('8')">8</button>
        <button type="button" class="calc-btn bg-white" @click="calc.digitarNumero('9')">9</button>
        <button type="button" class="calc-btn bg-[#e9d5ff] text-purple-950" @click="calc.escolherOperador('*')">×</button>

        <button type="button" class="calc-btn bg-white" @click="calc.digitarNumero('4')">4</button>
        <button type="button" class="calc-btn bg-white" @click="calc.digitarNumero('5')">5</button>
        <button type="button" class="calc-btn bg-white" @click="calc.digitarNumero('6')">6</button>
        <button type="button" class="calc-btn bg-[#e9d5ff] text-purple-950" @click="calc.escolherOperador('-')">−</button>

        <button type="button" class="calc-btn bg-white" @click="calc.digitarNumero('1')">1</button>
        <button type="button" class="calc-btn bg-white" @click="calc.digitarNumero('2')">2</button>
        <button type="button" class="calc-btn bg-white" @click="calc.digitarNumero('3')">3</button>
        <button type="button" class="calc-btn bg-[#e9d5ff] text-purple-950" @click="calc.escolherOperador('+')">+</button>

        <button type="button" class="calc-btn bg-[#f2ede1]" @click="calc.trocarSinal()">±</button>
        <button type="button" class="calc-btn bg-white" @click="calc.digitarNumero('0')">0</button>
        <button type="button" class="calc-btn bg-white" @click="calc.digitarVirgula()">,</button>
        <button type="button" class="calc-btn bg-[#a7f3d0] text-emerald-950" @click="calc.igual()">=</button>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.calc-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 2.35rem;
  border-radius: 0.65rem;
  border: 2px solid #18181b;
  box-shadow: 2px 2px 0 #18181b;
  transition: transform 0.08s ease-out, box-shadow 0.08s ease-out;
}

.calc-btn:hover {
  filter: brightness(0.97);
}

.calc-btn:active {
  transform: translate(1px, 1px);
  box-shadow: 1px 1px 0 #18181b;
}
</style>
