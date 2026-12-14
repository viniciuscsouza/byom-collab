import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AgentView } from "./AgentView";

function jsonResp(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function conversation(id: string, title: string) {
  return {
    id,
    title,
    brain_mode: "auto",
    workspace: null,
    created_at: "2026-12-14T12:00:00Z",
    updated_at: "2026-12-14T12:00:00Z",
  };
}

function detail(id: string, content: string) {
  return {
    conversation: conversation(id, id),
    messages: [
      {
        id: `msg-${id}`,
        conversation_id: id,
        role: "assistant",
        content,
        thinking: null,
        brain_target: null,
        brain_model: null,
        tool_calls: [],
        created_at: "2026-12-14T12:00:00Z",
      },
    ],
    pending_approvals: [],
    artifacts: [],
  };
}

describe("AgentView — concorrência e busca", () => {
  afterEach(() => {
    document.head.innerHTML = "";
    vi.restoreAllMocks();
  });

  it("descarta resposta atrasada de loadDetail ao alternar de conversa", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    document.head.innerHTML = '<meta name="byom-token" content="tok-agent">';
    const firstDetail = deferred<Response>();
    const secondDetail = deferred<Response>();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.startsWith("/api/conversations?search=")) {
          return jsonResp({
            conversations: [conversation("c1", "Primeira"), conversation("c2", "Segunda")],
          });
        }
        if (url === "/api/conversations/c1") return firstDetail.promise;
        if (url === "/api/conversations/c2") return secondDetail.promise;
        return jsonResp({});
      }),
    );

    render(
      <AgentView
        session={null}
        localLlm={null}
        workspace={null}
        onWorkspaceChange={vi.fn()}
        onRefreshGlobal={vi.fn()}
      />,
    );

    expect(await screen.findByRole("button", { name: "Segunda" })).toBeInTheDocument();
    expect(await screen.findByText("Carregando conversa...")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Segunda" }));
    await act(async () => {
      secondDetail.resolve(jsonResp(detail("c2", "Resposta da segunda")));
    });
    expect(await screen.findByText("Resposta da segunda")).toBeInTheDocument();

    await act(async () => {
      firstDetail.resolve(jsonResp(detail("c1", "Resposta da primeira")));
    });
    expect(screen.getByText("Resposta da segunda")).toBeInTheDocument();
    expect(screen.queryByText("Resposta da primeira")).not.toBeInTheDocument();
  });

  it("envia a query de busca e descarta resposta fora de ordem", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    document.head.innerHTML = '<meta name="byom-token" content="tok-agent">';
    const pending = new Map<string, ReturnType<typeof deferred<Response>>>();
    const queries: string[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.startsWith("/api/conversations?search=")) {
          const query = new URL(url, "http://127.0.0.1").searchParams.get("search") ?? "";
          queries.push(query);
          if (!query) return jsonResp({ conversations: [] });
          const entry = deferred<Response>();
          pending.set(query, entry);
          return entry.promise;
        }
        if (url === "/api/conversations/conv-ab") {
          return jsonResp(detail("conv-ab", "Detalhe AB"));
        }
        return jsonResp({});
      }),
    );

    render(
      <AgentView
        session={null}
        localLlm={null}
        workspace={null}
        onWorkspaceChange={vi.fn()}
        onRefreshGlobal={vi.fn()}
      />,
    );

    const searchInput = await screen.findByRole("searchbox", { name: "Buscar conversas" });
    await waitFor(() => expect(queries).toContain(""));

    fireEvent.change(searchInput, { target: { value: "a" } });
    await waitFor(() => expect(pending.has("a")).toBe(true));
    fireEvent.change(searchInput, { target: { value: "ab" } });
    await waitFor(() => expect(pending.has("ab")).toBe(true));

    await act(async () => {
      pending.get("ab")?.resolve(jsonResp({ conversations: [conversation("conv-ab", "Resultado AB")] }));
    });
    expect(await screen.findByRole("button", { name: "Resultado AB" })).toBeInTheDocument();

    await act(async () => {
      pending.get("a")?.resolve(jsonResp({ conversations: [conversation("conv-a", "Resultado A")] }));
    });
    expect(screen.getByRole("button", { name: "Resultado AB" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Resultado A" })).not.toBeInTheDocument();
    expect(queries).toContain("a");
    expect(queries).toContain("ab");
  });

  it("bloqueia envio duplicado enquanto a primeira conversa está sendo criada", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    document.head.innerHTML = '<meta name="byom-token" content="tok-agent">';
    const createPending = deferred<Response>();
    let createCalls = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        const method = init?.method ?? "GET";
        if (url.startsWith("/api/conversations?search=")) {
          return jsonResp({ conversations: [] });
        }
        if (url === "/api/conversations" && method === "POST") {
          createCalls += 1;
          return createPending.promise;
        }
        return jsonResp({});
      }),
    );

    render(
      <AgentView
        session={null}
        localLlm={null}
        workspace={null}
        onWorkspaceChange={vi.fn()}
        onRefreshGlobal={vi.fn()}
      />,
    );

    const box = await screen.findByPlaceholderText(/Converse com o agente/);
    fireEvent.change(box, { target: { value: "Primeira mensagem" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(createCalls).toBe(1));
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeInTheDocument();

    fireEvent.keyDown(box, { key: "Enter", ctrlKey: true });
    await waitFor(() => expect(createCalls).toBe(1));
  });
});
