import {
  Loader2,
  Search,
  AlertTriangle,
  WifiOff,
  CheckCircle2,
  UserX,
  Camera,
  Sparkles,
  ServerCrash,
} from 'lucide-react';
import type { UiSessionState } from '@/shared';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface StatusBannerProps {
  uiState: UiSessionState;
  errorMessage: string | null;
  onStart: () => void;
  onCancel: () => void;
  onNext: () => void;
}

export function StatusHeaderBadge({ uiState }: { uiState: UiSessionState }) {
  switch (uiState) {
    case 'connected':
      return <Badge variant="success">Connected to Stranger</Badge>;
    case 'searching':
    case 'waiting':
      return <Badge variant="accent">Searching...</Badge>;
    case 'requesting_permissions':
      return <Badge variant="warning">Camera & Mic Permission</Badge>;
    case 'match_found':
    case 'connecting':
      return <Badge variant="accent">Connecting...</Badge>;
    case 'reconnecting':
      return <Badge variant="warning">Reconnecting...</Badge>;
    case 'service_recovering':
      return <Badge variant="warning">Service Recovering</Badge>;
    case 'stranger_disconnected':
      return <Badge variant="warning">Stranger Disconnected</Badge>;
    case 'ended':
      return <Badge variant="default">Session Ended</Badge>;
    case 'error':
      return <Badge variant="danger">Connection Error</Badge>;
    default:
      return <Badge variant="default">Ready</Badge>;
  }
}

export function EmptyStateCard({
  uiState,
  errorMessage,
  onStart,
  onCancel,
  onNext,
}: StatusBannerProps) {
  if (uiState === 'requesting_permissions') {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
          <Camera className="h-8 w-8" />
        </div>
        <h2 className="mt-4 text-xl font-semibold text-[var(--text-primary)]">
          Allow Camera & Microphone
        </h2>
        <p className="mt-2 max-w-sm text-sm text-[var(--text-secondary)]">
          Please accept the browser permission prompt so your video partner can
          see and hear you.
        </p>
      </div>
    );
  }

  if (uiState === 'searching' || uiState === 'waiting') {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center">
        <div className="relative flex h-20 w-20 items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-[var(--accent-primary)]/20" />
          <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-secondary)]">
            <Search className="h-7 w-7 animate-pulse" />
          </div>
        </div>
        <h2 className="mt-5 text-xl font-semibold text-[var(--text-primary)]">
          Looking for someone new...
        </h2>
        <p className="mt-2 max-w-sm text-sm text-[var(--text-secondary)]">
          Matching you with an available stranger. This usually takes just a few
          seconds.
        </p>
        <Button
          type="button"
          variant="secondary"
          className="mt-6"
          onClick={onCancel}
        >
          Cancel Search
        </Button>
      </div>
    );
  }

  if (uiState === 'match_found' || uiState === 'connecting') {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center">
        <Loader2 className="h-10 w-10 animate-spin text-[var(--accent-secondary)]" />
        <h2 className="mt-4 text-xl font-semibold text-[var(--text-primary)]">
          Match found! Connecting...
        </h2>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          Establishing your session connection.
        </p>
      </div>
    );
  }

  if (uiState === 'reconnecting') {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center">
        <WifiOff className="h-10 w-10 text-amber-400" />
        <h2 className="mt-4 text-xl font-semibold text-[var(--text-primary)]">
          Reconnecting...
        </h2>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          Attempting to restore your Socket.IO connection.
        </p>
      </div>
    );
  }

  if (uiState === 'service_recovering') {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
          <ServerCrash className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-xl font-semibold text-[var(--text-primary)]">
          Service recovering
        </h2>
        <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
          {errorMessage ||
            'Matchmaking storage (Valkey/Redis) is temporarily unavailable or restarting. Please retry in a few seconds.'}
        </p>
        <Button type="button" className="mt-6" onClick={onStart}>
          Retry Matchmaking
        </Button>
      </div>
    );
  }

  if (uiState === 'stranger_disconnected') {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
          <UserX className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-xl font-semibold text-[var(--text-primary)]">
          Stranger disconnected
        </h2>
        <p className="mt-2 max-w-sm text-sm text-[var(--text-secondary)]">
          The other participant left the conversation. Ready to meet someone
          else?
        </p>
        <Button type="button" className="mt-6" onClick={onNext}>
          Find Next Stranger
        </Button>
      </div>
    );
  }

  if (uiState === 'ended') {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
          <CheckCircle2 className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-xl font-semibold text-[var(--text-primary)]">
          Session ended
        </h2>
        <p className="mt-2 max-w-sm text-sm text-[var(--text-secondary)]">
          Your conversation has ended. Start a new match whenever you are ready.
        </p>
        <Button type="button" className="mt-6" onClick={onStart}>
          Find Someone New
        </Button>
      </div>
    );
  }

  if (uiState === 'error') {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-xl font-semibold text-[var(--text-primary)]">
          Unable to start session
        </h2>
        <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
          {errorMessage || 'An unexpected error occurred.'}
        </p>
        <Button type="button" className="mt-6" onClick={onStart}>
          Try Again
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center p-8 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-secondary)]">
        <Sparkles className="h-7 w-7" />
      </div>
      <h2 className="mt-4 text-xl font-semibold text-[var(--text-primary)]">
        Ready to chat
      </h2>
      <p className="mt-2 max-w-sm text-sm text-[var(--text-secondary)]">
        Press Start to get paired with a random stranger. Be respectful and stay
        safe.
      </p>
      <Button type="button" size="lg" className="mt-6" onClick={onStart}>
        Start Matching
      </Button>
    </div>
  );
}
