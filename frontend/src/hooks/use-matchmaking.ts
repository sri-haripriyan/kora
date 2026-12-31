import { useCallback, useEffect } from 'react';
import type { ChatMode } from '@/shared';
import { getSocket } from '@/services/socket';
import { useSessionStore } from '@/stores/session-store';
import { useToast } from '@/components/ui/toast';

export function useMatchmaking(mode: ChatMode) {
  const { toast } = useToast();
  const {
    user,
    uiState,
    requestId,
    sessionId,
    setMode,
    setUiState,
    setQueued,
    setMatched,
    addMessage,
    setPartnerTyping,
    setError,
    resetSession,
  } = useSessionStore();

  useEffect(() => {
    setMode(mode);
  }, [mode, setMode]);

  useEffect(() => {
    if (!user || !user.ageEligible || user.status === 'BANNED') {
      return;
    }

    const socket = getSocket();

    const onConnect = () => {
      const current = useSessionStore.getState().uiState;
      if (current === 'reconnecting' || current === 'service_recovering') {
        setUiState('idle');
      }
    };

    const onDisconnect = () => {
      const current = useSessionStore.getState().uiState;
      if (current === 'connected' || current === 'searching') {
        setUiState('reconnecting');
      }
    };

    const onQueued = (payload: { requestId: string }) => {
      setQueued(payload.requestId);
    };

    const onMatchFound = (payload: {
      sessionId: string;
      mode: ChatMode;
      partnerId: string;
      isInitiator: boolean;
    }) => {
      setMatched({
        sessionId: payload.sessionId,
        partnerId: payload.partnerId,
        isInitiator: payload.isInitiator,
        uiState: payload.mode === 'VIDEO' ? 'connecting' : 'connected',
      });
    };

    const onMatchCancelled = () => {
      resetSession('idle');
    };

    const onMatchEnded = (payload: { reason: string }) => {
      if (payload.reason === 'PARTNER_LEFT' || payload.reason === 'DISCONNECTED') {
        resetSession('stranger_disconnected');
      } else {
        resetSession('ended');
      }
    };

    const onChatMessage = (msg: Parameters<typeof addMessage>[0]) => {
      addMessage(msg);
      setPartnerTyping(false);
    };

    const onChatTyping = (payload: { isTyping: boolean }) => {
      setPartnerTyping(payload.isTyping);
    };

    const onBlockConfirmed = () => {
      toast({
        title: 'User blocked',
        description:
          'You will not be matched with this stranger during this session window.',
        variant: 'info',
      });
    };

    const onServerError = (payload: { code: string; message: string }) => {
      setError(payload.message, payload.code);
      toast({
        title:
          payload.code === 'REDIS_UNAVAILABLE'
            ? 'Service recovering'
            : 'Connection notice',
        description: payload.message,
        variant: 'error',
      });
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('match:queued', onQueued);
    socket.on('match:found', onMatchFound);
    socket.on('match:cancelled', onMatchCancelled);
    socket.on('match:ended', onMatchEnded);
    socket.on('chat:message', onChatMessage);
    socket.on('chat:typing', onChatTyping);
    socket.on('safety:block:confirmed', onBlockConfirmed);
    socket.on('server:error', onServerError);

    if (!socket.connected) {
      socket.connect();
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('match:queued', onQueued);
      socket.off('match:found', onMatchFound);
      socket.off('match:cancelled', onMatchCancelled);
      socket.off('match:ended', onMatchEnded);
      socket.off('chat:message', onChatMessage);
      socket.off('chat:typing', onChatTyping);
      socket.off('safety:block:confirmed', onBlockConfirmed);
      socket.off('server:error', onServerError);
    };
  }, [
    user,
    setUiState,
    setQueued,
    setMatched,
    addMessage,
    setPartnerTyping,
    setError,
    resetSession,
    toast,
  ]);

  const startSearch = useCallback(
    (targetMode: ChatMode = mode) => {
      const socket = getSocket();
      if (!socket.connected) {
        socket.connect();
      }
      setUiState('searching');
      socket.emit('match:join', { mode: targetMode }, (ack) => {
        if (!ack.ok) {
          setError(ack.error.message, ack.error.code);
        }
      });
    },
    [mode, setUiState, setError],
  );

  const cancelSearch = useCallback(() => {
    const socket = getSocket();
    socket.emit('match:cancel', { requestId: requestId ?? undefined }, () => {
      resetSession('idle');
    });
  }, [requestId, resetSession]);

  const skipPartner = useCallback(() => {
    if (!sessionId) {
      startSearch(mode);
      return;
    }
    const socket = getSocket();
    socket.emit('match:next', { sessionId }, (ack) => {
      if (ack.ok) {
        resetSession('searching');
        startSearch(mode);
      } else {
        setError(ack.error.message, ack.error.code);
      }
    });
  }, [sessionId, mode, startSearch, resetSession, setError]);

  const leaveSession = useCallback(() => {
    if (!sessionId) {
      resetSession('idle');
      return;
    }
    const socket = getSocket();
    socket.emit('session:leave', { sessionId }, () => {
      resetSession('ended');
    });
  }, [sessionId, resetSession]);

  const sendMessage = useCallback(
    (text: string) => {
      if (!sessionId) return;
      const clientMessageId =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;
      const socket = getSocket();
      socket.emit(
        'chat:send',
        { sessionId, clientMessageId, text },
        (ack) => {
          if (ack.ok) {
            addMessage(ack.data);
          } else {
            toast({
              title: 'Message not sent',
              description: ack.error.message,
              variant: 'error',
            });
          }
        },
      );
    },
    [sessionId, addMessage, toast],
  );

  const sendTyping = useCallback(
    (isTyping: boolean) => {
      if (!sessionId) return;
      getSocket().emit('chat:typing', { sessionId, isTyping });
    },
    [sessionId],
  );

  const blockPartner = useCallback(() => {
    if (!sessionId) return;
    getSocket().emit('safety:block', { sessionId }, (ack) => {
      if (!ack.ok) {
        toast({
          title: 'Could not block user',
          description: ack.error.message,
          variant: 'error',
        });
      }
    });
  }, [sessionId, toast]);

  return {
    uiState,
    startSearch,
    cancelSearch,
    skipPartner,
    leaveSession,
    sendMessage,
    sendTyping,
    blockPartner,
  };
}
