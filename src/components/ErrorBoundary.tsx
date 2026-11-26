import React from 'react';
import { AlertTriangle, RotateCcw, Mail } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Une erreur inattendue est survenue.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Erreur capturée par ErrorBoundary:', error, info);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      let displayMsg = this.state.message;
      if (displayMsg.startsWith('{') && displayMsg.includes('"operationType"')) {
        displayMsg =
          'Accès refusé ou opération interrompue lors de la communication avec la base de données.';
      }

      return (
        <div className="min-h-screen bg-[#FAF9F7] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-zinc-200 rounded-2xl p-8">
            <div className="w-12 h-12 rounded-xl bg-[#FF5A5F]/10 text-[#FF5A5F] flex items-center justify-center mb-5">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="font-display text-2xl font-bold text-zinc-900 mb-2">
              Une interruption est survenue
            </h1>
            <p className="text-zinc-600 text-sm leading-relaxed mb-6">
              {displayMsg}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Recharger la page
              </button>
              <a
                href="mailto:dogdate@netc.fr"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-zinc-700 text-sm font-medium transition-colors"
              >
                <Mail className="w-4 h-4" />
                Contacter dogdate@netc.fr
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
