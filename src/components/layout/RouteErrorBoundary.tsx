import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class RouteErrorBoundary extends Component<Props, State> {
  override state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Ocorreu um erro inesperado ao carregar esta tela.',
    };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[RouteErrorBoundary]', error, info);
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  override render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="atlas-card mx-auto my-8 max-w-lg p-6 text-center space-y-3"
        >
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[var(--chip-alert-bg)] text-[var(--chip-alert-fg)]">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="font-serif text-xl font-semibold text-[var(--text-primary)]">
            Algo deu errado nesta página
          </h2>
          <p className="text-sm text-[var(--text-muted)]">{this.state.message}</p>
          <div className="flex justify-center gap-2 pt-2">
            <Button variant="secondary" onClick={this.handleReset}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Tentar novamente
            </Button>
            <Button onClick={() => window.location.reload()}>Recarregar app</Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
