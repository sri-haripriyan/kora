import { Navbar } from '@/components/layout/navbar';
import { Footer } from '@/components/layout/footer';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';

export function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6">
        <Badge variant="warning">
          Initial Policy Draft — Subject to Legal Review
        </Badge>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
          Terms of Service (Draft)
        </h1>
        <p className="mt-3 text-sm text-[var(--text-secondary)]">
          This is an initial draft prepared for pre-launch legal review before
          public deployment.
        </p>

        <div className="mt-8 space-y-5">
          <Card>
            <CardContent className="pt-6 space-y-2">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                1. Eligibility
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                You must be at least 18 years old to use Kora. By confirming age
                eligibility, you represent that you meet this requirement.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6 space-y-2">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                2. Acceptable Use & Disclaimer
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                You agree to comply with our Community Guidelines. Kora connects
                users at random and cannot pre-screen live conversations.
              </p>
            </CardContent>
          </Card>
        </div>
      </main>
      <Footer />
    </div>
  );
}
