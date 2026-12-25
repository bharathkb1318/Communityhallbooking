import { useState, useMemo, useEffect } from 'react';
import { ArrowLeft, AlertCircle, CheckCircle2, Calendar, Clock, LogIn } from 'lucide-react';
import type { AuthUserProfile, AvailabilitySlot, Booking, EventType, Hall } from '../types';
import {
  EVENT_TYPES,
  calculateEstimatedPrice,
  findConflictingSlots,
  formatCurrency,
  formatDateDisplay,
  formatTimeDisplay,
  generateTimeOptions,
  getTodayISO,
  isValidEmail,
  isValidPhone,
  timeToMinutes,
  toISODate,
} from '../lib/bookingUtils';

interface BookingFormViewProps {
  halls: Hall[];
  availabilitySlots: AvailabilitySlot[];
  currentUser: AuthUserProfile | null;
  hallsSeeded: boolean;
  initialHallId?: string;
  initialDate?: string;
  onCancel: () => void;
  onSignInWithGoogle: () => Promise<void>;
  onSubmitBooking: (payload: {
    hallId: string;
    customerName: string;
    phone: string;
    email: string;
    eventType: EventType;
    date: string;
    startTime: string;
    endTime: string;
    guests: number;
    notes: string;
  }) => Promise<{ ok: true; booking: Booking } | { ok: false; error: string }>;
}

