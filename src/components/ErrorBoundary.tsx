'use client';

import React from 'react';

type ErrorBoundaryProps = {
  children: React.ReactNode;
  onReset?: () => void;
};

type ErrorBoundaryState = {
  hasError: boolean;
  error: Error | null;
};

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    error: null,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-cream px-4">
        <div className="wn-card max-w-md text-center">
          <h2 className="wn-h2 mb-2">Something went wrong</h2>
          <p className="mb-4 text-sm text-body">
            The page ran into an unexpected error. You can try again.
          </p>
          {process.env.NODE_ENV !== 'production' && this.state.error?.message && (
            <div className="mb-4 text-xs text-muted">
              {this.state.error.message}
            </div>
          )}
          <button type="button" onClick={this.handleReset} className="wn-btn">
            Try Again
          </button>
        </div>
      </div>
    );
  }
}
