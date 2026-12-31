import {
  BedDouble,
  CarFront,
  Compass,
  Fuel,
  Landmark,
  Package,
  ShoppingBag,
  ShoppingCart,
  Utensils,
  Plane,
} from 'lucide-react';
import type { ExpenseCategory } from '../types';

interface IconProps {
  category: ExpenseCategory;
  className?: string;
  strokeWidth?: number;
}

export function CategoryIcon({ category, className = 'w-5 h-5', strokeWidth = 2 }: IconProps) {
  switch (category) {
    case 'accommodation':
      return <BedDouble className={className} strokeWidth={strokeWidth} />;
    case 'food':
      return <Utensils className={className} strokeWidth={strokeWidth} />;
    case 'transportation':
      return <CarFront className={className} strokeWidth={strokeWidth} />;
    case 'tickets':
      return <Landmark className={className} strokeWidth={strokeWidth} />;
    case 'fuel':
      return <Fuel className={className} strokeWidth={strokeWidth} />;
    case 'shopping':
      return <ShoppingBag className={className} strokeWidth={strokeWidth} />;
    case 'activities':
      return <Compass className={className} strokeWidth={strokeWidth} />;
    case 'groceries':
      return <ShoppingCart className={className} strokeWidth={strokeWidth} />;
    case 'other':
    default:
      return <Package className={className} strokeWidth={strokeWidth} />;
  }
}

/**
 * Large stylized cropped watermark icon matching the bold colorful category tiles in the UI reference.
 */
export function CategoryWatermark({ category }: { category: ExpenseCategory }) {
  if (category === 'accommodation') {
    return (
      <Plane
        className="w-[88px] h-[88px] text-white/90 rotate-12 fill-white/85"
        strokeWidth={1.2}
      />
    );
  }
  return (
    <CategoryIcon
      category={category}
      className="w-[82px] h-[82px] text-white/90"
      strokeWidth={1.8}
    />
  );
}
