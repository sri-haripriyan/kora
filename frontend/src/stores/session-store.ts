import { create } from 'zustand';
import type {
  ChatMessageDto,
  ChatMode,
  SessionUserDto,
  UiSessionState,
} from '@/shared';

interface SessionStore {
  user: SessionUserDto | null;
  authLoading: boolean;
  uiState: UiSessionState;
  mode: ChatMode;
  requestId: string | null;
  sessionId: string | null;
  partnerId: string | null;
  isInitiator: boolean;
  messages: ChatMessageDto[];
  partnerTyping: boolean;
  errorMessage: string | null;
  errorCode: string | null;

  setUser: (user: SessionUserDto | null) => void;
  setAuthLoading: (loading: boolean) => void;
  setMode: (mode: ChatMode) => void;
  setUiState: (state: UiSessionState) => void;
  setQueued: (requestId: string) => void;
  setMatched: (payload: {
    sessionId: string;
    partnerId: string;
    isInitiator: boolean;
    uiState?: UiSessionState;
  }) => void;
  addMessage: (msg: ChatMessageDto) => void;
  setPartnerTyping: (typing: boolean) => void;
  setError: (message: string, code?: string) => void;
  clearError: () => void;
  resetSession: (nextUiState?: UiSessionState) => void;
}

export const useSessionStore = create<SessionStore>((set) => ({
  user: null,
  authLoading: true,
  uiState: 'idle',
  mode: 'TEXT',
  requestId: null,
  sessionId: null,
  partnerId: null,
  isInitiator: false,
  messages: [],
  partnerTyping: false,
  errorMessage: null,
  errorCode: null,

  setUser: (user) => set({ user }),
  setAuthLoading: (authLoading) => set({ authLoading }),
  setMode: (mode) => set({ mode }),
  setUiState: (uiState) => set({ uiState }),
  setQueued: (requestId) =>
    set({
      requestId,
      uiState: 'searching',
      errorMessage: null,
      errorCode: null,
    }),
  setMatched: ({ sessionId, partnerId, isInitiator, uiState }) =>
    set({
      sessionId,
      partnerId,
      isInitiator,
      messages: [],
      partnerTyping: false,
      requestId: null,
      errorMessage: null,
      errorCode: null,
      uiState: uiState ?? 'connected',
    }),
  addMessage: (msg) =>
    set((state) => {
      const exists = state.messages.some(
        (m) =>
          m.id === msg.id ||
          (m.clientMessageId && m.clientMessageId === msg.clientMessageId),
      );
      if (exists) return state;
      return { messages: [...state.messages, msg] };
    }),
  setPartnerTyping: (partnerTyping) => set({ partnerTyping }),
  setError: (errorMessage, errorCode) =>
    set({
      uiState: errorCode === 'REDIS_UNAVAILABLE' ? 'service_recovering' : 'error',
      errorMessage,
      errorCode: errorCode ?? 'INTERNAL_ERROR',
    }),
  clearError: () => set({ errorMessage: null, errorCode: null }),
  resetSession: (nextUiState = 'idle') =>
    set({
      requestId: null,
      sessionId: null,
      partnerId: null,
      isInitiator: false,
      partnerTyping: false,
      uiState: nextUiState,
    }),
}));
