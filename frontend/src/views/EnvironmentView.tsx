import { useCallback, useEffect, useId, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  Plug,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wrench,
} from "lucide-react";
import { ApiError, byomApi } from "../api/client";
import type {
  ByomConfig,
  ConfigPayload,
  EnvironmentInfo,
  HarnessInfo,
  SessionSnapshot,
  UninstallPreview,
} from "../api/types";

interface EnvironmentViewProps {
  session: SessionSnapshot | null;
  onRefreshSession: () => Promise<void>;
}

export function EnvironmentView({ session, onRefreshSession }: EnvironmentViewProps) {
  const [envInfo, setEnvInfo] = useState<EnvironmentInfo | null>(null);
  const [harness, setHarness] = useState<HarnessInfo | null>(null);
  const [cfgPayload, setCfgPayload] = useState<ConfigPayload | null>(null);
  const [draftCfg, setDraftCfg] = useState<Partial<ByomConfig>>({});
  const [manualSnippet, setManualSnippet] = useState<string | null>(null);
  const [uninstallPreview, setUninstallPreview] = useState<UninstallPreview | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorAction, setErrorAction] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const sshKeyId = useId();
  const busy = busyAction !== null;

  const loadAll = useCallback(async (probeColab = false) => {
    setLoading(true);
    setError(null);
    setErrorAction(null);
    try {
      const [env, harn, cfg] = await Promise.all([
        byomApi.getEnvironment(probeColab),
        byomApi.getHarness(),
        byomApi.getConfig(),
      ]);
      setEnvInfo(env);
      setHarness(harn);
      setCfgPayload(cfg);
      setDraftCfg(cfg.config);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível carregar o ambiente local.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  const handleProbe = async () => {
    if (busy) return;
    setError(null);
    setNotice(null);
    setBusyAction("probe");
    try {
      await loadAll(true);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleInit = async (replaceInvalidSshKey = false) => {
    if (busy) return;
    setError(null);
    setErrorAction(null);
    setNotice(null);
    setBusyAction(replaceInvalidSshKey ? "init-replace" : "init");
    try {
      const res = await byomApi.initEnvironment(replaceInvalidSshKey);
      const backupInfo = res.ssh_key_backup_path
        ? ` Backup da chave anterior em ${res.ssh_key_backup_path}.`
        : "";
      setNotice(
        `Ambiente preparado (Colab CLI ${res.colab_version}, chave em ${res.ssh_key_path}).${backupInfo}`,
      );
      await loadAll(true);
      await onRefreshSession();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao inicializar ambiente.");
      setErrorAction(err instanceof ApiError && err.action ? err.action : null);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncHarness = async (target: "opencode" | "dsh") => {
    if (busy) return;
    setError(null);
    setNotice(null);
    setManualSnippet(null);
    setBusyAction(`sync-${target}`);
    try {
      const res = await byomApi.syncHarness(target);
      setNotice(`${target} configurado em ${res.path} (modelo padrão: ${res.model}).`);
      await loadAll(false);
      await onRefreshSession();
    } catch (err) {
      if (err instanceof ApiError && err.manualSnippet) {
        setManualSnippet(err.manualSnippet);
      }
      setError(err instanceof Error ? err.message : `Erro ao configurar ${target}.`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveConfig = async () => {
    if (busy) return;
    const ports = [draftCfg.proxy_port, draftCfg.tunnel_port].map(Number);
    if (ports.some((port) => !Number.isInteger(port) || port < 1 || port > 65535)) {
      setNotice(null);
      setError("As portas de proxy e túnel devem ser números inteiros entre 1 e 65535.");
      return;
    }
    const timeouts = [
      draftCfg.idle_timeout_min,
      draftCfg.max_job_min,
      draftCfg.watchdog_timeout_s,
    ].map(Number);
    if (timeouts.some((value) => !Number.isFinite(value) || value < 1)) {
      setNotice(null);
      setError("Os timeouts devem ser números maiores que zero.");
      return;
    }
    setError(null);
    setNotice(null);
    setBusyAction("save-config");
    try {
      await byomApi.patchConfig({
        proxy_port: ports[0],
        tunnel_port: ports[1],
        idle_timeout_min: timeouts[0],
        max_job_min: timeouts[1],
        watchdog_timeout_s: timeouts[2],
        gpu_high_mem: Boolean(draftCfg.gpu_high_mem),
        ssh_key: draftCfg.ssh_key,
      });
      setNotice("config.toml atualizado.");
      await loadAll(false);
      await onRefreshSession();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar config.toml.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleUninstallPreview = async () => {
    if (busy) return;
    setError(null);
    setNotice(null);
    setBusyAction("uninstall-preview");
    try {
      const prev = await byomApi.uninstallPreview();
      setUninstallPreview(prev);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível inspecionar BYOM_HOME.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleUninstallExecute = async () => {
    if (busy) return;
    setError(null);
    setNotice(null);
    setBusyAction("uninstall");
    try {
      const res = await byomApi.uninstall();
      setUninstallPreview(null);
      setNotice(`Diretório removido com segurança: ${res.removed}`);
      await loadAll(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao remover BYOM_HOME.");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-8">
      {notice && (
        <div
          role="status"
          className="rounded-md border border-ok-border bg-ok-bg px-3.5 py-2 text-xs font-medium text-ok"
        >
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-md border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div>{error}</div>
              {errorAction && <div className="mt-1 font-medium text-warn">{errorAction}</div>}
            </div>
            {!loading && (!envInfo || !cfgPayload) && (
              <button
                type="button"
                onClick={() => void loadAll(false)}
                className="shrink-0 rounded-md border border-danger-border bg-raised px-2.5 py-1 font-semibold text-danger hover:bg-danger-bg"
              >
                Tentar novamente
              </button>
            )}
          </div>
        </div>
      )}

      {loading && !envInfo && (
        <div
          role="status"
          className="rounded-lg border border-dashed border-line bg-panel px-4 py-6 text-center text-xs text-ink-secondary"
        >
          Carregando informações do ambiente...
        </div>
      )}

      {/* Diagnóstico e init */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-accent" />
            <h1 className="text-lg font-semibold tracking-tight text-ink">
              Ambiente local (<code className="font-mono text-base">init</code>)
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              aria-busy={busyAction === "probe"}
              onClick={() => void handleProbe()}
              className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-raised px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-sunken disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busyAction === "probe" ? "animate-spin" : ""}`} />
              {busyAction === "probe" ? "Verificando..." : "Verificar CLI Colab"}
            </button>
            <button
              type="button"
              disabled={busy}
              aria-busy={busyAction === "init"}
              onClick={() => void handleInit(false)}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-1.5 text-xs font-semibold text-on-color transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              <Wrench className="h-3.5 w-3.5" />
              {busyAction === "init" ? "Preparando..." : "Preparar ambiente"}
            </button>
          </div>
        </div>

        {envInfo && (
          <>
            <div className="grid grid-cols-1 divide-y divide-line rounded-lg border border-line bg-raised text-xs sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
              <InfoBox
                label="Cliente ssh"
                ok={envInfo.ssh_available}
                value={envInfo.ssh_available ? "Encontrado" : "Ausente"}
              />
              <InfoBox
                label="Colab CLI"
                ok={envInfo.colab_cli_available}
                value={
                  envInfo.colab_version || (envInfo.colab_cli_available ? "Instalada" : "Ausente")
                }
              />
              <InfoBox
                label="Chave SSH"
                ok={envInfo.ssh_key_valid}
                statusText={
                  envInfo.ssh_key_valid ? "OK" : envInfo.ssh_key_exists ? "Inválida" : "Ausente"
                }
                value={envInfo.ssh_key_path}
                mono
              />
              <InfoBox
                label="BYOM_HOME (.byom-managed)"
                ok={envInfo.managed_marker}
                value={envInfo.byom_home}
                mono
              />
            </div>

            {envInfo.ssh_key_exists && !envInfo.ssh_key_valid && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warn-border border-l-4 border-l-warn bg-warn-bg p-3.5 text-xs">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-warn">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>Chave SSH inválida ou corrompida</span>
                  </div>
                  {envInfo.ssh_key_error && (
                    <p className="break-words font-mono text-[11px] text-ink">
                      {envInfo.ssh_key_error}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  aria-busy={busyAction === "init-replace"}
                  onClick={() => void handleInit(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-warn px-3.5 py-2 text-xs font-semibold text-on-color transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {busyAction === "init-replace"
                    ? "Regenerando chave..."
                    : "Fazer backup e regenerar chave SSH"}
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* Harnesses OpenCode e dsh */}
      <section className="space-y-4 border-t border-line pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Plug className="h-4 w-4 text-accent" />
            <h2 className="text-base font-semibold tracking-tight text-ink">
              Integrações (OpenCode &amp; <code className="font-mono text-sm">dsh</code>)
            </h2>
          </div>
          {harness?.harness_recorded && (
            <span className="rounded-md border border-ok-border bg-ok-bg px-2.5 py-0.5 text-[11px] font-medium text-ok">
              Padrão anterior salvo para restauração no down
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-line bg-raised p-4 text-xs">
            <div className="font-semibold text-ink">OpenCode</div>
            <div className="mt-1 truncate font-mono text-[11px] text-ink-secondary">
              {harness?.opencode.path ?? "~/.config/opencode/opencode.json"}
            </div>
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                aria-busy={busyAction === "sync-opencode"}
                onClick={() => void handleSyncHarness("opencode")}
                className="rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-on-color transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                {busyAction === "sync-opencode" ? "Configurando..." : "Configurar OpenCode"}
              </button>
              {harness?.opencode.is_jsonc && (
                <span className="text-[11px] font-medium text-warn">
                  Arquivo .jsonc detectado (use o bloco manual)
                </span>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-line bg-raised p-4 text-xs">
            <div className="font-semibold text-ink">dsh (DeepSeek Harness)</div>
            <div className="mt-1 truncate font-mono text-[11px] text-ink-secondary">
              {harness?.dsh.path ?? "~/.dsh/profiles/desktop/cordis.patch.yml"}
            </div>
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                aria-busy={busyAction === "sync-dsh"}
                onClick={() => void handleSyncHarness("dsh")}
                className="rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-on-color transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                {busyAction === "sync-dsh" ? "Configurando..." : "Configurar dsh"}
              </button>
              <span className="text-[11px] text-ink-secondary">
                {harness?.dsh.installed ? "Detectado" : "Criar patch ao configurar"}
              </span>
            </div>
          </div>
        </div>

        {(manualSnippet || harness?.opencode.is_jsonc) && (
          <div className="overflow-hidden rounded-lg border border-warn-border bg-code">
            <div className="flex items-center justify-between border-b border-line bg-code-header px-3 py-2 text-xs text-warn">
              <span className="font-medium">Bloco JSON manual para OpenCode (.jsonc)</span>
              <button
                type="button"
                onClick={() =>
                  void handleCopy(
                    "opencode-manual",
                    manualSnippet || harness?.opencode.manual_snippet || "",
                  )
                }
                className="inline-flex items-center gap-1 rounded border border-line-strong bg-raised px-2 py-0.5 text-[11px] text-ink hover:bg-sunken"
              >
                {copiedKey === "opencode-manual" ? (
                  <Check className="h-3 w-3 text-ok" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {copiedKey === "opencode-manual" ? "Copiado" : "Copiar JSON"}
              </button>
            </div>
            <pre
              tabIndex={0}
              aria-label="Bloco JSON manual para OpenCode"
              className="max-h-48 overflow-auto p-3 font-mono text-[11px] text-code-ink"
            >
              {manualSnippet || harness?.opencode.manual_snippet}
            </pre>
          </div>
        )}
      </section>

      {/* Endpoints /v1 & curl */}
      {session && (
        <section className="space-y-3 border-t border-line pt-6">
          <h2 className="text-base font-semibold tracking-tight text-ink">
            Endpoints OpenAI-compatíveis e exemplos <code className="font-mono text-sm">curl</code>
          </h2>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            {(
              [
                { key: "chat", title: "Chat Completions", cmd: session.curl_snippets.chat },
                { key: "image", title: "Images Generations", cmd: session.curl_snippets.image },
                { key: "audio", title: "Audio Speech (TTS)", cmd: session.curl_snippets.audio },
              ] as const
            ).map((item) => (
              <div
                key={item.key}
                className="overflow-hidden rounded-lg border border-line bg-code"
              >
                <div className="flex items-center justify-between border-b border-line bg-code-header px-3 py-2 text-xs">
                  <span className="font-medium text-ink">{item.title}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(item.key, item.cmd)}
                    className="inline-flex items-center gap-1 rounded border border-line bg-raised px-2 py-0.5 text-[11px] text-ink-secondary hover:text-ink"
                  >
                    {copiedKey === item.key ? (
                      <Check className="h-3 w-3 text-ok" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedKey === item.key ? "Copiado" : "Copiar"}
                  </button>
                </div>
                <pre
                  tabIndex={0}
                  aria-label={`Exemplo curl de ${item.title}`}
                  className="overflow-x-auto p-3 font-mono text-[11px] text-code-ink"
                >
                  {item.cmd}
                </pre>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Editor config.toml */}
      {cfgPayload && (
        <section className="space-y-4 border-t border-line pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-ink">
                Configuração (<code className="font-mono text-sm">config.toml</code>)
              </h2>
              <p className="font-mono text-[11px] text-ink-secondary">{cfgPayload.config_path}</p>
            </div>
            <button
              type="button"
              disabled={busy || loading || !cfgPayload}
              aria-busy={busyAction === "save-config"}
              onClick={() => void handleSaveConfig()}
              className="rounded-md bg-accent px-3.5 py-1.5 text-xs font-semibold text-on-color transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              {busyAction === "save-config" ? "Salvando..." : "Salvar ajustes"}
            </button>
          </div>
          <div className="rounded-lg border border-line bg-raised p-4">
            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
              <NumField
                label="Porta do proxy"
                value={draftCfg.proxy_port ?? 4000}
                min={1}
                max={65535}
                onChange={(v) => setDraftCfg((p) => ({ ...p, proxy_port: v }))}
              />
              <NumField
                label="Porta do túnel"
                value={draftCfg.tunnel_port ?? 4001}
                min={1}
                max={65535}
                onChange={(v) => setDraftCfg((p) => ({ ...p, tunnel_port: v }))}
              />
              <NumField
                label="Ociosidade (min)"
                value={draftCfg.idle_timeout_min ?? 20}
                min={1}
                max={1440}
                onChange={(v) => setDraftCfg((p) => ({ ...p, idle_timeout_min: v }))}
              />
              <NumField
                label="Duração máx. do job (min)"
                value={draftCfg.max_job_min ?? 40}
                min={1}
                max={1440}
                onChange={(v) => setDraftCfg((p) => ({ ...p, max_job_min: v }))}
              />
              <NumField
                label="Watchdog (s)"
                value={draftCfg.watchdog_timeout_s ?? 60}
                min={1}
                max={3600}
                onChange={(v) => setDraftCfg((p) => ({ ...p, watchdog_timeout_s: v }))}
              />
              <div className="flex items-end pb-1.5">
                <label className="inline-flex items-center gap-2 font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={Boolean(draftCfg.gpu_high_mem)}
                    onChange={(e) => setDraftCfg((p) => ({ ...p, gpu_high_mem: e.target.checked }))}
                    className="h-4 w-4 rounded border-line-strong accent-accent"
                  />
                  GPU high-mem
                </label>
              </div>
              <div className="sm:col-span-3 lg:col-span-6">
                <label
                  htmlFor={sshKeyId}
                  className="mb-1 block font-medium text-ink-secondary"
                >
                  Chave SSH (<code className="font-mono">ssh_key</code>)
                </label>
                <input
                  id={sshKeyId}
                  type="text"
                  value={draftCfg.ssh_key ?? "~/.ssh/byom_ed25519"}
                  onChange={(e) => setDraftCfg((p) => ({ ...p, ssh_key: e.target.value }))}
                  spellCheck={false}
                  autoCapitalize="none"
                  className="w-full rounded-md border border-line-strong bg-panel px-2.5 py-1.5 font-mono text-ink focus:border-accent focus:bg-raised focus:outline-none"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Uninstall seguro */}
      <section className="rounded-lg border border-danger-border bg-danger-bg/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-danger">
              Remover dados locais do Byom (<code className="font-mono">BYOM_HOME</code>)
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Valida o arquivo-marcador <code className="font-mono">.byom-managed</code> e nunca
              remove pastas fora do escopo do Byom.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            aria-busy={busyAction === "uninstall-preview"}
            onClick={() => void handleUninstallPreview()}
            className="inline-flex items-center gap-1.5 rounded-md border border-danger-border bg-raised px-3 py-1.5 text-xs font-medium text-danger transition-colors hover:bg-danger-bg disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {busyAction === "uninstall-preview" ? "Inspecionando..." : "Inspecionar remoção"}
          </button>
        </div>

        {uninstallPreview && (
          <div className="mt-3 rounded-md border border-danger-border bg-raised p-3 text-xs">
            <p className="font-semibold text-danger">
              Diretório alvo: <code className="font-mono">{uninstallPreview.home}</code>
            </p>
            <ul className="my-2 max-h-28 overflow-auto font-mono text-[11px] text-ink-secondary">
              {uninstallPreview.entries.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                aria-busy={busyAction === "uninstall"}
                onClick={() => void handleUninstallExecute()}
                className="rounded-md bg-danger px-3 py-1.5 font-semibold text-on-color transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {busyAction === "uninstall" ? "Removendo..." : "Confirmar remoção permanente"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setUninstallPreview(null)}
                className="rounded-md border border-line-strong bg-panel px-3 py-1.5 text-ink-secondary hover:text-ink disabled:opacity-50"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function InfoBox({
  label,
  value,
  ok,
  statusText,
  mono = false,
}: {
  label: string;
  value: string;
  ok: boolean;
  statusText?: string;
  mono?: boolean;
}) {
  return (
    <div className="px-3.5 py-3">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-ink-secondary">{label}</span>
        <span className={`font-semibold ${ok ? "text-ok" : "text-warn"}`}>
          {statusText ?? (ok ? "OK" : "Pendente")}
        </span>
      </div>
      <div className={`mt-1 truncate text-ink ${mono ? "font-mono text-[11px]" : "font-medium"}`}>
        {value}
      </div>
    </div>
  );
}

function NumField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  const inputId = useId();
  return (
    <div>
      <label htmlFor={inputId} className="mb-1 block font-medium text-ink-secondary">
        {label}
      </label>
      <input
        id={inputId}
        type="number"
        min={min}
        max={max}
        step={step}
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full rounded-md border border-line-strong bg-panel px-2.5 py-1.5 font-mono text-ink focus:border-accent focus:bg-raised focus:outline-none"
      />
    </div>
  );
}
