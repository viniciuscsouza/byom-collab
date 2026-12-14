import { Component, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";

interface ViewErrorBoundaryProps {
  resetKey: string;
  children: ReactNode;
}

interface ViewErrorBoundaryState {
  error: Error | null;
}

export class ViewErrorBoundary extends Component<ViewErrorBoundaryProps, ViewErrorBoundaryState> {
  state: ViewErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ViewErrorBoundaryState {
    return { error };
  }

  componentDidUpdate(prevProps: ViewErrorBoundaryProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div
          role="alert"
          className="rounded-lg border border-danger-border bg-danger-bg px-4 py-5 text-xs text-danger"
        >
          <p className="font-semibold">Não foi possível carregar esta tela.</p>
          <p className="mt-1 text-ink-secondary">
            O servidor local pode ter sido reiniciado ou estar indisponível. Recarregue a página
            para buscar os arquivos mais recentes.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-danger px-3 py-1.5 font-semibold text-on-color transition-opacity hover:opacity-90"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Recarregar página
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
