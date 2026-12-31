import { Navbar } from '@/components/layout/navbar';
import { Footer } from '@/components/layout/footer';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';

export function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6">
        <Badge variant="warning">
          Initial Policy Draft — Subject to Legal Review
        </Badge>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
          Privacy Policy (Draft)
        </h1>
        <p className="mt-3 text-sm text-[var(--text-secondary)]">
          This is an initial draft policy prepared for pre-launch legal review.
        </p>

        <div className="mt-8 space-y-5">
          <Card>
            <CardContent className="pt-6 space-y-2">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                1. Ephemeral Guest Sessions
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                We issue a server-signed anonymous session identifier stored in
                an HttpOnly cookie and held temporarily in Valkey/Redis with a
                24-hour TTL.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6 space-y-2">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                2. Ephemeral Text & Peer-to-Peer WebRTC Video
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Text messages are ephemeral. A short rolling buffer of recent
                messages may be temporarily held in Valkey/Redis solely to
                support safety reporting (retained up to 24 hours).
              </p>
              <p className="text-sm text-[var(--text-secondary)]">
                Video and audio streams are transmitted directly peer-to-peer
                via WebRTC using public STUN servers. Kora does not record video
                or audio. Because WebRTC is peer-to-peer without TURN, your
                public IP address may be exposed to your video partner.
              </p>
            </CardContent>
          </Card>
        </div>
      </main>
      <Footer />
    </div>
  );
}
