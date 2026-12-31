import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { TextChatPanel } from './text-chat-panel';
import { EmptyStateCard } from './status-banner';

describe('TextChatPanel & StatusBanner UI', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('renders messages and allows sending trimmed messages', () => {
    const onSend = vi.fn();
    const onTyping = vi.fn();

    render(
      <TextChatPanel
        messages={[
          {
            id: 'm1',
            clientMessageId: 'c1',
            sessionId: 's1',
            senderId: 'u2',
            senderLabel: 'Stranger',
            text: 'Hey there!',
            timestamp: '2026-01-01T12:00:00.000Z',
          },
        ]}
        partnerTyping={true}
        disabled={false}
        onSend={onSend}
        onTyping={onTyping}
      />,
    );

    expect(screen.getByText('Hey there!')).toBeInTheDocument();
    expect(screen.getByText('Stranger is typing...')).toBeInTheDocument();

    const input = screen.getByLabelText('Message input');
    fireEvent.change(input, { target: { value: '  Hello back!  ' } });
    fireEvent.submit(input.closest('form')!);

    expect(onSend).toHaveBeenCalledWith('Hello back!');
  });

  it('displays searching, permission denied, and disconnected states properly', () => {
    const onStart = vi.fn();
    const onCancel = vi.fn();
    const onNext = vi.fn();

    const { rerender } = render(
      <EmptyStateCard
        uiState="searching"
        errorMessage={null}
        onStart={onStart}
        onCancel={onCancel}
        onNext={onNext}
      />,
    );
    expect(screen.getByText('Looking for someone new...')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Cancel Search'));
    expect(onCancel).toHaveBeenCalledTimes(1);

    rerender(
      <EmptyStateCard
        uiState="error"
        errorMessage="Camera permission denied"
        onStart={onStart}
        onCancel={onCancel}
        onNext={onNext}
      />,
    );
    expect(screen.getByText('Camera permission denied')).toBeInTheDocument();

    rerender(
      <EmptyStateCard
        uiState="stranger_disconnected"
        errorMessage={null}
        onStart={onStart}
        onCancel={onCancel}
        onNext={onNext}
      />,
    );
    expect(screen.getByText('Stranger disconnected')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Find Next Stranger'));
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});
