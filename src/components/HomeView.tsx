import { useState, useMemo } from 'react';
import {
  ArrowRight,
  MapPin,
  Users,
  Clock,
  Calendar,
  Search,
  CalendarCheck2,
  ShieldCheck,
  Receipt,
  Wrench,
} from 'lucide-react';
import type { AvailabilitySlot, Hall, HallPhoto } from '../types';
import {
  formatCurrency,
  formatShortDate,
  formatTimeDisplay,
  getNextAvailableDate,
  getTodayISO,
} from '../lib/bookingUtils';
import { HallPhotoFrame } from './HallPhotoFrame';
import { AvailabilityCalendar } from './AvailabilityCalendar';

interface HomeViewProps {
  halls: Hall[];
  availabilitySlots: AvailabilitySlot[];
  photosByHall: Record<string, HallPhoto[]>;
  onViewHall: (hallId: string) => void;
  onBookHall: (hallId?: string, date?: string) => void;
  onScrollToAvailability: () => void;
}

const ADVANTAGES = [
  {
    icon: CalendarCheck2,
    title: 'Conflict-Free Booking',
    description:
      'Automated overlap checking blocks double bookings across the same hall, date, and time window in real time.',
  },
  {
    icon: Wrench,
    title: 'Maintenance Shield',
    description:
      'Venues scheduled for upkeep can be switched to maintenance mode by the admin to prevent new booking requests.',
  },
  {
    icon: ShieldCheck,
    title: 'Transparent Tariffs',
    description:
      'Clear hourly rate plus per-guest charge with instant itemized cost estimation before you submit a request.',
  },
  {
    icon: Receipt,
    title: 'Instant Confirmations',
    description:
      'Every reservation receives a unique Booking ID with a printable summary accessible anytime from your account.',
  },
];

