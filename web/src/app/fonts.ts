import dmSans400 from "@/assets/fonts/dm-sans-400.woff2";
import dmSans500 from "@/assets/fonts/dm-sans-500.woff2";
import dmSans700 from "@/assets/fonts/dm-sans-700.woff2";
import plexMono400 from "@/assets/fonts/ibm-plex-mono-400.woff2";
import plexMono600 from "@/assets/fonts/ibm-plex-mono-600.woff2";
import plexMono700 from "@/assets/fonts/ibm-plex-mono-700.woff2";
import spaceGrotesk500 from "@/assets/fonts/space-grotesk-500.woff2";
import spaceGrotesk700 from "@/assets/fonts/space-grotesk-700.woff2";

/**
 * SPEC-UI §3.3/§13 — mesmas 8 faces de `assets/fonts/fonts.css`, agora via
 * `FontFace` API. `src` vem do import do Vite: dev e build resolvem para o
 * arquivo certo (hash no build), sem URL escrita à mão.
 */
const FACES: ReadonlyArray<{ family: string; weight: string; src: string }> = [
  { family: "DM Sans", weight: "400", src: dmSans400 },
  { family: "DM Sans", weight: "500", src: dmSans500 },
  { family: "DM Sans", weight: "700", src: dmSans700 },
  { family: "IBM Plex Mono", weight: "400", src: plexMono400 },
  { family: "IBM Plex Mono", weight: "600", src: plexMono600 },
  { family: "IBM Plex Mono", weight: "700", src: plexMono700 },
  { family: "Space Grotesk", weight: "500", src: spaceGrotesk500 },
  { family: "Space Grotesk", weight: "700", src: spaceGrotesk700 },
];

/**
 * Rede de segurança do caminho declarativo (`fonts.css`).
 *
 * A declaração CSS `@font-face` e esta API chegam ao MESMO arquivo; se uma
 * falhar, a outra cobre. A falha não é teórica: no navegador do portal a
 * declaração CSS entra em `status: "error"` (a requisição retorna 200 com os
 * bytes certos, mas a face nunca fica utilizável) e, como a pilha de fallback
 * de `.font-mono-num` é mono do sistema — ausente em ambientes mínimos —, os
 * valores em R$ renderizavam com caixa de ALTURA ZERO, ou seja, INVISÍVEIS.
 * Registrar as faces por aqui reproduziu o rendering correto em 100% dos
 * valores (provado no e2e), então o bootstrap roda sempre: custo = 1 request
 * extra por arquivo (cache HTTP devolve o mesmo bytes) e o arquivo é o mesmo.
 *
 * Falha de uma face individual é silenciosa de propósito (sem log em console):
 * o `fonts.css` continua sendo o fallback declarativo.
 */
export function loadFonts(): void {
  if (typeof document === "undefined" || !("fonts" in document)) return;

  for (const { family, weight, src } of FACES) {
    const face = new FontFace(family, `url("${src}")`, {
      weight,
      style: "normal",
      display: "swap",
    });
    void face
      .load()
      .then((loaded) => document.fonts.add(loaded))
      .catch(() => undefined);
  }
}
