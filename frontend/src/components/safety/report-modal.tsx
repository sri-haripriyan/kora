'use client';

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Flag } from 'lucide-react';
import {
  REPORT_REASONS,
  REPORT_REASON_LABELS,
  REPORT_EVIDENCE_RETENTION_DAYS,
  safetyReportSchema,
  type ChatMode,
  type SafetyReportInput,
} from '@/shared';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { getSocket } from '@/services/socket';
import { useToast } from '@/components/ui/toast';

interface ReportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId: string | null;
  mode: ChatMode;
}

export function ReportModal({
  open,
  onOpenChange,
  sessionId,
  mode,
}: ReportModalProps) {
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SafetyReportInput>({
    resolver: zodResolver(safetyReportSchema),
    defaultValues: {
      sessionId: sessionId ?? '',
      reason: 'HARASSMENT',
      description: '',
    },
  });

  const onSubmit = (data: SafetyReportInput) => {
    if (!sessionId) return;
    setSubmitting(true);
    const socket = getSocket();
    socket.emit(
      'safety:report',
      {
        sessionId,
        reason: data.reason,
        description: data.description || undefined,
      },
      (ack) => {
        setSubmitting(false);
        if (ack.ok) {
          toast({
            title: 'Report submitted',
            description:
              'Thank you. Our moderation team will review this report.',
            variant: 'success',
          });
          reset();
          onOpenChange(false);
        } else {
          toast({
            title: 'Could not submit report',
            description: ack.error.message,
            variant: 'error',
          });
        }
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
            <Flag className="h-5 w-5" />
          </div>
          <div>
            <DialogTitle>Report Stranger</DialogTitle>
            <DialogDescription>
              Help keep Kora safe. Reports are reviewed by moderators.
            </DialogDescription>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
          <input type="hidden" value={sessionId ?? ''} {...register('sessionId')} />

          <div className="space-y-2">
            <label className="text-sm font-medium text-[var(--text-primary)]">
              Reason
            </label>
            <div className="grid gap-2">
              {REPORT_REASONS.map((reason) => (
                <label
                  key={reason}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--border-subtle)] px-3.5 py-2.5 text-sm hover:bg-[var(--bg-elevated)]"
                >
                  <input
                    type="radio"
                    value={reason}
                    {...register('reason')}
                    className="h-4 w-4 accent-[var(--accent-primary)]"
                  />
                  <span className="text-[var(--text-primary)]">
                    {REPORT_REASON_LABELS[reason]}
                  </span>
                </label>
              ))}
            </div>
            {errors.reason && (
              <p className="text-xs text-rose-400">{errors.reason.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-[var(--text-primary)]">
              Additional details (optional)
            </label>
            <Textarea
              placeholder="Describe what happened..."
              {...register('description')}
            />
            {errors.description && (
              <p className="text-xs text-rose-400">
                {errors.description.message}
              </p>
            )}
          </div>

          <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-secondary)]">
            {mode === 'TEXT'
              ? `For text reports, up to 20 recent messages from this session are attached as moderation evidence and retained for ${REPORT_EVIDENCE_RETENTION_DAYS} days.`
              : 'For video reports, session metadata and your report details are submitted. Kora does not record video or audio streams.'}
          </p>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Report'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
