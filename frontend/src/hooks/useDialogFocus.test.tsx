import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useDialogFocus } from "./useDialogFocus";

function DialogHarness() {
  const [open, setOpen] = useState(false);
  const dialogRef = useDialogFocus<HTMLDivElement>(open, () => setOpen(false));
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir
      </button>
      <button type="button">Fora</button>
      {open && (
        <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true">
          <button type="button" data-autofocus style={{ display: "none" }}>
            Oculto auto
          </button>
          <button type="button" disabled>
            Desabilitado
          </button>
          <button type="button">Primeiro</button>
          <button type="button">Último</button>
        </div>
      )}
    </div>
  );
}

describe("useDialogFocus", () => {
  it("foca o primeiro controle visível e ignora data-autofocus oculto", () => {
    render(<DialogHarness />);
    const openButton = screen.getByRole("button", { name: "Abrir" });
    openButton.focus();
    fireEvent.click(openButton);
    expect(screen.getByRole("button", { name: "Primeiro" })).toHaveFocus();
  });

  it("prende Tab e Shift+Tab no diálogo, inclusive quando o foco está fora", () => {
    render(<DialogHarness />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir" }));
    const first = screen.getByRole("button", { name: "Primeiro" });
    const last = screen.getByRole("button", { name: "Último" });
    const outside = screen.getByRole("button", { name: "Fora" });

    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(first).toHaveFocus();

    outside.focus();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(first).toHaveFocus();

    outside.focus();
    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();
  });

  it("ignora Escape preventDefault, fecha com Escape normal e restaura o foco", () => {
    render(<DialogHarness />);
    const openButton = screen.getByRole("button", { name: "Abrir" });
    openButton.focus();
    fireEvent.click(openButton);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    const prevented = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    prevented.preventDefault();
    window.dispatchEvent(prevented);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(openButton).toHaveFocus();
  });
});
