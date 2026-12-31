import { CATEGORIES } from '../../lib/categories';
import { formatMoney } from '../../lib/currencies';
import { cn } from '../../lib/utils';
import type { CurrencyCode, Expense, ExpenseCategory } from '../../types';
import { CategoryWatermark } from '../CategoryIcons';

interface CategoryRailProps {
  expenses: Expense[];
  currency: CurrencyCode;
  selectedCategory: ExpenseCategory | 'all';
  onSelectCategory: (cat: ExpenseCategory | 'all') => void;
}

/**
 * Horizontal vibrant color-coded category cards faithfully adapted from the uploaded design.
 * Clicking a card filters the expense feed below; tapping again resets to all.
 */
export function CategoryRail({
  expenses,
  currency,
  selectedCategory,
  onSelectCategory,
}: CategoryRailProps) {
  const totalsByCategory = expenses.reduce(
    (acc, exp) => {
      acc[exp.category] = (acc[exp.category] ?? 0) + exp.amount;
      return acc;
    },
    {} as Record<string, number>
  );

  // Order the 4 signature tiles first (Flights/Stays, Food, Transport, Tickets), matching the screenshot rhythm
  return (
    <div className="relative">
      <div className="flex gap-2.5 sm:gap-3 overflow-x-auto no-scrollbar touch-pan-x pb-1 pt-0.5 -mx-4 px-4 sm:mx-0 sm:px-0 snap-x snap-mandatory">
        {CATEGORIES.map((cat) => {
          const spent = totalsByCategory[cat.id] ?? 0;
          const isSelected = selectedCategory === cat.id;

          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(isSelected ? 'all' : cat.id)}
              style={{ background: cat.cardGradient }}
              className={cn(
                'relative snap-start shrink-0 w-[108px] sm:w-[126px] h-[126px] sm:h-[138px] rounded-[20px] p-3 text-left overflow-hidden flex flex-col justify-between transition-all duration-200 cursor-pointer group shadow-lg active:scale-95',
                isSelected
                  ? 'ring-3 ring-white shadow-xl -translate-y-0.5'
                  : 'hover:-translate-y-0.5 hover:brightness-105 opacity-95 hover:opacity-100'
              )}
              aria-pressed={isSelected}
              title={`Filter by ${cat.label}`}
            >
              <div className="relative z-10 flex flex-col gap-0.5">
                <span className="text-[14px] font-bold text-white leading-tight drop-shadow-sm">
                  {cat.shortLabel}
                </span>
                {spent > 0 && (
                  <span className="text-[11px] font-bold text-white/85 tabular-nums">
                    {formatMoney(spent, currency, { compact: true })}
                  </span>
                )}
              </div>

              {/* Giant cropped watermark icon matching the reference design */}
              <div className="absolute -bottom-3 -left-2 pointer-events-none transition-transform duration-300 group-hover:scale-105">
                <CategoryWatermark category={cat.id} />
              </div>

              {isSelected && (
                <span className="relative z-10 self-end px-2 py-0.5 rounded-full bg-white/95 text-[10px] font-extrabold text-slate-900 shadow-sm">
                  Active
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
