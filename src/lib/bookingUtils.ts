import type { AvailabilitySlot, EventType, Hall } from '../types';

export const EVENT_TYPES: EventType[] = [
  'Wedding',
  'Reception',
  'Birthday Party',
  'Corporate Meeting',
  'Cultural Function',
  'Workshop',
  'Anniversary',
  'Other',
];

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
export const MAX_IMAGE_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB pre-compression

export function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function formatTimeDisplay(timeStr: string): string {
  const [h, m] = timeStr.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return timeStr;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatDateDisplay(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toISODate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function calculateDurationHours(startTime: string, endTime: string): number {
  const diff = timeToMinutes(endTime) - timeToMinutes(startTime);
  if (diff <= 0) return 0;
  return Math.round((diff / 60) * 100) / 100;
}

export interface PriceBreakdown {
  durationHours: number;
  hourlyRateSnapshot: number;
  perGuestRateSnapshot: number;
  hourlySubtotal: number;
  guestSubtotal: number;
  total: number;
  pricingType: 'hourly';
}

export function calculateEstimatedPrice(
  hall: Hall,
  startTime: string,
  endTime: string,
  guests = 0
): PriceBreakdown {
  const durationHours = calculateDurationHours(startTime, endTime);
  const hourlyRateSnapshot = Math.max(0, Number(hall.hourlyRate) || 0);
  const perGuestRateSnapshot = Math.max(0, Number(hall.perGuestRate) || 0);
  const safeGuests = Math.max(0, Math.round(Number(guests) || 0));

  if (durationHours <= 0) {
    return {
      durationHours: 0,
      hourlyRateSnapshot,
      perGuestRateSnapshot,
      hourlySubtotal: 0,
      guestSubtotal: 0,
      total: 0,
      pricingType: 'hourly',
    };
  }

  const hourlySubtotal = Math.round(durationHours * hourlyRateSnapshot);
  const guestSubtotal = Math.round(safeGuests * perGuestRateSnapshot);
  return {
    durationHours,
    hourlyRateSnapshot,
    perGuestRateSnapshot,
    hourlySubtotal,
    guestSubtotal,
    total: hourlySubtotal + guestSubtotal,
    pricingType: 'hourly',
  };
}

export function timeRangesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const a1 = timeToMinutes(startA);
  const a2 = timeToMinutes(endA);
  const b1 = timeToMinutes(startB);
  const b2 = timeToMinutes(endB);
  return a1 < b2 && b1 < a2;
}

/**
 * Finds all active non-PII availability slots (pending or approved) that overlap a given hall/date/time.
 */
export function findConflictingSlots(
  slots: AvailabilitySlot[],
  hallId: string,
  date: string,
  startTime: string,
  endTime: string,
  options?: { excludeBookingId?: string; approvedOnly?: boolean }
): AvailabilitySlot[] {
  return slots.filter((s) => {
    if (options?.excludeBookingId && s.bookingId === options.excludeBookingId) return false;
    if (s.hallId !== hallId || s.date !== date) return false;
    if (options?.approvedOnly && s.status !== 'approved') return false;
    return timeRangesOverlap(startTime, endTime, s.startTime, s.endTime);
  });
}

export function getDayAvailabilityState(
  slots: AvailabilitySlot[],
  hall: Hall,
  dateStr: string
): 'past' | 'maintenance' | 'available' | 'partial' | 'booked' {
  if (dateStr < getTodayISO()) return 'past';
  if (hall.status === 'maintenance') return 'maintenance';

  const daySlots = slots.filter((s) => s.hallId === hall.id && s.date === dateStr);
  if (daySlots.length === 0) return 'available';

  const openMin = timeToMinutes(hall.openTime);
  const closeMin = timeToMinutes(hall.closeTime);
  const totalWindow = Math.max(closeMin - openMin, 60);

  const intervals = daySlots
    .map((s) => ({
      start: Math.max(openMin, timeToMinutes(s.startTime)),
      end: Math.min(closeMin, timeToMinutes(s.endTime)),
    }))
    .filter((i) => i.end > i.start)
    .sort((a, b) => a.start - b.start);

  let covered = 0;
  let currentStart = -1;
  let currentEnd = -1;
  for (const iv of intervals) {
    if (iv.start > currentEnd) {
      if (currentEnd > currentStart) covered += currentEnd - currentStart;
      currentStart = iv.start;
      currentEnd = iv.end;
    } else {
      currentEnd = Math.max(currentEnd, iv.end);
    }
  }
  if (currentEnd > currentStart) covered += currentEnd - currentStart;

  if (covered >= totalWindow - 60) return 'booked';
  return 'partial';
}

export function generateBookingId(existingIds: string[]): string {
  const year = new Date().getFullYear();
  const existingSet = new Set(existingIds);
  for (let i = 0; i < 50; i++) {
    const num = Math.floor(1000 + Math.random() * 9000);
    const candidate = `PVH-${year}-${num}`;
    if (!existingSet.has(candidate)) return candidate;
  }
  return `PVH-${year}-${Date.now().toString().slice(-5)}`;
}

export function generateHallId(name: string, existingIds: string[]): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const prefix = slug ? `hall-${slug}` : 'hall-venue';
  const existingSet = new Set(existingIds);
  for (let i = 0; i < 20; i++) {
    const suffix = Math.random().toString(36).slice(2, 6);
    const candidate = `${prefix}-${suffix}`;
    if (!existingSet.has(candidate)) return candidate;
  }
  return `${prefix}-${Date.now().toString(36).slice(-5)}`;
}

export function generateTimeOptions(openTime: string, closeTime: string, stepMinutes = 30): string[] {
  const start = timeToMinutes(openTime);
  const end = timeToMinutes(closeTime);
  const list: string[] = [];
  for (let m = start; m <= end; m += stepMinutes) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    list.push(`${hh}:${mm}`);
  }
  return list;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function getNextAvailableDate(slots: AvailabilitySlot[], hall: Hall): string {
  const now = new Date();
  for (let offset = 1; offset <= 60; offset++) {
    const d = new Date(now);
    d.setDate(now.getDate() + offset);
    const iso = toISODate(d.getFullYear(), d.getMonth(), d.getDate());
    const state = getDayAvailabilityState(slots, hall, iso);
    if (state === 'available') return iso;
  }
  const fallback = new Date(now);
  fallback.setDate(now.getDate() + 1);
  return toISODate(fallback.getFullYear(), fallback.getMonth(), fallback.getDate());
}

export function isAllowedImageFile(file: File): boolean {
  const mimeOk = ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase());
  const lowerName = file.name.toLowerCase();
  const extOk = ALLOWED_IMAGE_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  return mimeOk || extOk;
}
