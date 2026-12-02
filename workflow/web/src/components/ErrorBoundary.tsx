import { RotateCw } from 'lucide-react';
import { Component, type ReactNode } from 'react';

/** Keeps a crash in one panel from blanking the whole console; shows the error and a way back. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error?: Error }> {
  state: { error?: Error } = {};

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: undefined });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-[13px] text-red-800">
        <p className="font-medium">This panel hit an error, so it stopped drawing. The run itself is fine.</p>
        <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[12px]">{this.state.error.message}</pre>
        <button className="btn-ghost mt-3" onClick={() => this.setState({ error: undefined })}>
          <RotateCw size={13} /> Try again
        </button>
      </div>
    );
  }
}
