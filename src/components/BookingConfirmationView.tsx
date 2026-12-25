import { CheckCircle2, Printer, ArrowRight } from 'lucide-react';
import type { Booking, Hall } from '../types';
import { formatCurrency, formatDateDisplay, formatTimeDisplay } from '../lib/bookingUtils';

interface BookingConfirmationViewProps {
  booking: Booking;
  hall?: Hall;
  onViewMyBookings: () => void;
  onGoHome: () => void;
}

export function BookingConfirmationView({
  booking,
  hall,
  onViewMyBookings,
  onGoHome,
}: BookingConfirmationViewProps) {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 animate-panel-fade">
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-6 sm:p-8 border-b border-slate-200 bg-[#0A192F]/5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-[#AA851E] shrink-0 mt-0.5" />
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Booking Request Submitted
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Your time slot has been reserved as pending review. Save your unique booking ID to check confirmation status anytime.
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-slate-200">
            <div>
              <p className="text-xs font-medium text-slate-500">Unique Booking ID</p>
              <p className="font-mono text-2xl font-bold text-[#AA851E] tracking-tight tabular-nums mt-0.5">
                {booking.id}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-medium text-slate-500">Status</p>
              <p className="text-sm font-semibold text-amber-700 mt-0.5">
                {booking.status === 'approved'
                  ? 'Approved'
                  : booking.status === 'rejected'
                  ? 'Rejected'
                  : 'Pending Admin Approval'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-5 gap-x-8 text-sm">
            <div>
              <p className="text-xs text-slate-500">Community Hall</p>
              <p className="font-semibold text-slate-900 mt-0.5">{booking.hallName}</p>
              {hall && <p className="text-xs text-slate-600 mt-0.5">{hall.address}</p>}
            </div>
            <div>
              <p className="text-xs text-slate-500">Event Date & Time</p>
              <p className="font-semibold text-slate-900 mt-0.5">{formatDateDisplay(booking.date)}</p>
              <p className="text-xs font-mono text-slate-600 tabular-nums mt-0.5">
                {formatTimeDisplay(booking.startTime)} – {formatTimeDisplay(booking.endTime)} ({booking.durationHours} hrs)
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Booked By</p>
              <p className="font-semibold text-slate-900 mt-0.5">{booking.customerName}</p>
              <p className="text-xs text-slate-600 mt-0.5">
                {booking.phone} · {booking.email}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Event Details</p>
              <p className="font-semibold text-slate-900 mt-0.5">{booking.eventType}</p>
              <p className="text-xs text-slate-600 font-mono tabular-nums mt-0.5">
                {booking.guests} guests
              </p>
            </div>
            {booking.notes && (
              <div className="sm:col-span-2">
                <p className="text-xs text-slate-500">Special Notes</p>
                <p className="text-slate-700 mt-0.5">{booking.notes}</p>
              </div>
            )}
          </div>

          <div className="pt-5 border-t border-slate-200 space-y-2.5">
            {booking.hourlySubtotal !== undefined && booking.guestSubtotal !== undefined && (
              <div className="space-y-1.5 text-xs text-slate-600 pb-2 border-b border-slate-100">
                <div className="flex justify-between">
                  <span>
                    Hall Time ({booking.durationHours} hrs
                    {booking.hourlyRateSnapshot !== undefined
                      ? ` × ${formatCurrency(booking.hourlyRateSnapshot)}`
                      : ''}
                    )
                  </span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {formatCurrency(booking.hourlySubtotal)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>
                    Guest Charge ({booking.guests} guests
                    {booking.perGuestRateSnapshot !== undefined
                      ? ` × ${formatCurrency(booking.perGuestRateSnapshot)}`
                      : ''}
                    )
                  </span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {formatCurrency(booking.guestSubtotal)}
                  </span>
                </div>
              </div>
            )}
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-slate-700">
                Estimated Rental Total (Hourly + Per-Guest)
              </span>
              <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatCurrency(booking.estimatedTotal)}
              </span>
            </div>
          </div>

          <div className="pt-4 flex flex-wrap items-center gap-3 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors"
            >
              <Printer className="w-4 h-4" />
              Print Confirmation
            </button>
            <button
              type="button"
              onClick={onViewMyBookings}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0A192F] hover:bg-[#183153] rounded-md transition-colors"
            >
              Track My Booking
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onGoHome}
              className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              Return Home
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
