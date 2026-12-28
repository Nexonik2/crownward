import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[Crownward] Uncaught render error:', error, info.componentStack);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, error: null });
  };

  private handleReload = (): void => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const message =
      this.state.error?.message && this.state.error.message.trim().length > 0
        ? this.state.error.message
        : 'An unexpected error interrupted the royal court.';

    return (
      <div
        role="alert"
        style={{
          position: 'fixed',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
          background: 'radial-gradient(circle at center, #1e1926 0%, #0b090f 100%)',
          color: '#fff6e0',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          zIndex: 9999,
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 420,
            background: 'rgba(28, 22, 20, 0.96)',
            border: '2px solid rgba(235, 194, 102, 0.55)',
            borderRadius: 18,
            padding: '22px 20px',
            boxShadow: '0 16px 40px rgba(0, 0, 0, 0.65)',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <h1
            style={{
              margin: 0,
              fontFamily: 'Georgia, "Palatino Linotype", serif',
              fontSize: 22,
              color: '#ffd54f',
            }}
          >
            Royal Bastion Interrupted
          </h1>
          <p
            style={{
              margin: 0,
              fontSize: 13.5,
              lineHeight: 1.45,
              color: '#cfc2a8',
              wordBreak: 'break-word',
            }}
          >
            {message}
          </p>
          <div
            style={{
              display: 'flex',
              gap: 10,
              justifyContent: 'center',
              flexWrap: 'wrap',
              marginTop: 6,
            }}
          >
            <button
              type="button"
              onClick={this.handleRetry}
              style={{
                minHeight: 44,
                padding: '10px 18px',
                borderRadius: 12,
                border: '1.5px solid #ffe38f',
                background: 'linear-gradient(180deg, #f3c14b 0%, #cf8d1b 100%)',
                color: '#211507',
                fontWeight: 800,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              Retry
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              style={{
                minHeight: 44,
                padding: '10px 18px',
                borderRadius: 12,
                border: '1.5px solid rgba(235, 194, 102, 0.48)',
                background: 'linear-gradient(180deg, #3c3029 0%, #261e1a 100%)',
                color: '#fff6e0',
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              Reload Game
            </button>
          </div>
        </div>
      </div>
    );
  }
}
