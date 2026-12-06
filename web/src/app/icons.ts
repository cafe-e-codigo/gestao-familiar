import type { Component } from "vue";
import {
  ArrowDownLeftIcon,
  ArrowLeftIcon,
  ArrowPathIcon,
  ArrowRightOnRectangleIcon,
  ArrowTrendingUpIcon,
  ArrowUpRightIcon,
  BackspaceIcon,
  BanknotesIcon,
  Bars3Icon,
  BoltIcon,
  BuildingLibraryIcon,
  CalculatorIcon,
  CalendarDaysIcon,
  ChartBarIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentIcon,
  ClockIcon,
  CreditCardIcon,
  DocumentArrowDownIcon,
  DocumentArrowUpIcon,
  DocumentTextIcon,
  EllipsisHorizontalIcon,
  ExclamationTriangleIcon,
  EyeIcon,
  EyeSlashIcon,
  FlagIcon,
  HeartIcon,
  HomeIcon,
  MagnifyingGlassIcon,
  MinusIcon,
  PaperAirplaneIcon,
  PencilSquareIcon,
  PlusIcon,
  ShoppingCartIcon,
  SparklesIcon,
  Squares2X2Icon,
  TagIcon,
  TrashIcon,
  WalletIcon,
  XMarkIcon,
} from "@heroicons/vue/24/outline";

/**
 * INV-A.5 (SPEC-UI §1.1 / §4.3): HeroIcons é a ÚNICA lib de ícone e o import
 * nomeado passa por aqui (tree-shaking, zero registro global).
 * Tabela de tradução lucide → HeroIcons: SPEC-UI §4.3.
 */
export const icones = {
  // menu P0 (SPEC-UI §2.3)
  visaoGeral: Squares2X2Icon,
  lancamentos: ArrowUpRightIcon,
  contas: WalletIcon,
  categorias: TagIcon,
  mais: Bars3Icon,
  sair: ArrowRightOnRectangleIcon,
  // ações
  adicionar: PlusIcon,
  fechar: XMarkIcon,
  avancar: ChevronRightIcon,
  abrirLista: ChevronDownIcon,
  voltar: ArrowLeftIcon,
  confirmar: CheckIcon,
  olhoAberto: EyeIcon,
  olhoFechado: EyeSlashIcon,
  upload: DocumentArrowUpIcon,
  download: DocumentArrowDownIcon,
  extrato: DocumentTextIcon,
  editar: PencilSquareIcon,
  excluir: TrashIcon,
  desfazer: ArrowPathIcon,
  buscar: MagnifyingGlassIcon,
  calculadora: CalculatorIcon,
  assistente: SparklesIcon,
  enviar: PaperAirplaneIcon,
  relogio: ClockIcon,
  copiar: ClipboardDocumentIcon,
  minimizar: MinusIcon,
  apagar: BackspaceIcon,
  calendario: CalendarDaysIcon,
  cartao: CreditCardIcon,
  banco: BuildingLibraryIcon,
  alerta: ExclamationTriangleIcon,
  // cards da Visão geral (Home.tsx:144)
  saldo: WalletIcon,
  entradas: ArrowDownLeftIcon,
  saidas: ArrowUpRightIcon,
  margem: ArrowTrendingUpIcon,
  // não usados no P0, mantidos para P1/P2 (menu cresce sem trocar de lib)
  limites: FlagIcon,
  relatorios: ChartBarIcon,
  fechamentos: ClipboardDocumentCheckIcon,
  renda: BanknotesIcon,
} as const;

/** Ícone por categoria — propriedade de APRESENTAÇÃO, não campo do contrato (SPEC-UI §2.5). */
const ICONES_CATEGORIA: Record<string, Component> = {
  Moradia: HomeIcon,
  Alimentação: ShoppingCartIcon,
  Transporte: ArrowUpRightIcon,
  Assinaturas: BoltIcon,
  Saúde: HeartIcon,
  Renda: BanknotesIcon,
  "Renda extra": BanknotesIcon,
  Educação: ChartBarIcon,
  Lazer: BoltIcon,
  Outros: EllipsisHorizontalIcon,
};

/** Paleta do referencial (`Home.tsx:38-42`). */
export const PALETA_CATEGORIA = ["#10b981", "#f59e0b", "#67e8f9", "#fb7185", "#d4d4d8"] as const;

export function iconeCategoria(nome: string): Component {
  return ICONES_CATEGORIA[nome] ?? EllipsisHorizontalIcon;
}

/** Cor determinística a partir da identidade — nunca é gravada no contrato. */
export function corCategoria(chave: number | string): string {
  const texto = String(chave);
  let soma = 0;
  for (let indice = 0; indice < texto.length; indice += 1) {
    soma = (soma * 31 + texto.charCodeAt(indice)) >>> 0;
  }
  return PALETA_CATEGORIA[soma % PALETA_CATEGORIA.length];
}
