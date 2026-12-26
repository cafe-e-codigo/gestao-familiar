/**
 * Ator — identidade injetada pelo guard de sessão a partir do AuthGateway
 * (SPEC-TECH II §9; ADR-04: ownerId nunca vem do corpo do request).
 */
export interface Ator {
  usuarioId: number;
}
