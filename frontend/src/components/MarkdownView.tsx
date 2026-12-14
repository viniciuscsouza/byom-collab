import { memo, useMemo, useState } from "react";
import DOMPurify from "dompurify";
import { marked } from "marked";
import { Check, Copy } from "lucide-react";

interface Segment {
  kind: "text" | "code";
  lang?: string;
  content: string;
}

function splitMarkdownSegments(raw: string): Segment[] {
  const segments: Segment[] = [];
  const fenceRe = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRe.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: "text", content: raw.slice(lastIndex, match.index) });
    }
    segments.push({
      kind: "code",
      lang: match[1] || "texto",
      content: match[2].replace(/\n$/, ""),
    });
    lastIndex = fenceRe.lastIndex;
  }

  if (lastIndex < raw.length) {
    segments.push({ kind: "text", content: raw.slice(lastIndex) });
  }
  return segments;
}

function CodeBlock({ lang, content }: { lang: string; content: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="my-2.5 overflow-hidden rounded-lg border border-line bg-code">
      <div className="flex items-center justify-between border-b border-line bg-code-header px-3 py-1.5 text-xs text-ink-secondary">
        <span className="font-mono font-medium text-code-ink">{lang}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-ink-secondary transition-colors hover:bg-raised hover:text-ink"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-ok" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          <span>{copied ? "Copiado" : "Copiar"}</span>
        </button>
      </div>
      <pre
        tabIndex={0}
        aria-label={`Bloco de código ${lang}`}
        className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-code-ink"
      >
        <code>{content}</code>
      </pre>
    </div>
  );
}

type RenderedSegment =
  | { kind: "code"; lang: string; content: string }
  | { kind: "text"; html: string };

export const MarkdownView = memo(function MarkdownView({ content }: { content: string }) {
  const renderedSegments = useMemo<RenderedSegment[]>(() => {
    if (!content.trim()) return [];
    return splitMarkdownSegments(content).map((seg) => {
      if (seg.kind === "code") {
        return { kind: "code", lang: seg.lang ?? "texto", content: seg.content };
      }
      const rendered = marked.parse(seg.content, { async: false, breaks: true });
      return {
        kind: "text",
        html: DOMPurify.sanitize(typeof rendered === "string" ? rendered : ""),
      };
    });
  }, [content]);

  if (renderedSegments.length === 0) return null;

  return (
    <div className="byom-markdown space-y-2 text-[14.5px] leading-[1.64] text-ink">
      {renderedSegments.map((seg, idx) => {
        if (seg.kind === "code") {
          return <CodeBlock key={idx} lang={seg.lang} content={seg.content} />;
        }
        return <div key={idx} dangerouslySetInnerHTML={{ __html: seg.html }} />;
      })}
    </div>
  );
});
