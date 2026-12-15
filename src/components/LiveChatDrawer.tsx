import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Headphones,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  PhoneOff,
  Receipt,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useTelemetry } from '../context/TelemetryContext';
import { useSaaS } from '../context/SaaSContext';
import { FeatureGate } from './DataViews';
import {
  deleteLiveFloorMessageFromFirestore,
  postLiveFloorMessageToFirestore,
  subscribeToLiveFloorMessages,
} from '../firebase/firebaseClient';
import {
  CHAT_ASSET_CHANNELS,
  ChatAssetChannel,
  FloorChatMessage,
  LIVE_CHAT_COOLDOWN_MS,
  LIVE_CHAT_MAX_CHARS,
  buildInitialPaperSimMessages,
  canDeleteFloorMessage,
  createPaperSimTickMessage,
  filterFloorMessagesByChannel,
  formatTradeSlipCard,
  inferChannelFromTicker,
  validateChatDraft,
} from '../utils/liveChatHelpers';
import { kryptSecureFetch } from '../lib/botctlClient';
import { emitGlobalToast } from './ToastProvider';
import type { KryptThemeMode } from '../simulation/engine';

export type LiveChatDrawerTab = 'floor' | 'voice';

export interface LiveChatDrawerProps {
  open: boolean;
  onClose: () => void;
  themeMode: KryptThemeMode;
  onOpenControlCenter?: () => void;
  onUnreadChange?: (count: number) => void;
}

interface VoiceTranscriptItem {
  id: string;
  speaker: 'you' | 'copilot' | 'system';
  text: string;
  tsLabel: string;
}

const VOICE_MAX_SESSION_SEC = 180; // 3-minute idle/active auto-disconnect safety timer

function encodeFloat32ToPcm16Base64(float32: Float32Array): string {
  const pcm16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i += 1) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    pcm16[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function decodePcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const pcm16 = new Int16Array(bytes.buffer, 0, Math.floor(bytes.byteLength / 2));
  const out = new Float32Array(pcm16.length);
  for (let i = 0; i < pcm16.length; i += 1) {
    out[i] = pcm16[i] / 32768;
  }
  return out;
}

function computeRmsLevel(samples: Float32Array): number {
  if (!samples.length) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    sum += samples[i] * samples[i];
  }
  return Math.min(1, Math.sqrt(sum / samples.length) * 4.5);
}

function formatClockTime(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '--:--';
  }
}