export function BookingFormView({
  halls,
  availabilitySlots,
  currentUser,
  hallsSeeded,
  initialHallId,
  initialDate,
  onCancel,
  onSignInWithGoogle,
  onSubmitBooking,
}: BookingFormViewProps) {
  const defaultTomorrow = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toISODate(d.getFullYear(), d.getMonth(), d.getDate());
  }, []);

  const [hallId, setHallId] = useState(initialHallId || halls[0]?.id || '');
  const [date, setDate] = useState(initialDate || defaultTomorrow);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('14:00');
  const [eventType, setEventType] = useState<EventType>('Wedding');
  const [guests, setGuests] = useState('100');
  const [customerName, setCustomerName] = useState(currentUser?.displayName || '');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (currentUser) {
      if (!customerName && currentUser.displayName) setCustomerName(currentUser.displayName);
      if (!email && currentUser.email) setEmail(currentUser.email);
    }
  }, [currentUser, customerName, email]);

  const selectedHall = halls.find((h) => h.id === hallId) || halls[0];
  const todayISO = getTodayISO();

  const timeOptions = useMemo(() => {
    if (!selectedHall) return [];
    return generateTimeOptions(selectedHall.openTime, selectedHall.closeTime, 30);
  }, [selectedHall]);

  useEffect(() => {
    if (!selectedHall) return;
    if (timeToMinutes(startTime) < timeToMinutes(selectedHall.openTime)) {
      setStartTime(selectedHall.openTime);
    }
    if (timeToMinutes(endTime) > timeToMinutes(selectedHall.closeTime)) {
      setEndTime(selectedHall.closeTime);
    }
  }, [selectedHall, startTime, endTime]);

  const timeOrderValid = timeToMinutes(endTime) > timeToMinutes(startTime);

  const conflicts = useMemo(() => {
    if (!selectedHall || !date || !timeOrderValid) return [];
    return findConflictingSlots(availabilitySlots, selectedHall.id, date, startTime, endTime);
  }, [availabilitySlots, selectedHall, date, startTime, endTime, timeOrderValid]);

  const existingDaySlots = useMemo(() => {
    if (!selectedHall || !date) return [];
    return availabilitySlots
      .filter((s) => s.hallId === selectedHall.id && s.date === date)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [availabilitySlots, selectedHall, date]);

  const pricing = useMemo(() => {
    const guestCount = Number(guests) || 0;
    if (!selectedHall || !timeOrderValid) {
      return {
        durationHours: 0,
        hourlyRateSnapshot: selectedHall?.hourlyRate || 0,
        perGuestRateSnapshot: selectedHall?.perGuestRate || 0,
        hourlySubtotal: 0,
        guestSubtotal: 0,
        total: 0,
        pricingType: 'hourly' as const,
      };
    }
    return calculateEstimatedPrice(selectedHall, startTime, endTime, guestCount);
  }, [selectedHall, startTime, endTime, guests, timeOrderValid]);

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (!selectedHall) {
      next.hallId = 'Please select a community hall.';
    } else if (selectedHall.status === 'maintenance') {
      next.hallId = 'This hall is currently closed for maintenance.';
    }

    if (!date) {
      next.date = 'Event date is required.';
    } else if (date < todayISO) {
      next.date = 'Please choose today or a future date.';
    }

    if (!timeOrderValid) {
      next.time = 'End time must be after start time.';
    } else if (conflicts.length > 0) {
      next.time = 'This time slot overlaps an existing booking for the selected hall.';
    }

    const guestCount = Number(guests);
    if (!guests || Number.isNaN(guestCount) || guestCount < 10) {
      next.guests = 'Please enter at least 10 guests.';
    } else if (selectedHall && guestCount > selectedHall.capacity) {
      next.guests = `Guest count exceeds ${selectedHall.name} capacity (${selectedHall.capacity}).`;
    }

    if (customerName.trim().length < 2) {
      next.customerName = 'Please enter your full name.';
    }

    if (!isValidPhone(phone)) {
      next.phone = 'Enter a valid phone number (7–15 digits).';
    }

    if (!isValidEmail(email)) {
      next.email = 'Enter a valid email address.';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (!currentUser) {
      setSubmitError('Please sign in with Google before submitting your booking request.');
      return;
    }
    if (!validate() || !selectedHall) return;

    setSubmitting(true);
    try {
      const result = await onSubmitBooking({
        hallId: selectedHall.id,
        customerName: customerName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        eventType,
        date,
        startTime,
        endTime,
        guests: Number(guests),
        notes: notes.trim(),
      });
      if (!result.ok) {
        setSubmitError(result.error);
      }
    } catch {
      setSubmitError('Could not save your booking to the cloud database. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!selectedHall) return null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 animate-panel-fade">
      <button
        type="button"
        onClick={onCancel}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Back
      </button>

      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Request a Hall Booking
        </h1>
        <p className="text-sm text-slate-600 mt-1.5">
          Check live cloud availability for your chosen date and time, then submit your event request.
        </p>
      </div>

      {!hallsSeeded && (
        <div className="mb-6 p-4 rounded-md bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            The cloud database has not been initialized yet. Sign in as administrator and click &ldquo;Initialize Default Halls&rdquo; in the Admin Panel before accepting bookings.
          </span>
        </div>
      )}

      {!currentUser && (
        <div className="mb-6 p-5 rounded-lg bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-900">Sign in to submit your booking</p>
            <p className="text-xs text-slate-600 mt-0.5">
              Sign in with Google so your booking is saved securely under your account and you can track its approval status from any device.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onSignInWithGoogle()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0A192F] hover:bg-[#183153] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <LogIn className="w-4 h-4" />
            Sign In with Google
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start" noValidate>
        {/* Left Form */}
        <div className="lg:col-span-8 space-y-6">
          {/* Step 1: Hall & Schedule */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <h2 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
              01. Hall, Date & Time Slot
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {halls.map((hall) => {
                const active = hall.id === hallId;
                return (
                  <button
                    key={hall.id}
                    type="button"
                    onClick={() => setHallId(hall.id)}
                    className={`text-left p-4 rounded-md border transition-colors ${
                      active
                        ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-sm text-slate-900">{hall.name}</p>
                      <span className="font-mono text-xs text-slate-700 tabular-nums shrink-0 text-right">
                        {formatCurrency(hall.hourlyRate)}/hr
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Up to {hall.capacity} guests · {formatCurrency(hall.perGuestRate)}/guest · {hall.location}
                    </p>
                    {hall.status === 'maintenance' && (
                      <p className="text-xs font-medium text-amber-700 mt-1.5">Closed for maintenance</p>
                    )}
                  </button>
                );
              })}
            </div>
            {errors.hallId && <p className="text-xs text-red-700">{errors.hallId}</p>}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="booking-date" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Event Date
                </label>
                <input
                  id="booking-date"
                  type="date"
                  min={todayISO}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                />
                {errors.date && <p className="text-xs text-red-700 mt-1">{errors.date}</p>}
              </div>

              <div>
                <label htmlFor="booking-start" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Start Time
                </label>
                <select
                  id="booking-start"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                >
                  {timeOptions.slice(0, -1).map((t) => (
                    <option key={t} value={t}>
                      {formatTimeDisplay(t)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="booking-end" className="block text-xs font-medium text-slate-700 mb-1.5">
                  End Time
                </label>
                <select
                  id="booking-end"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                >
                  {timeOptions.slice(1).map((t) => (
                    <option key={t} value={t}>
                      {formatTimeDisplay(t)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {date && selectedHall.status === 'open' && (
              <div>
                {!timeOrderValid ? (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-md bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>End time must be later than the start time.</span>
                  </div>
                ) : conflicts.length > 0 ? (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-md bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">Time slot unavailable — double booking prevented</p>
                      <p className="mt-0.5">
                        Overlaps existing reservation:{' '}
                        {conflicts
                          .map((c) => `${formatTimeDisplay(c.startTime)} – ${formatTimeDisplay(c.endTime)}`)
                          .join(', ')}
                        . Please select a different time or date.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-md bg-[#0A192F]/5 border border-[#D4AF37]/40 text-xs sm:text-sm text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700" />
                    <span>
                      Available for booking: {formatDateDisplay(date)}, {formatTimeDisplay(startTime)} –{' '}
                      {formatTimeDisplay(endTime)} ({pricing.durationHours} hrs).
                    </span>
                  </div>
                )}

                {existingDaySlots.length > 0 && (
                  <div className="mt-3 text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium text-slate-700">Already reserved on this date:</span>
                    {existingDaySlots.map((s) => (
                      <span key={s.bookingId} className="font-mono tabular-nums">
                        {formatTimeDisplay(s.startTime)}–{formatTimeDisplay(s.endTime)} (
                        {s.status === 'approved' ? 'Booked' : 'Pending'})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
            {errors.time && <p className="text-xs text-red-700">{errors.time}</p>}
          </div>

          {/* Step 2: Customer & Event Details */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <h2 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
              02. Customer & Event Details
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cust-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  id="cust-name"
                  type="text"
                  placeholder="Enter your full name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                />
                {errors.customerName && <p className="text-xs text-red-700 mt-1">{errors.customerName}</p>}
              </div>

              <div>
                <label htmlFor="cust-phone" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Phone Number
                </label>
                <input
                  id="cust-phone"
                  type="tel"
                  placeholder="e.g., 9845012345"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                />
                {errors.phone && <p className="text-xs text-red-700 mt-1">{errors.phone}</p>}
              </div>

              <div>
                <label htmlFor="cust-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Email Address
                </label>
                <input
                  id="cust-email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                />
                {errors.email && <p className="text-xs text-red-700 mt-1">{errors.email}</p>}
              </div>

              <div>
                <label htmlFor="event-type" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Event Type
                </label>
                <select
                  id="event-type"
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value as EventType)}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                >
                  {EVENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="guest-count" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Expected Number of Guests (max {selectedHall.capacity})
                </label>
                <input
                  id="guest-count"
                  type="number"
                  min={10}
                  max={selectedHall.capacity}
                  value={guests}
                  onChange={(e) => setGuests(e.target.value)}
                  className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Adds {formatCurrency(selectedHall.perGuestRate)} per guest to the hourly hall rental.
                </p>
                {errors.guests && <p className="text-xs text-red-700 mt-1">{errors.guests}</p>}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="booking-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Special Requirements (Optional)
                </label>
                <textarea
                  id="booking-notes"
                  rows={3}
                  placeholder="Seating layout, stage decorations, audio setup, catering access time..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none resize-none"
                />
              </div>
            </div>
          </div>

          {submitError && (
            <div className="p-3.5 rounded-md bg-red-50 border border-red-200 text-sm text-red-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {submitError}
            </div>
          )}
        </div>

        {/* Right Summary Panel */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-100">
            Booking Summary
          </h2>

          <div className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-slate-500">Selected Hall</p>
              <p className="font-semibold text-slate-900 mt-0.5">{selectedHall.name}</p>
              <p className="text-xs text-slate-600">{selectedHall.location}</p>
            </div>

            <div className="flex items-center gap-2 text-slate-700">
              <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
              <span>{date ? formatDateDisplay(date) : 'No date selected'}</span>
            </div>

            <div className="flex items-center gap-2 text-slate-700">
              <Clock className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="font-mono text-xs tabular-nums">
                {formatTimeDisplay(startTime)} – {formatTimeDisplay(endTime)}
              </span>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-600">
              <div className="flex justify-between">
                <span>Event Type</span>
                <span className="text-slate-900 font-medium">{eventType}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>
                  Hall Time ({pricing.durationHours} hrs × {formatCurrency(selectedHall.hourlyRate)})
                </span>
                <span className="font-mono tabular-nums text-slate-900 shrink-0">
                  {formatCurrency(pricing.hourlySubtotal)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>
                  Guests ({Math.max(0, Number(guests) || 0)} × {formatCurrency(selectedHall.perGuestRate)})
                </span>
                <span className="font-mono tabular-nums text-slate-900 shrink-0">
                  {formatCurrency(pricing.guestSubtotal)}
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex items-baseline justify-between">
              <span className="text-sm font-semibold text-slate-900">Estimated Total</span>
              <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(pricing.total)}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Your request is saved directly to the cloud database and held as pending until reviewed by the administrator.
            </p>
          </div>

          <button
            type="submit"
            disabled={
              submitting ||
              !currentUser ||
              !hallsSeeded ||
              selectedHall.status === 'maintenance' ||
              !timeOrderValid ||
              conflicts.length > 0
            }
            className="w-full py-3 px-4 text-sm font-medium text-white bg-[#0A192F] hover:bg-[#183153] disabled:bg-slate-300 disabled:cursor-not-allowed rounded-md transition-colors"
          >
            {submitting ? 'Submitting Request...' : 'Submit Booking Request'}
          </button>
        </aside>
      </form>
    </div>
  );
}
