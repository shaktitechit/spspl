"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Room,
  RoomEvent,
  Track,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
  type Participant,
} from "livekit-client";
import {
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Mic,
  MicOff,
  MonitorUp,
  Minimize2,
  Maximize2,
  User,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { AUDIO_SERVICE_URL, VIDEO_SERVICE_URL } from "@/lib/env";
import { readSessionFromStorage } from "@/utils/authStorage";
import { startIncomingRingtone, startOutgoingRingback } from "@/lib/chatSound";
import { useChat } from "@/hooks/useChat";

type MediaType = "audio" | "video";
type CallMode = "direct" | "group";

interface IncomingCall {
  callId: string;
  conversationId: string;
  mediaType: MediaType;
  mode?: CallMode;
  title?: string;
  initiatorId: string;
  initiatorName: string;
}

interface RemotePeerMedia {
  userId: string;
  userName: string;
  audioTrack?: RemoteTrack;
  videoTrack?: RemoteTrack;
  screenTrack?: RemoteTrack;
}

interface CallContextValue {
  inCall: boolean;
  audioAvailable: boolean;
  videoAvailable: boolean;
  startCall: (
    conversationId: string,
    mediaType: MediaType,
    title?: string,
    mode?: CallMode
  ) => Promise<void>;
}

const CallContext = createContext<CallContextValue | null>(null);

function formatCallDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function TrackVideo({ track, className = "" }: { track: RemoteTrack; className?: string }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [track]);
  return <video ref={ref} autoPlay playsInline className={className} />;
}

function TrackAudio({ track }: { track: RemoteTrack }) {
  const ref = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [track]);
  return <audio ref={ref} autoPlay />;
}

