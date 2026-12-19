import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, Send, Terminal as TerminalIcon, Zap } from 'lucide-react';
import {
  SimulationState,
  TerminalLogEntry,
  executeTerminalCommand,
  RestingOrderItem,
} from '../../simulation/engine';
import { TerminalQuickBuyWidget } from '../TerminalQuickBuyWidget';

interface TerminalViewProps {
  simState: SimulationState;
  onUpdateSimState: (updater: (prev: SimulationState) => SimulationState) => void;
  onAddRestingOrder: (order: RestingOrderItem) => void;
  onNavigateToHub: () => void;
}

const INITIAL_LOGS: TerminalLogEntry[] = [
  {
    id: 'log-1',
    ts: '14:19:52.104',
    tag: '[KALSHI-WS]',
    level: 'INFO',
    text: 'Subscribed to orderbook_delta & ticker_v2 on KXBTC15M, KXETH15M, KXSOL15M, KXDOGE15M',
  },
  {
    id: 'log-2',
    ts: '14:19:54.318',
    tag: '[QUANT-EV]',
    level: 'INFO',
    text: 'KXETH15M: fairProb=56.9¢ vs ask=51¢ -> claimedEdge=+5.9¢ (post-fee EV +3.9¢)',
  },
  {
    id: 'log-3',
    ts: '14:19:55.890',
    tag: '[COUNCIL]',
    level: 'EXEC',
    text: 'Vote tallied: GREED=YES, FOMO=YES, QUANT=YES, RISK=YES, DOUBT=NO, PANIC=NO -> [APPROVED 4-2]',
  },
  {
    id: 'log-4',
    ts: '14:19:56.012',
    tag: '[ORDER-ROUTER]',
    level: 'EXEC',
    text: 'EXECUTE BUY -> 18x YES KXETH15M @ 78¢ filled (RSA-PSS sig verified · 19ms RTT)',
  },
  {
    id: 'log-5',
    ts: '14:20:01.440',
    tag: '[KALSHI-WS]',
    level: 'WHALE',
    text: '🐋 WHALE PRINT: $14,200 YES swept on KXBTC15M @ 66¢ (+4¢ book impact)',
  },
  {
    id: 'log-6',
    ts: '14:20:04.902',
    tag: '[FAULT]',
    level: 'FAULT',
    text: 'FAULT LATCHED — read-only display guard active. Run "reset" to clear fault latch & resume.',
  },
];

const QUICK_COMMANDS = [
  { label: 'help', cmd: 'help' },
  { label: 'status', cmd: 'status' },
  { label: '🔧 reset (Clear Fault)', cmd: 'reset' },
  { label: 'pause', cmd: 'pause' },
  { label: 'resume', cmd: 'resume' },
  { label: 'buy KXBTC15M yes 15 64', cmd: 'buy KXBTC15M yes 15 64' },
  { label: 'council', cmd: 'council' },
  { label: 'clear', cmd: 'clear' },
];

