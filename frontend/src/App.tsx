import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Providers } from '@/components/common/providers';
import { LandingView } from '@/components/landing/landing-view';
import { ChatWorkspace } from '@/components/chat/chat-workspace';
import { SafetyPage } from '@/pages/SafetyPage';
import { PrivacyPage } from '@/pages/PrivacyPage';
import { TermsPage } from '@/pages/TermsPage';
import { AdminPage } from '@/pages/AdminPage';

export function App() {
  return (
    <BrowserRouter>
      <Providers>
        <Routes>
          <Route path="/" element={<LandingView />} />
          <Route path="/chat/text" element={<ChatWorkspace mode="TEXT" />} />
          <Route path="/chat/video" element={<ChatWorkspace mode="VIDEO" />} />
          <Route path="/safety" element={<SafetyPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Providers>
    </BrowserRouter>
  );
}
