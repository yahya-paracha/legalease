"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import {
  Room,
  RoomEvent,
  Track,
  ConnectionState,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
  type LocalTrackPublication,
} from "livekit-client";
import {
  ShieldCheck,
  Clock,
  User,
  PhoneOff,
  Maximize2,
  Minimize2,
  Loader2,
  AlertTriangle,
  Lock,
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  MonitorOff,
  Volume2,
  Wifi,
  WifiOff,
  LogOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export interface LiveKitConsultationRoomProps {
  serverUrl: string;
  token: string;
  roomName: string;
  consultationId: string;
  appointmentId: string;
  displayName: string;
  role: "citizen" | "lawyer";
  isModerator?: boolean;
  otherPartyName?: string;
  scheduledDurationMinutes: number;
  onEndConsultation: () => Promise<void> | void;
  onLeaveRoom: () => void;
}

function formatDuration(secs: number): string {
  const safe = Math.max(0, Math.floor(secs));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function LiveKitConsultationRoom({
  serverUrl,
  token,
  roomName,
  consultationId,
  appointmentId,
  displayName,
  role,
  isModerator,
  otherPartyName,
  scheduledDurationMinutes,
  onEndConsultation,
  onLeaveRoom,
}: LiveKitConsultationRoomProps) {
  const roomWrapperRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef<Room | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteScreenRef = useRef<HTMLVideoElement>(null);
  const remoteAudioContainerRef = useRef<HTMLDivElement>(null);

  const [connectionState, setConnectionState] = useState<ConnectionState>(
    ConnectionState.Connecting
  );
  const [connectError, setConnectError] = useState<string | null>(null);
  const [mediaWarning, setMediaWarning] = useState<string | null>(null);
  const [audioBlocked, setAudioBlocked] = useState(false);

  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);

  const [otherPartyConnected, setOtherPartyConnected] = useState(false);
  const [remoteDisplayName, setRemoteDisplayName] = useState<string>(
    otherPartyName || (role === "lawyer" ? "Citizen" : "Advocate")
  );
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [hasRemoteScreen, setHasRemoteScreen] = useState(false);
  const [hasLocalVideo, setHasLocalVideo] = useState(false);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [liveDurationSeconds, setLiveDurationSeconds] = useState(0);
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [ending, setEnding] = useState(false);
  const [autoEndingMessage, setAutoEndingMessage] = useState<string | null>(null);
  const hasAutoEndedRef = useRef(false);
  const onEndConsultationRef = useRef(onEndConsultation);
  useEffect(() => {
    onEndConsultationRef.current = onEndConsultation;
  }, [onEndConsultation]);

  const isHostModerator = isModerator ?? role === "lawyer";

  const notifyPresence = useCallback(
    async (eventType: string) => {
      try {
        await fetch(`/api/consultations/${consultationId || appointmentId}/presence`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event_type: eventType,
            role,
            room_name: roomName,
          }),
        });
      } catch {
        // Non-fatal
      }
    },
    [consultationId, appointmentId, role, roomName]
  );

  const attachRemoteTrack = useCallback((track: RemoteTrack) => {
    if (track.kind === Track.Kind.Video) {
      if (track.source === Track.Source.ScreenShare) {
        if (remoteScreenRef.current) {
          track.attach(remoteScreenRef.current);
        }
        setHasRemoteScreen(true);
      } else {
        if (remoteVideoRef.current) {
          track.attach(remoteVideoRef.current);
        }
        setHasRemoteVideo(true);
      }
    } else if (track.kind === Track.Kind.Audio) {
      if (remoteAudioContainerRef.current) {
        const el = track.attach();
        el.setAttribute("data-track-sid", track.sid || "");
        remoteAudioContainerRef.current.appendChild(el);
      }
    }
  }, []);

  const detachRemoteTrack = useCallback((track: RemoteTrack) => {
    track.detach().forEach((el) => {
      if (el.tagName === "AUDIO") {
        el.remove();
      }
    });
    if (track.kind === Track.Kind.Video) {
      if (track.source === Track.Source.ScreenShare) {
        setHasRemoteScreen(false);
      } else {
        setHasRemoteVideo(false);
      }
    }
  }, []);

  const syncLocalVideoPreview = useCallback((room: Room) => {
    const camPub = room.localParticipant.getTrackPublication(Track.Source.Camera);
    const track = camPub?.track;
    if (track && !camPub.isMuted && localVideoRef.current) {
      track.attach(localVideoRef.current);
      setHasLocalVideo(true);
    } else {
      if (track) track.detach();
      setHasLocalVideo(false);
    }
  }, []);

  // Connect to LiveKit Room on VPS
  useEffect(() => {
    let active = true;
    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
      stopLocalTrackOnUnpublish: true,
    });
    roomRef.current = room;

    const handleParticipantConnected = (participant: RemoteParticipant) => {
      if (!active) return;
      setOtherPartyConnected(true);
      if (participant.name) {
        setRemoteDisplayName(participant.name);
      }
      void notifyPresence("both_connected");
    };

    const handleParticipantDisconnected = () => {
      if (!active) return;
      const remaining = room.remoteParticipants.size;
      setOtherPartyConnected(remaining > 0);
      if (remaining === 0) {
        setHasRemoteVideo(false);
        setHasRemoteScreen(false);
      }
      void notifyPresence("participant_disconnected");
    };

    const handleTrackSubscribed = (
      track: RemoteTrack,
      _pub: RemoteTrackPublication,
      participant: RemoteParticipant
    ) => {
      if (!active) return;
      if (participant.name) setRemoteDisplayName(participant.name);
      attachRemoteTrack(track);
    };

    const handleTrackUnsubscribed = (track: RemoteTrack) => {
      if (!active) return;
      detachRemoteTrack(track);
    };

    const handleLocalTrackPublished = (pub: LocalTrackPublication) => {
      if (!active) return;
      if (pub.source === Track.Source.Camera) {
        syncLocalVideoPreview(room);
      } else if (pub.source === Track.Source.ScreenShare) {
        setScreenSharing(true);
      }
    };

    const handleLocalTrackUnpublished = (pub: LocalTrackPublication) => {
      if (!active) return;
      if (pub.source === Track.Source.Camera) {
        setHasLocalVideo(false);
      } else if (pub.source === Track.Source.ScreenShare) {
        setScreenSharing(false);
      }
    };

    const handleConnectionStateChanged = (state: ConnectionState) => {
      if (!active) return;
      setConnectionState(state);
    };

    const handleReconnected = () => {
      if (!active) return;
      setConnectionState(ConnectionState.Connected);
      void notifyPresence("participant_reconnected");
    };

    const handleAudioPlaybackChanged = () => {
      if (!active) return;
      setAudioBlocked(!room.canPlaybackAudio);
    };

    room
      .on(RoomEvent.ParticipantConnected, handleParticipantConnected)
      .on(RoomEvent.ParticipantDisconnected, handleParticipantDisconnected)
      .on(RoomEvent.TrackSubscribed, handleTrackSubscribed)
      .on(RoomEvent.TrackUnsubscribed, handleTrackUnsubscribed)
      .on(RoomEvent.LocalTrackPublished, handleLocalTrackPublished)
      .on(RoomEvent.LocalTrackUnpublished, handleLocalTrackUnpublished)
      .on(RoomEvent.ConnectionStateChanged, handleConnectionStateChanged)
      .on(RoomEvent.Reconnected, handleReconnected)
      .on(RoomEvent.AudioPlaybackStatusChanged, handleAudioPlaybackChanged);

    (async () => {
      try {
        setConnectError(null);
        setConnectionState(ConnectionState.Connecting);
        await room.connect(serverUrl, token);
        if (!active) {
          await room.disconnect();
          return;
        }

        setConnectionState(ConnectionState.Connected);
        setAudioBlocked(!room.canPlaybackAudio);
        void notifyPresence("participant_joined");

        // Attach any participants already in the room
        if (room.remoteParticipants.size > 0) {
          setOtherPartyConnected(true);
          void notifyPresence("both_connected");
          room.remoteParticipants.forEach((p) => {
            if (p.name) setRemoteDisplayName(p.name);
            p.trackPublications.forEach((pub) => {
              if (pub.track) {
                attachRemoteTrack(pub.track as RemoteTrack);
              }
            });
          });
        }

        // Request mic & camera gracefully
        try {
          await room.localParticipant.setMicrophoneEnabled(true);
          setMicEnabled(true);
        } catch {
          setMicEnabled(false);
          setMediaWarning(
            "Microphone permission was denied or no microphone was found. You can enable it using the controls below."
          );
        }

        try {
          await room.localParticipant.setCameraEnabled(true);
          setCamEnabled(true);
          syncLocalVideoPreview(room);
        } catch {
          setCamEnabled(false);
          setHasLocalVideo(false);
          setMediaWarning((prev) =>
            prev
              ? "Camera and microphone permissions were denied or unavailable. Check browser permissions to enable audio/video."
              : "Camera permission was denied or no camera was detected. Audio consultation remains active."
          );
        }
      } catch (err) {
        if (!active) return;
        const msg =
          err instanceof Error
            ? err.message
            : "Unable to connect to the LiveKit video server.";
        setConnectError(msg);
        setConnectionState(ConnectionState.Disconnected);
      }
    })();

    return () => {
      active = false;
      void notifyPresence("participant_left");
      void room.disconnect();
      roomRef.current = null;
    };
  }, [
    serverUrl,
    token,
    notifyPresence,
    attachRemoteTrack,
    detachRemoteTrack,
    syncLocalVideoPreview,
  ]);

  const scheduledDurationSeconds = Math.max(60, scheduledDurationMinutes * 60);

  const triggerAutoEnd = useCallback(
    async (reasonMessage: string) => {
      if (hasAutoEndedRef.current) return;
      hasAutoEndedRef.current = true;
      setAutoEndingMessage(reasonMessage);
      setEnding(true);
      try {
        if (roomRef.current) {
          await roomRef.current.disconnect();
        }
        await notifyPresence("consultation_ended");
        await onEndConsultationRef.current();
      } catch {
        await onEndConsultationRef.current();
      } finally {
        setEnding(false);
      }
    },
    [notifyPresence]
  );

  // Live timer tick while connected — auto-ends when scheduled duration is reached
  useEffect(() => {
    if (connectionState !== ConnectionState.Connected) return;
    const interval = setInterval(() => {
      setLiveDurationSeconds((prev) => {
        const next = prev + 1;
        if (next >= scheduledDurationSeconds) {
          void triggerAutoEnd(
            "Scheduled consultation duration has ended. Concluding session and saving verified duration..."
          );
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [connectionState, scheduledDurationSeconds, triggerAutoEnd]);

  // Poll server consultation status every 5s while in-call to sync timer & detect remote/auto end
  useEffect(() => {
    if (connectionState !== ConnectionState.Connected) return;
    let cancelled = false;

    const syncStatus = async () => {
      try {
        const res = await fetch(
          `/api/consultations/${consultationId || appointmentId}/status`,
          { cache: "no-store" }
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          status?: string;
          liveDurationSeconds?: number;
          remainingScheduledSeconds?: number;
          isTimerRunning?: boolean;
        };
        if (cancelled) return;

        if (typeof data.liveDurationSeconds === "number" && data.liveDurationSeconds > 0) {
          setLiveDurationSeconds((prev) => Math.max(prev, data.liveDurationSeconds!));
        }

        const endedStatuses = [
          "awaiting_confirmation",
          "mutually_confirmed",
          "completed",
          "disputed",
          "cancelled",
        ];

        if (data.status && endedStatuses.includes(data.status)) {
          void triggerAutoEnd(
            "Consultation has ended. Proceeding to two-sided verification..."
          );
          return;
        }

        if (
          typeof data.remainingScheduledSeconds === "number" &&
          data.remainingScheduledSeconds <= 0 &&
          typeof data.liveDurationSeconds === "number" &&
          data.liveDurationSeconds >= scheduledDurationSeconds
        ) {
          void triggerAutoEnd(
            "Scheduled consultation duration has ended. Concluding session..."
          );
        }
      } catch {
        // Non-fatal
      }
    };

    void syncStatus();
    const poll = setInterval(() => {
      void syncStatus();
    }, 5000);

    return () => {
      cancelled = true;
      clearInterval(poll);
    };
  }, [connectionState, consultationId, appointmentId, scheduledDurationSeconds, triggerAutoEnd]);

  const toggleMic = async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      const next = !micEnabled;
      await room.localParticipant.setMicrophoneEnabled(next);
      setMicEnabled(next);
      setMediaWarning(null);
    } catch {
      setMediaWarning("Could not toggle microphone. Please check browser permissions.");
    }
  };

  const toggleCam = async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      const next = !camEnabled;
      await room.localParticipant.setCameraEnabled(next);
      setCamEnabled(next);
      syncLocalVideoPreview(room);
      setMediaWarning(null);
    } catch {
      setMediaWarning("Could not toggle camera. Please check browser permissions.");
    }
  };

  const toggleScreenShare = async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      const next = !screenSharing;
      await room.localParticipant.setScreenShareEnabled(next);
      setScreenSharing(next);
    } catch {
      setScreenSharing(false);
    }
  };

  const unlockAudio = async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      await room.startAudio();
      setAudioBlocked(false);
    } catch {
      // Ignore
    }
  };

  const handleLeaveOnly = async () => {
    if (roomRef.current) {
      await roomRef.current.disconnect();
    }
    onLeaveRoom();
  };

  const handleConfirmEnd = async () => {
    setEnding(true);
    try {
      if (roomRef.current) {
        await roomRef.current.disconnect();
      }
      await notifyPresence("consultation_ended");
      await onEndConsultation();
    } catch {
      await onEndConsultation();
    } finally {
      setEnding(false);
      setShowEndConfirm(false);
    }
  };

  const toggleFullscreen = () => {
    const target = roomWrapperRef.current || document.documentElement;
    if (!document.fullscreenElement) {
      target.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const remainingScheduledSeconds = Math.max(
    0,
    scheduledDurationSeconds - liveDurationSeconds
  );

  const isConnecting = connectionState === ConnectionState.Connecting;
  const isReconnecting = connectionState === ConnectionState.Reconnecting;

  return (
    <div
      ref={roomWrapperRef}
      className="relative flex flex-col h-[750px] w-full rounded-2xl overflow-hidden border border-slate-700 bg-[#0A2843] shadow-2xl"
    >
      {/* Hidden container for remote audio tracks */}
      <div ref={remoteAudioContainerRef} className="hidden" />

      {/* Top Floating Control Bar */}
      <div className="flex items-center justify-between px-4 py-3 bg-[#0A2843]/95 backdrop-blur-md border-b border-white/10 text-white z-10 flex-wrap gap-2">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-full px-2.5 py-1 text-xs font-semibold">
            <ShieldCheck className="size-3.5" />
            <span>LiveKit Encrypted Video</span>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-xs text-white/70">
            <User className="size-3 text-emerald-400" />
            <span>
              {isHostModerator ? "Advocate Host & Moderator" : "Citizen Room"} · {displayName}
            </span>
          </div>

          {connectError ? (
            <Badge className="bg-rose-600 hover:bg-rose-600 text-white text-[11px] gap-1">
              ✕ Connection Failed
            </Badge>
          ) : isConnecting ? (
            <Badge
              variant="outline"
              className="text-sky-300 border-sky-300/40 text-[11px] gap-1"
            >
              ◌ Connecting to Video Server...
            </Badge>
          ) : otherPartyConnected ? (
            <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-[11px] gap-1">
              ● {remoteDisplayName} Connected
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="text-amber-300 border-amber-300/40 text-[11px] gap-1"
            >
              ○ Waiting for {remoteDisplayName}...
            </Badge>
          )}

          {isReconnecting && (
            <Badge className="bg-amber-600 text-white text-[11px] gap-1 animate-pulse">
              <WifiOff className="size-3" /> Reconnecting...
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Consultation Timer */}
          <div className="flex items-center gap-1.5 bg-black/40 border border-white/10 rounded-lg px-2.5 py-1 text-xs font-mono">
            <Clock className="size-3.5 text-emerald-400" />
            <span>{formatDuration(liveDurationSeconds)}</span>
            <span className="text-white/40">/ {scheduledDurationMinutes}m</span>
            {remainingScheduledSeconds < 300 && remainingScheduledSeconds > 0 && (
              <span className="text-amber-400 font-bold ml-1 animate-pulse">
                ({Math.ceil(remainingScheduledSeconds / 60)}m left)
              </span>
            )}
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={toggleFullscreen}
            className="text-white/80 hover:text-white hover:bg-white/10 size-8"
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
          >
            {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </Button>

          <Button
            variant="destructive"
            size="sm"
            onClick={() => setShowEndConfirm(true)}
            className="bg-red-600 hover:bg-red-700 text-white text-xs font-semibold gap-1.5 shadow-sm"
          >
            <PhoneOff className="size-3.5" />
            <span>End Consultation</span>
          </Button>
        </div>
      </div>

      {/* Warning / Autoplay Unlock Banners */}
      {audioBlocked && (
        <div className="flex items-center justify-between gap-3 bg-amber-500/20 border-b border-amber-400/30 px-4 py-2 text-xs text-amber-100">
          <div className="flex items-center gap-2">
            <Volume2 className="size-4 text-amber-300 shrink-0" />
            <span>Browser blocked automatic audio playback. Click to hear the other participant.</span>
          </div>
          <Button
            size="sm"
            onClick={unlockAudio}
            className="h-7 bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-xs"
          >
            Enable Audio
          </Button>
        </div>
      )}

      {autoEndingMessage && (
        <div className="flex items-center justify-center gap-2 bg-emerald-600/25 border-b border-emerald-400/40 px-4 py-2 text-xs text-emerald-100 font-medium">
          <Loader2 className="size-3.5 animate-spin text-emerald-300 shrink-0" />
          <span>{autoEndingMessage}</span>
        </div>
      )}

      {mediaWarning && !connectError && (
        <div className="flex items-center justify-between gap-2 bg-amber-500/15 border-b border-amber-400/25 px-4 py-2 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-3.5 text-amber-400 shrink-0" />
            <span>{mediaWarning}</span>
          </div>
          <button
            type="button"
            onClick={() => setMediaWarning(null)}
            className="text-amber-300 hover:text-white text-[11px] underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Video Stage */}
      <div className="relative flex-1 w-full bg-[#061829] overflow-hidden flex items-center justify-center">
        {/* Connecting State */}
        {isConnecting && !connectError && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#0A2843]/95 text-white">
            <Loader2 className="size-9 animate-spin text-emerald-400" />
            <p className="text-sm font-semibold">Connecting to LiveKit Video Server...</p>
            <p className="text-xs text-white/50 font-mono">{roomName}</p>
          </div>
        )}

        {/* Connection Error State */}
        {connectError && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#0A2843] p-6 text-center text-white">
            <div className="grid size-14 place-items-center rounded-full bg-rose-500/20 text-rose-400">
              <AlertTriangle className="size-7" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h3 className="text-base font-bold">Could Not Connect to LiveKit Server</h3>
              <p className="text-xs text-white/75 leading-relaxed">{connectError}</p>
            </div>
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={handleLeaveOnly}
                className="border-white/20 text-white hover:bg-white/10"
              >
                Return to Lobby
              </Button>
            </div>
          </div>
        )}

        {/* Remote Screen Share (Full Stage when active) */}
        <video
          ref={remoteScreenRef}
          autoPlay
          playsInline
          className={`w-full h-full object-contain bg-black ${hasRemoteScreen ? "block" : "hidden"}`}
        />

        {/* Remote Participant Camera Video */}
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className={
            hasRemoteScreen
              ? "absolute top-4 right-4 w-48 aspect-video rounded-xl border border-white/20 object-cover shadow-xl z-10"
              : `w-full h-full object-cover ${hasRemoteVideo ? "block" : "hidden"}`
          }
        />

        {/* Waiting / Camera Off Placeholder */}
        {!hasRemoteVideo && !hasRemoteScreen && !isConnecting && !connectError && (
          <div className="flex flex-col items-center justify-center gap-3 text-center px-6">
            <div className="grid size-24 place-items-center rounded-full bg-[#0E3558] border-2 border-emerald-400/30 text-emerald-300 shadow-lg">
              <User className="size-11" />
            </div>
            <div>
              <p className="text-base font-semibold text-white">
                {otherPartyConnected
                  ? `${remoteDisplayName} is connected (Camera Off)`
                  : `Waiting for ${remoteDisplayName} to join...`}
              </p>
              <p className="text-xs text-white/55 mt-1 max-w-sm">
                {otherPartyConnected
                  ? "Audio is active. Their video will appear here as soon as they turn on their camera."
                  : "Your encrypted LiveKit room is live. The official consultation timer starts once both participants are connected."}
              </p>
            </div>
          </div>
        )}

        {/* Local Self-View Picture-in-Picture */}
        <div className="absolute bottom-4 right-4 z-10 w-44 sm:w-56 aspect-video rounded-xl overflow-hidden border border-white/20 bg-[#0A2843] shadow-2xl">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover scale-x-[-1] ${hasLocalVideo && camEnabled ? "block" : "hidden"}`}
          />
          {(!hasLocalVideo || !camEnabled) && (
            <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-white/60 text-xs">
              <VideoOff className="size-5 text-white/40" />
              <span>Camera Off</span>
            </div>
          )}
          <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between text-[10px] text-white/90 bg-black/50 backdrop-blur-xs rounded px-2 py-0.5">
            <span className="truncate">You ({role === "lawyer" ? "Advocate" : "Citizen"})</span>
            {!micEnabled && <MicOff className="size-3 text-rose-400 shrink-0 ml-1" />}
          </div>
        </div>
      </div>

      {/* Bottom Media Control Bar */}
      <div className="flex items-center justify-center gap-3 px-4 py-3.5 bg-[#0A2843] border-t border-white/10">
        <Button
          type="button"
          onClick={toggleMic}
          size="icon"
          className={`size-11 rounded-full transition-colors ${
            micEnabled
              ? "bg-white/15 hover:bg-white/25 text-white"
              : "bg-rose-600 hover:bg-rose-700 text-white"
          }`}
          title={micEnabled ? "Mute Microphone" : "Unmute Microphone"}
        >
          {micEnabled ? <Mic className="size-5" /> : <MicOff className="size-5" />}
        </Button>

        <Button
          type="button"
          onClick={toggleCam}
          size="icon"
          className={`size-11 rounded-full transition-colors ${
            camEnabled
              ? "bg-white/15 hover:bg-white/25 text-white"
              : "bg-rose-600 hover:bg-rose-700 text-white"
          }`}
          title={camEnabled ? "Turn Off Camera" : "Turn On Camera"}
        >
          {camEnabled ? <Video className="size-5" /> : <VideoOff className="size-5" />}
        </Button>

        <Button
          type="button"
          onClick={toggleScreenShare}
          size="icon"
          className={`size-11 rounded-full transition-colors ${
            screenSharing
              ? "bg-emerald-600 hover:bg-emerald-700 text-white"
              : "bg-white/15 hover:bg-white/25 text-white"
          }`}
          title={screenSharing ? "Stop Screen Share" : "Share Screen"}
        >
          {screenSharing ? <MonitorOff className="size-5" /> : <MonitorUp className="size-5" />}
        </Button>

        <Button
          type="button"
          onClick={handleLeaveOnly}
          size="icon"
          className="size-11 rounded-full bg-white/10 hover:bg-white/20 text-white/80"
          title="Leave Room Temporarily"
        >
          <LogOut className="size-5" />
        </Button>

        <Button
          type="button"
          onClick={() => setShowEndConfirm(true)}
          className="h-11 rounded-full bg-red-600 hover:bg-red-700 text-white px-5 gap-2 font-semibold text-xs"
          title="End Consultation"
        >
          <PhoneOff className="size-4" />
          <span className="hidden sm:inline">End Call</span>
        </Button>
      </div>

      {/* Footer Legal Verification Notice */}
      <div className="flex items-center justify-between px-4 py-2 bg-[#061B2E] border-t border-white/5 text-[11px] text-white/60">
        <div className="flex items-center gap-1.5">
          <Lock className="size-3 text-emerald-400" />
          <span>
            Encrypted LiveKit WebRTC Session (Qanun-e-Shahadat Order 1984 Legal Privilege)
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1">
            <Wifi className="size-3 text-emerald-400" />
            {connectionState === ConnectionState.Connected ? "Live" : connectionState}
          </span>
          <span className="hidden sm:inline">· Room: {roomName}</span>
        </div>
      </div>

      {/* End Consultation Confirmation Modal */}
      {showEndConfirm && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0A2843] p-6 text-white shadow-2xl">
            <div className="flex items-center gap-3 text-amber-400 mb-3">
              <AlertTriangle className="size-6 shrink-0" />
              <h3 className="text-lg font-bold">End Video Consultation?</h3>
            </div>
            <p className="text-sm text-white/80 leading-relaxed mb-4">
              Ending this consultation will disconnect the LiveKit video call, finalize your
              official connection duration ({formatDuration(liveDurationSeconds)}), and proceed to
              mutual service confirmation.
            </p>
            <div className="flex items-center justify-end gap-3">
              <Button
                variant="outline"
                onClick={() => setShowEndConfirm(false)}
                disabled={ending}
                className="border-white/20 text-white hover:bg-white/10"
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleConfirmEnd}
                disabled={ending}
                className="bg-red-600 hover:bg-red-700 text-white font-semibold"
              >
                {ending ? (
                  <>
                    <Loader2 className="size-4 animate-spin mr-1.5" />
                    Concluding...
                  </>
                ) : (
                  "Yes, End Consultation"
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
