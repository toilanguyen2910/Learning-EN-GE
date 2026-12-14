import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0B1120] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white dark:bg-[#111827] border border-[#E2E7EE] dark:border-[#1F2937] rounded-xl p-6 space-y-4">
            <h1 className="font-display text-xl font-semibold text-[#111827] dark:text-[#F8FAFC]">
              Something went wrong
            </h1>
            <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-4 py-2 text-sm font-medium text-white dark:text-[#0F172A] bg-[#0F172A] dark:bg-[#F1F5F9] rounded-lg hover:bg-[#1E293B] dark:hover:bg-white transition-colors"
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
