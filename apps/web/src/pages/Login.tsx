import { useRef, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ErroApi } from "@/api/http";
import { sanitizarRedirect } from "@/app/redirect";
import { useSessaoStore } from "@/stores/session";
import { ErroEstado } from "@/components/ui/ErroEstado";
import { Button } from "@/components/ui/button";
import { UiField } from "@/components/ui/UiField";
import { UiInput } from "@/components/ui/UiInput";

/**
 * SPEC-UI §2.5 — tela única de entrada:
 *  - `configurado:false` → criar senha inicial (one-shot);
 *  - `configurado:true` → usuário + senha;
 *  - `401` → mensagem inline genérica "usuário ou senha inválidos";
 *  - sucesso → volta para `?redirect=` (ou `/visao-geral`); primeiro acesso
 *    cai em `/contas`.
 */
export function Login() {
  const sessao = useSessaoStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [falha, setFalha] = useState<ErroApi | null>(null);
  const [enviando, setEnviando] = useState(false);
  const usuarioRef = useRef<HTMLInputElement | null>(null);
  const senhaRef = useRef<HTMLInputElement | null>(null);

  const ehPrimeiroAcesso = sessao.primeiroAcesso;
  const ehCredencialInvalida = falha?.status === 401;

  let mensagemErroGeral = "";
  if (falha && !ehCredencialInvalida && falha.code !== "ja-configurado") {
    if (falha.ehRede) mensagemErroGeral = "Sem conexão com o servidor. Verifique e tente de novo.";
    else if (falha.status >= 500)
      mensagemErroGeral = "Falha do servidor. Tente novamente em instantes.";
    else mensagemErroGeral = falha.detail ?? "Não foi possível entrar.";
  }

  async function recarregarStatus() {
    setFalha(null);
    await sessao.iniciar(true);
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (enviando) return;
    setFalha(null);
    setErrosCampo({});

    if (!senha) {
      setErrosCampo({ senha: "Informe a senha." });
      requestAnimationFrame(() => senhaRef.current?.focus());
      return;
    }

    setEnviando(true);
    try {
      if (ehPrimeiroAcesso) {
        if (senha !== confirmacao) {
          setErrosCampo({ confirmacao: "As senhas não conferem." });
          return;
        }
        await sessao.criarSenhaInicial(senha);
        await navigate("/contas", { replace: true });
        return;
      }

      if (!usuario.trim()) {
        setErrosCampo({ usuario: "Informe o usuário." });
        return;
      }

      await sessao.entrar(usuario.trim(), senha);
      await navigate(sanitizarRedirect(searchParams.get("redirect")), { replace: true });
    } catch (erro) {
      const erroApi = erro instanceof ErroApi ? erro : new ErroApi(0, null, true);
      setFalha(erroApi);

      if (erroApi.code === "ja-configurado") {
        setFalha(null);
        setSenha("");
        await sessao.iniciar(true);
        return;
      }

      if (erroApi.ehValidacao) {
        const mapa: Record<string, string> = {};
        for (const campo of erroApi.errosCampo) mapa[campo.field] = campo.message;
        setErrosCampo(mapa);
      }

      requestAnimationFrame(() => {
        if (
          erroApi.status === 401 ||
          erroApi.errosCampo.length > 0 ||
          Object.keys(errosCampo).length > 0
        ) {
          senhaRef.current?.focus();
        } else {
          usuarioRef.current?.focus();
        }
      });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="nb-panel grain bg-white p-6 sm:p-8">
      <p className="inline-block rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[.16em] text-zinc-700">
        {ehPrimeiroAcesso ? "Primeiro acesso" : "Bem-vindo de volta"}
      </p>
      <h1 className="mt-2 font-display text-3xl leading-tight">
        {ehPrimeiroAcesso ? "Crie a senha inicial" : "Entrar no caderno"}
      </h1>
      <p className="mt-2 text-sm text-zinc-600">
        {ehPrimeiroAcesso
          ? "Este orçamento é local e privado: defina a senha que destrava tudo."
          : "Use o usuário e a senha definidos neste dispositivo."}
      </p>

      {sessao.erroBoot && !enviando && (
        <ErroEstado
          className="mt-5"
          falha={sessao.erroBoot}
          titulo={
            sessao.erroBoot.ehRede
              ? "Sem conexão com o servidor"
              : "Falha ao acessar o servidor"
          }
          onTentar={() => void recarregarStatus()}
        />
      )}

      <form noValidate className="mt-6 space-y-4" onSubmit={enviar}>
        {!ehPrimeiroAcesso && (
          <UiField
            id="login-usuario"
            label="Usuário"
            erro={errosCampo.usuario}
            erroId="erro-usuario"
          >
            <UiInput
              id="login-usuario"
              inputRef={usuarioRef}
              value={usuario}
              onChange={(v) => setUsuario(String(v))}
              type="text"
              name="username"
              autoComplete="username"
              required
              erro={errosCampo.usuario}
              erroId="erro-usuario"
            />
          </UiField>
        )}

        <UiField id="login-senha" label="Senha" erro={errosCampo.senha} erroId="erro-senha">
          <UiInput
            id="login-senha"
            inputRef={senhaRef}
            value={senha}
            onChange={(v) => setSenha(String(v))}
            type="password"
            name={ehPrimeiroAcesso ? "new-password" : "current-password"}
            autoComplete={ehPrimeiroAcesso ? "new-password" : "current-password"}
            required
            erro={errosCampo.senha}
            erroId="erro-senha"
          />
        </UiField>

        {ehPrimeiroAcesso && (
          <UiField
            id="login-confirmacao"
            label="Repita a senha"
            erro={errosCampo.confirmacao}
            erroId="erro-confirmacao"
          >
            <UiInput
              id="login-confirmacao"
              value={confirmacao}
              onChange={(v) => setConfirmacao(String(v))}
              type="password"
              name="new-password"
              autoComplete="new-password"
              required
              erro={errosCampo.confirmacao}
              erroId="erro-confirmacao"
            />
          </UiField>
        )}

        {ehCredencialInvalida ? (
          <p
            className="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
            role="alert"
          >
            Usuário ou senha inválidos.
          </p>
        ) : mensagemErroGeral ? (
          <p
            className="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
            role="alert"
          >
            {mensagemErroGeral}
          </p>
        ) : falha?.ehValidacao && Object.keys(errosCampo).length === 0 ? (
          <p
            className="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
            role="alert"
          >
            {falha.detail ?? "Não foi possível concluir a operação."}
          </p>
        ) : null}

        <Button variante="dark" tipo="submit" carregando={enviando} className="w-full">
          {ehPrimeiroAcesso ? "Criar senha e entrar" : "Entrar"}
        </Button>
      </form>
    </section>
  );
}
