import React, { useEffect, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { useTripSpend } from '../../context/TripSpendContext';
import { CURRENCIES } from '../../lib/currencies';
import type { CurrencyCode, Trip, TripStatus } from '../../types';
import { Modal } from '../ui/Primitives';

interface TripFormModalProps {
  open: boolean;
  onClose: () => void;
  editingTrip?: Trip | null;
}

const PRESET_COVERS = [
  {
    label: 'Paris',
    url: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1200&q=80',
  },
  {
    label: 'Goa Beach',
    url: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=1200&q=80',
  },
  {
    label: 'Mountains',
    url: 'https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1200&q=80',
  },
  {
    label: 'Tokyo',
    url: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=1200&q=80',
  },
];

export function TripFormModal({ open, onClose, editingTrip }: TripFormModalProps) {
  const { state, createTrip, updateTrip, pushToast } = useTripSpend();

  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    return d.toISOString().slice(0, 10);
  });
  const [budget, setBudget] = useState('25000');
  const [currency, setCurrency] = useState<CurrencyCode>(state.currentUser.defaultCurrency);
  const [status, setStatus] = useState<TripStatus>('active');
  const [coverImageUrl, setCoverImageUrl] = useState(PRESET_COVERS[1].url);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingTrip) {
      setName(editingTrip.name);
      setDestination(editingTrip.destination);
      setDescription(editingTrip.description);
      setStartDate(editingTrip.startDate);
      setEndDate(editingTrip.endDate);
      setBudget(String(editingTrip.budget));
      setCurrency(editingTrip.currency);
      setStatus(editingTrip.status);
      setCoverImageUrl(editingTrip.coverImageUrl ?? PRESET_COVERS[0].url);
    } else {
      setName('');
      setDestination('');
      setDescription('');
      const today = new Date().toISOString().slice(0, 10);
      const later = new Date();
      later.setDate(later.getDate() + 5);
      setStartDate(today);
      setEndDate(later.toISOString().slice(0, 10));
      setBudget('25000');
      setCurrency(state.currentUser.defaultCurrency);
      setStatus('active');
      setCoverImageUrl(PRESET_COVERS[1].url);
    }
  }, [open, editingTrip, state.currentUser.defaultCurrency]);

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      pushToast('Cover image must be under 2 MB in local mode.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setCoverImageUrl(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !destination.trim()) {
      setError('Trip name and destination are required.');
      return;
    }
    if (endDate < startDate) {
      setError('End date must be on or after start date.');
      return;
    }
    const budgetNum = Number(budget) || 0;
    if (budgetNum < 0) {
      setError('Budget cannot be negative.');
      return;
    }

    const data = {
      name,
      destination,
      description,
      startDate,
      endDate,
      budget: budgetNum,
      currency,
      status,
      coverImageUrl,
    };

    if (editingTrip) updateTrip(editingTrip.id, data);
    else createTrip(data);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingTrip ? 'Edit Trip' : 'Create New Trip'}
      subtitle="Set dates, budget, currency, and cover destination"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        {error && (
          <div className="px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400 text-xs font-semibold">
            {error}
          </div>
        )}

        {/* Cover preview + quick pick */}
        <div className="relative h-32 rounded-2xl overflow-hidden border border-[var(--ts-border)]">
          <img src={coverImageUrl} alt="Trip cover" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent flex items-end justify-between p-3">
            <div className="flex gap-1.5">
              {PRESET_COVERS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setCoverImageUrl(preset.url)}
                  className="px-2 py-1 rounded-lg bg-black/50 hover:bg-black/70 backdrop-blur-sm text-[10px] font-bold text-white cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <label className="px-2.5 py-1 rounded-lg bg-white/90 text-slate-900 text-[10px] font-bold flex items-center gap-1 cursor-pointer">
              <ImagePlus className="w-3 h-3" /> Upload
              <input type="file" accept="image/*" onChange={handleCoverUpload} className="hidden" />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
              Trip Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Kerala Backwaters"
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
              Destination *
            </label>
            <input
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g., Alleppey & Munnar"
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
              Start Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
              End Date
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
              Budget
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
              Currency
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TripStatus)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
            >
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
            Description
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief trip plan, itinerary notes..."
            className="w-full px-3.5 py-2 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2 border-t border-[var(--ts-border)]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-[var(--ts-surface-2)] hover:bg-[var(--ts-surface-hover)] text-sm font-bold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#2DB668] to-[#4BD387] text-white text-sm font-bold shadow-lg shadow-emerald-500/20 cursor-pointer"
          >
            {editingTrip ? 'Save Trip' : 'Create Trip'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
