import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EnvironmentView } from "./EnvironmentView";

function jsonResp(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("EnvironmentView — validação de configuração", () => {
  afterEach(() => {
    document.head.innerHTML = "";
    vi.restoreAllMocks();
  });

  it("impede salvar portas ou timeouts inválidos e salva valores válidos", async () => {
    document.head.innerHTML = '<meta name="byom-token" content="tok-env">';
    const patchSpy = vi.fn();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        const method = init?.method ?? "GET";
        if (url === "/api/environment?probe_colab=false") {
          return jsonResp({
            ssh_available: true,
            colab_cli_available: true,
            colab_version: "1.0.0",
            colab_error: null,
            byom_home: "/tmp/byom",
            managed_marker: true,
            config_path: "/tmp/byom/config.toml",
            config_exists: true,
            ssh_key_path: "~/.ssh/byom_ed25519",
            ssh_key_exists: true,
            ssh_key_valid: true,
            ssh_key_error: null,
          });
        }
        if (url === "/api/environment?probe_colab=true") {
          return jsonResp({
            ssh_available: true,
            colab_cli_available: true,
            colab_version: "1.0.0",
            colab_error: null,
            byom_home: "/tmp/byom",
            managed_marker: true,
            config_path: "/tmp/byom/config.toml",
            config_exists: true,
            ssh_key_path: "~/.ssh/byom_ed25519",
            ssh_key_exists: true,
            ssh_key_valid: true,
            ssh_key_error: null,
          });
        }
        if (url === "/api/harness") {
          return jsonResp({
            opencode: {
              path: "/tmp/opencode.json",
              exists: false,
              is_jsonc: false,
              manual_snippet: "{}",
            },
            dsh: { path: "/tmp/cordis.patch.yml", installed: false },
            harness_recorded: false,
            proxy_url: "http://127.0.0.1:4000/v1",
            active_model: "qwen3.8-27b",
          });
        }
        if (url === "/api/config" && method === "GET") {
          return jsonResp({
            config: {
              proxy_port: 4000,
              tunnel_port: 4001,
              idle_timeout_min: 20,
              max_job_min: 40,
              watchdog_timeout_s: 60,
              gpu_high_mem: false,
              ssh_key: "~/.ssh/byom_ed25519",
            },
            config_path: "/tmp/byom/config.toml",
            reasoning_efforts: ["high"],
            runtimes: ["vllm"],
          });
        }
        if (url === "/api/config" && method === "PATCH") {
          patchSpy(JSON.parse(String(init?.body)));
          return jsonResp({ config: {}, config_path: "/tmp/byom/config.toml" });
        }
        return jsonResp({});
      }),
    );

    render(
      <EnvironmentView session={null} onRefreshSession={async () => undefined} />,
    );

    const proxyInput = await screen.findByLabelText("Porta do proxy");
    fireEvent.change(proxyInput, { target: { value: "70000" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar ajustes" }));
    expect(
      await screen.findByText(/portas de proxy e túnel devem ser números inteiros/),
    ).toBeInTheDocument();
    expect(patchSpy).not.toHaveBeenCalled();

    fireEvent.change(proxyInput, { target: { value: "5000" } });
    const idleInput = screen.getByLabelText("Ociosidade (min)");
    fireEvent.change(idleInput, { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar ajustes" }));
    expect(
      await screen.findByText(/timeouts devem ser números maiores que zero/),
    ).toBeInTheDocument();
    expect(patchSpy).not.toHaveBeenCalled();

    fireEvent.change(idleInput, { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar ajustes" }));
    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledTimes(1);
    });
    expect(patchSpy.mock.calls[0][0].updates).toMatchObject({
      proxy_port: 5000,
      idle_timeout_min: 25,
    });
  });

  it("permite tentar novamente quando o carregamento inicial de config falha", async () => {
    document.head.innerHTML = '<meta name="byom-token" content="tok-env">';
    let configCalls = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.startsWith("/api/environment")) {
          return jsonResp({
            ssh_available: true,
            colab_cli_available: true,
            colab_version: "1.0.0",
            colab_error: null,
            byom_home: "/tmp/byom",
            managed_marker: true,
            config_path: "/tmp/byom/config.toml",
            config_exists: true,
            ssh_key_path: "~/.ssh/byom_ed25519",
            ssh_key_exists: true,
            ssh_key_valid: true,
            ssh_key_error: null,
          });
        }
        if (url === "/api/harness") {
          return jsonResp({
            opencode: {
              path: "/tmp/opencode.json",
              exists: false,
              is_jsonc: false,
              manual_snippet: "{}",
            },
            dsh: { path: "/tmp/cordis.patch.yml", installed: false },
            harness_recorded: false,
            proxy_url: "http://127.0.0.1:4000/v1",
            active_model: "qwen3.8-27b",
          });
        }
        if (url === "/api/config") {
          configCalls += 1;
          if (configCalls === 1) {
            return jsonResp({ detail: "config indisponível" }, 500);
          }
          return jsonResp({
            config: {
              proxy_port: 4000,
              tunnel_port: 4001,
              idle_timeout_min: 20,
              max_job_min: 40,
              watchdog_timeout_s: 60,
              gpu_high_mem: false,
              ssh_key: "~/.ssh/byom_ed25519",
            },
            config_path: "/tmp/byom/config.toml",
            reasoning_efforts: ["high"],
            runtimes: ["vllm"],
          });
        }
        return jsonResp({});
      }),
    );

    render(
      <EnvironmentView session={null} onRefreshSession={async () => undefined} />,
    );

    expect(await screen.findByText("config indisponível")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Salvar ajustes" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByLabelText("Porta do proxy")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar ajustes" })).toBeEnabled();
    expect(configCalls).toBe(2);
  });
});
