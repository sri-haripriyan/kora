'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { MAX_MESSAGE_LENGTH, type ChatMessageDto } from '@/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/cn';

interface TextChatPanelProps {
  messages: ChatMessageDto[];
  partnerTyping: boolean;
  disabled: boolean;
  onSend: (text: string) => void;
  onTyping: (isTyping: boolean) => void;
}

export function TextChatPanel({
  messages,
  partnerTyping,
  disabled,
  onSend,
  onTyping,
}: TextChatPanelProps) {
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, partnerTyping]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setDraft(value);

    onTyping(value.trim().length > 0);
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      onTyping(false);
    }, 1500);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setDraft('');
    onTyping(false);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.length === 0 && (
          <p className="py-8 text-center text-xs text-[var(--text-muted)]">
            {disabled
              ? 'Messages will appear here once you are connected.'
              : 'Say hello to break the ice! Messages are ephemeral.'}
          </p>
        )}

        {messages.map((msg) => {
          const isYou = msg.senderLabel === 'You';
          return (
            <div
              key={msg.id}
              className={cn(
                'flex flex-col max-w-[82%]',
                isYou ? 'ml-auto items-end' : 'mr-auto items-start',
              )}
            >
              <span className="mb-1 text-[11px] font-medium text-[var(--text-muted)]">
                {msg.senderLabel} ·{' '}
                {new Date(msg.timestamp).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              <div
                className={cn(
                  'rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words',
                  isYou
                    ? 'bg-[var(--accent-primary)] text-white rounded-br-sm'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-bl-sm',
                )}
              >
                {msg.text}
              </div>
            </div>
          );
        })}

        {partnerTyping && (
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <span className="inline-flex gap-1">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--accent-secondary)]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--accent-secondary)] [animation-delay:0.15s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--accent-secondary)] [animation-delay:0.3s]" />
            </span>
            <span>Stranger is typing...</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        className="kora-safe-bottom border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-3 sm:px-4"
      >
        <div className="flex items-center gap-2">
          <Input
            value={draft}
            onChange={handleChange}
            disabled={disabled}
            maxLength={MAX_MESSAGE_LENGTH}
            placeholder={
              disabled ? 'Connect to send a message...' : 'Type a message...'
            }
            aria-label="Message input"
          />
          <Button
            type="submit"
            size="icon"
            disabled={disabled || draft.trim().length === 0}
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </form>
    </div>
  );
}
