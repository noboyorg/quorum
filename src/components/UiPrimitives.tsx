import React, { useEffect, useState, useRef } from 'react';
import {
  Search,
  X,
  Check,
  Sparkles,
  CornerDownLeft,
  ChevronRight,
  ChevronLeft,
  SlidersHorizontal,
  Calendar as CalendarIcon,
  Palette,
  HelpCircle,
  MoreHorizontal,
  ArrowUpRight,
  ArrowDownRight,
  Copy,
  Bot,
  Bell,
} from 'lucide-react';

// Helper to open the global Command Palette from anywhere in QUORUM
export function openGlobalCommandPalette(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('krypt-open-command-palette'));
  }
}

// ============================================================================
// 11. KBD Keycap Badge
// ============================================================================
export const Kbd: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <kbd
    className={`inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-mono-num font-semibold tracking-tight rounded border bg-[#1C1C1A] border-[#2E2E2B] text-[#A1A09A] shadow-[0_1px_0_rgba(255,255,255,0.06)] select-none ${className}`}
  >
    {children}
  </kbd>
);

// ============================================================================
// 24. Segmented Control (Untitled UI Crisp Pill Tabs)
// ============================================================================
export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  badge?: string | number;
  testId?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'sm',
  testId,
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (val: T) => void;
  size?: 'xs' | 'sm' | 'md';
  testId?: string;
}) {
  const pad =
    size === 'xs'
      ? 'px-2 py-1 text-[11px]'
      : size === 'sm'
      ? 'px-3 py-1.5 text-xs'
      : 'px-4 py-2 text-sm';

  return (
    <div
      role="tablist"
      data-testid={testId || 'segmented-control'}
      className="inline-flex items-center p-1 rounded-xl bg-[#141413] border border-[#242422] gap-0.5"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            data-testid={opt.testId || `segmented-opt-${opt.value}`}
            onClick={() => onChange(opt.value)}
            className={`${pad} rounded-lg font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              active
                ? 'bg-[#10B981] text-[#04120a] shadow-sm'
                : 'bg-transparent text-[#A1A09A] hover:text-[#F5F5F3] hover:bg-[#1C1C1A]'
            }`}
          >
            <span>{opt.label}</span>
            {opt.badge !== undefined && (
              <span
                className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono-num ${
                  active ? 'bg-[#04120a]/20 text-[#04120a]' : 'bg-[#242422] text-[#A1A09A]'
                }`}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ============================================================================
// 21. Agent Thinking Shimmer Badge (with live elapsed timer)
// ============================================================================
export const AgentThinkingBadge: React.FC<{
  agentName?: string;
  isThinking: boolean;
  label?: string;
}> = ({ agentName = 'The Quant', isThinking, label }) => {
  const [elapsedMs, setElapsedMs] = useState(1200);

  useEffect(() => {
    if (!isThinking) {
      setElapsedMs(1200);
      return;
    }
    const start = performance.now() - 1200;
    const id = window.setInterval(() => {
      setElapsedMs(performance.now() - start);
    }, 100);
    return () => window.clearInterval(id);
  }, [isThinking]);

  if (!isThinking) return null;

  return (
    <div
      data-testid="agent-thinking-badge"
      className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#10B981]/10 border border-[#10B981]/30 text-[11px] font-medium text-[#10B981]"
    >
      <Sparkles className="w-3 h-3 animate-spin" />
      <span className="text-[#10B981] font-semibold">
        {label || `${agentName} thinking`}
      </span>
      <span className="font-mono-num text-[10px] text-[#A1A09A] tabular-nums">
        {(elapsedMs / 1000).toFixed(1)}s
      </span>
    </div>
  );
};

// ============================================================================
// 22. Composer Loader Glow Bar (Multi-color animated top border for AI Chat)
// ============================================================================
export const ComposerLoaderBar: React.FC<{ active: boolean }> = ({ active }) => {
  return (
    <div
      data-testid="composer-loader-bar"
      data-active={active ? 'true' : 'false'}
      className={`w-full overflow-hidden rounded-t-xl transition-all duration-300 ${
        active ? 'h-1 opacity-100' : 'h-0.5 opacity-45'
      }`}
    >
      <div
        className={`w-full h-full bg-gradient-to-r from-[#10B981] via-[#3B82F6] to-[#F59E0B] ${
          active ? 'animate-pulse' : ''
        }`}
      />
    </div>
  );
};

// ============================================================================
// 1. Command Palette (⌘K Quick Launcher)
// ============================================================================
export interface CommandAction {
  id: string;
  label: string;
  category: 'Navigation' | 'Experience Mode' | 'Bot Control' | 'Quick Trade' | 'Live Market';
  shortcut?: string;
  keywords?: string;
  onSelect: () => void;
}

export const CommandPalette: React.FC<{
  actions: CommandAction[];
}> = ({ actions }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tagName = target?.tagName?.toUpperCase() || '';
      const isOwnInput = Boolean(inputRef.current && target === inputRef.current);
      const isEditableTarget =
        !isOwnInput &&
        (Boolean(target?.isContentEditable) ||
          tagName === 'INPUT' ||
          tagName === 'TEXTAREA' ||
          tagName === 'SELECT');

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (isEditableTarget) return;
        e.preventDefault();
        setOpen((prev) => !prev);
        setQuery('');
        setSelectedIndex(0);
      } else if (e.key === 'Escape' && open) {
        e.preventDefault();
        setOpen(false);
      }
    };
    const onCustomOpen = () => {
      setOpen(true);
      setQuery('');
      setSelectedIndex(0);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('krypt-open-command-palette', onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('krypt-open-command-palette', onCustomOpen);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const q = query.trim().toLowerCase();
  const filtered = actions.filter((a) => {
    if (!q) return true;
    return (
      a.label.toLowerCase().includes(q) ||
      a.category.toLowerCase().includes(q) ||
      a.id.toLowerCase().includes(q) ||
      (a.keywords ? a.keywords.toLowerCase().includes(q) : false)
    );
  });

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  return (
    <div
      data-testid="global-command-palette"
      role="presentation"
      className="fixed inset-0 z-[999] flex items-start justify-center pt-20 bg-black/70 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="w-full max-w-lg rounded-2xl bg-[#141413] border border-[#2E2E2B] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#242422]">
          <Search className="w-4 h-4 text-[#10B981]" />
          <input
            ref={inputRef}
            type="text"
            maxLength={120}
            value={query}
            onChange={(e) => setQuery(e.target.value.slice(0, 120))}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) =>
                  filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
                );
              } else if (e.key === 'Enter' && filtered[selectedIndex]) {
                e.preventDefault();
                filtered[selectedIndex].onSelect();
                setOpen(false);
              }
            }}
            aria-label="Search commands, markets, views, or modes"
            placeholder="Jump to market (BTC, ETH, SOL, DOGE, XRP), view, or mode..."
            data-testid="command-palette-input"
            className="w-full rounded-md bg-transparent text-sm text-[#F5F5F3] placeholder-[#A1A09A] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-card)]"
          />
          <button
            type="button"
            data-testid="command-palette-esc-btn"
            aria-label="Close command palette"
            onClick={() => setOpen(false)}
            className="cursor-pointer hover:opacity-80 transition-opacity"
          >
            <Kbd>ESC</Kbd>
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-8 px-4 text-center text-xs text-[#A1A09A] break-words">
              No matching commands found for &ldquo;{query.slice(0, 80)}&rdquo;
            </div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`cmd-action-${item.id}`}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    item.onSelect();
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                    active ? 'bg-[#10B981]/15 text-[#F5F5F3]' : 'text-[#A1A09A] hover:bg-[#1C1C1A]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-[#1C1C1A] border border-[#2E2E2B] text-[#A1A09A]">
                      {item.category}
                    </span>
                    <span className="font-medium text-[#F5F5F3]">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {item.shortcut && <Kbd>{item.shortcut}</Kbd>}
                    <CornerDownLeft className="w-3 h-3 text-[#A1A09A]" />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-[#0C0C0B] border-t border-[#242422] flex items-center justify-between text-[11px] text-[#A1A09A]">
          <div className="flex items-center gap-2">
            <span>Navigate</span>
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
            <span>Select</span>
            <Kbd>↵</Kbd>
          </div>
          <span className="font-mono-num text-[#10B981]">QUORUM ⌘K LAUNCHER</span>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 23. Right-Click / Action Context Menu for Market & Whale Rows
// ============================================================================
export interface ContextMenuState {
  x: number;
  y: number;
  ticker: string;
}

export const RowContextMenu: React.FC<{
  menu: ContextMenuState | null;
  onClose: () => void;
  onBuyYes: (ticker: string) => void;
  onBuyNo: (ticker: string) => void;
  onCopyWhale?: (ticker: string) => void;
  onAskQuant: (ticker: string) => void;
}> = ({ menu, onClose, onBuyYes, onBuyNo, onCopyWhale, onAskQuant }) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const handleOut = (e: MouseEvent) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      onClose();
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('click', handleOut);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('click', handleOut);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const clampedX = typeof window !== 'undefined' ? Math.min(menu.x, window.innerWidth - 220) : menu.x;
  const clampedY = typeof window !== 'undefined' ? Math.min(menu.y, window.innerHeight - 220) : menu.y;

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Actions for ${menu.ticker}`}
      tabIndex={-1}
      data-testid="row-context-menu"
      style={{ top: clampedY, left: clampedX }}
      className="fixed z-[990] w-52 rounded-xl bg-[#141413] border border-[#2E2E2B] shadow-2xl p-1.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-card)]"
    >
      <div className="px-2.5 py-1.5 border-b border-[#242422] font-mono-num font-bold text-[#F5F5F3] flex items-center justify-between">
        <span className="truncate">{menu.ticker}</span>
        <span className="text-[10px] text-[#10B981]">15M</span>
      </div>
      <button
        type="button"
        data-testid="ctx-buy-yes"
        onClick={() => {
          onBuyYes(menu.ticker);
          onClose();
        }}
        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#10B981]/15 text-[#10B981] font-medium mt-1 cursor-pointer"
      >
        <span className="flex items-center gap-1.5">
          <ArrowUpRight className="w-3.5 h-3.5" />
          Buy YES (Up)
        </span>
        <Kbd>Y</Kbd>
      </button>
      <button
        type="button"
        data-testid="ctx-buy-no"
        onClick={() => {
          onBuyNo(menu.ticker);
          onClose();
        }}
        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#EF4444]/15 text-[#EF4444] font-medium cursor-pointer"
      >
        <span className="flex items-center gap-1.5">
          <ArrowDownRight className="w-3.5 h-3.5" />
          Buy NO (Down)
        </span>
        <Kbd>N</Kbd>
      </button>
      {onCopyWhale && (
        <button
          type="button"
          data-testid="ctx-copy-whale"
          onClick={() => {
            onCopyWhale(menu.ticker);
            onClose();
          }}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#1C1C1A] text-[#F5F5F3] cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Copy className="w-3.5 h-3.5 text-[#10B981]" />
            Copy Whale Print
          </span>
          <Kbd>C</Kbd>
        </button>
      )}
      <button
        type="button"
        data-testid="ctx-ask-quant"
        onClick={() => {
          onAskQuant(menu.ticker);
          onClose();
        }}
        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#1C1C1A] text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer"
      >
        <span className="flex items-center gap-1.5">
          <Bot className="w-3.5 h-3.5 text-[#10B981]" />
          Ask The Quant
        </span>
        <Kbd>Q</Kbd>
      </button>
      <button
        type="button"
        data-testid="ctx-copy-ticker"
        onClick={() => {
          navigator.clipboard?.writeText(menu.ticker);
          onClose();
        }}
        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#1C1C1A] text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer border-t border-[#242422] mt-1 pt-1.5"
      >
        <span>Copy Ticker</span>
        <Kbd>⌘C</Kbd>
      </button>
    </div>
  );
};

// ============================================================================
// 9. Coin Tag Group (Multi-select or Single-select Coin Pills)
// ============================================================================
export const COINS_LIST = ['ALL', 'BTC', 'ETH', 'SOL', 'DOGE', 'XRP'] as const;

export const CoinTagGroup: React.FC<{
  value: string;
  onChange: (coin: string) => void;
  testIdPrefix?: string;
  containerTestId?: string;
  counts?: Record<string, number>;
}> = ({
  value,
  onChange,
  testIdPrefix = 'coin-tag',
  containerTestId = 'coin-tag-group',
  counts,
}) => (
  <div
    data-testid={containerTestId}
    className="inline-flex items-center gap-1 flex-wrap bg-[#141413] p-1 rounded-xl border border-[#242422]"
  >
    {COINS_LIST.map((coin) => {
      const active = value === coin;
      const count = counts?.[coin];
      return (
        <button
          key={coin}
          type="button"
          data-testid={`${testIdPrefix}-${coin}`}
          onClick={() => onChange(coin)}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-num font-semibold transition-all cursor-pointer flex items-center gap-1 ${
            active
              ? 'bg-[#10B981] text-[#04120a] shadow-sm'
              : 'bg-transparent text-[#A1A09A] hover:text-[#F5F5F3] hover:bg-[#1C1C1A]'
          }`}
        >
          <span>{coin === 'ALL' ? 'ALL 5' : coin}</span>
          {count !== undefined && (
            <span
              className={`text-[10px] leading-tight px-1 rounded ${
                active ? 'bg-[#04120a]/20 text-[#04120a]' : 'bg-[#242422] text-[#A1A09A]'
              }`}
            >
              {count}
            </span>
          )}
        </button>
      );
    })}
  </div>
);

// ============================================================================
// 19. Date Calendar Picker (Interactive Calendar Grid)
// ============================================================================
export const DateCalendarPicker: React.FC<{
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
}> = ({ selectedDate, onSelectDate }) => {
  const days = [
    '2026-04-06',
    '2026-04-07',
    '2026-04-08',
    '2026-04-09',
    '2026-04-10',
    '2026-04-11',
    '2026-04-12',
  ];

  return (
    <div
      data-testid="date-calendar-picker"
      className="rounded-xl bg-[#0C0C0B] border border-[#242422] p-3 space-y-2.5"
    >
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-[#F5F5F3] flex items-center gap-1.5">
          <CalendarIcon className="w-3.5 h-3.5 text-[#10B981]" />
          April 2026 Journal Window
        </span>
        {selectedDate && (
          <button
            type="button"
            onClick={() => onSelectDate('')}
            className="text-[10px] text-[#10B981] hover:underline cursor-pointer"
          >
            All Dates
          </button>
        )}
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {[
          { id: 'mon', label: 'M' },
          { id: 'tue', label: 'T' },
          { id: 'wed', label: 'W' },
          { id: 'thu', label: 'T' },
          { id: 'fri', label: 'F' },
          { id: 'sat', label: 'S' },
          { id: 'sun', label: 'S' },
        ].map((d) => (
          <span key={d.id} className="text-[10px] text-[#A1A09A] font-mono-num">
            {d.label}
          </span>
        ))}
        {days.map((iso) => {
          const dayNum = iso.split('-')[2];
          const active = selectedDate === iso;
          return (
            <button
              key={iso}
              type="button"
              data-testid={`calendar-day-${iso}`}
              onClick={() => onSelectDate(active ? '' : iso)}
              className={`py-1.5 rounded-lg text-xs font-mono-num font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#10B981] text-[#04120a]'
                  : 'bg-[#141413] text-[#F5F5F3] hover:bg-[#1C1C1A] border border-[#242422]'
              }`}
            >
              {dayNum}
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// 6. Slide-Over Filter Drawer (Coin, Side, Council Approved, Min Size, Date)
// ============================================================================
export const SlideOverFilterDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  title?: string;
  selectedCoin?: string;
  onSelectCoin?: (coin: string) => void;
  selectedSide?: string;
  onSelectSide?: (side: string) => void;
  councilApprovedOnly?: boolean;
  onToggleCouncilApproved?: (val: boolean) => void;
  minContracts?: number;
  onChangeMinContracts?: (val: number) => void;
  selectedDate?: string;
  onSelectDate?: (date: string) => void;
  onReset?: () => void;
  children?: React.ReactNode;
}> = ({
  open,
  onClose,
  title = 'Filter Feed & Journal',
  selectedCoin = 'ALL',
  onSelectCoin,
  selectedSide = 'ALL',
  onSelectSide,
  councilApprovedOnly = false,
  onToggleCouncilApproved,
  minContracts = 0,
  onChangeMinContracts,
  selectedDate = '',
  onSelectDate,
  onReset,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      data-testid="slide-over-filter-drawer"
      role="presentation"
      className="fixed inset-0 z-[950] flex justify-end bg-black/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-sm bg-[#141413] border-l border-[#2E2E2B] h-full p-6 flex flex-col justify-between shadow-2xl overflow-y-auto"
      >
        <div className="space-y-5">
          <div className="flex items-center justify-between border-b border-[#242422] pb-4">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#10B981]" />
              <h3 className="text-sm font-semibold text-[#F5F5F3]">{title}</h3>
            </div>
            <button
              type="button"
              data-testid="close-filter-drawer-btn"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#A1A09A] hover:text-[#F5F5F3] hover:bg-[#1C1C1A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {onSelectCoin && (
            <div className="space-y-2">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-[#A1A09A]">
                15m Crypto Series (Coin Tag Group)
              </label>
              <CoinTagGroup
                value={selectedCoin}
                onChange={onSelectCoin}
                testIdPrefix="drawer-coin"
              />
            </div>
          )}

          {onSelectSide && (
            <div className="space-y-2">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-[#A1A09A]">
                Contract Side / Outcome
              </label>
              <SegmentedControl
                value={selectedSide}
                onChange={onSelectSide}
                options={[
                  { value: 'ALL', label: 'All Sides' },
                  { value: 'YES', label: 'YES / WON' },
                  { value: 'NO', label: 'NO / LOST' },
                ]}
              />
            </div>
          )}

          {onToggleCouncilApproved && (
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#0C0C0B] border border-[#242422]">
              <div>
                <div className="text-xs font-semibold text-[#F5F5F3]">Council Approved Only</div>
                <div className="text-[11px] text-[#A1A09A]">
                  Filter for positive net edge &amp; Council consensus
                </div>
              </div>
              <PillSwitch
                checked={councilApprovedOnly}
                onChange={onToggleCouncilApproved}
                testId="drawer-council-switch"
              />
            </div>
          )}

          {onChangeMinContracts !== undefined && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#A1A09A] font-medium">Minimum Print Size</span>
                <span className="font-mono-num text-[#10B981] font-bold">
                  {minContracts} contracts
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={250}
                step={10}
                value={minContracts}
                onChange={(e) => onChangeMinContracts(Number(e.target.value))}
                className="w-full accent-[#10B981] cursor-pointer"
              />
            </div>
          )}

          {onSelectDate && (
            <div className="space-y-2">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-[#A1A09A]">
                Settlement Date Calendar
              </label>
              <DateCalendarPicker selectedDate={selectedDate} onSelectDate={onSelectDate} />
            </div>
          )}

          {children && <div className="space-y-4">{children}</div>}
        </div>

        <div className="pt-4 border-t border-[#242422] flex items-center justify-between gap-2 mt-6">
          {onReset && (
            <button
              type="button"
              data-testid="reset-filter-drawer-btn"
              onClick={onReset}
              className="px-3 py-2 rounded-xl border border-[#2E2E2B] text-xs font-semibold text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer"
            >
              Reset Filters
            </button>
          )}
          <button
            type="button"
            data-testid="apply-filter-drawer-btn"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl bg-[#10B981] text-[#04120a] font-semibold text-xs hover:bg-[#10B981]/90 transition-colors cursor-pointer"
          >
            Apply &amp; Close
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 10. Plain-English Quant Tooltip
// ============================================================================
export const QuantTooltip: React.FC<{
  label: string;
  explanation: string;
  children?: React.ReactNode;
}> = ({ label, explanation, children }) => (
  <span className="group relative inline-flex items-center gap-1 cursor-help">
    {children || <span>{label}</span>}
    <HelpCircle className="w-3 h-3 text-[#A1A09A] group-hover:text-[#10B981] transition-colors shrink-0" />
    <span
      role="tooltip"
      className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-60 p-2.5 rounded-xl bg-[#141413] border border-[#2E2E2B] text-[11px] leading-relaxed text-[#F5F5F3] shadow-xl opacity-0 group-hover:opacity-100 transition-opacity z-50 font-sans font-normal"
    >
      <strong className="block text-[#10B981] font-semibold mb-0.5">{label}</strong>
      {explanation}
    </span>
  </span>
);

// ============================================================================
// 2–3. Table Pagination Bar
// ============================================================================
export const TablePagination: React.FC<{
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
}> = ({ currentPage, totalPages, totalItems, onPageChange }) => {
  const safeTotalPages = Math.max(1, totalPages);
  return (
    <div
      data-testid="table-pagination"
      className="flex items-center justify-between px-4 py-2.5 border-t border-[#242422] bg-[#141413] text-xs text-[#A1A09A]"
    >
      <span className="font-mono-num">
        Page <strong className="text-[#F5F5F3]">{currentPage}</strong> of{' '}
        <strong className="text-[#F5F5F3]">{safeTotalPages}</strong> ({totalItems} rows)
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          data-testid="pagination-prev-btn"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          className="px-2.5 py-1 rounded-lg bg-[#1C1C1A] border border-[#2E2E2B] text-[#F5F5F3] disabled:opacity-40 hover:border-[#10B981]/50 cursor-pointer disabled:cursor-not-allowed flex items-center gap-1"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Prev
        </button>
        <button
          type="button"
          data-testid="pagination-next-btn"
          disabled={currentPage >= safeTotalPages}
          onClick={() => onPageChange(Math.min(safeTotalPages, currentPage + 1))}
          className="px-2.5 py-1 rounded-lg bg-[#1C1C1A] border border-[#2E2E2B] text-[#F5F5F3] disabled:opacity-40 hover:border-[#10B981]/50 cursor-pointer disabled:cursor-not-allowed flex items-center gap-1"
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 20. Accent / 3D HUD Color Picker (for Control Center)
// ============================================================================
export const ACCENT_SWATCHES = [
  { name: 'Kalshi Emerald', hex: '#10B981' },
  { name: 'Quant Cyan', hex: '#06B6D4' },
  { name: 'Solana Violet', hex: '#8B5CF6' },
  { name: 'Bitcoin Amber', hex: '#F59E0B' },
  { name: 'Neon Rose', hex: '#F43F5E' },
];

export const AccentColorPicker: React.FC<{
  value: string;
  onChange: (hex: string) => void;
  themeMode?: 'dark' | 'light';
}> = ({ value, onChange, themeMode = 'dark' }) => {
  const isLight = themeMode === 'light';
  return (
    <div
      data-testid="accent-color-picker"
      className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${
        isLight
          ? 'bg-white text-zinc-900 border-zinc-200'
          : 'bg-[#0C0C0B] text-[#F5F5F3] border-[#242422]'
      }`}
    >
      <div className="flex items-center gap-2">
        <Palette className="w-4 h-4 text-[#10B981]" />
        <div>
          <div className={`text-xs font-semibold ${isLight ? 'text-zinc-900' : 'text-[#F5F5F3]'}`}>
            Terminal &amp; 3D HUD Accent
          </div>
          <div className={`text-[10px] font-mono-num ${isLight ? 'text-zinc-500' : 'text-[#A1A09A]'}`}>
            {value}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        {ACCENT_SWATCHES.map((swatch) => {
          const active = value.toLowerCase() === swatch.hex.toLowerCase();
          return (
            <button
              key={swatch.hex}
              type="button"
              title={swatch.name}
              data-testid={`accent-swatch-${swatch.hex}`}
              onClick={() => onChange(swatch.hex)}
              style={{ backgroundColor: swatch.hex }}
              className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                active
                  ? isLight
                    ? 'scale-110 ring-2 ring-zinc-900'
                    : 'scale-110 ring-2 ring-white'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              {active && <Check className="w-3.5 h-3.5 text-[#04120a]" />}
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// 18. Crisp Pill Switch
// ============================================================================
export const PillSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  testId?: string;
}> = ({ checked, onChange, label, testId }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    data-testid={testId}
    onClick={() => onChange(!checked)}
    className="inline-flex items-center gap-2 cursor-pointer"
  >
    <span
      className={`w-9 h-5 rounded-full transition-colors p-0.5 flex items-center ${
        checked ? 'bg-[#10B981]' : 'bg-[#2E2E2B]'
      }`}
    >
      <span
        className={`w-4 h-4 rounded-full bg-white transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </span>
    {label && <span className="text-xs text-[#F5F5F3] font-medium">{label}</span>}
  </button>
);

// ============================================================================
// 16. Searchable ComboBox (Agent & Ticker Quick Selector)
// ============================================================================
export const ComboBox: React.FC<{
  options: { value: string; label: string; sublabel?: string; online?: boolean }[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}> = ({ options, value, onChange, placeholder = 'Select option...' }) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const current = options.find((o) => o.value === value);
  const filtered = options.filter(
    (o) =>
      o.label.toLowerCase().includes(search.toLowerCase()) ||
      (o.sublabel && o.sublabel.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="relative" data-testid="ui-combobox">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#141413] border border-[#242422] text-xs text-[#F5F5F3] hover:border-[#10B981]/50 cursor-pointer"
      >
        <span className="flex items-center gap-2 truncate">
          {current?.online !== undefined && (
            <span
              className={`w-2 h-2 rounded-full ${
                current.online ? 'bg-[#10B981]' : 'bg-[#A1A09A]'
              }`}
            />
          )}
          <span className="font-semibold">{current ? current.label : placeholder}</span>
        </span>
        <MoreHorizontal className="w-3.5 h-3.5 text-[#A1A09A]" />
      </button>
      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-xl bg-[#141413] border border-[#2E2E2B] shadow-xl p-1.5">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Filter options"
            placeholder="Filter..."
            className="w-full px-2.5 py-1.5 mb-1 rounded-lg bg-[#0C0C0B] border border-[#242422] text-xs text-[#F5F5F3] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-card)]"
          />
          <div className="max-h-44 overflow-y-auto space-y-0.5">
            {filtered.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs hover:bg-[#1C1C1A] text-left cursor-pointer"
              >
                <span className="text-[#F5F5F3] font-medium">{opt.label}</span>
                {opt.sublabel && (
                  <span className="text-[10px] font-mono-num text-[#A1A09A]">{opt.sublabel}</span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 12. Actionable Notification Toast Card
// ============================================================================
export const ActionableNotificationCard: React.FC<{
  title: string;
  description: string;
  onView?: () => void;
  onDismiss?: () => void;
}> = ({ title, description, onView, onDismiss }) => (
  <div className="rounded-2xl bg-[#141413] border border-[#2E2E2B] p-4 shadow-xl flex items-start gap-3">
    <div className="w-8 h-8 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center text-[#10B981] shrink-0">
      <Bell className="w-4 h-4" />
    </div>
    <div className="flex-1 min-w-0">
      <div className="text-xs font-semibold text-[#F5F5F3]">{title}</div>
      <div className="text-[11px] text-[#A1A09A] mt-0.5">{description}</div>
      <div className="flex items-center gap-3 mt-2">
        {onView && (
          <button
            type="button"
            onClick={onView}
            className="text-[11px] font-semibold text-[#10B981] hover:underline cursor-pointer"
          >
            View Fill
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="text-[11px] text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  </div>
);

// ============================================================================
// 25. Perceived-Speed Skeleton Loaders (Dark & Light Mode, CLS-safe)
// ============================================================================
export interface SkeletonBlockProps {
  className?: string;
  width?: string | number;
  height?: string | number;
  rounded?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
}

export const SkeletonBlock: React.FC<SkeletonBlockProps> = ({
  className = 'h-4 w-full',
  width,
  height,
  rounded = 'md',
}) => {
  const radiusClass =
    rounded === 'sm'
      ? 'rounded-sm'
      : rounded === 'lg'
      ? 'rounded-lg'
      : rounded === 'xl'
      ? 'rounded-xl'
      : rounded === 'full'
      ? 'rounded-full'
      : 'rounded-md';
  const style: React.CSSProperties = {};
  if (width !== undefined) style.width = typeof width === 'number' ? `${width}px` : width;
  if (height !== undefined) style.height = typeof height === 'number' ? `${height}px` : height;

  return (
    <div
      aria-hidden="true"
      data-testid="skeleton-block"
      style={Object.keys(style).length > 0 ? style : undefined}
      className={`animate-pulse bg-[var(--border-subtle)] ${radiusClass} ${className}`}
    />
  );
};

export interface SkeletonRowProps {
  columns?: number;
  showAvatar?: boolean;
  height?: string | number;
  className?: string;
}

export const SkeletonRow: React.FC<SkeletonRowProps> = ({
  columns = 3,
  showAvatar = false,
  height,
  className = '',
}) => {
  const colCount = Math.max(1, Math.floor(columns));
  const style: React.CSSProperties | undefined =
    height !== undefined ? { minHeight: typeof height === 'number' ? `${height}px` : height } : undefined;

  return (
    <div
      aria-hidden="true"
      data-testid="skeleton-row"
      style={style}
      className={`flex items-center gap-3 min-h-[44px] px-3 py-2 border-b border-[var(--border-subtle)] last:border-b-0 ${className}`}
    >
      {showAvatar && <SkeletonBlock rounded="full" width={32} height={32} className="shrink-0" />}
      {Array.from({ length: colCount }).map((_, idx) => (
        <SkeletonBlock
          key={idx}
          className={
            idx === 0
              ? 'h-3.5 flex-[2] min-w-[64px]'
              : idx === colCount - 1
              ? 'h-3.5 w-16 shrink-0'
              : 'h-3.5 flex-1 min-w-[48px]'
          }
        />
      ))}
    </div>
  );
};

const SKELETON_LINE_WIDTHS = ['w-full', 'w-11/12', 'w-3/4', 'w-5/6', 'w-2/3'] as const;

export interface SkeletonCardProps {
  lines?: number;
  showHeader?: boolean;
  showFooter?: boolean;
  height?: string | number;
  className?: string;
}

export const SkeletonCard: React.FC<SkeletonCardProps> = ({
  lines = 3,
  showHeader = true,
  showFooter = false,
  height,
  className = '',
}) => {
  const lineCount = Math.max(0, Math.floor(lines));
  const style: React.CSSProperties | undefined =
    height !== undefined ? { minHeight: typeof height === 'number' ? `${height}px` : height } : undefined;

  return (
    <div
      role="status"
      aria-busy="true"
      data-testid="skeleton-card"
      style={style}
      className={`rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-3 min-h-[120px] ${className}`}
    >
      <span className="sr-only">Loading content...</span>
      {showHeader && (
        <div aria-hidden="true" className="flex items-center justify-between gap-3">
          <SkeletonBlock className="h-4 w-2/5" />
          <SkeletonBlock rounded="full" className="h-5 w-16 shrink-0" />
        </div>
      )}
      {lineCount > 0 && (
        <div aria-hidden="true" className="space-y-2">
          {Array.from({ length: lineCount }).map((_, idx) => (
            <SkeletonBlock
              key={idx}
              className={`h-3 ${SKELETON_LINE_WIDTHS[idx % SKELETON_LINE_WIDTHS.length]}`}
            />
          ))}
        </div>
      )}
      {showFooter && (
        <div aria-hidden="true" className="pt-2 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)]">
          <SkeletonBlock className="h-7 w-24" rounded="lg" />
          <SkeletonBlock className="h-7 w-16" rounded="lg" />
        </div>
      )}
    </div>
  );
};
