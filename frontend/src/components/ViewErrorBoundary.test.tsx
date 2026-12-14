import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ViewErrorBoundary } from "./ViewErrorBoundary";

function Boom({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) throw new Error("Falha ao carregar chunk");
  return <p>Tela carregada</p>;
}

describe("ViewErrorBoundary", () => {
  it("mostra alerta em falha de chunk e reseta ao trocar de aba", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const { rerender } = render(
      <ViewErrorBoundary resetKey="media">
        <Boom shouldThrow />
      </ViewErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar esta tela.");
    expect(screen.getByRole("button", { name: "Recarregar página" })).toBeInTheDocument();

    rerender(
      <ViewErrorBoundary resetKey="local">
        <Boom shouldThrow={false} />
      </ViewErrorBoundary>,
    );
    expect(screen.getByText("Tela carregada")).toBeInTheDocument();
    consoleError.mockRestore();
  });
});
