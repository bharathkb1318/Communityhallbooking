import { useState, useMemo } from 'react';
import { Search, Printer, Calendar, Clock, Users, LogIn, LogOut } from 'lucide-react';
import type { AuthUserProfile, Booking, Hall } from '../types';
import { formatCurrency, formatDateDisplay, formatTimeDisplay } from '../lib/bookingUtils';
import { ConfirmDialog } from './ConfirmDialog';

interface MyBookingsViewProps {
  currentUser: AuthUserProfile | null;
  bookings: Booking[];
  hallsById: Record<string, Hall>;
  loading: boolean;
  onSignInWithGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onCancelBooking: (bookingId: string) => Promise<void>;
  onStartBooking: () => void;
}

export function MyBookingsView({
  currentUser,
  bookings,
  hallsById,
  loading,
  onSignInWithGoogle,
  onSignOut,
  onCancelBooking,
  onStartBooking,
}: MyBookingsViewProps) {
  const [query, setQuery] = useState('');
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);

  const visibleBookings = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return bookings;
    return bookings.filter(
      (b) =>
        b.id.toLowerCase().includes(q) ||
        b.date.includes(q) ||
        (hallsById[b.hallId]?.name || b.hallName).toLowerCase().includes(q) ||
        b.eventType.toLowerCase().includes(q)
    );
  }, [bookings, hallsById, query]);

  const statusText = (status: Booking['status']) => {
    if (status === 'approved') return { label: 'Approved', cls: 'text-emerald-700' };
    if (status === 'rejected') return { label: 'Rejected', cls: 'text-red-700' };
    if (status === 'cancelled') return { label: 'Cancelled', cls: 'text-slate-500' };
    return { label: 'Pending Approval', cls: 'text-amber-700' };
  };

  if (!currentUser) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 animate-panel-fade">
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Bookings</h1>
          <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
            Sign in with the Google account you used to book a hall to view your reservations, approval status, and printable receipts from any device.
          </p>
          <button
            type="button"
            onClick={() => void onSignInWithGoogle()}
            className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0A192F] hover:bg-[#183153] rounded-md transition-colors"
          >
            <LogIn className="w-4 h-4" />
            Sign In with Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 animate-panel-fade">
      <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            My Bookings
          </h1>
          <p className="text-sm text-slate-600 mt-1.5">
            Signed in as <span className="font-medium text-slate-900">{currentUser.email}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onStartBooking}
            className="px-4 py-2 text-sm font-medium text-white bg-[#0A192F] hover:bg-[#183153] rounded-md"
          >
            New Booking
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {bookings.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 mb-6">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filter your bookings by Booking ID, hall name, event type, or date..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full h-10 pl-10 pr-4 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-500">
          Loading your bookings from cloud database...
        </div>
      ) : visibleBookings.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
          <p className="text-base font-semibold text-slate-900">
            {bookings.length === 0 ? 'You have no bookings yet' : 'No bookings match your filter'}
          </p>
          <p className="text-sm text-slate-600 mt-1.5 max-w-md mx-auto">
            {bookings.length === 0
              ? 'Check availability and submit your first community hall reservation.'
              : 'Try clearing the filter text to see all of your reservations.'}
          </p>
          <button
            type="button"
            onClick={onStartBooking}
            className="mt-5 px-5 py-2.5 text-sm font-medium text-white bg-[#0A192F] hover:bg-[#183153] rounded-md transition-colors"
          >
            Book a Hall
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleBookings.map((booking) => {
            const st = statusText(booking.status);
            const liveHallName = hallsById[booking.hallId]?.name || booking.hallName;
            return (
              <article
                key={booking.id}
                className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {booking.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{booking.eventType}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${st.cls}`}>{st.label}</span>
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900 mt-1">{liveHallName}</h2>
                  </div>

                  <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(booking.estimatedTotal)}
                  </p>
                </div>

                <div className="py-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm text-slate-700">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>{formatDateDisplay(booking.date)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="font-mono text-xs tabular-nums">
                      {formatTimeDisplay(booking.startTime)} – {formatTimeDisplay(booking.endTime)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="font-mono text-xs tabular-nums">{booking.guests} guests</span>
                  </div>
                </div>

                {booking.hourlySubtotal !== undefined && booking.guestSubtotal !== undefined && (
                  <p className="mb-3 text-xs font-mono text-slate-500 tabular-nums">
                    {booking.durationHours} hrs
                    {booking.hourlyRateSnapshot !== undefined
                      ? ` × ${formatCurrency(booking.hourlyRateSnapshot)}`
                      : ''}{' '}
                    ({formatCurrency(booking.hourlySubtotal)}) + {booking.guests} guests
                    {booking.perGuestRateSnapshot !== undefined
                      ? ` × ${formatCurrency(booking.perGuestRateSnapshot)}`
                      : ''}{' '}
                    ({formatCurrency(booking.guestSubtotal)})
                  </p>
                )}

                {booking.adminNote && (
                  <div className="mb-4 p-3 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-700">
                    <span className="font-semibold text-slate-900">Administrator note: </span>
                    {booking.adminNote}
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-500">
                    Booked by {booking.customerName} · {booking.phone}
                  </p>
                  <div className="flex items-center gap-3 no-print">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print
                    </button>
                    {booking.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => setCancelTargetId(booking.id)}
                        className="text-xs font-medium text-red-700 hover:text-red-800"
                      >
                        Cancel Request
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={cancelTargetId !== null}
        title="Cancel Booking Request?"
        description={`Booking ${cancelTargetId ?? ''} will be marked as cancelled and its time slot will be released for others.`}
        confirmLabel="Cancel Booking"
        destructive
        onCancel={() => setCancelTargetId(null)}
        onConfirm={async () => {
          if (cancelTargetId) await onCancelBooking(cancelTargetId);
          setCancelTargetId(null);
        }}
      />
    </div>
  );
}
