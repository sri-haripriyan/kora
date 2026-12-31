import { Navbar } from '@/components/layout/navbar';
import { Footer } from '@/components/layout/footer';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export function SafetyPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6">
        <Badge variant="accent">Community Standards</Badge>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
          Safety & Community Guidelines
        </h1>
        <p className="mt-3 text-sm text-[var(--text-secondary)]">
          Kora is designed for spontaneous, respectful 1-on-1 conversations.
          Using the platform means agreeing to follow these rules.
        </p>

        <div className="mt-8 space-y-5">
          <Card>
            <CardContent className="pt-6 space-y-2">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                1. Adults-Only Community (18+)
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Kora is strictly intended for adults aged 18 and older. If you
                encounter someone you suspect is underage, immediately end the
                session and submit a report using the &ldquo;Suspected underage
                user&rdquo; reason.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6 space-y-2">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                2. Prohibited Content & Harassment Policy
              </h2>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-[var(--text-secondary)]">
                <li>
                  No nudity, sexually explicit acts, or non-consensual sexual
                  content.
                </li>
                <li>
                  No harassment, hate speech, slurs, bullying, or targeted
                  intimidation.
                </li>
                <li>
                  No threats of violence, self-harm encouragement, or illegal
                  activity.
                </li>
                <li>
                  No spam, phishing links, commercial solicitation, or automated
                  bots.
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6 space-y-2">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                3. Peer-to-Peer WebRTC IP Disclosure
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Video chat uses direct peer-to-peer WebRTC connections with
                public STUN servers (no paid TURN relay). Because media flows
                directly between participants, your public IP address may be
                visible to your video partner, and strict firewalls or symmetric
                NATs may prevent a direct connection.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6 space-y-2">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                4. Temporary Reporting & Blocking
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                You can <strong>Block</strong> or <strong>Report</strong> your
                current partner at any time during a chat. Blocks, reports, and
                guest sessions are stored temporarily in Valkey/Redis with TTLs
                and do not survive service restarts.
              </p>
            </CardContent>
          </Card>
        </div>
      </main>
      <Footer />
    </div>
  );
}