export const TerminalView: React.FC<TerminalViewProps> = ({
  simState,
  onUpdateSimState,
  onAddRestingOrder,
}) => {
  const [logs, setLogs] = useState<TerminalLogEntry[]>(INITIAL_LOGS);
  const [filter, setFilter] = useState<'ALL' | 'EXECUTIONS' | 'WHALES' | 'FAULTS'>('ALL');
  const [pauseScroll, setPauseScroll] = useState(false);
  const [showQuickBuy, setShowQuickBuy] = useState(true);
  const [commandInput, setCommandInput] = useState('');
  const streamEndRef = useRef<HTMLDivElement | null>(null);
  const tickSeqRef = useRef(0);

  const handleAppendTerminalLogs = useCallback((entries: TerminalLogEntry[]) => {
    setLogs((prev) => [...prev.slice(-80), ...entries]);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (pauseScroll) return;
      const now = new Date();
      const ts = now.toTimeString().slice(0, 8) + '.' + String(now.getMilliseconds()).padStart(3, '0');
      const sampleTicks: Omit<TerminalLogEntry, 'id' | 'ts'>[] = [
        {
          tag: '[KALSHI-WS]',
          level: 'INFO',
          text: `Heartbeat OK · 15m crypto books synced · BTC ask 64¢ / ETH ask 78¢`,
        },
        {
          tag: '[QUANT-EV]',
          level: 'EXEC',
          text: `Eval #${simState.signalsScanned + 1}: KXBTC15M YES @ 64¢ · model 74.5¢ · edge +10.5¢ -> EXECUTE BUY`,
        },
        {
          tag: '[KALSHI-WS]',
          level: 'WHALE',
          text: `🐋 Smart-money sweep detected: $6,800 YES on KXSOL15M @ 71¢`,
        },
      ];
      const seq = tickSeqRef.current;
      tickSeqRef.current = seq + 1;
      const pick = sampleTicks[seq % sampleTicks.length];
      setLogs((prev) => [
        ...prev.slice(-80),
        { id: `tick-${Date.now()}-${seq}`, ts, ...pick },
      ]);
    }, 1000);
    return () => window.clearInterval(id);
  }, [pauseScroll, simState.signalsScanned]);

  useEffect(() => {
    if (!pauseScroll && streamEndRef.current) {
      streamEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [logs.length, pauseScroll]);

  const runCommand = (rawCmd: string) => {
    const now = new Date();
    const ts = now.toTimeString().slice(0, 8) + '.' + String(now.getMilliseconds()).padStart(3, '0');
    const res = executeTerminalCommand(rawCmd, simState);

    if (res.clearConsole) {
      setLogs([]);
      setCommandInput('');
      return;
    }

    onUpdateSimState(() => res.nextState);

    if (res.submittedOrder) {
      onAddRestingOrder({
        id: `ord-${Date.now()}`,
        ticker: res.submittedOrder.ticker,
        side: res.submittedOrder.side,
        qty: res.submittedOrder.qty,
        limitPriceCents: res.submittedOrder.priceCents,
        createdAt: `${now.toTimeString().slice(0, 8)} ET`,
      });
    }

    const promptEcho: TerminalLogEntry = {
      id: `cmd-${Date.now()}`,
      ts,
      tag: '[CLI]',
      level: 'INFO',
      text: `quorum@terminal:~$ ${rawCmd}`,
    };

    const outputEntries: TerminalLogEntry[] = res.entries.map((e, i) => ({
      id: `out-${Date.now()}-${i}`,
      ts,
      ...e,
    }));

    setLogs((prev) => [...prev, promptEcho, ...outputEntries]);
    setCommandInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commandInput.trim()) return;
    runCommand(commandInput);
  };

  const filteredLogs = logs.filter((l) => {
    if (filter === 'ALL') return true;
    if (filter === 'EXECUTIONS') return l.level === 'EXEC';
    if (filter === 'WHALES') return l.level === 'WHALE';
    if (filter === 'FAULTS') return l.level === 'FAULT';
    return true;
  });

  return (
    <section
      aria-label="Interactive CLI and Execution Console"
      data-testid="terminal-view"
      className="h-full w-full flex flex-col p-3.5 md:p-4 gap-3 overflow-y-auto"
    >
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5">
          <TerminalIcon className="w-5 h-5 text-[#A855F7]" />
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">Terminal</h1>
            <p className="text-xs text-[#A78BFA]">
              Interactive CLI & real-time Kalshi execution stream · Engine:{' '}
              <span
                className={
                  simState.botAlive
                    ? 'text-[#00F59B] font-semibold'
                    : simState.apiOk && /FAULT|KILL/i.test(String(simState.botStatus || ''))
                      ? 'text-[#FF3B5C] font-semibold'
                      : 'text-amber-400 font-semibold'
                }
              >
                {simState.botAlive
                  ? 'RUNNING'
                  : simState.apiOk && /FAULT|KILL/i.test(String(simState.botStatus || ''))
                    ? simState.botStatus
                    : 'PAPER STANDBY'}
              </span>
            </p>
          </div>
        </div>

        {/* Severity Filter Pills & Pause Scroll */}
        <div className="flex flex-wrap items-center gap-1.5 font-mono-num text-xs">
          {(['ALL', 'EXECUTIONS', 'WHALES', 'FAULTS'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                filter === f
                  ? 'bg-[#A855F7]/25 border-[#A855F7] text-white font-semibold'
                  : 'bg-[#150c2c] border-[#8B5CF6]/25 text-[#A78BFA] hover:text-white'
              }`}
            >
              {f}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setPauseScroll((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              pauseScroll
                ? 'bg-[#FACC15]/20 border-[#FACC15] text-[#FEF08A]'
                : 'bg-[#150c2c] border-[#8B5CF6]/25 text-[#A78BFA] hover:text-white'
            }`}
          >
            {pauseScroll ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            <span>{pauseScroll ? 'Resume Scroll' : 'Pause Scroll'}</span>
          </button>

          <button
            type="button"
            aria-pressed={showQuickBuy}
            data-testid="terminal-toggle-quick-buy-btn"
            onClick={() => setShowQuickBuy((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              showQuickBuy
                ? 'bg-[#10B981]/15 border-[#10B981]/60 text-[#10B981] font-semibold'
                : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Zap className="w-3 h-3" aria-hidden="true" />
            <span>Quick Buy</span>
          </button>
        </div>
      </div>

      {/* Main Workspace: Live Stream + CLI (Left) & Instant Quick-Buy Ticket (Right) */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3">
        <div className="flex-1 min-w-0 flex flex-col gap-3 min-h-0">
          {/* Live Color-Coded Stream */}
          <div className="krypt-card flex-1 min-h-[220px] p-3 flex flex-col overflow-hidden bg-[#090514]/90">
            <div className="flex items-center justify-between text-[10px] font-mono-num uppercase tracking-wide text-[#6D5B97] pb-2 border-b border-[#8B5CF6]/20 shrink-0">
              <span className="truncate">STREAM: wss://external-api-ws.kalshi.com/trade-api/ws/v2</span>
              <span className="shrink-0 ml-2">{filteredLogs.length} EVENTS SHOWN</span>
            </div>

        <div
          data-testid="terminal-log-stream"
          className="min-h-[160px] flex-1 overflow-y-auto font-mono-num text-xs space-y-1.5 py-2.5 pr-1"
        >
          {filteredLogs.map((entry) => {
            const tagColor =
              entry.level === 'EXEC'
                ? 'text-[#00F59B]'
                : entry.level === 'WHALE'
                  ? 'text-[#22D3EE]'
                  : entry.level === 'FAULT'
                    ? 'text-[#FF3B5C]'
                    : 'text-[#C084FC]';
            return (
              <div
                key={entry.id}
                className="flex items-start gap-2 leading-relaxed hover:bg-white/[0.03] px-1.5 py-0.5 rounded"
              >
                <span className="text-[#6D5B97] shrink-0">{entry.ts}</span>
                <span className={`font-bold shrink-0 ${tagColor}`}>{entry.tag}</span>
                <span
                  className={
                    entry.level === 'FAULT'
                      ? 'text-[#FF3B5C]'
                      : entry.level === 'EXEC'
                        ? 'text-[#E2E8F0]'
                        : 'text-[#CBD5E1]'
                  }
                >
                  {entry.text}
                </span>
              </div>
            );
          })}
          <div ref={streamEndRef} />
        </div>
      </div>

      {/* Bottom 35%: Interactive Command Input + Cheat Sheet */}
      <div className="krypt-card p-3.5 shrink-0 space-y-2.5">
        {/* Clickable Quick-Command Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-mono-num uppercase tracking-wide text-[#6D5B97] mr-1">
            QUICK COMMANDS:
          </span>
          {QUICK_COMMANDS.map((qc) => (
            <button
              key={qc.cmd}
              type="button"
              onClick={() => runCommand(qc.cmd)}
              className="px-2.5 py-1 rounded-md text-[11px] font-mono-num bg-[#150c2c] border border-[#A855F7]/35 text-[#E9D5FF] hover:border-[#00F59B] hover:text-[#00F59B] transition-colors cursor-pointer"
            >
              {qc.label}
            </button>
          ))}
        </div>

        {/* Command Input Form */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-lg bg-[#080512] border border-[#A855F7]/45 focus-within:border-[#00F59B]">
            <span className="font-mono-num text-xs font-bold text-[#00F59B] shrink-0">
              quorum@terminal:~$
            </span>
            <input
              type="text"
              aria-label="Terminal Command Input"
              data-testid="terminal-command-input"
              value={commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
              placeholder="Type a command (e.g., reset, status, buy KXBTC15M yes 10 64, council, help)…"
              className="w-full bg-transparent font-mono-num text-xs text-white placeholder-[#6D5B97] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            data-testid="terminal-submit-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-[#00F59B]/20 border border-[#00F59B] text-[#00F59B] hover:bg-[#00F59B]/30 transition-colors cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Execute</span>
          </button>
        </form>

          {/* Command Cheat Sheet */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-1 text-[11px] font-mono-num text-[#A78BFA]">
            <div>
              <strong className="text-white">reset</strong> — Clear FAULT LATCH & set RUNNING
            </div>
            <div>
              <strong className="text-white">buy &lt;tkr&gt; &lt;side&gt; &lt;q&gt; &lt;¢&gt;</strong> — Submit limit order
            </div>
            <div>
              <strong className="text-white">council</strong> — Trigger immediate Council vote
            </div>
            <div>
              <strong className="text-white">pause / resume</strong> — Toggle execution engine
            </div>
          </div>
        </div>
        </div>

        {/* Instant Quick-Buy Side Panel */}
        {showQuickBuy && (
          <div className="w-full lg:w-[348px] xl:w-[368px] shrink-0">
            <TerminalQuickBuyWidget
              onAddRestingOrder={onAddRestingOrder}
              onAppendTerminalLogs={handleAppendTerminalLogs}
            />
          </div>
        )}
      </div>
    </section>
  );
};
