import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  SwitchCamera,
  PhoneOff,
  SkipForward,
  Flag,
  Ban,
  MessageSquare,
  UserRound,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { STUN_URLS } from '@/lib/env';
import { getSocket } from '@/services/socket';
import { useSessionStore } from '@/stores/session-store';

interface WebRtcVideoStageProps {
  sessionId: string;
  isInitiator: boolean;
  onNext: () => void;
  onLeave: () => void;
  onReport: () => void;
  onBlock: () => void;
  onToggleChat: () => void;
  chatOpen: boolean;
}

export function WebRtcVideoStage({
  sessionId,
  isInitiator,
  onNext,
  onLeave,
  onReport,
  onBlock,
  onToggleChat,
  chatOpen,
}: WebRtcVideoStageProps) {
  const { setUiState, setError } = useSessionStore();
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);

  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [iceWarning, setIceWarning] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const socket = getSocket();

    const pc = new RTCPeerConnection({
      iceServers: STUN_URLS.map((urls: string) => ({ urls })),
    });
    pcRef.current = pc;

    const flushIce = async () => {
      while (pendingIceRef.current.length > 0 && pc.remoteDescription) {
        const candidate = pendingIceRef.current.shift();
        if (candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
        }
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && active) {
        socket.emit('webrtc:ice-candidate', {
          sessionId,
          candidate: {
            candidate: event.candidate.candidate,
            sdpMid: event.candidate.sdpMid,
            sdpMLineIndex: event.candidate.sdpMLineIndex,
            usernameFragment: event.candidate.usernameFragment,
          },
        });
      }
    };

    pc.ontrack = (event) => {
      if (!active) return;
      const [remoteStream] = event.streams;
      if (remoteStream && remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
        setHasRemoteStream(true);
        setIceWarning(null);
        setUiState('connected');
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (!active) return;
      const state = pc.iceConnectionState;
      if (state === 'connected' || state === 'completed') {
        setIceWarning(null);
        setUiState('connected');
      } else if (state === 'disconnected') {
        setIceWarning('Peer connection interrupted. Attempting to recover...');
      } else if (state === 'failed') {
        setIceWarning(
          'Direct peer-to-peer connection failed (strict firewall/NAT without TURN). Try skipping to another stranger.',
        );
      }
    };

    const onOffer = async (payload: {
      sessionId: string;
      sdp: { type: 'offer'; sdp: string };
    }) => {
      if (!active || payload.sessionId !== sessionId) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        await flushIce();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (answer.sdp) {
          socket.emit('webrtc:answer', {
            sessionId,
            sdp: { type: 'answer', sdp: answer.sdp },
          });
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to handle WebRTC offer',
        );
      }
    };

    const onAnswer = async (payload: {
      sessionId: string;
      sdp: { type: 'answer'; sdp: string };
    }) => {
      if (!active || payload.sessionId !== sessionId) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        await flushIce();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to handle WebRTC answer',
        );
      }
    };

    const onIceCandidate = async (payload: {
      sessionId: string;
      candidate: RTCIceCandidateInit;
    }) => {
      if (!active || payload.sessionId !== sessionId) return;
      if (pc.remoteDescription) {
        await pc
          .addIceCandidate(new RTCIceCandidate(payload.candidate))
          .catch(() => {});
      } else {
        pendingIceRef.current.push(payload.candidate);
      }
    };

    socket.on('webrtc:offer', onOffer);
    socket.on('webrtc:answer', onAnswer);
    socket.on('webrtc:ice-candidate', onIceCandidate);

    const startMediaAndNegotiate = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: true,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });

        if (isInitiator) {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          if (offer.sdp) {
            socket.emit('webrtc:offer', {
              sessionId,
              sdp: { type: 'offer', sdp: offer.sdp },
            });
          }
        }
      } catch (err) {
        if (!active) return;
        const domErr = err as DOMException;
        if (domErr?.name === 'NotAllowedError') {
          setError('Camera or microphone permission was denied.');
        } else if (domErr?.name === 'NotFoundError') {
          setError('No camera or microphone was found on this device.');
        } else {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to initialize WebRTC media.',
          );
        }
      }
    };

    void startMediaAndNegotiate();

    return () => {
      active = false;
      socket.off('webrtc:offer', onOffer);
      socket.off('webrtc:answer', onAnswer);
      socket.off('webrtc:ice-candidate', onIceCandidate);
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      pc.close();
      pcRef.current = null;
    };
  }, [sessionId, isInitiator, setUiState, setError]);

  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !micEnabled;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setMicEnabled(next);
  };

  const toggleCamera = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !camEnabled;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    setCamEnabled(next);
  };

  const switchCamera = async () => {
    const stream = localStreamRef.current;
    const pc = pcRef.current;
    if (!stream || !pc) return;
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
      });
      const newTrack = newStream.getVideoTracks()[0];
      if (!newTrack) return;

      const sender = pc
        .getSenders()
        .find((s) => s.track?.kind === 'video');
      if (sender) {
        await sender.replaceTrack(newTrack);
      }

      stream.getVideoTracks().forEach((old) => {
        old.stop();
        stream.removeTrack(old);
      });
      stream.addTrack(newTrack);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      setFacingMode(nextFacing);
    } catch {
      // Device may only have one camera
    }
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-black">
      {/* Remote Video */}
      <div className="relative flex-1 overflow-hidden">
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className="h-full w-full object-cover"
        />

        {!hasRemoteStream && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/85 px-4 text-center text-slate-300">
            <UserRound className="h-14 w-14 text-slate-500" />
            <p className="mt-3 text-sm">
              Connecting peer-to-peer WebRTC stream...
            </p>
          </div>
        )}

        {iceWarning && (
          <div className="absolute left-3 right-3 top-3 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-slate-950/90 px-3 py-2 text-xs text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{iceWarning}</span>
          </div>
        )}

        {/* Local Picture-in-Picture Tile */}
        <div className="absolute bottom-3 right-3 h-28 w-20 overflow-hidden rounded-xl border border-white/20 bg-slate-900 shadow-lg sm:h-36 sm:w-28 md:h-40 md:w-32">
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className="h-full w-full object-cover"
          />
          {!camEnabled && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-900/90 text-xs text-slate-400">
              Cam Off
            </div>
          )}
        </div>
      </div>

      {/* Controls Toolbar */}
      <div className="kora-safe-bottom flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-950/95 px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Button
            type="button"
            variant={micEnabled ? 'secondary' : 'danger'}
            size="icon"
            onClick={toggleMic}
            aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
          >
            {micEnabled ? (
              <Mic className="h-4 w-4" />
            ) : (
              <MicOff className="h-4 w-4" />
            )}
          </Button>

          <Button
            type="button"
            variant={camEnabled ? 'secondary' : 'danger'}
            size="icon"
            onClick={toggleCamera}
            aria-label={camEnabled ? 'Disable camera' : 'Enable camera'}
          >
            {camEnabled ? (
              <Video className="h-4 w-4" />
            ) : (
              <VideoOff className="h-4 w-4" />
            )}
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="icon"
            onClick={() => void switchCamera()}
            aria-label="Switch camera"
            className="sm:hidden"
          >
            <SwitchCamera className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <Button
            type="button"
            variant={chatOpen ? 'primary' : 'secondary'}
            size="icon"
            onClick={onToggleChat}
            aria-label="Toggle chat panel"
            className="lg:hidden"
          >
            <MessageSquare className="h-4 w-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onReport}
            aria-label="Report stranger"
          >
            <Flag className="h-4 w-4 text-amber-400" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onBlock}
            aria-label="Block stranger"
          >
            <Ban className="h-4 w-4 text-rose-400" />
          </Button>

          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={onLeave}
            aria-label="Leave call"
          >
            <PhoneOff className="h-4 w-4" />
            <span className="hidden sm:inline">Leave</span>
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onNext}
            aria-label="Next stranger"
          >
            <SkipForward className="h-4 w-4" />
            <span>Next</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
