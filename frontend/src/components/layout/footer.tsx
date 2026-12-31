import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/60">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-10 sm:flex-row sm:items-center sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-400 text-white">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Kora
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              18+ Random Text & WebRTC Video Communication
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-sm text-[var(--text-secondary)]">
          <Link to="/safety" className="hover:text-[var(--text-primary)]">
            Community Guidelines
          </Link>
          <Link to="/privacy" className="hover:text-[var(--text-primary)]">
            Privacy Policy
          </Link>
          <Link to="/terms" className="hover:text-[var(--text-primary)]">
            Terms of Service
          </Link>
        </div>
      </div>
    </footer>
  );
}
