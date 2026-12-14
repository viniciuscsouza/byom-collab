import { useCallback, useEffect, useId, useState } from "react";
import {
  AlertTriangle,
  FolderOpen,
  Image as ImageIcon,
  Mic,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import { byomApi } from "../api/client";
import type { Artifact, SessionSnapshot, VoicesPayload } from "../api/types";
import { MediaLightbox } from "../components/MediaLightbox";
import { useDialogFocus } from "../hooks/useDialogFocus";

interface MediaStudioViewProps {
  session: SessionSnapshot | null;
}

const LANGUAGE_LABELS: Record<string, string> = {
  Portuguese: "Português",
  English: "Inglês",
  Chinese: "Chinês",
  Japanese: "Japonês",
  Korean: "Coreano",
  German: "Alemão",
  French: "Francês",
  Russian: "Russo",
  Spanish: "Espanhol",
  Italian: "Italiano",
};

export function MediaStudioView({ session }: MediaStudioViewProps) {
  const [tab, setTab] = useState<"image" | "audio">("image");
  const [prompt, setPrompt] = useState("");
  const [size, setSize] = useState("1024x1024");
  const [steps, setSteps] = useState<string>("25");
  const [guidance, setGuidance] = useState<string>("1.0");
  const [outputDir, setOutputDir] = useState("");
  const [files, setFiles] = useState<File[]>([]);

  const [ttsText, setTtsText] = useState("");
  const [voice, setVoice] = useState("vivian");
  const [language, setLanguage] = useState("Portuguese");
  const [voicesPayload, setVoicesPayload] = useState<VoicesPayload | null>(null);

  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [artifactsLoading, setArtifactsLoading] = useState(true);
  const [filterKind, setFilterKind] = useState<"all" | "image" | "audio">("all");
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Artifact | null>(null);
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [galleryNotice, setGalleryNotice] = useState<string | null>(null);
  const [galleryError, setGalleryError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; caption?: string } | null>(null);
  const fieldId = useId();
  const deleteDialogRef = useDialogFocus<HTMLDivElement>(Boolean(pendingDelete), () => {
    if (!deletingId) setPendingDelete(null);
  });

  useEffect(() => {
    const defs = session?.generation_defaults;
    if (defs) {
      if (defs.steps !== undefined) setSteps(String(defs.steps));
      if (defs.guidance !== undefined) setGuidance(String(defs.guidance));
    }
  }, [session?.generation_defaults]);

  const loadArtifacts = useCallback(async () => {
    const kindParam = filterKind === "all" ? undefined : filterKind;
    setArtifactsLoading(true);
    try {
      const res = await byomApi.listArtifacts(kindParam);
      setArtifacts(res.artifacts);
      setGalleryError(null);
    } catch (err) {
      setGalleryError(
        err instanceof Error ? err.message : "Não foi possível carregar os artefatos.",
      );
    } finally {
      setArtifactsLoading(false);
    }
  }, [filterKind]);

  useEffect(() => {
    void loadArtifacts();
  }, [loadArtifacts]);

  useEffect(() => {
    let cancelled = false;
    void byomApi
      .getVoices()
      .then((res) => {
        if (cancelled) return;
        setVoicesPayload(res);
        setVoice((prev) =>
          res.voices.length > 0 && !res.voices.includes(prev) ? res.voices[0] : prev,
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? `Não foi possível carregar as vozes: ${err.message}`
            : "Não foi possível carregar as vozes.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleGenerateImage = async () => {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setError(null);
    setFormNotice(null);
    try {
      if (files.length === 0) {
        await byomApi.generateImage({
          prompt: prompt.trim(),
          size,
          steps: Number(steps) || undefined,
          guidance: Number(guidance) || undefined,
          output_dir: outputDir.trim() || undefined,
        });
        setFormNotice("Imagem gerada e adicionada à galeria.");
      } else {
        const form = new FormData();
        form.append("prompt", prompt.trim());
        form.append("size", size);
        if (steps) form.append("steps", steps);
        if (guidance) form.append("guidance", guidance);
        if (outputDir.trim()) form.append("output_dir", outputDir.trim());
        for (const file of files) {
          form.append("files", file);
        }
        await byomApi.editImage(form);
        setFormNotice("Imagem editada e adicionada à galeria.");
      }
      await loadArtifacts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao processar imagem.");
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateAudio = async () => {
    if (!ttsText.trim() || busy) return;
    setBusy(true);
    setError(null);
    setFormNotice(null);
    try {
      await byomApi.generateAudio({
        text: ttsText.trim(),
        voice,
        language,
        output_dir: outputDir.trim() || undefined,
      });
      setFormNotice("Áudio sintetizado e adicionado à galeria.");
      await loadArtifacts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao sintetizar áudio.");
    } finally {
      setBusy(false);
    }
  };

  const handleOpenFolder = async () => {
    setGalleryError(null);
    setGalleryNotice(null);
    try {
      const res = await byomApi.openArtifactsFolder(filterKind);
      setGalleryNotice(`Pasta aberta: ${res.opened}`);
    } catch (err) {
      setGalleryError(
        err instanceof Error ? err.message : "Não foi possível abrir o navegador de arquivos.",
      );
    }
  };

  const handleRevealArtifact = async (artifactId: string) => {
    setGalleryError(null);
    setGalleryNotice(null);
    try {
      const res = await byomApi.revealArtifact(artifactId);
      setGalleryNotice(`Local aberto: ${res.opened}`);
    } catch (err) {
      setGalleryError(
        err instanceof Error ? err.message : "Não foi possível revelar o arquivo.",
      );
    }
  };

  const handleDeleteArtifact = async (art: Artifact) => {
    if (deletingId) return;
    setGalleryError(null);
    setGalleryNotice(null);
    setDeletingId(art.id);
    try {
      await byomApi.deleteArtifact(art.id);
      setArtifacts((prev) => prev.filter((item) => item.id !== art.id));
      if (lightbox?.url === art.url) setLightbox(null);
      setGalleryNotice("Artefato removido.");
    } catch (err) {
      setGalleryError(
        err instanceof Error ? err.message : "Não foi possível remover o artefato.",
      );
    } finally {
      setDeletingId(null);
      setPendingDelete(null);
    }
  };

  const visionCapable = session?.vision_capability;

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-ink">Estúdio de Mídia</h1>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Geração, edição multimodal e síntese de voz via proxy{" "}
              <code className="font-mono text-ink">{session?.endpoints.base_url}</code>
            </p>
          </div>

          <div className="inline-flex rounded-md border border-line bg-sunken p-0.5 text-xs">
            <button
              type="button"
              aria-pressed={tab === "image"}
              onClick={() => setTab("image")}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 transition-colors ${
                tab === "image"
                  ? "bg-raised font-semibold text-ink shadow-xs"
                  : "font-medium text-ink-secondary hover:text-ink"
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              Imagem e Edição
            </button>
            <button
              type="button"
              aria-pressed={tab === "audio"}
              onClick={() => setTab("audio")}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 transition-colors ${
                tab === "audio"
                  ? "bg-raised font-semibold text-ink shadow-xs"
                  : "font-medium text-ink-secondary hover:text-ink"
              }`}
            >
              <Volume2 className="h-3.5 w-3.5" />
              Áudio (TTS)
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-line bg-raised p-5">
          {tab === "image" ? (
            <div className="space-y-4">
              {visionCapable === false && (
                <div className="rounded-md border border-warn-border bg-warn-bg px-3 py-2 text-xs text-warn">
                  O perfil de imagem ativo não declara papel <code className="font-mono">vision</code>;
                  use geração do zero ou troque para Qwen-Image-2.1 em Sessão &amp; Modelos para
                  editar com referências.
                </div>
              )}

              <div>
                <label
                  htmlFor={`${fieldId}-prompt`}
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  Descrição da imagem
                </label>
                <textarea
                  id={`${fieldId}-prompt`}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={3}
                  placeholder="Descreva a imagem a gerar ou a edição desejada..."
                  className="w-full rounded-md border border-line-strong bg-panel p-3 text-sm text-ink placeholder-ink-muted focus:border-accent focus:bg-raised focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label
                    htmlFor={`${fieldId}-size`}
                    className="mb-1 block text-xs font-medium text-ink-secondary"
                  >
                    Tamanho
                  </label>
                  <select
                    id={`${fieldId}-size`}
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    className="w-full rounded-md border border-line-strong bg-panel px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
                  >
                    <option value="1024x1024">1024x1024</option>
                    <option value="1152x864">1152x864</option>
                    <option value="864x1152">864x1152</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor={`${fieldId}-steps`}
                    className="mb-1 block text-xs font-medium text-ink-secondary"
                  >
                    Passos
                  </label>
                  <input
                    id={`${fieldId}-steps`}
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    value={steps}
                    onChange={(e) => setSteps(e.target.value)}
                    className="w-full rounded-md border border-line-strong bg-panel px-2.5 py-1.5 font-mono text-xs text-ink focus:border-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${fieldId}-guidance`}
                    className="mb-1 block text-xs font-medium text-ink-secondary"
                  >
                    Guidance
                  </label>
                  <input
                    id={`${fieldId}-guidance`}
                    type="number"
                    min={0}
                    step="0.1"
                    inputMode="decimal"
                    value={guidance}
                    onChange={(e) => setGuidance(e.target.value)}
                    className="w-full rounded-md border border-line-strong bg-panel px-2.5 py-1.5 font-mono text-xs text-ink focus:border-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${fieldId}-output`}
                    className="mb-1 block text-xs font-medium text-ink-secondary"
                  >
                    Pasta de saída (opcional)
                  </label>
                  <input
                    id={`${fieldId}-output`}
                    type="text"
                    value={outputDir}
                    onChange={(e) => setOutputDir(e.target.value)}
                    placeholder="Padrão BYOM_HOME/images"
                    spellCheck={false}
                    autoCapitalize="none"
                    className="w-full rounded-md border border-line-strong bg-panel px-2.5 py-1.5 font-mono text-xs text-ink placeholder-ink-muted focus:border-accent focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed border-line-strong bg-panel px-3.5 py-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-md text-xs text-ink-secondary hover:text-ink focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
                  <Upload className="h-4 w-4 text-accent" />
                  <span>
                    {files.length > 0
                      ? `${files.length} imagem(ns) selecionada(s) para edição (/v1/images/edits)`
                      : "Anexar imagens de referência para edição (opcional)"}
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".png,.jpg,.jpeg,.webp,.bmp"
                    onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                    className="sr-only"
                  />
                </label>

                <div className="flex items-center gap-2">
                  {files.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setFiles([])}
                      className="rounded-md border border-line-strong bg-raised px-2.5 py-1 text-xs text-ink-secondary hover:text-ink"
                    >
                      Limpar anexos
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy || !prompt.trim()}
                    onClick={() => void handleGenerateImage()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-on-color transition-colors hover:bg-accent-hover disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {busy ? "Processando..." : files.length > 0 ? "Editar imagem" : "Gerar imagem"}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {voicesPayload && !voicesPayload.live && (
                <div className="rounded-md border border-line bg-panel px-3 py-2 text-xs text-ink-secondary">
                  Lista padrão de vozes em uso (proxy TTS offline no momento).
                </div>
              )}

              <div>
                <label
                  htmlFor={`${fieldId}-tts-text`}
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  Texto para fala
                </label>
                <textarea
                  id={`${fieldId}-tts-text`}
                  value={ttsText}
                  onChange={(e) => setTtsText(e.target.value)}
                  rows={3}
                  placeholder="Digite o texto para síntese de fala..."
                  className="w-full rounded-md border border-line-strong bg-panel p-3 text-sm text-ink placeholder-ink-muted focus:border-accent focus:bg-raised focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor={`${fieldId}-voice`}
                    className="mb-1 block text-xs font-medium text-ink-secondary"
                  >
                    Voz
                  </label>
                  <select
                    id={`${fieldId}-voice`}
                    value={voice}
                    onChange={(e) => setVoice(e.target.value)}
                    className="w-full rounded-md border border-line-strong bg-panel px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
                  >
                    {(voicesPayload?.voices ?? ["vivian"]).map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor={`${fieldId}-language`}
                    className="mb-1 block text-xs font-medium text-ink-secondary"
                  >
                    Idioma
                  </label>
                  <select
                    id={`${fieldId}-language`}
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full rounded-md border border-line-strong bg-panel px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
                  >
                    {(voicesPayload?.languages ?? ["Portuguese", "English"]).map((lang) => (
                      <option key={lang} value={lang}>
                        {LANGUAGE_LABELS[lang] ?? lang}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    disabled={busy || !ttsText.trim()}
                    onClick={() => void handleGenerateAudio()}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-on-color transition-colors hover:bg-accent-hover disabled:opacity-50"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    {busy ? "Sintetizando..." : "Sintetizar áudio"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {formNotice && (
            <div
              role="status"
              className="mt-3 rounded-md border border-ok-border bg-ok-bg px-3 py-2 text-xs font-medium text-ok"
            >
              {formNotice}
            </div>
          )}
          {error && (
            <div
              role="alert"
              className="mt-3 rounded-md border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger"
            >
              {error}
            </div>
          )}
        </div>
      </section>

      {/* Galeria unificada de artefatos */}
      <section className="space-y-4 border-t border-line pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight text-ink">
            Galeria de artefatos ({artifacts.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              title="Abrir pasta de artefatos no gerenciador de arquivos"
              onClick={() => void handleOpenFolder()}
              className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-raised px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-sunken"
            >
              <FolderOpen className="h-3.5 w-3.5 text-accent" />
              Abrir pasta
            </button>
            <div className="inline-flex rounded-md border border-line bg-sunken p-0.5 text-xs">
              {(
                [
                  { id: "all", label: "Todos" },
                  { id: "image", label: "Imagens" },
                  { id: "audio", label: "Áudios" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={filterKind === opt.id}
                  onClick={() => setFilterKind(opt.id)}
                  className={`rounded px-2.5 py-1 transition-colors ${
                    filterKind === opt.id
                      ? "bg-raised font-semibold text-ink shadow-xs"
                      : "font-medium text-ink-secondary hover:text-ink"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {galleryNotice && (
          <div
            role="status"
            className="rounded-md border border-ok-border bg-ok-bg px-3 py-1.5 font-mono text-[11px] text-ok"
          >
            {galleryNotice}
          </div>
        )}
        {galleryError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger-border bg-danger-bg px-3 py-1.5 text-xs text-danger"
          >
            <span>{galleryError}</span>
            <button
              type="button"
              onClick={() => void loadArtifacts()}
              className="shrink-0 rounded border border-danger-border bg-raised px-2 py-0.5 text-[11px] font-semibold text-danger hover:bg-danger-bg"
            >
              Tentar novamente
            </button>
          </div>
        )}

        {artifactsLoading && artifacts.length === 0 ? (
          <div role="status" aria-label="Carregando artefatos" className="space-y-2">
            <span className="sr-only">Carregando artefatos...</span>
            <div aria-hidden="true" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-56 animate-pulse rounded-lg border border-line bg-panel"
                />
              ))}
            </div>
          </div>
        ) : artifacts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line bg-panel px-4 py-10 text-center text-xs text-ink-muted">
            {filterKind === "all"
              ? "Nenhum artefato gerado ainda. Gere uma imagem ou sintetize um áudio acima."
              : filterKind === "image"
                ? "Nenhuma imagem gerada ainda."
                : "Nenhum áudio sintetizado ainda."}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {artifacts.map((art) =>
              art.kind === "audio" ? (
                <div key={art.id} className="rounded-lg border border-line bg-raised p-3.5">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1 truncate text-xs font-medium text-ink">
                      {art.prompt || "Áudio TTS"}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label="Abrir no navegador de arquivos"
                        title="Abrir no navegador de arquivos"
                        onClick={() => void handleRevealArtifact(art.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-sunken hover:text-ink"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Remover artefato"
                        title="Remover arquivo e registro do artefato"
                        disabled={deletingId !== null}
                        onClick={() => setPendingDelete(art)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded text-ink-secondary transition-colors hover:bg-danger-bg hover:text-danger disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <audio controls preload="metadata" src={art.url} className="w-full" />
                  <div className="mt-2 truncate font-mono text-[10px] text-ink-muted">
                    {art.path}
                  </div>
                </div>
              ) : (
                <div
                  key={art.id}
                  className="overflow-hidden rounded-lg border border-line bg-raised transition-colors hover:border-accent"
                >
                  <button
                    type="button"
                    onClick={() => setLightbox({ url: art.url, caption: art.prompt ?? undefined })}
                    className="block w-full text-left"
                  >
                    <img
                      src={art.url}
                      alt={art.prompt ?? "Imagem"}
                      loading="lazy"
                      decoding="async"
                      className="h-44 w-full object-cover"
                    />
                  </button>
                  <div className="flex items-center justify-between gap-2 p-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-ink">
                        {art.prompt || "Imagem"}
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[10px] text-ink-muted">
                        {art.path}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label="Abrir no navegador de arquivos"
                        title="Abrir no navegador de arquivos"
                        onClick={() => void handleRevealArtifact(art.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line bg-panel text-ink-secondary transition-colors hover:bg-sunken hover:text-ink"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Remover artefato"
                        title="Remover arquivo e registro do artefato"
                        disabled={deletingId !== null}
                        onClick={() => setPendingDelete(art)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line bg-panel text-ink-secondary transition-colors hover:bg-danger-bg hover:text-danger disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ),
            )}
          </div>
        )}
      </section>

      {pendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-artifact-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => {
            if (!deletingId) setPendingDelete(null);
          }}
        >
          <div
            ref={deleteDialogRef}
            tabIndex={-1}
            className="w-full max-w-md rounded-lg border border-line bg-raised p-4 shadow-xl focus:outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-danger-border bg-danger-bg text-danger">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 id="delete-artifact-title" className="text-sm font-semibold text-ink">
                  Remover artefato?
                </h2>
                <p className="mt-1 text-xs text-ink-secondary">
                  O arquivo será apagado do disco e removido da galeria. Esta ação não pode ser
                  desfeita.
                </p>
                <div className="mt-3 rounded-md border border-line bg-panel px-3 py-2">
                  <div className="truncate text-xs font-medium text-ink">
                    {pendingDelete.prompt || "Artefato sem descrição"}
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[10px] text-ink-muted">
                    {pendingDelete.path}
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                data-autofocus
                disabled={deletingId !== null}
                onClick={() => setPendingDelete(null)}
                className="rounded-md border border-line-strong bg-raised px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:text-ink disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingId !== null}
                onClick={() => void handleDeleteArtifact(pendingDelete)}
                className="inline-flex items-center gap-1.5 rounded-md bg-danger px-3 py-2 text-xs font-semibold text-on-color transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deletingId ? "Removendo..." : "Remover"}
              </button>
            </div>
          </div>
        </div>
      )}

      <MediaLightbox
        url={lightbox?.url ?? null}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
}
