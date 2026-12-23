import React from 'react';
import { LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import {
  BookOpen,
  Bot,
  Globe,
  LayoutDashboard,
  Menu,
  Radar,
  Terminal,
  TrendingUp,
  Waves,
} from 'lucide-react';
import {
  type ExperienceMode,
  resolveAndroidBottomNavTabs,
  triggerAndroidHapticIfAvailable,
} from '../utils/androidPwaSupport';

interface MobileAndroidBottomNavProps {
  activeView: string;
  experienceMode: ExperienceMode;
  onSelectView: (view: string) => void;
  onOpenMobileMenu: () => void;
}

function renderTabIcon(id: string): React.ReactNode {
  const cls = 'w-4 h-4 shrink-0';
  switch (id) {
    case 'home':
      return <LayoutDashboard className={cls} aria-hidden="true" />;
    case 'book':
      return <BookOpen className={cls} aria-hidden="true" />;
    case 'whales':
      return <Waves className={cls} aria-hidden="true" />;
    case 'agents':
      return <Bot className={cls} aria-hidden="true" />;
    case 'signals':
      return <Radar className={cls} aria-hidden="true" />;
    case 'positions':
      return <TrendingUp className={cls} aria-hidden="true" />;
    case 'terminal':
      return <Terminal className={cls} aria-hidden="true" />;
    case 'hub':
      return <Globe className={cls} aria-hidden="true" />;
    default:
      return <Menu className={cls} aria-hidden="true" />;
  }
}

export const MobileAndroidBottomNav: React.FC<MobileAndroidBottomNavProps> = ({
  activeView,
  experienceMode,
  onSelectView,
  onOpenMobileMenu,
}) => {
  const tabs = resolveAndroidBottomNavTabs(experienceMode);
  const prefersReducedMotion = Boolean(useReducedMotion());

  return (
    <nav
      aria-label="Mobile quick navigation"
      data-testid="android-mobile-bottom-nav"
      className="md:hidden shrink-0 border-t border-[rgba(20,20,19,0.10)] dark:border-[rgba(255,255,255,0.10)] bg-[rgba(250,249,245,0.90)] dark:bg-[rgba(13,13,12,0.88)] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]"
    >
      <LayoutGroup id="quorum-mobile-bottom-nav">
        <div className="relative isolate grid grid-cols-5 gap-0.5">
          {tabs.map((tab) => {
            const isMenu = tab.view === '__MENU__';
            const isActive =
              !isMenu &&
              (activeView === tab.view ||
                (tab.view === 'Agent Hub' &&
                  (activeView === 'Agent Hub' ||
                    activeView === 'Council' ||
                    activeView === 'Spaceship' ||
                    activeView === 'Planets')));

            return (
              <button
                key={tab.id}
                type="button"
                data-testid={tab.testId}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  triggerAndroidHapticIfAvailable('light');
                  if (isMenu) {
                    onOpenMobileMenu();
                  } else {
                    onSelectView(tab.view);
                  }
                }}
                className={`relative min-h-[48px] min-w-0 flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10px] transition-[color,background-color,transform] duration-150 motion-reduce:transition-none active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 focus-visible:ring-offset-1 focus-visible:ring-offset-[#FAF9F5] dark:focus-visible:ring-offset-[#0D0D0C] cursor-pointer ${
                  isActive
                    ? 'font-semibold text-[#065F46] dark:text-[#34D399]'
                    : 'font-medium text-[#575652] hover:text-[#141413] hover:bg-[rgba(20,20,19,0.04)] dark:text-[#A1A09A] dark:hover:text-[#F5F5F3] dark:hover:bg-[rgba(255,255,255,0.05)]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="quorum-mobile-nav-pill"
                    aria-hidden="true"
                    data-active-lens="true"
                    style={{ borderRadius: 12 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 460, damping: 34, mass: 0.7 }
                    }
                    className="pointer-events-none absolute inset-0 rounded-xl border will-change-transform bg-[linear-gradient(180deg,rgba(4,120,87,0.14)_0%,rgba(4,120,87,0.06)_100%)] border-[rgba(4,120,87,0.28)] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),inset_0_-1px_0_rgba(4,120,87,0.10),0_1px_4px_rgba(20,20,19,0.08)] dark:bg-[linear-gradient(180deg,rgba(16,185,129,0.20)_0%,rgba(16,185,129,0.08)_100%)] dark:border-[rgba(52,211,153,0.34)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.22),inset_0_-1px_0_rgba(16,185,129,0.14),0_2px_10px_-2px_rgba(0,0,0,0.5)]"
                  >
                    <span className="pointer-events-none absolute inset-x-2.5 top-0 h-px rounded-full bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.9),transparent)] dark:bg-[linear-gradient(90deg,transparent,rgba(167,243,208,0.65),transparent)]" />
                  </motion.span>
                )}
                <span
                  className={`relative z-10 flex items-center justify-center transition-transform duration-150 motion-reduce:transition-none ${
                    isActive ? 'scale-[1.05]' : ''
                  }`}
                >
                  {renderTabIcon(tab.id)}
                </span>
                <span className="relative z-10 truncate max-w-full leading-tight">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </LayoutGroup>
    </nav>
  );
};