function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const LiveChatDrawer: React.FC<LiveChatDrawerProps> = ({
  open,
  onClose,
  themeMode,
  onOpenControlCenter,
  onUnreadChange,
}) => {
  const telemetry = useTelemetry();
  const saas = useSaaS();

  const isLight = themeMode === 'light';
  const isLiveMode = telemetry.kalshiVerified;

  // Two clean tabs: Floor Chat + Voice Co-Pilot (gemini-4-live)
  const [activeTab, setActiveTab] = useState<LiveChatDrawerTab>('floor');

  // =========================================================================
  // TAB 1: FLOOR CHAT STATE (Strict separation: Live Firestore vs Paper Sim)
  // =========================================================================
  const [activeChannel, setActiveChannel] = useState<ChatAssetChannel>('ALL');
  const [liveMessages, setLiveMessages] = useState<FloorChatMessage[]>([]);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [paperMessages, setPaperMessages] = useState<FloorChatMessage[]>(() =>
    buildInitialPaperSimMessages(telemetry.markets)
  );
  const [draftText, setDraftText] = useState('');
  const [attachTradeSlip, setAttachTradeSlip] = useState(false);
  const [sending, setSending] = useState(false);
  const [lastSentAtMs, setLastSentAtMs] = useState(0);
  const [cooldownLeftSec, setCooldownLeftSec] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const simTickCounterRef = useRef(0);
  const seenLiveMsgIdsRef = useRef<Set<string>>(new Set());
  const floorEndRef = useRef<HTMLDivElement | null>(null);
  const openRef = useRef(open);
  const haltedRef = useRef(telemetry.executionHalted);
  const sendingLockRef = useRef(false);
  const lastSendTapMsRef = useRef(0);
  openRef.current = open;
  haltedRef.current = telemetry.executionHalted;

  // Latest verified trade/position for optional opt-in "Share Last Trade" chip
  const latestTradeSlipText = useMemo(() => {
    const latestOpen = telemetry.openPositions[0];
    if (latestOpen) {
      return formatTradeSlipCard({
        ticker: latestOpen.ticker,
        side: latestOpen.side,
        qty: latestOpen.qty,
        priceCents: latestOpen.avgEntryCents,
      });
    }
    const latestSettled = telemetry.settledTrades[0];
    if (latestSettled) {
      const settledSide: 'YES' | 'NO' =
        String(latestSettled.side || 'YES').toUpperCase() === 'NO' ? 'NO' : 'YES';
      return formatTradeSlipCard({
        ticker: latestSettled.ticker || latestSettled.market || 'KXBTC15M',
        side: settledSide,
        qty: Math.max(1, Math.round(Number(latestSettled.count || 1))),
        priceCents: Math.max(
          1,
          Math.min(99, Math.round(Number(latestSettled.entry_price_cents ?? latestSettled.price_cents ?? 50)))
        ),
        pnlUsd: typeof latestSettled.pnl === 'number' ? latestSettled.pnl : undefined,
      });
    }
    return '';
  }, [telemetry.openPositions, telemetry.settledTrades]);

  // Live Mode Firestore real-time listener (ZERO seeded or simulated messages)
  useEffect(() => {
    if (!isLiveMode) {
      setLiveError(null);
      seenLiveMsgIdsRef.current.clear();
      return;
    }
    let firstLoad = true;
    const unsub = subscribeToLiveFloorMessages(
      (records) => {
        setLiveError(null);
        let newlyArrived = 0;
        for (const r of records) {
          if (!seenLiveMsgIdsRef.current.has(r.id)) {
            seenLiveMsgIdsRef.current.add(r.id);
            if (!firstLoad) newlyArrived += 1;
          }
        }
        firstLoad = false;
        setLiveMessages(records.map((r) => ({ ...r, isSim: false })));
        if (!openRef.current && newlyArrived > 0) {
          setUnreadCount((c) => Math.min(99, c + newlyArrived));
        }
      },
      (err) => {
        setLiveError(
          err.message.includes('permission')
            ? 'Live Floor read paused — refresh or sign in.'
            : 'Unable to sync Live Floor right now.'
        );
      }
    );
    return () => unsub();
  }, [isLiveMode]);

  // Paper Mode realistic simulated pit reacting to live 15m market ticks
  const marketsRef = useRef(telemetry.markets);
  marketsRef.current = telemetry.markets;

  useEffect(() => {
    if (isLiveMode) return;
    const interval = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (haltedRef.current) return;
      simTickCounterRef.current += 1;
      const nextMsg = createPaperSimTickMessage(
        marketsRef.current,
        simTickCounterRef.current,
        Date.now()
      );
      setPaperMessages((prev) => [...prev.slice(-49), nextMsg]);
      if (!openRef.current) {
        setUnreadCount((c) => Math.min(5, c + 1));
      }
    }, 45_000);
    return () => window.clearInterval(interval);
  }, [isLiveMode]);

  // Reset unread badge when drawer opens
  useEffect(() => {
    if (open) {
      setUnreadCount(0);
    }
  }, [open]);

  useEffect(() => {
    if (onUnreadChange) onUnreadChange(unreadCount);
  }, [unreadCount, onUnreadChange]);

  // Cooldown countdown ticker (3 seconds between sends)
  useEffect(() => {
    if (!lastSentAtMs) {
      setCooldownLeftSec(0);
      return;
    }
    const tick = () => {
      const remaining = LIVE_CHAT_COOLDOWN_MS - (Date.now() - lastSentAtMs);
      if (remaining <= 0) {
        setCooldownLeftSec(0);
      } else {
        setCooldownLeftSec(Math.ceil(remaining / 1000));
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [lastSentAtMs]);

  const activeMessages = isLiveMode ? liveMessages : paperMessages;
  const visibleMessages = useMemo(
    () => filterFloorMessagesByChannel(activeMessages, activeChannel),
    [activeMessages, activeChannel]
  );

  useEffect(() => {
    if (open && activeTab === 'floor') {
      floorEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [visibleMessages.length, open, activeTab]);

  const currentUid = saas.user?.id || (isLiveMode ? null : 'paper_local_trader');
  const currentDisplayName =
    saas.user?.displayName ||
    saas.user?.email?.split('@')[0] ||
    (isLiveMode ? 'Trader' : 'You (Paper)');
  const canSendInLive = Boolean(saas.authenticated || saas.serverAuthenticated);

  const handleSendFloorMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const nowMs = Date.now();
    if (sending || sendingLockRef.current || nowMs - lastSendTapMsRef.current < 400) return;

    if (isLiveMode && !canSendInLive) {
      saas.openAuthModal();
      return;
    }

    const validation = validateChatDraft({
      text: draftText.slice(0, LIVE_CHAT_MAX_CHARS),
      nowMs,
      lastSentAtMs,
    });
    if (!validation.ok && 'error' in validation) {
      emitGlobalToast({
        kind: 'warning',
        title: 'Message Check',
        message: validation.error,
      });
      return;
    }

    sendingLockRef.current = true;
    lastSendTapMsRef.current = nowMs;

    const slipToSend = attachTradeSlip && latestTradeSlipText ? latestTradeSlipText : '';
    const derivedChannel: ChatAssetChannel =
      activeChannel !== 'ALL'
        ? activeChannel
        : slipToSend
          ? inferChannelFromTicker(slipToSend)
          : 'ALL';

    if (isLiveMode) {
      setSending(true);
      try {
        await postLiveFloorMessageToFirestore({
          displayName: currentDisplayName,
          channel: derivedChannel,
          text: validation.text,
          tradeSlip: slipToSend,
        });
        setDraftText('');
        setAttachTradeSlip(false);
        setLastSentAtMs(Date.now());
      } catch (err) {
        emitGlobalToast({
          kind: 'error',
          title: 'Live Floor Post Failed',
          message:
            err instanceof Error
              ? err.message
              : 'Sign in with Firebase Auth to post on the Live Floor.',
        });
      } finally {
        setSending(false);
        sendingLockRef.current = false;
      }
      return;
    }

    // Paper Mode — strictly local simulated channel (NEVER touches Live Firestore)
    try {
      const paperMsg: FloorChatMessage = {
        id: `paper_user_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
        uid: currentUid || 'paper_local_trader',
        displayName: currentDisplayName,
        channel: derivedChannel,
        text: validation.text,
        tradeSlip: slipToSend,
        createdAtMs: nowMs,
        isSim: false,
      };
      setPaperMessages((prev) => [...prev.slice(-59), paperMsg]);
      setDraftText('');
      setAttachTradeSlip(false);
      setLastSentAtMs(nowMs);
    } finally {
      window.setTimeout(() => {
        sendingLockRef.current = false;
      }, 350);
    }
  };

  const handleDeleteMessage = async (msg: FloorChatMessage) => {
    if (isLiveMode) {
      try {
        await deleteLiveFloorMessageFromFirestore(msg.id);
        emitGlobalToast({
          kind: 'info',
          title: 'Message Deleted',
          message: 'Removed message from Live Floor.',
        });
      } catch (err) {
        emitGlobalToast({
          kind: 'error',
          title: 'Delete Blocked',
          message:
            err instanceof Error ? err.message : 'Unable to delete this message.',
        });
      }
    } else {
      setPaperMessages((prev) => prev.filter((item) => item.id !== msg.id));
    }
  };

  // =========================================================================
  // TAB 2: QUORUM LIVE VOICE CO-PILOT (gemini-4-live via server WS bridge)
  // =========================================================================
  const [voiceTicker, setVoiceTicker] = useState<string>('KXBTC15M');
  const [voiceStatus, setVoiceStatus] = useState<
    'idle' | 'connecting' | 'live' | 'error'
  >('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [remainingSec, setRemainingSec] = useState(VOICE_MAX_SESSION_SEC);
  const [audioLevel, setAudioLevel] = useState(0);
  const [modelSpeaking, setModelSpeaking] = useState(false);
  const [spendGuardLabel, setSpendGuardLabel] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<VoiceTranscriptItem[]>([]);

  // Refs used inside audio/timer callbacks to avoid stale closures
  const wsRef = useRef<WebSocket | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenTimerRef = useRef<number | null>(null);
  const screenVideoElRef = useRef<HTMLVideoElement | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeOutputSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const micMutedRef = useRef(false);
  micMutedRef.current = micMuted;
  const lastActivityMsRef = useRef<number>(Date.now());
  const countdownTimerRef = useRef<number | null>(null);
  const voiceTranscriptEndRef = useRef<HTMLDivElement | null>(null);

  const selectedVoiceMarket = useMemo(() => {
    return (
      telemetry.markets.find(
        (m) => m.seriesTicker === voiceTicker || m.ticker.startsWith(voiceTicker)
      ) ||
      telemetry.markets[0] ||
      null
    );
  }, [telemetry.markets, voiceTicker]);

  const buildLiveVoiceContextPayload = useCallback(() => {
    const m = selectedVoiceMarket;
    const openSummary =
      telemetry.openPositions.length > 0
        ? telemetry.openPositions
            .slice(0, 4)
            .map((p) => `${p.ticker} ${p.side} ${p.qty}x @ ${p.avgEntryCents}¢ (mark ${p.currentMarkCents}¢)`)
            .join('; ')
        : 'None';
    const yesCount = telemetry.councilSummary.yesCount;
    const voteStr = telemetry.councilSummary.approved
      ? `APPROVE (${yesCount}/6 YES)`
      : `HOLD / VETO (${yesCount}/6 YES)`;
    const confPct = Math.round((Math.max(yesCount, 6 - yesCount) / 6) * 100);
    return {
      activeTicker: m?.ticker || voiceTicker,
      yesAskCents: m?.yesAskCents ?? 54,
      noAskCents: m?.noAskCents ?? 46,
      councilVote: voteStr,
      councilConfidencePct: confPct,
      cashUsd: telemetry.cashUsd,
      equityUsd: telemetry.equityUsd,
      stopFloorUsd: telemetry.stopFloorUsd,
      ledgerMode: telemetry.ledgerMode,
      openPositionsSummary: openSummary,
    };
  }, [
    selectedVoiceMarket,
    voiceTicker,
    telemetry.openPositions,
    telemetry.councilSummary,
    telemetry.cashUsd,
    telemetry.equityUsd,
    telemetry.stopFloorUsd,
    telemetry.ledgerMode,
  ]);

  const stopQueuedOutputAudio = useCallback(() => {
    for (const src of activeOutputSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore already stopped
      }
    }
    activeOutputSourcesRef.current.clear();
    if (outputAudioCtxRef.current) {
      nextPlayTimeRef.current = outputAudioCtxRef.current.currentTime;
    } else {
      nextPlayTimeRef.current = 0;
    }
    setModelSpeaking(false);
  }, []);

  const stopScreenShare = useCallback(() => {
    if (screenTimerRef.current !== null) {
      window.clearInterval(screenTimerRef.current);
      screenTimerRef.current = null;
    }
    if (screenStreamRef.current) {
      for (const track of screenStreamRef.current.getTracks()) {
        track.stop();
      }
      screenStreamRef.current = null;
    }
    if (screenVideoElRef.current) {
      screenVideoElRef.current.srcObject = null;
      screenVideoElRef.current = null;
    }
    setScreenSharing(false);
  }, []);

  const endLiveVoiceCall = useCallback(
    (reasonNote?: string) => {
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
      }
      stopScreenShare();
      stopQueuedOutputAudio();

      if (processorRef.current) {
        try {
          processorRef.current.disconnect();
        } catch {
          // ignore
        }
        processorRef.current = null;
      }
      if (micStreamRef.current) {
        for (const track of micStreamRef.current.getTracks()) {
          track.stop();
        }
        micStreamRef.current = null;
      }
      if (inputAudioCtxRef.current) {
        void inputAudioCtxRef.current.close().catch(() => {});
        inputAudioCtxRef.current = null;
      }
      if (outputAudioCtxRef.current) {
        void outputAudioCtxRef.current.close().catch(() => {});
        outputAudioCtxRef.current = null;
      }
      if (wsRef.current) {
        try {
          if (wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ end: true }));
          }
          wsRef.current.close(1000, 'Ended by user');
        } catch {
          // ignore
        }
        wsRef.current = null;
      }

      setAudioLevel(0);
      setModelSpeaking(false);
      setMicMuted(false);
      setVoiceStatus('idle');
      setRemainingSec(VOICE_MAX_SESSION_SEC);

      if (reasonNote) {
        setTranscripts((prev) => [
          ...prev.slice(-30),
          {
            id: `sys_${Date.now()}`,
            speaker: 'system',
            text: reasonNote,
            tsLabel: formatClockTime(Date.now()),
          },
        ]);
      }
    },
    [stopQueuedOutputAudio, stopScreenShare]
  );

  // Clean up voice session if component unmounts or Local-Only AI mode turns ON
  useEffect(() => {
    if (telemetry.localOnlyAiMode && voiceStatus !== 'idle') {
      endLiveVoiceCall('Paused because $0.00 Local-Only AI Mode was enabled.');
    }
  }, [telemetry.localOnlyAiMode, voiceStatus, endLiveVoiceCall]);

  // Clean up voice session immediately when drawer closes or navigates away so MediaStream tracks stop cleanly
  useEffect(() => {
    if (!open && (voiceStatus !== 'idle' || micStreamRef.current || screenStreamRef.current)) {
      endLiveVoiceCall();
    }
  }, [open, voiceStatus, endLiveVoiceCall]);

  useEffect(() => {
    return () => {
      endLiveVoiceCall();
    };
  }, [endLiveVoiceCall]);

  // Push live context updates while voice session is active when ticker/equity changes
  useEffect(() => {
    if (voiceStatus !== 'live' || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      return;
    }
    try {
      wsRef.current.send(
        JSON.stringify({
          contextUpdate: buildLiveVoiceContextPayload(),
        })
      );
    } catch {
      // ignore transient ws error
    }
  }, [voiceStatus, voiceTicker, telemetry.cashUsd, telemetry.equityUsd, buildLiveVoiceContextPayload]);

  useEffect(() => {
    if (open && activeTab === 'voice') {
      voiceTranscriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [transcripts.length, open, activeTab]);

  const scheduleOutputPcm24k = useCallback((base64Pcm: string) => {
    const ctx = outputAudioCtxRef.current;
    if (!ctx) return;
    try {
      const floatSamples = decodePcm16Base64ToFloat32(base64Pcm);
      if (!floatSamples.length) return;
      const buffer = ctx.createBuffer(1, floatSamples.length, 24000);
      buffer.copyToChannel(new Float32Array(floatSamples), 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);

      const startAt = Math.max(ctx.currentTime + 0.015, nextPlayTimeRef.current);
      source.start(startAt);
      nextPlayTimeRef.current = startAt + buffer.duration;
      activeOutputSourcesRef.current.add(source);
      setModelSpeaking(true);
      setAudioLevel(Math.max(0.25, computeRmsLevel(floatSamples)));

      source.onended = () => {
        activeOutputSourcesRef.current.delete(source);
        if (activeOutputSourcesRef.current.size === 0) {
          setModelSpeaking(false);
        }
      };
    } catch {
      // ignore audio decode hiccup
    }
  }, []);

  const handleStartLiveVoice = async () => {
    if (telemetry.localOnlyAiMode) return;
    if (voiceStatus === 'connecting' || voiceStatus === 'live') return;

    setVoiceError(null);
    setVoiceStatus('connecting');
    lastActivityMsRef.current = Date.now();

    try {
      // 1) Request short-lived server session token (protected by auth + rate limit + $1.00/day spendGuard)
      const sessionRes = await kryptSecureFetch('/api/live-voice/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context: buildLiveVoiceContextPayload(),
        }),
      });
      const sessionJson = (await sessionRes.json().catch(() => ({}))) as {
        ok?: boolean;
        sessionToken?: string;
        wsPath?: string;
        maxDurationSec?: number;
        spendGuard?: { spentUsd: number; capUsd: number; remainingUsd: number };
        error?: string;
      };

      if (!sessionRes.ok || !sessionJson.ok || !sessionJson.sessionToken) {
        const errMsg =
          sessionJson.error ||
          (sessionRes.status === 401
            ? 'Sign in to start a Gemini 4 Live Voice session.'
            : `Unable to start Live Voice (HTTP ${sessionRes.status}).`);
        setVoiceError(errMsg);
        setVoiceStatus('error');
        if (sessionRes.status === 401) {
          saas.openAuthModal();
        }
        return;
      }

      if (sessionJson.spendGuard) {
        setSpendGuardLabel(
          `Daily AI Guard: $${sessionJson.spendGuard.spentUsd.toFixed(2)} / $${sessionJson.spendGuard.capUsd.toFixed(2)}`
        );
      }

      // 2) Capture 16kHz microphone stream + prepare 24kHz output AudioContext
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setVoiceError('Microphone capture is not supported in this browser context.');
        setVoiceStatus('error');
        return;
      }

      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      if (!openRef.current) {
        for (const track of micStream.getTracks()) {
          track.stop();
        }
        setVoiceStatus('idle');
        return;
      }
      micStreamRef.current = micStream;

      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const inputCtx = new AudioCtxCtor({ sampleRate: 16000 });
      const outputCtx = new AudioCtxCtor({ sampleRate: 24000 });
      inputAudioCtxRef.current = inputCtx;
      outputAudioCtxRef.current = outputCtx;
      nextPlayTimeRef.current = outputCtx.currentTime;

      // 3) Connect to server-side WebSocket bridge (GEMINI_API_KEY never touches the browser)
      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsPath = sessionJson.wsPath || '/api/live-voice/ws';
      const wsUrl = `${wsProto}//${window.location.host}${wsPath}?token=${encodeURIComponent(
        sessionJson.sessionToken
      )}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      const maxSec = sessionJson.maxDurationSec || VOICE_MAX_SESSION_SEC;
      setRemainingSec(maxSec);

      ws.onopen = () => {
        const source = inputCtx.createMediaStreamSource(micStream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (ev) => {
          if (micMutedRef.current || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
            return;
          }
          const samples = ev.inputBuffer.getChannelData(0);
          const rms = computeRmsLevel(samples);
          if (rms > 0.06) {
            lastActivityMsRef.current = Date.now();
          }
          setAudioLevel((prev) => prev * 0.65 + rms * 0.35);
          const base64Pcm = encodeFloat32ToPcm16Base64(samples);
          wsRef.current.send(JSON.stringify({ audio: base64Pcm }));
        };

        source.connect(processor);
        processor.connect(inputCtx.destination);
        setVoiceStatus('live');

        setTranscripts((prev) => [
          ...prev.slice(-25),
          {
            id: `sys_connect_${Date.now()}`,
            speaker: 'system',
            text: `Connected to Gemini 4 Live (${voiceTicker}) · Speak anytime or interrupt mid-sentence.`,
            tsLabel: formatClockTime(Date.now()),
          },
        ]);

        // Visible 3-minute auto-disconnect countdown (protects idle API credits)
        const startedAtMs = Date.now();
        countdownTimerRef.current = window.setInterval(() => {
          const elapsedSec = Math.floor((Date.now() - startedAtMs) / 1000);
          const idleSec = Math.floor((Date.now() - lastActivityMsRef.current) / 1000);
          const left = Math.max(0, maxSec - elapsedSec);
          setRemainingSec(left);
          if (left <= 0 || idleSec >= VOICE_MAX_SESSION_SEC) {
            endLiveVoiceCall(
              'Auto-disconnected after 3-minute idle/session safety timer to protect API credits.'
            );
          }
        }, 1000);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            ready?: boolean;
            audio?: string;
            interrupted?: boolean;
            inputTranscript?: string;
            outputTranscript?: string;
            status?: string;
            reason?: string;
            error?: string;
          };
          if (msg.interrupted) {
            stopQueuedOutputAudio();
          }
          if (msg.audio) {
            lastActivityMsRef.current = Date.now();
            scheduleOutputPcm24k(msg.audio);
          }
          if (msg.inputTranscript) {
            lastActivityMsRef.current = Date.now();
            setTranscripts((prev) => [
              ...prev.slice(-29),
              {
                id: `you_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                speaker: 'you',
                text: msg.inputTranscript!,
                tsLabel: formatClockTime(Date.now()),
              },
            ]);
          }
          if (msg.outputTranscript) {
            lastActivityMsRef.current = Date.now();
            setTranscripts((prev) => [
              ...prev.slice(-29),
              {
                id: `ai_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                speaker: 'copilot',
                text: msg.outputTranscript!,
                tsLabel: formatClockTime(Date.now()),
              },
            ]);
          }
          if (msg.error) {
            setVoiceError(msg.error);
          }
          if (msg.status === 'timeout') {
            endLiveVoiceCall(msg.reason || '3-minute safety timer reached.');
          }
        } catch {
          // ignore malformed packet
        }
      };

      ws.onerror = () => {
        setVoiceError('WebSocket connection to Live Voice bridge failed.');
        endLiveVoiceCall();
        setVoiceStatus('error');
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          endLiveVoiceCall();
        }
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to initialize microphone or Live Voice session.';
      setVoiceError(msg);
      endLiveVoiceCall();
      setVoiceStatus('error');
    }
  };

  const handleToggleScreenShare = async () => {
    if (screenSharing) {
      stopScreenShare();
      return;
    }
    if (voiceStatus !== 'live' || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      emitGlobalToast({
        kind: 'info',
        title: 'Start Live Voice First',
        message: 'Start a Live Voice session before optionally sharing your screen.',
      });
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      setVoiceError('Screen sharing is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 1 },
        audio: false,
      });
      screenStreamRef.current = stream;
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      screenVideoElRef.current = video;

      const canvas = document.createElement('canvas');
      canvas.width = 768;
      canvas.height = 432;
      const ctx2d = canvas.getContext('2d');

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        stopScreenShare();
      });

      // Stream JPEG frames at strictly 1 FPS max
      screenTimerRef.current = window.setInterval(() => {
        if (
          !wsRef.current ||
          wsRef.current.readyState !== WebSocket.OPEN ||
          !ctx2d ||
          video.readyState < 2
        ) {
          return;
        }
        ctx2d.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        const base64 = dataUrl.split(',')[1] || '';
        if (base64) {
          wsRef.current.send(JSON.stringify({ video: base64 }));
        }
      }, 1000);

      setScreenSharing(true);
    } catch {
      stopScreenShare();
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const drawerBg = isLight
    ? 'bg-white text-zinc-900 border-zinc-200'
    : 'bg-[#141413] text-[#FAF9F5] border-white/10';
  const subtleBg = isLight
    ? 'bg-zinc-50 border-zinc-200'
    : 'bg-[#1A1A18] border-white/10';
  const mutedText = isLight ? 'text-zinc-500' : 'text-zinc-400';

  return (
    <div
      data-testid="live-chat-drawer-overlay"
      className="fixed inset-0 z-[120] flex justify-end"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close Live Floor Drawer"
        onClick={onClose}
        className="flex-1 bg-black/50 backdrop-blur-[1px] cursor-pointer"
      />

      {/* Slide-over Drawer Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Live Trader Floor and Voice Co-Pilot"
        data-testid="live-chat-drawer"
        className={`relative w-full max-w-[420px] h-[100dvh] flex flex-col border-l shadow-2xl ${drawerBg}`}
      >
        {/* Top Header */}
        <div
          className={`shrink-0 px-4 py-3 border-b flex items-center justify-between gap-2 ${
            isLight ? 'border-zinc-200' : 'border-white/10'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  activeTab === 'voice' && voiceStatus === 'live'
                    ? 'bg-emerald-400 animate-pulse'
                    : isLiveMode
                      ? 'bg-emerald-400'
                      : 'bg-amber-400'
                }`}
              />
              <h2 className="text-sm font-semibold tracking-tight truncate">
                QUORUM Live Floor
              </h2>
            </div>
            <p className={`text-[11px] font-mono-num truncate ${mutedText}`}>
              {activeTab === 'voice'
                ? 'Gemini 4 Live · Real-Time Desk Co-Pilot'
                : isLiveMode
                  ? 'Real-time Firestore trader feed'
                  : 'Paper Mode simulated trading pit'}
            </p>
          </div>
          <button
            type="button"
            data-testid="live-chat-drawer-close-btn"
            onClick={onClose}
            aria-label="Close drawer"
            className={`min-h-[38px] min-w-[38px] rounded-md border flex items-center justify-center cursor-pointer transition-colors ${
              isLight
                ? 'border-zinc-200 hover:bg-zinc-100 text-zinc-700'
                : 'border-white/10 hover:bg-white/10 text-zinc-300'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Two Clean Tabs: Floor Chat | Voice Co-Pilot */}
        <div
          role="tablist"
          aria-label="Live Drawer Tabs"
          className={`shrink-0 grid grid-cols-2 gap-1.5 px-3 py-2 border-b ${
            isLight ? 'border-zinc-200 bg-zinc-50/70' : 'border-white/10 bg-[#111110]'
          }`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'floor'}
            data-testid="live-chat-tab-floor"
            onClick={() => setActiveTab('floor')}
            className={`min-h-[40px] px-3 py-1.5 rounded-md text-xs font-mono-num font-semibold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
              activeTab === 'floor'
                ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-500'
                : isLight
                  ? 'bg-white border-zinc-200 text-zinc-600 hover:text-zinc-900'
                  : 'bg-[#181816] border-white/10 text-zinc-400 hover:text-white'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Floor Chat</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'voice'}
            data-testid="live-chat-tab-voice"
            onClick={() => setActiveTab('voice')}
            className={`min-h-[40px] px-3 py-1.5 rounded-md text-xs font-mono-num font-semibold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
              activeTab === 'voice'
                ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-500'
                : isLight
                  ? 'bg-white border-zinc-200 text-zinc-600 hover:text-zinc-900'
                  : 'bg-[#181816] border-white/10 text-zinc-400 hover:text-white'
            }`}
          >
            <Headphones className="w-3.5 h-3.5" />
            <span>Voice Co-Pilot</span>
          </button>
        </div>

        {/* =============================================================== */}
        {/* TAB 1 BODY: FLOOR CHAT                                          */}
        {/* =============================================================== */}
        {activeTab === 'floor' && (
          <div className="flex-1 min-h-0 flex flex-col">
            {/* Strict Mode Banner */}
            <div
              data-testid="live-chat-mode-banner"
              className={`shrink-0 px-3.5 py-2 border-b text-[11px] font-mono-num font-semibold flex items-center justify-between gap-2 ${
                isLiveMode
                  ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-500'
                  : 'bg-amber-500/12 border-amber-500/30 text-amber-500'
              }`}
            >
              <span>
                {isLiveMode
                  ? 'LIVE FLOOR · Real Verified Traders Only'
                  : 'PAPER SIM · Simulated Floor'}
              </span>
              <span className="text-[10px] opacity-80">
                {visibleMessages.length} msg{visibleMessages.length === 1 ? '' : 's'}
              </span>
            </div>

            {/* Asset Filter Bar */}
            <div
              data-testid="live-chat-channel-filters"
              className={`shrink-0 px-3 py-2 border-b flex items-center gap-1 overflow-x-auto ${
                isLight ? 'border-zinc-200' : 'border-white/10'
              }`}
            >
              {CHAT_ASSET_CHANNELS.map((ch) => {
                const active = activeChannel === ch;
                return (
                  <button
                    key={ch}
                    type="button"
                    data-testid={`live-chat-filter-${ch}`}
                    onClick={() => setActiveChannel(ch)}
                    className={`min-h-[32px] px-2.5 py-1 rounded text-[11px] font-mono-num font-semibold border shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-emerald-500 text-[#05140c] border-emerald-500'
                        : isLight
                          ? 'bg-zinc-50 border-zinc-200 text-zinc-600 hover:text-zinc-900'
                          : 'bg-[#1B1B19] border-white/10 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {ch === 'ALL' ? 'All' : ch}
                  </button>
                );
              })}
            </div>

            {/* Message Feed */}
            <div
              data-testid="live-chat-message-list"
              className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-2.5"
            >
              {liveError && (
                <div className="p-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs text-amber-500">
                  {liveError}
                </div>
              )}

              {visibleMessages.length === 0 ? (
                <div
                  data-testid="live-chat-empty-state"
                  className={`p-5 rounded-xl border text-center space-y-2 ${subtleBg}`}
                >
                  <MessageSquare className={`w-6 h-6 mx-auto ${mutedText}`} />
                  <p className="text-xs font-medium">
                    {isLiveMode
                      ? 'Live Floor is quiet — sign in to post the first message or share a trade.'
                      : `No messages in ${activeChannel} yet — post a Paper Sim note below.`}
                  </p>
                  {isLiveMode && !canSendInLive && (
                    <button
                      type="button"
                      data-testid="live-chat-signin-empty-btn"
                      onClick={() => saas.openAuthModal()}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-md bg-emerald-500 text-[#04130b] font-mono-num text-xs font-bold cursor-pointer"
                    >
                      Sign in to join the floor
                    </button>
                  )}
                </div>
              ) : (
                visibleMessages.map((msg) => {
                  const deletable = canDeleteFloorMessage({
                    messageUid: msg.uid,
                    currentUid,
                    isOwner: saas.isActualOwner,
                  });
                  return (
                    <div
                      key={msg.id}
                      data-testid="live-chat-message-item"
                      className={`p-2.5 rounded-lg border space-y-1.5 ${subtleBg}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-semibold truncate">
                            {msg.displayName}
                          </span>
                          {msg.channel !== 'ALL' && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num font-semibold border ${
                                isLight
                                  ? 'bg-zinc-100 border-zinc-200 text-zinc-700'
                                  : 'bg-white/5 border-white/10 text-zinc-300'
                              }`}
                            >
                              {msg.channel}
                            </span>
                          )}
                          {msg.isSim && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono-num font-bold bg-amber-500/15 border border-amber-500/40 text-amber-500">
                              SIM
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={`text-[10px] font-mono-num ${mutedText}`}>
                            {formatClockTime(msg.createdAtMs)}
                          </span>
                          {deletable && (
                            <button
                              type="button"
                              data-testid={`live-chat-delete-${msg.id}`}
                              onClick={() => void handleDeleteMessage(msg)}
                              aria-label="Delete message"
                              title="Delete message"
                              className="p-1 rounded text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Strictly plain-text React child (XSS-safe) */}
                      <p className="text-xs leading-relaxed break-words">{msg.text}</p>

                      {msg.tradeSlip && (
                        <div
                          data-testid="live-chat-trade-slip"
                          className="px-2.5 py-1.5 rounded border border-emerald-500/35 bg-emerald-500/10 font-mono-num text-[11px] text-emerald-500 flex items-center gap-1.5"
                        >
                          <Receipt className="w-3 h-3 shrink-0" />
                          <span className="truncate">{msg.tradeSlip}</span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={floorEndRef} />
            </div>

            {/* Composer Footer */}
            <div
              className={`shrink-0 p-3 border-t space-y-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] ${
                isLight ? 'border-zinc-200 bg-zinc-50/70' : 'border-white/10 bg-[#111110]'
              }`}
            >
              {isLiveMode && !canSendInLive ? (
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs ${mutedText}`}>
                    Read-only mode · Sign in to post live.
                  </span>
                  <button
                    type="button"
                    data-testid="live-chat-signin-btn"
                    onClick={() => saas.openAuthModal()}
                    className="min-h-[40px] px-3 py-1.5 rounded-md bg-emerald-500 text-[#04130b] font-mono-num text-xs font-bold cursor-pointer shrink-0"
                  >
                    Sign in to join the floor
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSendFloorMessage} className="space-y-2">
                  {/* Opt-in Share Last Trade Chip */}
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      data-testid="live-chat-share-last-trade-chip"
                      disabled={!latestTradeSlipText}
                      onClick={() => setAttachTradeSlip((prev) => !prev)}
                      className={`min-h-[30px] px-2.5 py-1 rounded text-[11px] font-mono-num font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        attachTradeSlip
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-500'
                          : isLight
                            ? 'bg-white border-zinc-200 text-zinc-700 hover:border-emerald-500/50'
                            : 'bg-[#1B1B19] border-white/10 text-zinc-300 hover:border-emerald-500/50'
                      }`}
                    >
                      <Receipt className="w-3 h-3" />
                      <span>
                        {attachTradeSlip ? 'Slip Attached ✓' : 'Share Last Trade'}
                      </span>
                    </button>
                    <span className={`text-[10px] font-mono-num ${mutedText}`}>
                      {cooldownLeftSec > 0
                        ? `Wait ${cooldownLeftSec}s`
                        : `${draftText.length}/${LIVE_CHAT_MAX_CHARS}`}
                    </span>
                  </div>

                  {attachTradeSlip && latestTradeSlipText && (
                    <div className="px-2.5 py-1 rounded border border-emerald-500/35 bg-emerald-500/10 font-mono-num text-[11px] text-emerald-500 truncate">
                      {latestTradeSlipText}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={LIVE_CHAT_MAX_CHARS}
                      data-testid="live-chat-input"
                      aria-label="Floor chat message"
                      placeholder={
                        isLiveMode
                          ? 'Share market read on the Live Floor...'
                          : 'Post a Paper Sim floor note...'
                      }
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      className={`flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-md border text-xs outline-none focus:border-emerald-500 ${
                        isLight
                          ? 'bg-white border-zinc-300 text-zinc-900 placeholder:text-zinc-400'
                          : 'bg-[#1A1A18] border-white/15 text-white placeholder:text-zinc-500'
                      }`}
                    />
                    <button
                      type="submit"
                      data-testid="live-chat-send-btn"
                      disabled={sending || cooldownLeftSec > 0 || !draftText.trim()}
                      className="min-h-[42px] px-3.5 rounded-md bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-[#04130b] font-mono-num text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 2 BODY: VOICE CO-PILOT (gemini-4-live)                      */}
        {/* =============================================================== */}
        {activeTab === 'voice' && (
          <div
            data-testid="live-voice-panel"
            className="flex-1 min-h-0 flex flex-col overflow-y-auto p-3.5 space-y-3.5"
          >
            {!saas.permissions.canUseVoiceCopilot ? (
              <FeatureGate
                allowed={false}
                requiredTier="quant"
                title="Voice Co-Pilot Requires Quant ($99/mo)"
                description="Upgrade to Quant ($99/mo) or Desk ($299/mo) to unlock Gemini 4 Live Voice Co-Pilot (with $1.00/day hard spend fuse), BYOK execution, and Full 3D telemetry."
                ctaLabel="Upgrade to Quant ($99/mo)"
                testId="live-voice-quant-gate"
              >
                {null}
              </FeatureGate>
            ) : telemetry.localOnlyAiMode ? (
              <div
                data-testid="live-voice-local-only-notice"
                className="p-4 rounded-xl border border-amber-500/45 bg-amber-500/10 space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-amber-500">
                      $0.00 Local-Only AI Mode Active
                    </div>
                    <p className="text-xs leading-relaxed">
                      Voice Co-Pilot paused — disable $0.00 Local-Only Mode in Control Center to talk live
                    </p>
                  </div>
                </div>
                {onOpenControlCenter && (
                  <button
                    type="button"
                    data-testid="live-voice-open-control-center-btn"
                    onClick={() => {
                      onClose();
                      onOpenControlCenter();
                    }}
                    className="w-full min-h-[40px] px-3 py-2 rounded-md bg-amber-500 text-[#120d02] font-mono-num text-xs font-bold cursor-pointer"
                  >
                    Open Control Center →
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Live Context Injection Summary */}
                <div className={`p-3 rounded-xl border space-y-2.5 ${subtleBg}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="text-[11px] font-mono-num font-semibold flex items-center gap-1.5 text-emerald-500">
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>GEMINI 4 LIVE · CONTEXT SYNCED</span>
                      </span>
                      <span
                        data-testid="live-voice-mode-badge"
                        className={`px-1.5 py-0.5 rounded font-mono-num text-[10px] font-bold border uppercase tracking-wide shrink-0 ${
                          isLiveMode
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
                            : 'bg-amber-500/15 border-amber-500/40 text-amber-500'
                        }`}
                      >
                        {isLiveMode ? 'LIVE' : 'PAPER SIM'}
                      </span>
                    </div>
                    <span
                      data-testid="live-voice-session-timer"
                      className={`px-2 py-0.5 rounded font-mono-num text-[11px] font-bold border ${
                        voiceStatus === 'live'
                          ? remainingSec <= 30
                            ? 'bg-rose-500/15 border-rose-500/50 text-rose-400'
                            : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
                          : isLight
                            ? 'bg-zinc-100 border-zinc-200 text-zinc-600'
                            : 'bg-white/5 border-white/10 text-zinc-400'
                      }`}
                    >
                      {formatCountdown(remainingSec)}
                    </span>
                  </div>

                  {/* Active Market Selector (KXBTC15M - KXXRP15M) */}
                  <div className="flex items-center gap-1 overflow-x-auto">
                    {(['KXBTC15M', 'KXETH15M', 'KXSOL15M', 'KXDOGE15M', 'KXXRP15M'] as const).map(
                      (series) => {
                        const active = voiceTicker === series;
                        return (
                          <button
                            key={series}
                            type="button"
                            data-testid={`live-voice-ticker-${series}`}
                            onClick={() => setVoiceTicker(series)}
                            className={`px-2 py-1 rounded text-[10px] font-mono-num font-semibold border shrink-0 cursor-pointer ${
                              active
                                ? 'bg-emerald-500 text-[#04130b] border-emerald-500'
                                : isLight
                                  ? 'bg-white border-zinc-200 text-zinc-700'
                                  : 'bg-[#121211] border-white/10 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {series.replace('KX', '').replace('15M', '')}
                          </button>
                        );
                      }
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 font-mono-num text-[11px]">
                    <div className="p-2 rounded border border-white/10 bg-black/15">
                      <div className={`text-[10px] ${mutedText}`}>YES / NO ASK</div>
                      <div className="font-semibold mt-0.5">
                        {selectedVoiceMarket?.yesAskCents ?? 54}¢ /{' '}
                        {selectedVoiceMarket?.noAskCents ?? 46}¢
                      </div>
                    </div>
                    <div className="p-2 rounded border border-white/10 bg-black/15">
                      <div className={`text-[10px] ${mutedText}`}>COUNCIL QUORUM</div>
                      <div className="font-semibold mt-0.5 text-emerald-500">
                        {telemetry.councilSummary.yesCount}/6{' '}
                        {telemetry.councilSummary.approved ? 'APPROVE' : 'HOLD'}
                      </div>
                    </div>
                    <div className="p-2 rounded border border-white/10 bg-black/15">
                      <div className={`text-[10px] ${mutedText}`}>CASH / EQUITY</div>
                      <div className="font-semibold mt-0.5">
                        ${telemetry.cashUsd.toFixed(2)} / ${telemetry.equityUsd.toFixed(2)}
                      </div>
                    </div>
                    <div className="p-2 rounded border border-white/10 bg-black/15">
                      <div className={`text-[10px] ${mutedText}`}>FLOOR GUARD</div>
                      <div className="font-semibold mt-0.5 flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-emerald-500" />
                        <span>${telemetry.stopFloorUsd.toFixed(2)} min</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Audio Waveform Card */}
                <div className={`p-4 rounded-xl border flex flex-col items-center gap-3 ${subtleBg}`}>
                  <div
                    data-testid="live-voice-waveform"
                    className="h-14 w-full flex items-center justify-center gap-1.5"
                  >
                    {[0.35, 0.6, 0.9, 1, 0.75, 0.95, 0.65, 0.45, 0.8, 0.5, 0.35].map(
                      (weight, idx) => {
                        const activeBoost =
                          voiceStatus === 'live'
                            ? Math.max(0.18, audioLevel * weight * (modelSpeaking ? 1.25 : 1))
                            : 0.14;
                        const heightPct = Math.min(100, Math.round(activeBoost * 100));
                        return (
                          <div
                            key={idx}
                            style={{ height: `${heightPct}%` }}
                            className={`w-1.5 rounded-full transition-all duration-100 ${
                              voiceStatus === 'live'
                                ? modelSpeaking
                                  ? 'bg-cyan-400'
                                  : micMuted
                                    ? 'bg-amber-400/60'
                                    : 'bg-emerald-400'
                                : isLight
                                  ? 'bg-zinc-300'
                                  : 'bg-white/15'
                            }`}
                          />
                        );
                      }
                    )}
                  </div>

                  <div className="text-center space-y-0.5">
                    <div className="text-xs font-semibold">
                      {voiceStatus === 'live'
                        ? modelSpeaking
                          ? 'Co-Pilot Speaking (Interrupt Anytime)'
                          : micMuted
                            ? 'Microphone Muted'
                            : 'Listening Live · 16kHz PCM'
                        : voiceStatus === 'connecting'
                          ? 'Opening Encrypted Live Voice Bridge...'
                          : 'Ready for Hands-Free Desk Briefing'}
                    </div>
                    <div className={`text-[10px] font-mono-num ${mutedText}`}>
                      {spendGuardLabel ||
                        'Auto-disconnects after 3:00 idle · $1.00/day spend guard · Not financial advice'}
                    </div>
                  </div>

                  {/* Primary Voice Controls */}
                  <div className="w-full grid grid-cols-2 gap-2 pt-1">
                    {voiceStatus !== 'live' ? (
                      <button
                        type="button"
                        data-testid="live-voice-start-btn"
                        disabled={voiceStatus === 'connecting'}
                        onClick={() => void handleStartLiveVoice()}
                        className="col-span-2 min-h-[44px] px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#04130b] font-mono-num text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Mic className="w-4 h-4" />
                        <span>
                          {voiceStatus === 'connecting'
                            ? 'Connecting Gemini 4 Live...'
                            : 'Start Live Voice'}
                        </span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          data-testid="live-voice-mute-btn"
                          onClick={() => setMicMuted((m) => !m)}
                          className={`min-h-[44px] px-3 py-2 rounded-lg border font-mono-num text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                            micMuted
                              ? 'bg-amber-500/20 border-amber-500 text-amber-500'
                              : isLight
                                ? 'bg-white border-zinc-300 text-zinc-800'
                                : 'bg-[#1F1F1D] border-white/15 text-white'
                          }`}
                        >
                          {micMuted ? (
                            <>
                              <MicOff className="w-4 h-4" />
                              <span>Unmute Mic</span>
                            </>
                          ) : (
                            <>
                              <Mic className="w-4 h-4 text-emerald-500" />
                              <span>Mute Mic</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          data-testid="live-voice-end-btn"
                          onClick={() => endLiveVoiceCall('Call ended by trader.')}
                          className="min-h-[44px] px-3 py-2 rounded-lg bg-rose-500/20 border border-rose-500/60 text-rose-400 hover:bg-rose-500/30 font-mono-num text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <PhoneOff className="w-4 h-4" />
                          <span>End Call</span>
                        </button>
                      </>
                    )}

                    {/* Optional Share Screen Toggle (Off by default, explicit permission) */}
                    <button
                      type="button"
                      data-testid="live-voice-screen-share-btn"
                      onClick={() => void handleToggleScreenShare()}
                      className={`col-span-2 min-h-[40px] px-3 py-1.5 rounded-lg border font-mono-num text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        screenSharing
                          ? 'bg-cyan-500/20 border-cyan-500 text-cyan-400'
                          : isLight
                            ? 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-400'
                            : 'bg-[#181816] border-white/10 text-zinc-300 hover:border-white/25'
                      }`}
                    >
                      {screenSharing ? (
                        <>
                          <MonitorOff className="w-3.5 h-3.5" />
                          <span>Stop Screen Share (1 FPS Active)</span>
                        </>
                      ) : (
                        <>
                          <Monitor className="w-3.5 h-3.5" />
                          <span>Share Screen (Optional · Off)</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {voiceError && (
                  <div
                    data-testid="live-voice-error-banner"
                    className="p-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-400"
                  >
                    {voiceError}
                  </div>
                )}

                {/* Live Voice Transcript Stream */}
                <div className="space-y-2 flex-1">
                  <div className={`text-[10px] font-mono-num uppercase tracking-wider ${mutedText}`}>
                    Live Voice Transcript
                  </div>
                  {transcripts.length === 0 ? (
                    <div
                      className={`p-3 rounded-lg border text-xs ${subtleBg} ${mutedText}`}
                    >
                      Ask about live spreads, 6-agent Council votes, or your current $0.50 floor buffer once connected.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {transcripts.map((item) => (
                        <div
                          key={item.id}
                          className={`p-2 rounded-lg border text-xs ${
                            item.speaker === 'copilot'
                              ? 'border-emerald-500/30 bg-emerald-500/10'
                              : item.speaker === 'system'
                                ? `${subtleBg} ${mutedText} italic`
                                : subtleBg
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] font-mono-num opacity-75 mb-0.5">
                            <span>
                              {item.speaker === 'copilot'
                                ? 'QUORUM Co-Pilot'
                                : item.speaker === 'you'
                                  ? 'You'
                                  : 'Session'}
                            </span>
                            <span>{item.tsLabel}</span>
                          </div>
                          <p className="leading-snug break-words">{item.text}</p>
                        </div>
                      ))}
                      <div ref={voiceTranscriptEndRef} />
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};