export function HomeView({
  halls,
  availabilitySlots,
  photosByHall,
  onViewHall,
  onBookHall,
  onScrollToAvailability,
}: HomeViewProps) {
  const [searchHallId, setSearchHallId] = useState<string>('all');
  const [searchDate, setSearchDate] = useState<string>('');
  const [searchCapacity, setSearchCapacity] = useState<string>('');

  const confirmedCount = availabilitySlots.filter((s) => s.status === 'approved').length;
  const maxCapacity = Math.max(...halls.map((h) => h.capacity), 0);
  const totalPhotos = Object.values(photosByHall).reduce((sum, list) => sum + list.length, 0);
  const lowestHourly = Math.min(...halls.map((h) => h.hourlyRate), 0);

  const filteredHalls = useMemo(() => {
    const minCap = Number(searchCapacity) || 0;
    return halls.filter((hall) => {
      if (searchHallId !== 'all' && hall.id !== searchHallId) return false;
      if (minCap > 0 && hall.capacity < minCap) return false;
      return true;
    });
  }, [halls, searchHallId, searchCapacity]);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchHallId !== 'all' && searchDate) {
      onBookHall(searchHallId, searchDate);
      return;
    }
    const target = document.getElementById('halls-section');
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="animate-panel-fade">
      {/* Navy & Gold Hero Section */}
      <section className="navy-hero-bg text-white pb-20 sm:pb-24 pt-14 sm:pt-20 border-b border-[#234269]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#F3D066] mb-4">
            Civic & Cultural Community Venues
          </p>
          <h1
            className="font-serif-brand font-bold tracking-wide text-white leading-[1.15] max-w-4xl mx-auto"
            style={{ fontSize: 'clamp(2.1rem, 4.2vw, 3.6rem)' }}
          >
            Find and Book Your Perfect Community Hall
          </h1>
          <p className="text-base sm:text-lg text-slate-300 mt-5 max-w-2xl mx-auto leading-relaxed">
            Reserve well-equipped halls for weddings, receptions, birthday celebrations, and meetings with transparent pricing and real-time slot availability.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => onBookHall()}
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold gold-btn rounded-md transition-all"
            >
              Book a Hall
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onScrollToAvailability}
              className="px-6 py-3 text-sm font-medium text-[#F3D066] border border-[#D4AF37]/60 hover:bg-[#D4AF37]/10 rounded-md transition-colors"
            >
              Check Slot Availability
            </button>
          </div>
        </div>
      </section>

      {/* Overlapping Quick Availability Search Card */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 -mt-12 relative z-10">
        <form
          onSubmit={handleQuickSearch}
          className="bg-white border border-slate-200 rounded-xl shadow-[0_12px_32px_rgba(10,25,47,0.12)] p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
        >
          <div className="md:col-span-4">
            <label htmlFor="quick-hall" className="block text-xs font-semibold text-[#0A192F] mb-1.5">
              Select Hall
            </label>
            <select
              id="quick-hall"
              value={searchHallId}
              onChange={(e) => setSearchHallId(e.target.value)}
              className="w-full h-11 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
            >
              <option value="all">All Community Halls ({halls.length})</option>
              {halls.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="quick-date" className="block text-xs font-semibold text-[#0A192F] mb-1.5">
              Event Date
            </label>
            <input
              id="quick-date"
              type="date"
              min={getTodayISO()}
              value={searchDate}
              onChange={(e) => setSearchDate(e.target.value)}
              className="w-full h-11 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="quick-cap" className="block text-xs font-semibold text-[#0A192F] mb-1.5">
              Min Seating Capacity
            </label>
            <select
              id="quick-cap"
              value={searchCapacity}
              onChange={(e) => setSearchCapacity(e.target.value)}
              className="w-full h-11 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
            >
              <option value="">Any Capacity</option>
              <option value="150">150+ Guests</option>
              <option value="300">300+ Guests</option>
              <option value="450">450+ Guests</option>
              <option value="600">600+ Guests</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              className="w-full h-11 px-4 text-sm font-semibold gold-btn rounded-md inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap"
            >
              <Search className="w-4 h-4" />
              Search
            </button>
          </div>
        </form>
      </div>

      {/* Featured Community Halls Showcase */}
      <section id="halls-section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#AA851E] mb-2">
            Available Venues
          </p>
          <h2 className="font-serif-brand text-2xl sm:text-3xl font-bold tracking-wide text-[#0A192F]">
            Featured Community Halls
          </h2>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Compare seating capacities, included facilities, locations, and standardized rental rates starting at{' '}
            <span className="font-mono font-semibold text-[#0A192F] tabular-nums">
              {formatCurrency(lowestHourly)}
            </span>
            /hour.
          </p>
        </div>

        {filteredHalls.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-base font-semibold text-[#0A192F]">No halls match your filter</p>
            <p className="text-sm text-slate-600 mt-1">
              Try lowering the minimum seating capacity or showing all halls.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchHallId('all');
                setSearchCapacity('');
              }}
              className="mt-4 px-5 py-2.5 text-sm font-medium text-white bg-[#0A192F] hover:bg-[#183153] rounded-md"
            >
              Show All Halls
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
            {filteredHalls.map((hall) => {
              const hallPhotos = photosByHall[hall.id] || [];
              const nextDate = getNextAvailableDate(availabilitySlots, hall);
              return (
                <article
                  key={hall.id}
                  className="bg-white border border-slate-200 hover:border-[#D4AF37]/60 rounded-xl overflow-hidden flex flex-col shadow-[0_6px_20px_rgba(10,25,47,0.06)] transition-colors"
                >
                  <HallPhotoFrame
                    hallName={hall.name}
                    photos={hallPhotos}
                    aspectClass="aspect-[16/10]"
                    onImageClick={() => onViewHall(hall.id)}
                  />

                  <div className="p-6 sm:p-7 flex-1 flex flex-col">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-medium text-[#AA851E]">
                          {hall.status === 'open'
                            ? `Next open: ${formatShortDate(nextDate)}`
                            : 'Closed for Maintenance'}
                        </p>
                        <h3 className="font-serif-brand text-xl font-bold text-[#0A192F] mt-1">
                          {hall.name}
                        </h3>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-xl font-bold text-[#0A192F] tabular-nums">
                          {formatCurrency(hall.hourlyRate)}
                        </p>
                        <p className="text-xs text-slate-500">per hour</p>
                      </div>
                    </div>

                    <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                      {hall.tagline}
                    </p>

                    <div className="mt-5 pt-4 border-t border-slate-100 space-y-2 text-sm text-slate-700">
                      <div className="flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-[#AA851E] shrink-0" />
                        <span>{hall.location}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-[#AA851E]" />
                          <span className="font-mono text-xs tabular-nums">{hall.capacity}</span> guests
                        </span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-[#AA851E]" />
                          {formatTimeDisplay(hall.openTime)} – {formatTimeDisplay(hall.closeTime)}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="text-xs text-slate-600">
                          +{' '}
                          <span className="font-mono font-semibold text-[#0A192F] tabular-nums">
                            {formatCurrency(hall.perGuestRate)}
                          </span>
                          /guest
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 text-xs text-slate-600 leading-relaxed">
                      <span className="font-semibold text-[#0A192F]">Facilities: </span>
                      {hall.facilities.slice(0, 5).join(' · ')}
                      {hall.facilities.length > 5 && ` · +${hall.facilities.length - 5} more`}
                    </div>

                    <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center gap-3 mt-auto">
                      <button
                        type="button"
                        disabled={hall.status === 'maintenance'}
                        onClick={() => onBookHall(hall.id, searchDate || undefined)}
                        className="flex-1 sm:flex-none px-5 py-2.5 text-sm font-semibold gold-btn disabled:bg-slate-200 disabled:text-slate-500 disabled:bg-none disabled:cursor-not-allowed rounded-md transition-all whitespace-nowrap"
                      >
                        {hall.status === 'maintenance' ? 'Unavailable' : 'Book This Hall'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewHall(hall.id)}
                        className="flex-1 sm:flex-none px-4 py-2.5 text-sm font-medium text-white bg-[#0A192F] hover:bg-[#183153] rounded-md transition-colors whitespace-nowrap"
                      >
                        View Details
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Why Choose Us / Advantages */}
      <section className="bg-white border-y border-slate-200 py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#AA851E] mb-2">
              Why Choose Us
            </p>
            <h2 className="font-serif-brand text-2xl sm:text-3xl font-bold tracking-wide text-[#0A192F]">
              Smart Booking Advantages
            </h2>
            <p className="text-sm text-slate-600 mt-2">
              A transparent, cloud-backed venue booking workflow designed to eliminate double bookings and scheduling confusion.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {ADVANTAGES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-6 text-center hover:border-[#D4AF37]/60 transition-colors"
                >
                  <div className="w-12 h-12 mx-auto rounded-lg bg-[#0A192F] text-[#F3D066] flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-[#0A192F]">{item.title}</h3>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">{item.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Royal Navy Stats Banner */}
      <section className="navy-hero-bg text-white py-14 border-b border-[#234269]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 text-center">
            <div>
              <p className="font-mono text-3xl sm:text-4xl font-bold text-[#F3D066] tabular-nums">
                {halls.length}
              </p>
              <p className="text-sm text-slate-300 mt-1">Community Halls</p>
            </div>
            <div>
              <p className="font-mono text-3xl sm:text-4xl font-bold text-[#F3D066] tabular-nums">
                {maxCapacity}
              </p>
              <p className="text-sm text-slate-300 mt-1">Max Guest Capacity</p>
            </div>
            <div>
              <p className="font-mono text-3xl sm:text-4xl font-bold text-[#F3D066] tabular-nums">
                {confirmedCount}
              </p>
              <p className="text-sm text-slate-300 mt-1">Confirmed Bookings</p>
            </div>
            <div>
              <p className="font-mono text-3xl sm:text-4xl font-bold text-[#F3D066] tabular-nums">
                {totalPhotos}
              </p>
              <p className="text-sm text-slate-300 mt-1">Gallery Photographs</p>
            </div>
          </div>
        </div>
      </section>

      {/* Availability Calendar Section */}
      <section id="availability-section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.14em] uppercase text-[#AA851E] mb-2">
            <Calendar className="w-3.5 h-3.5" />
            Live Schedule
          </p>
          <h2 className="font-serif-brand text-2xl sm:text-3xl font-bold tracking-wide text-[#0A192F]">
            Check Date & Time Availability
          </h2>
        </div>
        <AvailabilityCalendar
          halls={halls}
          availabilitySlots={availabilitySlots}
          onBookDate={(hallId, date) => onBookHall(hallId, date)}
        />
      </section>
    </div>
  );
}
