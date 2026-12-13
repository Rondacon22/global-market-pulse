import { Component } from 'react';
import { reportError } from './services/errorReport';

/**
 * If part of the page crashes, show a short message with a Reload button
 * instead of a blank screen, and send a crash report to the owner's inbox.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    const where = (info?.componentStack || '').split('\n').map((l) => l.trim()).filter(Boolean)[0] || '';
    reportError(error, where.replace(/^at /, 'In '));
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-lg font-semibold">Sorry, this part of the page stopped working.</p>
        <p className="max-w-md text-sm opacity-80">We’ve been told about it automatically. Reloading usually fixes it.</p>
        <button type="button" onClick={() => window.location.reload()} className="rounded-lg bg-[#0B1F3A] px-5 py-2.5 text-sm font-semibold text-white">Reload the page</button>
      </div>
    );
  }
}
