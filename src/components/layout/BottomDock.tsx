import {
  ArrowLeftRight,
  BarChart3,
  Calendar,
  Plus,
  ReceiptText,
  Search,
  Users,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import type { NavTab } from '../../types';

interface BottomDockProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  onQuickAdd: () => void;
  pendingDebtsCount: number;
}

const LEFT_ITEMS: { id: NavTab; label: string; icon: typeof ReceiptText }[] = [
  { id: 'home', label: 'Home', icon: ReceiptText },
  { id: 'trips', label: 'Trips', icon: Calendar },
  { id: 'analytics', label: 'Charts', icon: BarChart3 },
];

const RIGHT_ITEMS: { id: NavTab; label: string; icon: typeof Users }[] = [
  { id: 'groups', label: 'Groups', icon: Users },
  { id: 'expenses', label: 'Search', icon: Search },
  { id: 'settlements', label: 'Settle', icon: ArrowLeftRight },
];

/**
 * Signature mobile dock faithfully inspired by the uploaded UI design:
 * deep obsidian bar with a smooth concave center notch cradling the floating emerald "+" FAB.
 */
export function BottomDock({
  activeTab,
  onSelect,
  onQuickAdd,
  pendingDebtsCount,
}: BottomDockProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 pointer-events-none no-print bg-[var(--ts-dock)]/0"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="relative max-w-[560px] mx-auto h-[78px] pointer-events-auto">
        {/* Safe-area backing bar for notched iPhones / gesture bars */}
        <div
          className="fixed bottom-0 inset-x-0 bg-[var(--ts-dock)] lg:hidden -z-10"
          style={{ height: 'env(safe-area-inset-bottom)' }}
          aria-hidden="true"
        />

        {/* Notched dock SVG background */}
        <svg
          viewBox="0 0 400 78"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full drop-shadow-[0_-8px_24px_rgba(0,0,0,0.32)]"
          aria-hidden="true"
        >
          <path
            d="M0,16 Q0,8 10,8 L142,8 C160,8 164,14 170,26 C176,40 186,48 200,48 C214,48 224,40 230,26 C236,14 240,8 258,8 L390,8 Q400,8 400,16 L400,78 L0,78 Z"
            fill="var(--ts-dock)"
          />
          <path
            d="M0,16 Q0,8 10,8 L142,8 C160,8 164,14 170,26 C176,40 186,48 200,48 C214,48 224,40 230,26 C236,14 240,8 258,8 L390,8 Q400,8 400,16"
            fill="none"
            stroke="var(--ts-border-strong)"
            strokeWidth="1"
          />
        </svg>

        {/* Center floating emerald FAB */}
        <button
          type="button"
          onClick={onQuickAdd}
          aria-label="Add expense"
          className="absolute left-1/2 -top-[20px] -translate-x-1/2 w-[56px] h-[56px] rounded-full bg-gradient-to-br from-[#4BD387] to-[#28A861] text-white flex items-center justify-center shadow-[0_8px_24px_rgba(52,199,120,0.45)] hover:scale-105 active:scale-95 transition cursor-pointer"
        >
          <Plus className="w-7 h-7" strokeWidth={2.6} />
        </button>

        {/* Left & Right nav icon slots */}
        <div className="relative z-10 h-full pt-3 pb-1 px-1.5 grid grid-cols-[1fr_72px_1fr] items-center">
          <div className="flex items-center justify-around">
            {LEFT_ITEMS.map(({ id, label, icon: Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelect(id)}
                  className={cn(
                    'flex flex-col items-center justify-center gap-0.5 min-w-[48px] min-h-[48px] px-2 py-1 rounded-xl active:scale-95 transition cursor-pointer',
                    isActive
                      ? 'text-[#44C47D]'
                      : 'text-[var(--ts-text-muted)] hover:text-[var(--ts-text)]'
                  )}
                  aria-label={label}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon className="w-[22px] h-[22px]" strokeWidth={isActive ? 2.4 : 1.9} />
                  <span className="text-[10px] font-semibold tracking-tight">{label}</span>
                </button>
              );
            })}
          </div>

          <div aria-hidden="true" />

          <div className="flex items-center justify-around">
            {RIGHT_ITEMS.map(({ id, label, icon: Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelect(id)}
                  className={cn(
                    'relative flex flex-col items-center justify-center gap-0.5 min-w-[48px] min-h-[48px] px-2 py-1 rounded-xl active:scale-95 transition cursor-pointer',
                    isActive
                      ? 'text-[#44C47D]'
                      : 'text-[var(--ts-text-muted)] hover:text-[var(--ts-text)]'
                  )}
                  aria-label={label}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon className="w-[22px] h-[22px]" strokeWidth={isActive ? 2.4 : 1.9} />
                  <span className="text-[10px] font-semibold tracking-tight">{label}</span>
                  {id === 'settlements' && pendingDebtsCount > 0 && (
                    <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-amber-400 ring-2 ring-[var(--ts-dock)]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </nav>
  );
}
