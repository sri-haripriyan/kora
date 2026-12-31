'use client';

import React, { useEffect } from 'react';
import { ToastProvider } from '@/components/ui/toast';
import { api } from '@/services/api';
import { useSessionStore } from '@/stores/session-store';

export function Providers({ children }: { children: React.ReactNode }) {
  const { setUser, setAuthLoading } = useSessionStore();

  useEffect(() => {
    let active = true;
    api
      .getMe()
      .then((res) => {
        if (active) setUser(res.user);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, [setUser, setAuthLoading]);

  return <ToastProvider>{children}</ToastProvider>;
}
