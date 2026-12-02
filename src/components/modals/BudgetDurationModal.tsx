import { useState, useEffect, useMemo } from 'react';
import { X, Calendar, Info, Pencil, Plus, RotateCcw, Check } from 'lucide-react';
import { format, differenceInDays, startOfDay, addDays } from 'date-fns';
import {
  useStore,
  DEFAULT_DURATION_PRESETS,
  type DurationPreset,
} from '../../store/useStore';
import { Button } from '../ui/Button';
import { registerModal } from '../../lib/modalStack';

interface BudgetDurationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function toInputDate(isoStr: string | undefined, fallback: Date): string {
  if (!isoStr) return format(fallback, 'yyyy-MM-dd');
  const d = new Date(isoStr);
  return Number.isNaN(d.getTime()) ? format(fallback, 'yyyy-MM-dd') : format(d, 'yyyy-MM-dd');
}

function fromInputDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function BudgetDurationModal({ isOpen, onClose }: BudgetDurationModalProps) {
  const config = useStore((state) => state.config);
  const updateConfig = useStore((state) => state.updateConfig);
  const durationPresets = useStore((state) => state.durationPresets) || DEFAULT_DURATION_PRESETS;
  const addDurationPreset = useStore((state) => state.addDurationPreset);
  const deleteDurationPreset = useStore((state) => state.deleteDurationPreset);
  const resetDurationPresets = useStore((state) => state.resetDurationPresets);

  const [startStr, setStartStr] = useState('');
  const [endStr, setEndStr] = useState('');
  const [isEditingPresets, setIsEditingPresets] = useState(false);

  // Add preset form state
  const [newKind, setNewKind] = useState<'month_days' | 'fixed_days'>('month_days');
  const [newLabel, setNewLabel] = useState('');
  const [newStartDay, setNewStartDay] = useState(1);
  const [newEndDay, setNewEndDay] = useState(10);
  const [newUseMonthEnd, setNewUseMonthEnd] = useState(false);
  const [newDaysCount, setNewDaysCount] = useState(7);

  useEffect(() => {
    if (!isOpen) return;
    const now = new Date();
    setStartStr(toInputDate(config.startDate, new Date(now.getFullYear(), now.getMonth(), 1)));
    setEndStr(toInputDate(config.endDate, new Date(now.getFullYear(), now.getMonth() + 1, 0)));
    setIsEditingPresets(false);
  }, [isOpen, config.startDate, config.endDate]);

  useEffect(() => {
    if (!isOpen) return;
    return registerModal(onClose);
  }, [isOpen, onClose]);

  const totalDays = useMemo(() => {
    if (!startStr || !endStr) return 0;
    const s = startOfDay(fromInputDate(startStr));
    const e = startOfDay(fromInputDate(endStr));
    return differenceInDays(e, s) + 1;
  }, [startStr, endStr]);

  if (!isOpen) return null;

  const isValidRange = startStr && endStr && totalDays >= 1;

  const applyPreset = (preset: DurationPreset) => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const lastDayNum = new Date(y, m + 1, 0).getDate();

    if (preset.kind === 'fixed_days') {
      const count = Math.max(1, preset.daysCount || 7);
      const s = startOfDay(now);
      const e = addDays(s, count - 1);
      setStartStr(format(s, 'yyyy-MM-dd'));
      setEndStr(format(e, 'yyyy-MM-dd'));
      return;
    }

    const sDay = Math.min(Math.max(1, preset.startDay || 1), lastDayNum);
    const eDay =
      preset.endDay === 'end'
        ? lastDayNum
        : Math.min(Math.max(sDay, Number(preset.endDay) || lastDayNum), lastDayNum);

    setStartStr(format(new Date(y, m, sDay), 'yyyy-MM-dd'));
    setEndStr(format(new Date(y, m, eDay), 'yyyy-MM-dd'));
  };

  const handleAddPreset = () => {
    if (newKind === 'fixed_days') {
      const days = Math.max(1, Math.min(365, Number(newDaysCount) || 7));
      const label = newLabel.trim() || `${days} Day${days === 1 ? '' : 's'}`;
      addDurationPreset({
        label,
        kind: 'fixed_days',
        daysCount: days,
      });
    } else {
      const sDay = Math.max(1, Math.min(31, Number(newStartDay) || 1));
      const eDay: number | 'end' = newUseMonthEnd
        ? 'end'
        : Math.max(sDay, Math.min(31, Number(newEndDay) || sDay));
      const autoLabel =
        eDay === 'end'
          ? sDay === 1
            ? 'Full Month'
            : `${ordinal(sDay)} – End`
          : `${ordinal(sDay)} – ${ordinal(eDay)}`;
      addDurationPreset({
        label: newLabel.trim() || autoLabel,
        kind: 'month_days',
        startDay: sDay,
        endDay: eDay,
      });
    }

    setNewLabel('');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidRange) return;

    const newStart = fromInputDate(startStr).toISOString();
    const newEnd = fromInputDate(endStr).toISOString();

    updateConfig(
      {
        startDate: newStart,
        endDate: newEnd,
      },
      { skipRollover: true }
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSave}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[var(--color-surface)] border border-[var(--color-gray-light)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-[var(--color-gray-light)]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[var(--color-primary)]/10 text-[var(--color-primary)] flex items-center justify-center">
              <Calendar size={16} />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[var(--color-dark)]">Budget Duration</h2>
              <p className="text-[11px] text-[var(--color-gray-dark)]">Customize your active pacing window</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[var(--color-gray-dark)] hover:bg-[var(--color-surface-light)] transition-colors cursor-pointer"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Dynamic Quick Presets */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-gray-dark)]">
                Quick Presets
              </span>
              <div className="flex items-center gap-2">
                {isEditingPresets && (
                  <button
                    type="button"
                    onClick={resetDurationPresets}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--color-gray-dark)] hover:text-[var(--color-dark)] cursor-pointer"
                    title="Restore default presets"
                  >
                    <RotateCcw size={11} /> Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsEditingPresets(!isEditingPresets)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--color-primary)] hover:opacity-80 cursor-pointer"
                >
                  {isEditingPresets ? (
                    <>
                      <Check size={12} /> Done
                    </>
                  ) : (
                    <>
                      <Pencil size={11} /> Edit
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {durationPresets.map((preset) => (
                <div
                  key={preset.id}
                  className="inline-flex items-center rounded-xl bg-[var(--color-surface-light)] border border-[var(--color-gray-light)] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => !isEditingPresets && applyPreset(preset)}
                    className="py-2 px-3 text-xs font-bold text-[var(--color-dark)] hover:bg-[var(--color-gray-light)]/40 transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                  {isEditingPresets && (
                    <button
                      type="button"
                      onClick={() => deleteDurationPreset(preset.id)}
                      className="pr-2.5 pl-1 py-2 text-[var(--color-gray-dark)] hover:text-red-500 transition-colors cursor-pointer"
                      title={`Remove ${preset.label}`}
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Inline Add Custom Preset Builder */}
            {isEditingPresets && (
              <div className="mt-3 p-3 rounded-2xl bg-[var(--color-surface-light)] border border-[var(--color-gray-light)] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[var(--color-dark)]">Add Custom Preset</span>
                  <div className="flex rounded-lg bg-[var(--color-surface)] p-0.5 border border-[var(--color-gray-light)] text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setNewKind('month_days')}
                      className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                        newKind === 'month_days'
                          ? 'bg-[var(--color-primary)] text-white'
                          : 'text-[var(--color-gray-dark)]'
                      }`}
                    >
                      Month Days
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewKind('fixed_days')}
                      className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                        newKind === 'fixed_days'
                          ? 'bg-[var(--color-primary)] text-white'
                          : 'text-[var(--color-gray-dark)]'
                      }`}
                    >
                      Fixed Days
                    </button>
                  </div>
                </div>

                {newKind === 'month_days' ? (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="block text-[10px] font-semibold text-[var(--color-gray-dark)] mb-1">
                        Start Day (1–31)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        value={newStartDay}
                        onChange={(e) => setNewStartDay(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-gray-light)] text-[var(--color-dark)] font-bold"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] font-semibold text-[var(--color-gray-dark)]">
                          End Day
                        </label>
                        <label className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--color-primary)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newUseMonthEnd}
                            onChange={(e) => setNewUseMonthEnd(e.target.checked)}
                          />
                          End
                        </label>
                      </div>
                      <input
                        type="number"
                        min={newStartDay}
                        max={31}
                        disabled={newUseMonthEnd}
                        value={newUseMonthEnd ? 31 : newEndDay}
                        onChange={(e) => setNewEndDay(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-gray-light)] text-[var(--color-dark)] font-bold disabled:opacity-40"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[10px] font-semibold text-[var(--color-gray-dark)] mb-1">
                      Number of Days (starting today)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={newDaysCount}
                      onChange={(e) => setNewDaysCount(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-gray-light)] text-[var(--color-dark)] font-bold text-xs"
                    />
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Optional label (e.g. Paycheck 1)"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-gray-light)] text-[var(--color-dark)] text-xs font-medium focus:outline-none"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleAddPreset}
                    className="font-bold text-xs gap-1 shrink-0"
                  >
                    <Plus size={13} /> Add
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Date Inputs */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--color-gray-dark)] mb-1.5">
                Start Date
              </label>
              <input
                type="date"
                value={startStr}
                onChange={(e) => setStartStr(e.target.value)}
                required
                className="w-full px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-[var(--color-surface-light)] border border-[var(--color-gray-light)] text-[var(--color-dark)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--color-gray-dark)] mb-1.5">
                End Date
              </label>
              <input
                type="date"
                value={endStr}
                onChange={(e) => setEndStr(e.target.value)}
                min={startStr}
                required
                className="w-full px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-[var(--color-surface-light)] border border-[var(--color-gray-light)] text-[var(--color-dark)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
              />
            </div>
          </div>

          {/* Cycle Preview & Auto-Rollover Info */}
          <div className="p-3.5 rounded-2xl bg-[var(--color-surface-light)] border border-[var(--color-gray-light)] space-y-1.5 text-xs">
            <div className="flex items-center justify-between font-bold text-[var(--color-dark)]">
              <span>Cycle Length</span>
              <span className="text-[var(--color-primary)]">
                {isValidRange ? `${totalDays} day${totalDays === 1 ? '' : 's'}` : 'Invalid range'}
              </span>
            </div>
            <p className="text-[11px] text-[var(--color-gray-dark)] flex items-start gap-1.5 leading-relaxed">
              <Info size={13} className="shrink-0 mt-0.5 text-[var(--color-primary)]" />
              <span>
                When a mid-month period ends (e.g. 14th), PaceWise automatically rolls over to the 15th through the end of the month.
              </span>
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-[var(--color-gray-light)] flex items-center justify-end gap-2 bg-[var(--color-surface-light)]/40">
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="font-bold">
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={!isValidRange} className="font-bold px-5">
            Save Duration
          </Button>
        </div>
      </form>
    </div>
  );
}
