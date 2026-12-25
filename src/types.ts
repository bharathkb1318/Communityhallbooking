export type BookingStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export type HallStatus = 'open' | 'maintenance';

export type EventType =
  | 'Wedding'
  | 'Reception'
  | 'Birthday Party'
  | 'Corporate Meeting'
  | 'Cultural Function'
  | 'Workshop'
  | 'Anniversary'
  | 'Other';

export type AppView =
  | 'home'
  | 'hall-detail'
  | 'book'
  | 'confirmation'
  | 'my-bookings'
  | 'admin-login'
  | 'admin';

export type AdminTab = 'overview' | 'bookings' | 'halls' | 'photos' | 'settings';

export interface Hall {
  id: string;
  name: string;
  tagline: string;
  description: string;
  location: string;
  address: string;
  capacity: number;
  areaSqFt: number;
  parkingSpaces: number;
  hourlyRate: number;
  perGuestRate: number;
  fullDayRate: number;
  openTime: string; // HH:mm
  closeTime: string; // HH:mm
  facilities: string[];
  status: HallStatus;
  updatedAt: string;
}

export interface HallPhoto {
  id: string;
  hallId: string;
  dataUrl: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  caption: string;
  isCover: boolean;
  sortOrder: number;
  uploadedAt: string;
}

export interface Booking {
  id: string; // e.g., PVH-2026-4821
  ownerId: string;
  hallId: string;
  hallName: string;
  customerName: string;
  phone: string;
  email: string;
  eventType: EventType;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  guests: number;
  durationHours: number;
  estimatedTotal: number;
  hourlySubtotal?: number;
  guestSubtotal?: number;
  hourlyRateSnapshot?: number;
  perGuestRateSnapshot?: number;
  pricingType: 'hourly' | 'full-day';
  notes: string;
  status: BookingStatus;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface AvailabilitySlot {
  bookingId: string;
  ownerId: string;
  hallId: string;
  date: string;
  startTime: string;
  endTime: string;
  status: 'pending' | 'approved';
}

export interface AuthUserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  emailVerified: boolean;
  isAdmin: boolean;
}

export interface AdminEmailRecord {
  email: string;
  addedBy: string;
  addedAt: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}
