import type { ComponentType } from "react";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Banknote,
  BarChart3,
  CalendarDays,
  Calculator,
  ChartLine,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardCopy,
  Clock,
  CreditCard,
  Delete,
  Download,
  Ellipsis,
  Eye,
  EyeOff,
  FileText,
  Flag,
  Heart,
  Home,
  Landmark,
  LayoutGrid,
  LogOut,
  Maximize2,
  Menu,
  Mic,
  MicOff,
  Minimize2,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Scale,
  Search,
  Send,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Tag,
  Trash2,
  TrendingUp,
  TriangleAlert,
  Upload,
  Volume2,
  VolumeX,
  Wallet,
  X,
  Zap,
} from "lucide-react";

export type IconeComponente = ComponentType<{
  className?: string;
  "aria-hidden"?: boolean | "true" | "false";
}>;

/**
 * INV-A.5 (SPEC-UI §1.1 / §4.3): import nomeado passa por aqui (tree-shaking).
 */
export const icones = {
  // menu
  visaoGeral: LayoutGrid,
  lancamentos: ArrowUpRight,
  contas: Wallet,
  categorias: Tag,
  mais: Menu,
  sair: LogOut,
  // ações
  adicionar: Plus,
  fechar: X,
  avancar: ChevronRight,
  abrirLista: ChevronDown,
  voltar: ArrowLeft,
  confirmar: Check,
  olhoAberto: Eye,
  olhoFechado: EyeOff,
  upload: Upload,
  download: Download,
  extrato: FileText,
  editar: Pencil,
  excluir: Trash2,
  desfazer: RefreshCw,
  buscar: Search,
  calculadora: Calculator,
  assistente: Sparkles,
  enviar: Send,
  relogio: Clock,
  copiar: ClipboardCopy,
  minimizar: Minus,
  expandir: Maximize2,
  reduzir: Minimize2,
  microfone: Mic,
  microfoneDesligado: MicOff,
  ler: Volume2,
  pararLeitura: VolumeX,
  apagar: Delete,
  calendario: CalendarDays,
  cartao: CreditCard,
  banco: Landmark,
  alerta: TriangleAlert,
  investimentos: ChartLine,
  escudo: ShieldCheck,
  balanca: Scale,
  // cards da Visão geral
  saldo: Wallet,
  entradas: ArrowDownLeft,
  saidas: ArrowUpRight,
  margem: TrendingUp,
  // P1/P2
  limites: Flag,
  relatorios: BarChart3,
  fechamentos: ClipboardCheck,
  renda: Banknote,
} as const;

export { Ellipsis, Home, ShoppingCart, Zap, Heart, BarChart3 };

/** Ícone por categoria — propriedade de APRESENTAÇÃO, não campo do contrato. */
const ICONES_CATEGORIA: Record<string, IconeComponente> = {
  Moradia: Home,
  Alimentação: ShoppingCart,
  Transporte: ArrowUpRight,
  Assinaturas: Zap,
  Saúde: Heart,
  Renda: Banknote,
  "Renda extra": Banknote,
  Educação: BarChart3,
  Lazer: Zap,
  Outros: Ellipsis,
};

/** Paleta do referencial (`Home.tsx:38-42`). */
export const PALETA_CATEGORIA = ["#10b981", "#f59e0b", "#67e8f9", "#fb7185", "#d4d4d8"] as const;

export function iconeCategoria(nome: string): IconeComponente {
  return ICONES_CATEGORIA[nome] ?? Ellipsis;
}

/** Cor determinística a partir da identidade — nunca é gravada no contrato. */
export function corCategoria(chave: number | string): string {
  const texto = String(chave);
  let soma = 0;
  for (let indice = 0; indice < texto.length; indice += 1) {
    soma = (soma * 31 + texto.charCodeAt(indice)) >>> 0;
  }
  return PALETA_CATEGORIA[soma % PALETA_CATEGORIA.length]!;
}
