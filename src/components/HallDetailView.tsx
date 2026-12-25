import { useState, useEffect } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Users,
  Clock,
  Check,
  X,
  Maximize2,
  Car,
  Ruler,
} from 'lucide-react';
import type { AvailabilitySlot, Hall, HallPhoto } from '../types';
import { formatCurrency, formatTimeDisplay } from '../lib/bookingUtils';
import { HallPhotoFrame } from './HallPhotoFrame';
import { AvailabilityCalendar } from './AvailabilityCalendar';

interface HallDetailViewProps {
  hall: Hall;
  photos: HallPhoto[];
  availabilitySlots: AvailabilitySlot[];
  onBack: () => void;
  onBookHall: (hallId: string, date?: string) => void;
}

export function HallDetailView({
  hall,
  photos,
  availabilitySlots,
  onBack,
  onBookHall,
}: HallDetailViewProps) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % photos.length));
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + photos.length) % photos.length
        );
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxIndex, photos.length]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 animate-panel-fade">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to all halls
      </button>

      {/* Main split: Gallery + Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Read-only photo gallery */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <HallPhotoFrame
              hallName={hall.name}
              photos={photos}
              aspectClass="aspect-[16/10]"
              onImageClick={photos.length > 0 ? (idx) => setLightboxIndex(idx) : undefined}
            />
          </div>

          {photos.length > 0 && (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                {photos.length} {photos.length === 1 ? 'photograph' : 'photographs'} in gallery · Click image to expand
              </p>
              <button
                type="button"
                onClick={() => setLightboxIndex(0)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#AA851E] hover:underline"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                View Full Gallery
              </button>
            </div>
          )}

          {photos.length > 1 && (
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5">
              {photos.map((photo, idx) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  className="aspect-[4/3] rounded-md overflow-hidden border border-slate-200 hover:border-[#D4AF37] transition-colors bg-slate-100"
                >
                  <img
                    src={photo.dataUrl}
                    alt={photo.caption || `${hall.name} thumbnail ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Specifications and pricing */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {hall.status === 'open' ? 'Open for Booking' : 'Temporarily Closed for Maintenance'}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mt-1">
              {hall.name}
            </h1>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">{hall.description}</p>
          </div>

          {/* Pricing summary */}
          <div className="py-5 border-y border-slate-200 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-slate-500">Hourly Rate</p>
                <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-0.5">
                  {formatCurrency(hall.hourlyRate)}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">per hour</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Per-Guest Charge</p>
                <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-0.5">
                  {formatCurrency(hall.perGuestRate)}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">per guest</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 bg-[#0A192F]/5 border border-[#D4AF37]/30 rounded-md px-3 py-2">
              Total = (Hours × {formatCurrency(hall.hourlyRate)}) + (Guests × {formatCurrency(hall.perGuestRate)})
            </p>
          </div>

          {/* Key facts */}
          <div className="space-y-3 text-sm">
            <div className="flex items-start gap-3">
              <MapPin className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
              <div>
                <p className="font-medium text-slate-900">{hall.location}</p>
                <p className="text-xs text-slate-600">{hall.address}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Users className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="text-slate-700">
                Maximum capacity <strong className="font-mono tabular-nums text-slate-900">{hall.capacity}</strong> guests
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Ruler className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="text-slate-700">
                Floor area <strong className="font-mono tabular-nums text-slate-900">{hall.areaSqFt.toLocaleString()}</strong> sq. ft.
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Car className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="text-slate-700">
                On-site parking for <strong className="font-mono tabular-nums text-slate-900">{hall.parkingSpaces}</strong> vehicles
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Clock className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="text-slate-700">
                Operating hours {formatTimeDisplay(hall.openTime)} – {formatTimeDisplay(hall.closeTime)}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={hall.status === 'maintenance'}
            onClick={() => onBookHall(hall.id)}
            className="w-full py-3 px-4 text-sm font-medium text-white bg-[#0A192F] hover:bg-[#183153] disabled:bg-slate-300 disabled:cursor-not-allowed rounded-md transition-colors"
          >
            {hall.status === 'maintenance' ? 'Currently Unavailable' : 'Book This Hall'}
          </button>
        </div>
      </div>

      {/* Facilities list */}
      <section className="mt-10 bg-white border border-slate-200 rounded-lg p-6 sm:p-8">
        <h2 className="text-lg font-semibold text-slate-900 mb-4">Included Facilities</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-y-3 gap-x-6">
          {hall.facilities.map((facility) => (
            <div key={facility} className="flex items-center gap-2.5 text-sm text-slate-700">
              <Check className="w-4 h-4 text-[#AA851E] shrink-0" />
              <span>{facility}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Hall-specific availability calendar */}
      <section className="mt-10">
        <AvailabilityCalendar
          halls={[hall]}
          availabilitySlots={availabilitySlots}
          initialHallId={hall.id}
          onBookDate={(hallId, date) => onBookHall(hallId, date)}
        />
      </section>

      {/* Lightbox Modal (read-only) */}
      {lightboxIndex !== null && photos[lightboxIndex] && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4"
          onClick={() => setLightboxIndex(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`${hall.name} photo viewer`}
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            aria-label="Close photo viewer"
            className="absolute top-4 right-4 w-10 h-10 rounded-md bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>

          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((lightboxIndex - 1 + photos.length) % photos.length);
                }}
                aria-label="Previous photo"
                className="absolute left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-md bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((lightboxIndex + 1) % photos.length);
                }}
                aria-label="Next photo"
                className="absolute right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-md bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          <div
            className="max-w-5xl w-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={photos[lightboxIndex].dataUrl}
              alt={photos[lightboxIndex].caption || hall.name}
              referrerPolicy="no-referrer"
              className="max-h-[80vh] w-auto object-contain rounded-md"
            />
            <div className="text-center text-white text-sm">
              <p className="font-medium">{photos[lightboxIndex].caption || hall.name}</p>
              <p className="text-xs text-slate-300 font-mono tabular-nums mt-0.5">
                {lightboxIndex + 1} / {photos.length}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
