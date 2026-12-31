'use client';

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ShieldCheck, AlertCircle } from 'lucide-react';
import { ageEligibilitySchema, type AgeEligibilityInput } from '@/shared';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '@/services/api';
import { useSessionStore } from '@/stores/session-store';

interface AgeGateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onVerified: () => void;
}

export function AgeGateModal({
  open,
  onOpenChange,
  onVerified,
}: AgeGateModalProps) {
  const { user, setUser } = useSessionStore();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AgeEligibilityInput>({
    resolver: zodResolver(ageEligibilitySchema),
  });

  const onSubmit = async (data: AgeEligibilityInput) => {
    setServerError(null);
    try {
      if (!user) {
        const guestRes = await api.createGuest();
        setUser(guestRes.user);
      }
      const res = await api.confirmAgeEligibility(data);
      setUser(res.user);
      onOpenChange(false);
      onVerified();
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to verify session. Please try again.');
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-secondary)]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <DialogTitle>Adults Only (18+)</DialogTitle>
            <DialogDescription>
              Confirm eligibility before entering random chat.
            </DialogDescription>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
          <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
            Kora connects you with strangers worldwide. This step records your
            age-eligibility confirmation and acceptance of our safety rules; it
            is not government-ID age verification. Never share personal or
            financial information with strangers.
          </p>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border-subtle)] p-3.5 hover:bg-[var(--bg-elevated)]/60">
            <input
              type="checkbox"
              {...register('confirmAdult')}
              className="mt-0.5 h-4 w-4 rounded accent-[var(--accent-primary)]"
            />
            <span className="text-sm text-[var(--text-primary)]">
              I confirm that I am at least <strong>18 years of age</strong>.
            </span>
          </label>
          {errors.confirmAdult && (
            <p className="text-xs text-rose-400">
              {errors.confirmAdult.message}
            </p>
          )}

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border-subtle)] p-3.5 hover:bg-[var(--bg-elevated)]/60">
            <input
              type="checkbox"
              {...register('acceptTerms')}
              className="mt-0.5 h-4 w-4 rounded accent-[var(--accent-primary)]"
            />
            <span className="text-sm text-[var(--text-primary)]">
              I agree to the{' '}
              <a
                href="/terms"
                target="_blank"
                className="underline hover:text-[var(--accent-secondary)]"
              >
                Terms of Service
              </a>
              ,{' '}
              <a
                href="/privacy"
                target="_blank"
                className="underline hover:text-[var(--accent-secondary)]"
              >
                Privacy Policy
              </a>
              , and{' '}
              <a
                href="/safety"
                target="_blank"
                className="underline hover:text-[var(--accent-secondary)]"
              >
                Community Guidelines
              </a>
              .
            </span>
          </label>
          {errors.acceptTerms && (
            <p className="text-xs text-rose-400">
              {errors.acceptTerms.message}
            </p>
          )}

          {serverError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Starting session...' : 'Continue to Chat'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
