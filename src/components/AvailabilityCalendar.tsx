import { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock } from 'lucide-react';
import type { AvailabilitySlot, Hall } from '../types';
import {
  formatDateDisplay,
  formatTimeDisplay,
  getDayAvailabilityState,
  getTodayISO,
  toISODate,
} from '../lib/bookingUtils';

interface AvailabilityCalendarProps {
  halls: Hall[];
  availabilitySlots: AvailabilitySlot[];
  initialHallId?: string;
  onBookDate: (hallId: string, date: string) => void;
  compact?: boolean;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function AvailabilityCalendar({
  halls,
  availabilitySlots,
  initialHallId,
  onBookDate,
  compact = false,
}: AvailabilityCalendarProps) {
  const [selectedHallId, setSelectedHallId] = useState(initialHallId || halls[0]?.id || '');
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return toISODate(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate());
  });

  const activeHall = halls.find((h) => h.id === selectedHallId) || halls[0];
  const todayISO = getTodayISO();

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const days = useMemo(() => {
    const firstDayWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ iso: string; day: number } | null> = [];
    for (let i = 0; i < firstDayWeekday; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= totalDays; d++) {
      cells.push({ iso: toISODate(viewYear, viewMonth, d), day: d });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectedDayBookings = useMemo(() => {
    if (!activeHall) return [];
    return availabilitySlots
      .filter((s) => s.hallId === activeHall.id && s.date === selectedDate)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [availabilitySlots, activeHall, selectedDate]);

  const selectedDayState = activeHall
    ? getDayAvailabilityState(availabilitySlots, activeHall, selectedDate)
    : 'available';

  if (!activeHall) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Header bar */}
      <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Availability Calendar</h3>
          <p className="text-sm text-slate-600 mt-0.5">
            Select a date to view reserved time slots before submitting a booking request.
          </p>
        </div>

        {/* Interactive Hall Switcher (segmented control) */}
        {!initialHallId && halls.length > 1 && (
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-md self-start lg:self-auto">
            {halls.map((hall) => (
              <button
                key={hall.id}
                type="button"
                onClick={() => setSelectedHallId(hall.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  selectedHallId === hall.id
                    ? 'bg-white text-slate-900 border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900 border border-transparent'
                }`}
              >
                {hall.name}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-12'} divide-y ${compact ? '' : 'lg:divide-y-0 lg:divide-x'} divide-slate-200`}>
        {/* Calendar Grid */}
        <div className={compact ? 'p-4 sm:p-5' : 'lg:col-span-8 p-5 sm:p-6'}>
          <div className="flex items-center justify-between mb-5">
            <h4 className="text-base font-semibold text-slate-900">{monthLabel}</h4>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Previous month"
                className="w-9 h-9 rounded-md border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const t = new Date();
                  setViewYear(t.getFullYear());
                  setViewMonth(t.getMonth());
                }}
                className="px-3 h-9 text-xs font-medium rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Today
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next month"
                className="w-9 h-9 rounded-md border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1.5 mb-2">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="text-center text-xs font-medium text-slate-500 py-1.5"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Date cells */}
          <div className="grid grid-cols-7 gap-1.5">
            {days.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-12 sm:h-14" />;
              }

              const state = getDayAvailabilityState(availabilitySlots, activeHall, cell.iso);
              const isSelected = cell.iso === selectedDate;
              const isToday = cell.iso === todayISO;

              let cellStyle = 'bg-white text-slate-900 border-slate-200 hover:border-[#D4AF37]/60 hover:bg-[#D4AF37]/10';
              let subLabel = 'Open';
              let subColor = 'text-emerald-700';

              if (state === 'past') {
                cellStyle = 'bg-slate-50 text-slate-400 border-slate-100 cursor-not-allowed';
                subLabel = '';
                subColor = '';
              } else if (state === 'maintenance') {
                cellStyle = 'bg-slate-100 text-slate-500 border-slate-200';
                subLabel = 'Closed';
                subColor = 'text-slate-500';
              } else if (state === 'booked') {
                cellStyle = 'bg-red-50 text-red-900 border-red-200 hover:border-red-400';
                subLabel = 'Booked';
                subColor = 'text-red-700';
              } else if (state === 'partial') {
                cellStyle = 'bg-amber-50 text-amber-950 border-amber-200 hover:border-amber-400';
                subLabel = 'Partial';
                subColor = 'text-amber-800';
              }

              if (isSelected) {
                cellStyle = 'bg-[#0A192F] text-white border-[#D4AF37]';
                subColor = 'text-[#F3D066]';
              }

              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={state === 'past'}
                  onClick={() => setSelectedDate(cell.iso)}
                  className={`h-12 sm:h-14 rounded-md border flex flex-col items-center justify-center transition-colors ${cellStyle}`}
                >
                  <span
                    className={`font-mono text-xs sm:text-sm font-semibold tabular-nums ${
                      isToday && !isSelected ? 'underline underline-offset-2' : ''
                    }`}
                  >
                    {cell.day}
                  </span>
                  {subLabel && (
                    <span className={`hidden sm:block text-[10px] leading-tight mt-0.5 ${subColor}`}>
                      {subLabel}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Explicit text legend */}
          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm bg-white border border-slate-300" />
              Available
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm bg-amber-50 border border-amber-300" />
              Partially Booked
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm bg-red-50 border border-red-300" />
              Fully Booked
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm bg-[#0A192F]" />
              Selected Date
            </span>
          </div>
        </div>

        {/* Selected Date Schedule Panel */}
        <div className={compact ? 'p-4 sm:p-5 bg-slate-50/60' : 'lg:col-span-4 p-5 sm:p-6 bg-slate-50/60 flex flex-col'}>
          <div className="flex items-start justify-between gap-2 pb-4 border-b border-slate-200">
            <div>
              <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                <CalendarIcon className="w-3.5 h-3.5" />
                Selected Date
              </p>
              <p className="text-base font-semibold text-slate-900 mt-1">
                {formatDateDisplay(selectedDate)}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                {activeHall.name} · Open {formatTimeDisplay(activeHall.openTime)} – {formatTimeDisplay(activeHall.closeTime)}
              </p>
            </div>
          </div>

          <div className="py-4 flex-1">
            <p className="text-xs font-medium text-slate-500 mb-3">Time Slot Status</p>
            {selectedDayState === 'maintenance' ? (
              <p className="text-sm text-slate-600 bg-white border border-slate-200 rounded-md p-3">
                This hall is currently closed for maintenance.
              </p>
            ) : selectedDayBookings.length === 0 ? (
              <div className="bg-white border border-[#D4AF37]/40 rounded-md p-4">
                <p className="text-sm font-semibold text-emerald-800">All slots available</p>
                <p className="text-xs text-slate-600 mt-1">
                  No reservations are held on this date. You may book any slot between{' '}
                  {formatTimeDisplay(activeHall.openTime)} and {formatTimeDisplay(activeHall.closeTime)}.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {selectedDayBookings.map((b) => (
                  <div
                    key={b.bookingId}
                    className="bg-white border border-slate-200 rounded-md px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-mono tabular-nums text-slate-900">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>
                        {formatTimeDisplay(b.startTime)} – {formatTimeDisplay(b.endTime)}
                      </span>
                    </div>
                    <span
                      className={`text-xs font-medium whitespace-nowrap ${
                        b.status === 'approved' ? 'text-red-700' : 'text-amber-700'
                      }`}
                    >
                      {b.status === 'approved' ? 'Booked' : 'Pending Hold'}
                    </span>
                  </div>
                ))}
                {selectedDayState === 'partial' && (
                  <p className="text-xs text-slate-600 pt-1">
                    Other hours on this date remain open for booking requests.
                  </p>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={selectedDayState === 'past' || selectedDayState === 'booked' || selectedDayState === 'maintenance'}
            onClick={() => onBookDate(activeHall.id, selectedDate)}
            className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#0A192F] hover:bg-[#183153] disabled:bg-slate-300 disabled:cursor-not-allowed rounded-md transition-colors"
          >
            {selectedDayState === 'booked'
              ? 'Fully Booked on This Date'
              : selectedDayState === 'maintenance'
              ? 'Unavailable (Maintenance)'
              : 'Request This Date'}
          </button>
        </div>
      </div>
    </div>
  );
}
