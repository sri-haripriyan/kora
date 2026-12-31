export const API_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, '') || 'http://localhost:4000';

export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL?.replace(/\/$/, '') || API_URL;

export const STUN_URLS = (
  import.meta.env.VITE_STUN_URLS ||
  'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302'
)
  .split(',')
  .map((url: string) => url.trim())
  .filter(Boolean);
