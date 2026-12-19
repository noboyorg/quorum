import React from 'react';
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

  return (
    <nav
      aria-label="Mobile quick navigation"
      data-testid="android-mobile-bottom-nav"
      className="md:hidden shrink-0 border-t border-[#242422] bg-[#0D0D0C]/98 backdrop-blur-md px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-5 gap-0.5">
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
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'text-[#10B981] bg-[#10B981]/10'
                  : 'text-[#A1A09A] hover:text-[#F5F5F3] hover:bg-[#141413]'
              }`}
            >
              {renderTabIcon(tab.id)}
              <span className="truncate max-w-full leading-tight">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
