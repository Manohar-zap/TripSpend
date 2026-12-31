import type { ExpenseCategory } from '../types';

export interface CategoryMeta {
  id: ExpenseCategory;
  label: string;
  shortLabel: string;
  cardBg: string; // vibrant solid tile matching the reference design
  cardGradient: string;
  badgeBg: string;
  chartColor: string;
  textColor: string;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'accommodation',
    label: 'Accommodation',
    shortLabel: 'Stays',
    cardBg: '#7E1CA1',
    cardGradient: 'linear-gradient(155deg, #9124B8 0%, #6B148C 100%)',
    badgeBg: '#6B248A',
    chartColor: '#A855F7',
    textColor: '#F3E8FF',
  },
  {
    id: 'food',
    label: 'Food and Restaurants',
    shortLabel: 'Food',
    cardBg: '#154BB3',
    cardGradient: 'linear-gradient(155deg, #1E5CD1 0%, #103A8F 100%)',
    badgeBg: '#1E4699',
    chartColor: '#3B82F6',
    textColor: '#DBEAFE',
  },
  {
    id: 'transportation',
    label: 'Transportation',
    shortLabel: 'Transport',
    cardBg: '#C4B61B',
    cardGradient: 'linear-gradient(155deg, #D9CA29 0%, #A99B0E 100%)',
    badgeBg: '#8F8415',
    chartColor: '#EAB308',
    textColor: '#FEF9C3',
  },
  {
    id: 'tickets',
    label: 'Tickets and Entry Fees',
    shortLabel: 'Tickets',
    cardBg: '#11748A',
    cardGradient: 'linear-gradient(155deg, #178EA8 0%, #0D5B6D 100%)',
    badgeBg: '#165F70',
    chartColor: '#06B6D4',
    textColor: '#CFFAFE',
  },
  {
    id: 'fuel',
    label: 'Fuel',
    shortLabel: 'Fuel',
    cardBg: '#D4621C',
    cardGradient: 'linear-gradient(155deg, #E8742B 0%, #B34D10 100%)',
    badgeBg: '#9B4817',
    chartColor: '#F97316',
    textColor: '#FFEDD5',
  },
  {
    id: 'shopping',
    label: 'Shopping',
    shortLabel: 'Shopping',
    cardBg: '#BE2862',
    cardGradient: 'linear-gradient(155deg, #D93877 0%, #991D4D 100%)',
    badgeBg: '#8E234D',
    chartColor: '#EC4899',
    textColor: '#FCE7F3',
  },
  {
    id: 'activities',
    label: 'Activities and Entertainment',
    shortLabel: 'Activities',
    cardBg: '#4638B5',
    cardGradient: 'linear-gradient(155deg, #5A4AD4 0%, #362896 100%)',
    badgeBg: '#3B308F',
    chartColor: '#6366F1',
    textColor: '#E0E7FF',
  },
  {
    id: 'groceries',
    label: 'Groceries',
    shortLabel: 'Groceries',
    cardBg: '#2E8E5A',
    cardGradient: 'linear-gradient(155deg, #3CAE71 0%, #217045 100%)',
    badgeBg: '#256B45',
    chartColor: '#22C55E',
    textColor: '#DCFCE7',
  },
  {
    id: 'other',
    label: 'Other Expenses',
    shortLabel: 'Other',
    cardBg: '#455A6C',
    cardGradient: 'linear-gradient(155deg, #577085 0%, #364756 100%)',
    badgeBg: '#3E5161',
    chartColor: '#94A3B8',
    textColor: '#E2E8F0',
  },
];

export const CATEGORY_MAP: Record<ExpenseCategory, CategoryMeta> = CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ExpenseCategory, CategoryMeta>
);
