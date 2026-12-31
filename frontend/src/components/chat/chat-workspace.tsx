import React, { Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  Flag,
  SkipForward,
  LogOut,
  MessageSquare,
  X,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import type { ChatMode } from '@/shared';
import { Button } from '@/components/ui/button';
import { AgeGateModal } from '@/components/safety/age-gate-modal';
import { ReportModal } from '@/components/safety/report-modal';
import { TextChatPanel } from '@/components/chat/text-chat-panel';
import {
  EmptyStateCard,
  StatusHeaderBadge,
} from '@/components/chat/status-banner';
import { useMatchmaking } from '@/hooks/use-matchmaking';
import { useSessionStore } from '@/stores/session-store';

const WebRtcVideoStage = React.lazy(() =>
  import('@/components/video/webrtc-video-stage').then((mod) => ({
    default: mod.WebRtcVideoStage,
  })),
);

interface ChatWorkspaceProps {
  mode: ChatMode;
}

export function ChatWorkspace({ mode }: ChatWorkspaceProps) {
  const {
    user,
    authLoading,
    sessionId,
    isInitiator,
    messages,
    partnerTyping,
    errorMessage,
    setUiState,
    setError,
  } = useSessionStore();

  const {
    uiState,
    startSearch,
    cancelSearch,
    skipPartner,
    leaveSession,
    sendMessage,
    sendTyping,
    blockPartner,
  } = useMatchmaking(mode);

  const [ageGateOpen, setAgeGateOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);

  const isConnected = uiState === 'connected' || uiState === 'connecting';

  const handleStartWithPermissions = async () => {
    if (!user?.ageEligible) {
      setAgeGateOpen(true);
      return;
    }

    if (mode === 'VIDEO') {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setError(
          'Your browser does not support camera and microphone access.',
          'MEDIA_UNSUPPORTED',
        );
        return;
      }

      setUiState('requesting_permissions');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        stream.getTracks().forEach((t) => t.stop());
      } catch (err) {
        const domErr = err as DOMException;
        if (domErr?.name === 'NotAllowedError') {
          setError(
            'Camera or microphone permission was denied. Please allow access in your browser settings.',
            'PERMISSION_DENIED',
          );
        } else if (domErr?.name === 'NotFoundError') {
          setError(
            'No camera or microphone was detected on this device.',
            'DEVICE_NOT_FOUND',
          );
        } else if (domErr?.name === 'NotReadableError') {
          setError(
            'Your camera is currently in use by another application.',
            'DEVICE_IN_USE',
          );
        } else {
          setError('Unable to access camera or microphone.', 'MEDIA_ERROR');
        }
        return;
      }
    }

    startSearch(mode);
  };

  if (!authLoading && user?.status === 'BANNED') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-bold text-rose-400">Access Suspended</h1>
        <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
          Your session has been suspended for violating Kora&apos;s Community
          Guidelines.
        </p>
        <Button className="mt-6" asChild variant="secondary">
          <Link to="/">Return Home</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="kora-dvh flex flex-col overflow-hidden bg-[var(--bg-base)]">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <Button variant="ghost" size="icon" asChild aria-label="Back to home">
            <Link to="/">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-400 text-white">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <span className="text-sm font-semibold text-[var(--text-primary)]">
              {mode === 'VIDEO' ? 'Video Chat' : 'Text Chat'}
            </span>
          </div>
        </div>

        <StatusHeaderBadge uiState={uiState} />

        {mode === 'TEXT' && (
          <div className="flex items-center gap-1.5">
            {isConnected && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setReportModalOpen(true)}
                  aria-label="Report stranger"
                >
                  <Flag className="h-4 w-4 text-amber-400" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={blockPartner}
                  aria-label="Block stranger"
                >
                  <Ban className="h-4 w-4 text-rose-400" />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={leaveSession}
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">Leave</span>
                </Button>
                <Button type="button" size="sm" onClick={skipPartner}>
                  <SkipForward className="h-4 w-4" />
                  <span>Next</span>
                </Button>
              </>
            )}
          </div>
        )}

        {mode === 'VIDEO' && (
          <div className="flex items-center gap-1.5">
            {isConnected && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setMobileChatOpen((v) => !v)}
                className="lg:hidden"
              >
                <MessageSquare className="h-4 w-4" />
                <span className="hidden sm:inline">Chat</span>
              </Button>
            )}
          </div>
        )}
      </header>

      {mode === 'VIDEO' && (
        <div className="flex items-center justify-center gap-2 border-b border-[var(--border-subtle)] bg-amber-500/10 px-3 py-1.5 text-center text-xs text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            Direct peer-to-peer WebRTC video (public STUN, no TURN) can expose
            your public IP address to your partner and may not connect on strict
            networks.
          </span>
        </div>
      )}

      {mode === 'TEXT' ? (
        <main className="mx-auto flex w-full max-w-4xl flex-1 min-h-0 flex-col border-x border-[var(--border-subtle)] bg-[var(--bg-surface)]/40">
          {!isConnected ? (
            <div className="flex flex-1 items-center justify-center">
              <EmptyStateCard
                uiState={uiState}
                errorMessage={errorMessage}
                onStart={() => void handleStartWithPermissions()}
                onCancel={cancelSearch}
                onNext={skipPartner}
              />
            </div>
          ) : (
            <TextChatPanel
              messages={messages}
              partnerTyping={partnerTyping}
              disabled={!isConnected}
              onSend={sendMessage}
              onTyping={sendTyping}
            />
          )}
        </main>
      ) : (
        <main className="relative flex flex-1 min-h-0 flex-col gap-3 p-2 sm:p-4 lg:flex-row">
          <section className="flex flex-1 min-h-0 flex-col lg:w-[62%] lg:flex-none">
            {isConnected && sessionId ? (
              <Suspense
                fallback={
                  <div className="flex h-full items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-secondary)]">
                    Initializing WebRTC video...
                  </div>
                }
              >
                <WebRtcVideoStage
                  sessionId={sessionId}
                  isInitiator={isInitiator}
                  onNext={skipPartner}
                  onLeave={leaveSession}
                  onReport={() => setReportModalOpen(true)}
                  onBlock={blockPartner}
                  onToggleChat={() => setMobileChatOpen((v) => !v)}
                  chatOpen={mobileChatOpen}
                />
              </Suspense>
            ) : (
              <div className="flex h-full items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <EmptyStateCard
                  uiState={uiState}
                  errorMessage={errorMessage}
                  onStart={() => void handleStartWithPermissions()}
                  onCancel={cancelSearch}
                  onNext={skipPartner}
                />
              </div>
            )}
          </section>

          <aside className="hidden min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:flex">
            <div className="border-b border-[var(--border-subtle)] px-4 py-3 text-sm font-semibold text-[var(--text-primary)]">
              Session Chat
            </div>
            <div className="flex-1 min-h-0">
              <TextChatPanel
                messages={messages}
                partnerTyping={partnerTyping}
                disabled={!isConnected}
                onSend={sendMessage}
                onTyping={sendTyping}
              />
            </div>
          </aside>

          {mobileChatOpen && (
            <div className="fixed inset-x-0 bottom-0 z-40 flex h-[60dvh] flex-col rounded-t-2xl border-t border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl lg:hidden">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  Session Chat
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setMobileChatOpen(false)}
                  aria-label="Close chat panel"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex-1 min-h-0">
                <TextChatPanel
                  messages={messages}
                  partnerTyping={partnerTyping}
                  disabled={!isConnected}
                  onSend={sendMessage}
                  onTyping={sendTyping}
                />
              </div>
            </div>
          )}
        </main>
      )}

      <AgeGateModal
        open={ageGateOpen}
        onOpenChange={setAgeGateOpen}
        onVerified={() => {
          void handleStartWithPermissions();
        }}
      />

      <ReportModal
        open={reportModalOpen}
        onOpenChange={setReportModalOpen}
        sessionId={sessionId}
        mode={mode}
      />
    </div>
  );
}