export function CallProvider({ children }: { children: React.ReactNode }) {
  const { socket: chatSocket, currentUserId } = useChat();

  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null);
  const [activeCall, setActiveCall] = useState<{
    callId: string;
    conversationId: string;
    mediaType: MediaType;
    mode: CallMode;
    title: string;
  } | null>(null);

  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [activeSpeakerId, setActiveSpeakerId] = useState<string | null>(null);
  const [remotePeers, setRemotePeers] = useState<Record<string, RemotePeerMedia>>({});
  const [callSeconds, setCallSeconds] = useState(0);
  const [audioAvailable, setAudioAvailable] = useState(false);
  const [videoAvailable, setVideoAvailable] = useState(false);

  const roomRef = useRef<Room | null>(null);
  const localVideoElRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!incomingCall) return;
    return startIncomingRingtone();
  }, [incomingCall]);

  const remoteList = Object.values(remotePeers);
  const remoteCount = remoteList.length;

  useEffect(() => {
    if (!activeCall || remoteCount > 0) return;
    return startOutgoingRingback();
  }, [activeCall, remoteCount]);

  // Live call duration timer once connected with at least 1 peer
  useEffect(() => {
    if (!activeCall || remoteCount === 0) {
      setCallSeconds(0);
      return;
    }
    const timer = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [activeCall, remoteCount]);

  useEffect(() => {
    let active = true;
    const probe = async (healthUrl: string, setter: (v: boolean) => void) => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        const res = await fetch(healthUrl, {
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (active) setter(res.ok);
      } catch {
        if (active) setter(false);
      }
    };
    void probe(`${AUDIO_SERVICE_URL.replace(/\/+$/, "")}/api/audio/health`, setAudioAvailable);
    void probe(`${VIDEO_SERVICE_URL.replace(/\/+$/, "")}/api/video/health`, setVideoAvailable);
    return () => {
      active = false;
    };
  }, []);

  const attachLocalPreview = useCallback(() => {
    const room = roomRef.current;
    const el = localVideoElRef.current;
    if (!room || !el) return;
    const camPub = room.localParticipant.getTrackPublication(Track.Source.Camera);
    if (camPub?.track) {
      camPub.track.attach(el);
    }
  }, []);

  useEffect(() => {
    attachLocalPreview();
  }, [activeCall, camOff, minimized, remoteCount, attachLocalPreview]);

  const cleanupMediaSession = useCallback(() => {
    if (roomRef.current) {
      void roomRef.current.disconnect();
      roomRef.current = null;
    }
    setRemotePeers({});
    setActiveSpeakerId(null);
    setMicMuted(false);
    setCamOff(false);
    setScreenSharing(false);
    setMinimized(false);
    setCallSeconds(0);
    setActiveCall(null);
  }, []);

  const connectToLiveKitRoom = useCallback(
    async (callId: string, mediaType: MediaType) => {
      const authToken = readSessionFromStorage()?.token;
      if (!authToken) throw new Error("Missing auth token");

      const baseUrl = (mediaType === "video" ? VIDEO_SERVICE_URL : AUDIO_SERVICE_URL).replace(
        /\/+$/,
        ""
      );
      const endpoint =
        mediaType === "video"
          ? `${baseUrl}/api/video/rooms/${encodeURIComponent(callId)}/token`
          : `${baseUrl}/api/audio/rooms/${encodeURIComponent(callId)}/token`;

      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to get call token");
      }

      const { token, wsUrl } = (await res.json()) as { token: string; wsUrl: string };

      let targetWsUrl = wsUrl;
      if (typeof window !== "undefined") {
        const host = window.location.hostname;
        const isLocal = host === "localhost" || host === "127.0.0.1";
        if (
          !isLocal &&
          (!targetWsUrl || /^wss?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(targetWsUrl))
        ) {
          const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
          targetWsUrl = `${wsProto}//${window.location.host}/ws/livekit`;
        }
      }

      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
      });
      roomRef.current = room;

      const upsertTrack = (
        participant: RemoteParticipant,
        pub: RemoteTrackPublication,
        track: RemoteTrack | undefined,
        add: boolean
      ) => {
        const uid = participant.identity;
        const uname = participant.name || "Teammate";
        setRemotePeers((prev) => {
          const existing = prev[uid] || { userId: uid, userName: uname };
          const next = { ...existing };

          if (pub.source === Track.Source.ScreenShare) {
            next.screenTrack = add ? track : undefined;
          } else if (pub.kind === Track.Kind.Video) {
            next.videoTrack = add ? track : undefined;
          } else if (pub.kind === Track.Kind.Audio) {
            next.audioTrack = add ? track : undefined;
          }
          return { ...prev, [uid]: next };
        });
      };

      room.on(RoomEvent.TrackSubscribed, (track, pub, participant) => {
        upsertTrack(participant, pub, track, true);
      });

      room.on(RoomEvent.TrackUnsubscribed, (_track, pub, participant) => {
        upsertTrack(participant, pub, undefined, false);
      });

      room.on(RoomEvent.ParticipantConnected, (participant) => {
        setRemotePeers((prev) => ({
          ...prev,
          [participant.identity]: prev[participant.identity] || {
            userId: participant.identity,
            userName: participant.name || "Teammate",
          },
        }));
      });

      room.on(RoomEvent.ParticipantDisconnected, (participant) => {
        setRemotePeers((prev) => {
          const next = { ...prev };
          delete next[participant.identity];
          return next;
        });
      });

      room.on(RoomEvent.ActiveSpeakersChanged, (speakers: Participant[]) => {
        setActiveSpeakerId(speakers[0]?.identity || null);
      });

      await room.connect(targetWsUrl, token);
      await room.localParticipant.setMicrophoneEnabled(true);
      if (mediaType === "video") {
        await room.localParticipant.setCameraEnabled(true);
        attachLocalPreview();
      }
    },
    [attachLocalPreview]
  );

  useEffect(() => {
    if (!chatSocket) return;

    const onIncoming = (payload: IncomingCall) => {
      if (payload.initiatorId === currentUserId) return;
      if (activeCall) {
        chatSocket.emit("call:reject", { callId: payload.callId });
        return;
      }
      setIncomingCall(payload);
    };

    const onEnded = ({ callId, reason }: { callId: string; reason?: string }) => {
      setIncomingCall((prev) => (prev?.callId === callId ? null : prev));
      if (activeCall?.callId === callId) {
        cleanupMediaSession();
        if (reason === "missed") toast.info("Call unanswered");
        else if (reason === "rejected") toast.info("Call declined");
      }
    };

    chatSocket.on("call:incoming", onIncoming);
    chatSocket.on("call:ended", onEnded);

    return () => {
      chatSocket.off("call:incoming", onIncoming);
      chatSocket.off("call:ended", onEnded);
    };
  }, [chatSocket, currentUserId, activeCall, cleanupMediaSession]);

  const startCall = useCallback(
    async (
      conversationId: string,
      mediaType: MediaType,
      title = "Call",
      mode: CallMode = "direct"
    ) => {
      if (!chatSocket?.connected) {
        toast.error("Chat socket disconnected");
        return;
      }
      if (activeCall) {
        toast.error("Already in an active call");
        return;
      }

      const res = await new Promise<{ ok: boolean; callId?: string; error?: string }>((resolve) => {
        chatSocket.emit("call:start", { conversationId, mediaType, mode, title }, resolve);
      });

      if (!res.ok || !res.callId) {
        toast.error(res.error || "Unable to start call");
        return;
      }

      setActiveCall({ callId: res.callId, conversationId, mediaType, mode, title });
      try {
        await connectToLiveKitRoom(res.callId, mediaType);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to join call");
        chatSocket.emit("call:end", { callId: res.callId });
        cleanupMediaSession();
      }
    },
    [chatSocket, activeCall, connectToLiveKitRoom, cleanupMediaSession]
  );

  const acceptIncomingCall = async () => {
    if (!incomingCall || !chatSocket) return;
    const call = incomingCall;
    setIncomingCall(null);

    const res = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      chatSocket.emit("call:accept", { callId: call.callId }, resolve);
    });

    if (!res.ok) {
      toast.error(res.error || "Call is no longer active");
      return;
    }

    const mode: CallMode = call.mode === "group" ? "group" : "direct";
    setActiveCall({
      callId: call.callId,
      conversationId: call.conversationId,
      mediaType: call.mediaType,
      mode,
      title: mode === "group" && call.title ? call.title : call.initiatorName,
    });

    try {
      await connectToLiveKitRoom(call.callId, call.mediaType);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to join call");
      chatSocket.emit("call:end", { callId: call.callId });
      cleanupMediaSession();
    }
  };

  const rejectIncomingCall = () => {
    if (!incomingCall || !chatSocket) return;
    chatSocket.emit("call:reject", { callId: incomingCall.callId });
    setIncomingCall(null);
  };

  const hangUp = () => {
    if (activeCall && chatSocket) {
      chatSocket.emit("call:end", { callId: activeCall.callId });
    }
    cleanupMediaSession();
  };

  const toggleMic = async () => {
    const room = roomRef.current;
    if (!room) return;
    const nextMuted = !micMuted;
    await room.localParticipant.setMicrophoneEnabled(!nextMuted);
    setMicMuted(nextMuted);
  };

  const toggleCam = async () => {
    const room = roomRef.current;
    if (!room) return;
    const nextOff = !camOff;
    await room.localParticipant.setCameraEnabled(!nextOff);
    setCamOff(nextOff);
    if (!nextOff) attachLocalPreview();
  };

  const toggleScreenShare = async () => {
    const room = roomRef.current;
    if (!room || activeCall?.mediaType !== "video") return;
    const nextShare = !screenSharing;
    try {
      await room.localParticipant.setScreenShareEnabled(nextShare);
      setScreenSharing(nextShare);
    } catch {
      toast.error("Screen share cancelled");
    }
  };

  const value = useMemo<CallContextValue>(
    () => ({
      inCall: Boolean(activeCall),
      audioAvailable,
      videoAvailable,
      startCall,
    }),
    [activeCall, audioAvailable, videoAvailable, startCall]
  );

  const isGroupUI = activeCall ? activeCall.mode === "group" || remoteList.length > 1 : false;
  const screenPeer = remoteList.find((p) => Boolean(p.screenTrack));
  const statusLabel =
    remoteCount === 0 ? "Calling…" : formatCallDuration(callSeconds);

  return (
    <CallContext.Provider value={value}>
      {children}

      {/* Hidden audio elements for remote peers */}
      {remoteList.map(
        (peer) =>
          peer.audioTrack && <TrackAudio key={`aud-${peer.userId}`} track={peer.audioTrack} />
      )}

      {/* Incoming Call Modal */}
      {incomingCall && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xs rounded-2xl border border-border bg-card p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-primary/15 text-primary animate-pulse">
              {incomingCall.mediaType === "video" ? (
                <Video className="h-6 w-6" />
              ) : incomingCall.mode === "group" ? (
                <Users className="h-6 w-6" />
              ) : (
                <Phone className="h-6 w-6" />
              )}
            </div>
            <h4 className="text-base font-bold text-foreground">
              {incomingCall.mode === "group" && incomingCall.title
                ? incomingCall.title
                : incomingCall.initiatorName}
            </h4>
            <p className="mt-1 text-xs text-muted">
              {incomingCall.mode === "group"
                ? `${incomingCall.initiatorName} started a group ${incomingCall.mediaType} call…`
                : `Incoming ${incomingCall.mediaType} call…`}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                type="button"
                onClick={rejectIncomingCall}
                className="flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-600"
              >
                <PhoneOff className="h-4 w-4" />
                Decline
              </button>
              <button
                type="button"
                onClick={() => void acceptIncomingCall()}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-600"
              >
                <Phone className="h-4 w-4" />
                Accept
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Call Overlay */}
      {activeCall && (
        <div
          className={
            minimized || activeCall.mediaType === "audio"
              ? "fixed bottom-20 right-4 z-40 w-80 rounded-2xl border border-border bg-card p-4 shadow-2xl lg:bottom-6"
              : "fixed inset-4 z-40 flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
          }
        >
          <div className="flex items-center justify-between border-b border-border px-1 pb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                {isGroupUI ? <Users className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-foreground">{activeCall.title}</p>
                <p className="text-[10px] font-medium text-emerald-500">
                  {statusLabel}
                  {isGroupUI ? ` • ${remoteCount + 1} in call` : ""}
                </p>
              </div>
            </div>
            {activeCall.mediaType === "video" && (
              <button
                type="button"
                onClick={() => setMinimized((m) => !m)}
                className="rounded-lg p-1 text-muted hover:bg-surface-muted hover:text-foreground"
                title={minimized ? "Expand" : "Minimize"}
              >
                {minimized ? (
                  <Maximize2 className="h-4 w-4" />
                ) : (
                  <Minimize2 className="h-4 w-4" />
                )}
              </button>
            )}
          </div>

          {/* 1:1 Audio Call Interface */}
          {activeCall.mediaType === "audio" && !isGroupUI && (
            <div className="my-4 flex flex-col items-center text-center">
              <div
                className={`mb-2 flex h-16 w-16 items-center justify-center rounded-full bg-primary/15 text-primary transition ${
                  remoteList[0] && activeSpeakerId === remoteList[0].userId
                    ? "ring-4 ring-emerald-500/60"
                    : ""
                }`}
              >
                <User className="h-7 w-7" />
              </div>
              <p className="text-sm font-bold text-foreground">
                {remoteList[0]?.userName || activeCall.title}
              </p>
              <p className="text-xs text-muted">{statusLabel}</p>
            </div>
          )}

          {/* 1:N Group Audio Call Interface */}
          {activeCall.mediaType === "audio" && isGroupUI && (
            <div className="my-3 max-h-44 overflow-y-auto space-y-1.5">
              {remoteList.length === 0 ? (
                <p className="py-3 text-center text-xs text-muted">
                  Waiting for group members to join…
                </p>
              ) : (
                remoteList.map((p) => (
                  <div
                    key={p.userId}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                      activeSpeakerId === p.userId
                        ? "border-emerald-500 bg-emerald-500/15 text-emerald-500 font-semibold"
                        : "border-border bg-surface-muted text-foreground"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <User className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{p.userName}</span>
                    </div>
                    {activeSpeakerId === p.userId && (
                      <span className="text-[10px] font-bold uppercase">Speaking</span>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* 1:1 Video Call Interface (Full-stage remote + Corner PiP Self-View) */}
          {activeCall.mediaType === "video" && !minimized && !isGroupUI && (
            <div className="relative flex-1 overflow-hidden bg-zinc-950">
              {screenPeer?.screenTrack ? (
                <TrackVideo
                  track={screenPeer.screenTrack}
                  className="h-full w-full object-contain"
                />
              ) : remoteList[0]?.videoTrack ? (
                <TrackVideo
                  track={remoteList[0].videoTrack}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center text-center text-zinc-400">
                  <div className="mb-3 flex h-20 w-20 items-center justify-center rounded-full bg-zinc-800">
                    <User className="h-10 w-10 text-zinc-400" />
                  </div>
                  <p className="text-sm font-semibold text-white">
                    {remoteList[0]?.userName || activeCall.title}
                  </p>
                  <p className="mt-1 text-xs text-zinc-400">
                    {remoteCount === 0 ? "Ringing…" : "Camera is off"}
                  </p>
                </div>
              )}

              {/* Corner PiP Self-View */}
              <div className="absolute bottom-4 right-4 h-28 w-40 overflow-hidden rounded-xl border border-white/20 bg-zinc-900 shadow-2xl sm:h-36 sm:w-52">
                {camOff ? (
                  <div className="flex h-full w-full items-center justify-center text-xs text-zinc-400">
                    Camera Off
                  </div>
                ) : (
                  <video
                    ref={localVideoElRef}
                    autoPlay
                    muted
                    playsInline
                    className="h-full w-full object-cover"
                  />
                )}
                <span className="absolute bottom-1.5 left-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  You {micMuted ? "(Muted)" : ""}
                </span>
              </div>
            </div>
          )}

          {/* 1:N Group Video Call Interface (Responsive Grid + Screen Share Spotlight) */}
          {activeCall.mediaType === "video" && !minimized && isGroupUI && (
            <div className="flex flex-1 flex-col gap-3 overflow-auto bg-zinc-950 p-3">
              {screenPeer?.screenTrack && (
                <div className="relative h-[55%] min-h-[240px] w-full overflow-hidden rounded-xl bg-zinc-900">
                  <TrackVideo
                    track={screenPeer.screenTrack}
                    className="h-full w-full object-contain"
                  />
                  <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">
                    {screenPeer.userName} (Presenting)
                  </span>
                </div>
              )}

              <div
                className={`grid flex-1 gap-3 ${
                  remoteCount + 1 <= 2
                    ? "grid-cols-1 sm:grid-cols-2"
                    : remoteCount + 1 <= 4
                      ? "grid-cols-2"
                      : "grid-cols-2 lg:grid-cols-3"
                }`}
              >
                {/* Local tile */}
                <div className="relative flex min-h-[180px] items-center justify-center overflow-hidden rounded-xl bg-zinc-900">
                  {camOff ? (
                    <User className="h-10 w-10 text-zinc-500" />
                  ) : (
                    <video
                      ref={localVideoElRef}
                      autoPlay
                      muted
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  )}
                  <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">
                    You {micMuted ? "(Muted)" : ""}
                  </span>
                </div>

                {/* Remote tiles */}
                {remoteList.map((peer) => (
                  <div
                    key={peer.userId}
                    className={`relative flex min-h-[180px] items-center justify-center overflow-hidden rounded-xl bg-zinc-900 ${
                      activeSpeakerId === peer.userId ? "ring-2 ring-emerald-500" : ""
                    }`}
                  >
                    {peer.videoTrack ? (
                      <TrackVideo
                        track={peer.videoTrack}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-zinc-400">
                        <User className="h-10 w-10 text-zinc-500" />
                        <span className="text-xs">{peer.userName}</span>
                      </div>
                    )}
                    <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">
                      {peer.userName}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Controls */}
          <div className="mt-2.5 flex items-center justify-center gap-2.5 px-2 pb-2 pt-1">
            <button
              type="button"
              onClick={() => void toggleMic()}
              className={`rounded-xl p-2.5 transition ${
                micMuted
                  ? "bg-rose-500/20 text-rose-500"
                  : "bg-surface-muted text-foreground hover:opacity-85"
              }`}
              title={micMuted ? "Unmute" : "Mute"}
            >
              {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            {activeCall.mediaType === "video" && (
              <>
                <button
                  type="button"
                  onClick={() => void toggleCam()}
                  className={`rounded-xl p-2.5 transition ${
                    camOff
                      ? "bg-rose-500/20 text-rose-500"
                      : "bg-surface-muted text-foreground hover:opacity-85"
                  }`}
                  title={camOff ? "Turn camera on" : "Turn camera off"}
                >
                  {camOff ? <VideoOff className="h-4 w-4" /> : <Video className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => void toggleScreenShare()}
                  className={`rounded-xl p-2.5 transition ${
                    screenSharing
                      ? "bg-primary text-white"
                      : "bg-surface-muted text-foreground hover:opacity-85"
                  }`}
                  title="Share screen"
                >
                  <MonitorUp className="h-4 w-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={hangUp}
              className="rounded-xl bg-rose-500 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-600"
              title="End call"
            >
              <PhoneOff className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </CallContext.Provider>
  );
}

export function useCall() {
  const ctx = useContext(CallContext);
  if (!ctx) throw new Error("useCall must be used within CallProvider");
  return ctx;
}
