import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  MessageSquare,
  Video,
  ArrowRight,
  Shield,
  Zap,
  UserCheck,
  Radio,
  Ban,
  Flag,
} from 'lucide-react';
import type { ChatMode, CommunityStatsDto } from '@/shared';
import { Navbar } from '@/components/layout/navbar';
import { Footer } from '@/components/layout/footer';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { AgeGateModal } from '@/components/safety/age-gate-modal';
import { useSessionStore } from '@/stores/session-store';
import { api } from '@/services/api';
import { cn } from '@/lib/cn';

export function LandingView() {
  const navigate = useNavigate();
  const { user } = useSessionStore();
  const [selectedMode, setSelectedMode] = useState<ChatMode>('TEXT');
  const [ageGateOpen, setAgeGateOpen] = useState(false);
  const [pendingRoute, setPendingRoute] = useState<string | null>(null);
  const [stats, setStats] = useState<CommunityStatsDto | null>(null);

  useEffect(() => {
    let mounted = true;
    api
      .getStats()
      .then((res) => {
        if (mounted) setStats(res.stats);
      })
      .catch(() => {
        // Omit fake fallback stats if backend/Redis is unreachable
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleStart = (mode: ChatMode) => {
    const target = mode === 'VIDEO' ? '/chat/video' : '/chat/text';
    if (user?.ageEligible && user.status === 'ACTIVE') {
      navigate(target);
      return;
    }
    setPendingRoute(target);
    setAgeGateOpen(true);
  };

  return (
    <div className="flex min-h-screen flex-col kora-gradient-surface">
      <Navbar />

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-20">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-5 flex flex-wrap items-center justify-center gap-2">
              <Badge variant="accent">Adults 18+ Community</Badge>
              {stats && (
                <Badge variant="success">
                  <Radio className="h-3 w-3 animate-pulse" />
                  {stats.onlineUsers} online now
                </Badge>
              )}
            </div>

            <h1 className="text-4xl font-bold tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-6xl">
              Meet Someone New.{' '}
              <span className="bg-gradient-to-r from-indigo-400 to-cyan-300 bg-clip-text text-transparent">
                Anywhere.
              </span>
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
              Instant one-to-one random text and peer-to-peer WebRTC video
              conversations with strangers around the world. No account
              required to start.
            </p>
          </div>

          <div className="mx-auto mt-10 grid max-w-4xl gap-5 md:grid-cols-2">
            <button
              type="button"
              onClick={() => setSelectedMode('TEXT')}
              className={cn(
                'group text-left rounded-2xl border p-6 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]',
                selectedMode === 'TEXT'
                  ? 'border-[var(--accent-primary)] bg-[var(--bg-surface)] shadow-[0_0_0_1px_var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 hover:border-[var(--border-strong)]',
              )}
            >
              <div className="flex items-start justify-between">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
                  <MessageSquare className="h-6 w-6" />
                </div>
                <Badge variant={selectedMode === 'TEXT' ? 'accent' : 'default'}>
                  Mode A · Ephemeral
                </Badge>
              </div>
              <h2 className="mt-5 text-xl font-semibold text-[var(--text-primary)]">
                Random Text Chat
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Fast, low-latency text conversations. Typing indicators,
                ephemeral messages, and instant skip to meet someone new.
              </p>
              <div className="mt-5 flex items-center justify-between text-xs font-medium text-[var(--accent-secondary)]">
                <span>No camera or mic needed</span>
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    handleStart('TEXT');
                  }}
                  className="inline-flex items-center gap-1 underline-offset-4 group-hover:underline"
                >
                  Open Text Chat <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSelectedMode('VIDEO')}
              className={cn(
                'group text-left rounded-2xl border p-6 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-secondary)]',
                selectedMode === 'VIDEO'
                  ? 'border-[var(--accent-secondary)] bg-[var(--bg-surface)] shadow-[0_0_0_1px_var(--accent-secondary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 hover:border-[var(--border-strong)]',
              )}
            >
              <div className="flex items-start justify-between">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
                  <Video className="h-6 w-6" />
                </div>
                <Badge variant={selectedMode === 'VIDEO' ? 'accent' : 'default'}>
                  Mode B · WebRTC P2P
                </Badge>
              </div>
              <h2 className="mt-5 text-xl font-semibold text-[var(--text-primary)]">
                Random Video Chat
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Direct peer-to-peer WebRTC video calls using public STUN
                servers, with integrated side text chat and camera controls.
              </p>
              <div className="mt-5 flex items-center justify-between text-xs font-medium text-[var(--accent-secondary)]">
                <span>P2P IP notice applies</span>
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    handleStart('VIDEO');
                  }}
                  className="inline-flex items-center gap-1 underline-offset-4 group-hover:underline"
                >
                  Open Video Chat <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </button>
          </div>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button
              size="lg"
              className="w-full sm:w-auto sm:min-w-[240px]"
              onClick={() => handleStart(selectedMode)}
            >
              Start {selectedMode === 'VIDEO' ? 'Video' : 'Text'} Chatting
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </section>

        <section className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/40 py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                How Kora Works
              </h2>
              <p className="mt-2 text-sm text-[var(--text-secondary)]">
                Simple, anonymous guest sessions with temporary in-memory
                matchmaking.
              </p>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-3">
              <Card>
                <CardContent className="pt-6">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                    <UserCheck className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-semibold text-[var(--text-primary)]">
                    1. Confirm Eligibility
                  </h3>
                  <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                    Confirm you are 18+ and accept our guidelines. We issue a
                    short-lived, signed anonymous session cookie.
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-6">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-secondary)]">
                    <Zap className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-semibold text-[var(--text-primary)]">
                    2. Instant Matchmaking
                  </h3>
                  <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                    Our Valkey/Redis-backed queue atomically pairs you with an
                    available stranger in your chosen mode.
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-6">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                    <Shield className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-semibold text-[var(--text-primary)]">
                    3. Stay in Control
                  </h3>
                  <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                    Skip to someone new anytime, mute or disable your camera, or
                    block and report abusive behavior.
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        <section className="border-t border-[var(--border-subtle)] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid items-center gap-8 lg:grid-cols-2">
              <div>
                <Badge variant="accent">Safety First</Badge>
                <h2 className="mt-3 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                  Built for respectful, adult conversations
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                  Harassment, nudity, hate speech, threats, and underage use are
                  strictly prohibited.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Button variant="secondary" asChild>
                    <Link to="/safety">Read Safety Guidelines</Link>
                  </Button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Card>
                  <CardContent className="pt-5">
                    <Ban className="h-5 w-5 text-rose-400" />
                    <h3 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                      Temporary Blocking
                    </h3>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      Blocking ends the session immediately and prevents
                      rematching during the active 24h TTL window.
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-5">
                    <Flag className="h-5 w-5 text-amber-400" />
                    <h3 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                      Ephemeral Reporting
                    </h3>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      Reports are held temporarily in Valkey/Redis for review.
                      Video calls are peer-to-peer and never recorded.
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />

      <AgeGateModal
        open={ageGateOpen}
        onOpenChange={setAgeGateOpen}
        onVerified={() => {
          if (pendingRoute) {
            navigate(pendingRoute);
          }
        }}
      />
    </div>
  );
}
