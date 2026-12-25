import { useState, useMemo } from 'react';
import {
  LayoutDashboard,
  CalendarCheck2,
  Building2,
  Images,
  Settings,
  LogOut,
  Search,
  Check,
  X,
  Trash2,
  Plus,
  AlertCircle,
  Menu,
  Database,
} from 'lucide-react';
import type {
  AdminEmailRecord,
  AdminTab,
  AuthUserProfile,
  AvailabilitySlot,
  Booking,
  BookingStatus,
  Hall,
  HallPhoto,
} from '../types';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/firebase';
import {
  findConflictingSlots,
  formatCurrency,
  formatDateDisplay,
  formatShortDate,
  formatTimeDisplay,
  generateHallId,
} from '../lib/bookingUtils';
import { AdminPhotoManager } from './AdminPhotoManager';
import { ConfirmDialog } from './ConfirmDialog';

interface AdminDashboardViewProps {
  currentUser: AuthUserProfile;
  halls: Hall[];
  hallsSeeded: boolean;
  bookings: Booking[];
  availabilitySlots: AvailabilitySlot[];
  adminEmails: AdminEmailRecord[];
  photosByHall: Record<string, HallPhoto[]>;
  onInitializeHalls: () => Promise<void>;
  onAddAdminEmail: (email: string) => Promise<void>;
  onRemoveAdminEmail: (email: string) => Promise<void>;
  onUpdateBookingStatus: (
    booking: Booking,
    status: BookingStatus,
    adminNote?: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onDeleteBooking: (bookingId: string) => Promise<void>;
  onCreateHall: (hall: Hall) => Promise<void>;
  onUpdateHall: (hall: Hall) => Promise<void>;
  onDeleteHall: (hallId: string) => Promise<void>;
  onUploadPhotos: (
    hallId: string,
    items: Array<{
      dataUrl: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      width: number;
      height: number;
      caption: string;
    }>
  ) => Promise<void>;
  onReplacePhoto: (
    photo: HallPhoto,
    replacement: {
      dataUrl: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      width: number;
      height: number;
    }
  ) => Promise<void>;
  onDeletePhoto: (photoId: string) => Promise<void>;
  onSetCoverPhoto: (hallId: string, photoId: string) => Promise<void>;
  onUpdatePhotoCaption: (photo: HallPhoto, caption: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'bookings', label: 'Bookings', icon: CalendarCheck2 },
  { id: 'halls', label: 'Manage Halls', icon: Building2 },
  { id: 'photos', label: 'Hall Photos', icon: Images },
  { id: 'settings', label: 'Account', icon: Settings },
];

export function AdminDashboardView({
  currentUser,
  halls,
  hallsSeeded,
  bookings,
  availabilitySlots,
  adminEmails,
  photosByHall,
  onInitializeHalls,
  onAddAdminEmail,
  onRemoveAdminEmail,
  onUpdateBookingStatus,
  onDeleteBooking,
  onCreateHall,
  onUpdateHall,
  onDeleteHall,
  onUploadPhotos,
  onReplacePhoto,
  onDeletePhoto,
  onSetCoverPhoto,
  onUpdatePhotoCaption,
  onLogout,
  onNotify,
}: AdminDashboardViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Bookings filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [hallFilter, setHallFilter] = useState<string>('all');
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [adminNoteDraft, setAdminNoteDraft] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [deleteBookingTarget, setDeleteBookingTarget] = useState<Booking | null>(null);

  // Hall create/edit/delete state
  const [editingHallId, setEditingHallId] = useState(halls[0]?.id || '');
  const [isCreatingHall, setIsCreatingHall] = useState(false);
  const [hallDraft, setHallDraft] = useState<Hall>(() => ({
    ...halls[0],
    facilities: [...(halls[0]?.facilities || [])],
  }));
  const [newFacility, setNewFacility] = useState('');
  const [savingHall, setSavingHall] = useState(false);
  const [deleteHallTarget, setDeleteHallTarget] = useState<Hall | null>(null);
  const [initializingHalls, setInitializingHalls] = useState(false);

  // Admin email management state
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [addingAdmin, setAddingAdmin] = useState(false);
  const [removeAdminTarget, setRemoveAdminTarget] = useState<string | null>(null);
  const [adminEmailError, setAdminEmailError] = useState('');

  const hallsById = useMemo(() => {
    const map: Record<string, Hall> = {};
    halls.forEach((h) => {
      map[h.id] = h;
    });
    return map;
  }, [halls]);

  // KPIs
  const totalCount = bookings.length;
  const pendingCount = bookings.filter((b) => b.status === 'pending').length;
  const approvedCount = bookings.filter((b) => b.status === 'approved').length;
  const rejectedCount = bookings.filter((b) => b.status === 'rejected').length;
  const approvedRevenue = bookings
    .filter((b) => b.status === 'approved')
    .reduce((sum, b) => sum + b.estimatedTotal, 0);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings
      .filter((b) => {
        if (statusFilter !== 'all' && b.status !== statusFilter) return false;
        if (hallFilter !== 'all' && b.hallId !== hallFilter) return false;
        if (!q) return true;
        return (
          b.customerName.toLowerCase().includes(q) ||
          b.id.toLowerCase().includes(q) ||
          b.email.toLowerCase().includes(q) ||
          b.date.includes(q) ||
          b.phone.includes(q)
        );
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [bookings, searchQuery, statusFilter, hallFilter]);

  const pendingBookings = useMemo(
    () =>
      bookings
        .filter((b) => b.status === 'pending')
        .sort((a, b) => a.date.localeCompare(b.date)),
    [bookings]
  );

  const openBookingDetail = (booking: Booking) => {
    setSelectedBooking(booking);
    setAdminNoteDraft(booking.adminNote || '');
    setActionError('');
  };

  const handleStatusChange = async (booking: Booking, status: BookingStatus, note?: string) => {
    setActionError('');
    setBusyBookingId(booking.id);
    try {
      const result = await onUpdateBookingStatus(booking, status, note);
      if (!result.ok) {
        setActionError(result.error);
        onNotify('error', result.error);
        return;
      }
      if (selectedBooking?.id === booking.id) {
        setSelectedBooking({
          ...booking,
          status,
          adminNote: note !== undefined ? note : booking.adminNote,
        });
      }
      onNotify('success', `Booking ${booking.id} marked as ${status}.`);
    } finally {
      setBusyBookingId(null);
    }
  };

  const switchEditingHall = (hall: Hall) => {
    setIsCreatingHall(false);
    setEditingHallId(hall.id);
    setHallDraft({ ...hall, facilities: [...hall.facilities] });
    setNewFacility('');
  };

  const startCreatingHall = () => {
    setIsCreatingHall(true);
    setEditingHallId('');
    setNewFacility('');
    setHallDraft({
      id: '',
      name: '',
      tagline: '',
      description: '',
      location: '',
      address: '',
      capacity: 200,
      areaSqFt: 3000,
      parkingSpaces: 50,
      hourlyRate: 3000,
      perGuestRate: 45,
      fullDayRate: 24000,
      openTime: '08:00',
      closeTime: '22:00',
      facilities: ['Air Conditioning', 'Sound System', 'Power Backup', 'Parking'],
      status: 'open',
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSaveHall = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = hallDraft.name.trim();
    const trimmedLocation = hallDraft.location.trim();
    const trimmedAddress = hallDraft.address.trim();

    if (trimmedName.length < 2) {
      onNotify('error', 'Hall name must be at least 2 characters.');
      return;
    }
    if (trimmedLocation.length < 2 || trimmedAddress.length < 2) {
      onNotify('error', 'Location area and street address are required.');
      return;
    }
    if (hallDraft.capacity < 10 || hallDraft.capacity > 10000) {
      onNotify('error', 'Guest capacity must be between 10 and 10,000.');
      return;
    }
    if (hallDraft.areaSqFt < 100) {
      onNotify('error', 'Floor area must be at least 100 sq. ft.');
      return;
    }
    if (hallDraft.hourlyRate < 1) {
      onNotify('error', 'Hourly rate must be greater than ₹0.');
      return;
    }
    if (hallDraft.perGuestRate < 0) {
      onNotify('error', 'Per-guest rate cannot be negative.');
      return;
    }
    if (hallDraft.openTime >= hallDraft.closeTime) {
      onNotify('error', 'Closing time must be later than opening time.');
      return;
    }

    setSavingHall(true);
    try {
      const normalizedHall: Hall = {
        ...hallDraft,
        id: isCreatingHall ? generateHallId(trimmedName, halls.map((h) => h.id)) : hallDraft.id,
        name: trimmedName,
        tagline: hallDraft.tagline.trim(),
        description: hallDraft.description.trim(),
        location: trimmedLocation,
        address: trimmedAddress,
        capacity: Math.round(hallDraft.capacity),
        areaSqFt: Math.round(hallDraft.areaSqFt),
        parkingSpaces: Math.max(0, Math.round(hallDraft.parkingSpaces)),
        hourlyRate: Math.round(hallDraft.hourlyRate),
        perGuestRate: Math.round(hallDraft.perGuestRate),
        fullDayRate: Math.max(1, Math.round(hallDraft.hourlyRate * 8)),
        updatedAt: new Date().toISOString(),
      };

      if (isCreatingHall) {
        await onCreateHall(normalizedHall);
        setIsCreatingHall(false);
        setEditingHallId(normalizedHall.id);
        setHallDraft(normalizedHall);
        onNotify('success', `${normalizedHall.name} added to cloud database.`);
      } else {
        await onUpdateHall(normalizedHall);
        onNotify('success', `${normalizedHall.name} saved to cloud database.`);
      }
    } finally {
      setSavingHall(false);
    }
  };

  const handleInitClick = async () => {
    setInitializingHalls(true);
    try {
      await onInitializeHalls();
    } finally {
      setInitializingHalls(false);
    }
  };

  const statusColor = (status: BookingStatus) => {
    if (status === 'approved') return 'text-emerald-700';
    if (status === 'rejected') return 'text-red-700';
    if (status === 'cancelled') return 'text-slate-500';
    return 'text-amber-700';
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 animate-panel-fade">
      {/* Top workspace bar */}
      <div className="flex items-center justify-between gap-4 pb-5 mb-6 border-b border-slate-200">
        <div>
          <p className="text-xs text-slate-500">
            Admin Console / {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-0.5">
            Community Hall Booking Management
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-xs text-slate-600">{currentUser.email}</span>
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-md border border-slate-300 text-slate-700"
            aria-label="Toggle admin menu"
          >
            <Menu className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* First-time Cloud Database Initialization Banner */}
      {!hallsSeeded && (
        <div className="mb-6 bg-amber-50 border border-amber-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-amber-950">
                Initialize Community Halls in Firestore
              </h2>
              <p className="text-xs text-amber-900 mt-0.5">
                Save both default community halls to your live cloud database once so customers can submit bookings and you can upload hall photographs.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={initializingHalls}
            onClick={() => void handleInitClick()}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0A192F] hover:bg-[#183153] disabled:bg-slate-400 rounded-md whitespace-nowrap shrink-0"
          >
            {initializingHalls ? 'Initializing...' : 'Initialize Default Halls'}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar Navigation */}
        <aside className={`lg:col-span-3 ${mobileNavOpen ? 'block' : 'hidden lg:block'}`}>
          <nav className="bg-white border border-slate-200 rounded-lg p-2 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-md transition-colors ${
                    active
                      ? 'bg-[#0A192F] text-white'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.id === 'bookings' && pendingCount > 0 && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        active ? 'text-[#F3D066]' : 'text-amber-700 font-semibold'
                      }`}
                    >
                      {pendingCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content Viewport */}
        <main className="lg:col-span-9 min-w-0 space-y-6">
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <p className="text-xs font-medium text-slate-500">Total Bookings</p>
                  <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-2">
                    {totalCount}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">All recorded requests</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <p className="text-xs font-medium text-amber-700">Pending Approval</p>
                  <p className="font-mono text-3xl font-bold text-amber-800 tabular-nums mt-2">
                    {pendingCount}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Awaiting review</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <p className="text-xs font-medium text-emerald-700">Approved</p>
                  <p className="font-mono text-3xl font-bold text-emerald-800 tabular-nums mt-2">
                    {approvedCount}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                    {formatCurrency(approvedRevenue)}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <p className="text-xs font-medium text-red-700">Rejected</p>
                  <p className="font-mono text-3xl font-bold text-red-800 tabular-nums mt-2">
                    {rejectedCount}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Declined requests</p>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <h2 className="text-base font-semibold text-slate-900">
                    Pending Booking Requests
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('bookings')}
                    className="text-xs font-medium text-[#AA851E] hover:underline"
                  >
                    View all bookings
                  </button>
                </div>

                {pendingBookings.length === 0 ? (
                  <p className="text-sm text-slate-600 py-4">
                    All booking requests have been reviewed. No pending approvals right now.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {pendingBookings.map((b) => (
                      <div
                        key={b.id}
                        className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2.5 text-xs text-slate-500">
                            <span className="font-mono font-semibold text-slate-900 tabular-nums">
                              {b.id}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{hallsById[b.hallId]?.name || b.hallName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{b.eventType}</span>
                          </div>
                          <p className="text-sm font-semibold text-slate-900 mt-0.5">
                            {b.customerName}
                          </p>
                          <p className="text-xs text-slate-600 font-mono tabular-nums mt-0.5">
                            {formatDateDisplay(b.date)} · {formatTimeDisplay(b.startTime)} –{' '}
                            {formatTimeDisplay(b.endTime)} · {b.guests} guests ·{' '}
                            {formatCurrency(b.estimatedTotal)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyBookingId === b.id}
                            onClick={() => void handleStatusChange(b, 'approved')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#0A192F] hover:bg-[#183153] disabled:bg-slate-400 rounded-md"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busyBookingId === b.id}
                            onClick={() => void handleStatusChange(b, 'rejected')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 disabled:opacity-50 rounded-md"
                          >
                            <X className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {halls.map((hall) => {
                  const hallBookings = bookings.filter((b) => b.hallId === hall.id);
                  const hallApproved = hallBookings.filter((b) => b.status === 'approved').length;
                  const share = totalCount > 0 ? Math.round((hallBookings.length / totalCount) * 100) : 0;
                  const photoCount = (photosByHall[hall.id] || []).length;

                  return (
                    <div
                      key={hall.id}
                      className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-semibold text-slate-900">{hall.name}</h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {hall.capacity} guests · {formatCurrency(hall.hourlyRate)}/hr +{' '}
                            {formatCurrency(hall.perGuestRate)}/guest
                          </p>
                        </div>
                        <span className="text-xs font-medium text-slate-600">
                          {photoCount} {photoCount === 1 ? 'photo' : 'photos'}
                        </span>
                      </div>

                      <div>
                        <div className="flex justify-between text-xs text-slate-600 mb-1.5">
                          <span>Booking share</span>
                          <span className="font-mono tabular-nums">
                            {hallBookings.length} total ({hallApproved} approved)
                          </span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded overflow-hidden">
                          <div
                            className="h-full bg-[#0A192F] transition-all"
                            style={{ width: `${share}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-4 pt-2 border-t border-slate-100 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            switchEditingHall(hall);
                            setActiveTab('halls');
                          }}
                          className="font-medium text-slate-700 hover:text-[#AA851E]"
                        >
                          Edit Hall Details
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('photos')}
                          className="font-medium text-[#AA851E] hover:underline"
                        >
                          Manage Photos
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* BOOKINGS MANAGEMENT TAB */}
          {activeTab === 'bookings' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                <div className="flex flex-col md:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search by customer name, booking ID, or date (YYYY-MM-DD)..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                  <select
                    value={hallFilter}
                    onChange={(e) => setHallFilter(e.target.value)}
                    aria-label="Filter by hall"
                    className="h-10 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                  >
                    <option value="all">All Halls</option>
                    {halls.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md w-fit">
                  {(['all', 'pending', 'approved', 'rejected', 'cancelled'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-1.5 text-xs font-medium rounded capitalize transition-colors whitespace-nowrap ${
                        statusFilter === st
                          ? 'bg-white text-slate-900 border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900 border border-transparent'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                        <th className="py-3 px-4 whitespace-nowrap">Booking ID</th>
                        <th className="py-3 px-4">Customer</th>
                        <th className="py-3 px-4">Hall</th>
                        <th className="py-3 px-4 whitespace-nowrap">Event Date</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Amount</th>
                        <th className="py-3 px-4 whitespace-nowrap">Status</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredBookings.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 px-4 text-center text-sm text-slate-500">
                            No bookings match the selected filters.
                          </td>
                        </tr>
                      ) : (
                        filteredBookings.map((b) => (
                          <tr key={b.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3 px-4 font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                              {b.id}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-medium text-slate-900 whitespace-nowrap">
                                {b.customerName}
                              </p>
                              <p className="text-xs text-slate-500 whitespace-nowrap">{b.phone}</p>
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                              {hallsById[b.hallId]?.name || b.hallName}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <p className="text-xs text-slate-900">{formatShortDate(b.date)}</p>
                              <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                                {formatTimeDisplay(b.startTime)}–{formatTimeDisplay(b.endTime)}
                              </p>
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                              {formatCurrency(b.estimatedTotal)}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className={`text-xs font-semibold capitalize ${statusColor(b.status)}`}>
                                {b.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openBookingDetail(b)}
                                  className="text-xs font-medium text-[#AA851E] hover:underline"
                                >
                                  Details
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteBookingTarget(b)}
                                  aria-label={`Delete booking ${b.id}`}
                                  className="p-1 text-slate-400 hover:text-red-700"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* MANAGE HALLS TAB */}
          {activeTab === 'halls' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
                  {halls.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => switchEditingHall(h)}
                      className={`px-3.5 py-2 text-xs font-medium rounded transition-colors ${
                        !isCreatingHall && editingHallId === h.id
                          ? 'bg-white text-slate-900 border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900 border border-transparent'
                      }`}
                    >
                      {h.name}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={startCreatingHall}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold gold-btn rounded-md whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Add New Hall
                </button>
              </div>

              <form
                onSubmit={handleSaveHall}
                className="bg-white border border-slate-200 rounded-lg p-6 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      {isCreatingHall ? 'Add a New Community Hall' : 'Edit Hall Information'}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {isCreatingHall
                        ? 'Create a new hall in Cloud Firestore. It will appear immediately on the website, calendar, and booking form.'
                        : 'Changes are saved to Cloud Firestore and appear immediately for customers.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={hallDraft.status}
                      onChange={(e) =>
                        setHallDraft((d) => ({
                          ...d,
                          status: e.target.value as Hall['status'],
                        }))
                      }
                      className="h-9 px-3 text-xs font-medium bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                    >
                      <option value="open">Open for Booking</option>
                      <option value="maintenance">Closed for Maintenance</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Hall Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., Royal Banquet Hall"
                      value={hallDraft.name}
                      onChange={(e) => setHallDraft((d) => ({ ...d, name: e.target.value }))}
                      className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Short Tagline</label>
                    <input
                      type="text"
                      placeholder="e.g., Spacious auditorium for weddings, exhibitions, and cultural events"
                      value={hallDraft.tagline}
                      onChange={(e) => setHallDraft((d) => ({ ...d, tagline: e.target.value }))}
                      className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Full Description</label>
                    <textarea
                      rows={3}
                      placeholder="Describe hall seating, stage setup, dining area, and amenities..."
                      value={hallDraft.description}
                      onChange={(e) => setHallDraft((d) => ({ ...d, description: e.target.value }))}
                      className="w-full p-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none resize-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Location Area *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., West Civic Wing"
                      value={hallDraft.location}
                      onChange={(e) => setHallDraft((d) => ({ ...d, location: e.target.value }))}
                      className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Street Address *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., 12 Park Road, City Center"
                      value={hallDraft.address}
                      onChange={(e) => setHallDraft((d) => ({ ...d, address: e.target.value }))}
                      className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Hourly Rate (INR / hour) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={hallDraft.hourlyRate}
                      onChange={(e) =>
                        setHallDraft((d) => ({ ...d, hourlyRate: Number(e.target.value) || 0 }))
                      }
                      className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Per-Guest Charge (INR / guest) *
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={hallDraft.perGuestRate}
                      onChange={(e) =>
                        setHallDraft((d) => ({ ...d, perGuestRate: Number(e.target.value) || 0 }))
                      }
                      className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>

                  {/* Live Transparent Pricing Formula Preview */}
                  <div className="sm:col-span-2 p-3.5 rounded-md bg-[#0A192F]/5 border border-[#D4AF37]/40 text-xs text-slate-700 space-y-1">
                    <p className="font-semibold text-[#0A192F]">
                      Pricing Formula: (Hours × Hourly Rate) + (Guests × Per-Guest Charge)
                    </p>
                    <p className="font-mono tabular-nums text-slate-600">
                      Example — 4 hrs + 100 guests = {formatCurrency(hallDraft.hourlyRate * 4)} +{' '}
                      {formatCurrency(hallDraft.perGuestRate * 100)} ={' '}
                      <span className="font-bold text-[#0A192F]">
                        {formatCurrency(hallDraft.hourlyRate * 4 + hallDraft.perGuestRate * 100)}
                      </span>
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Guest Capacity *</label>
                    <input
                      type="number"
                      min={10}
                      max={10000}
                      required
                      value={hallDraft.capacity}
                      onChange={(e) =>
                        setHallDraft((d) => ({ ...d, capacity: Number(e.target.value) || 0 }))
                      }
                      className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Floor Area (sq. ft.) *</label>
                    <input
                      type="number"
                      min={100}
                      required
                      value={hallDraft.areaSqFt}
                      onChange={(e) =>
                        setHallDraft((d) => ({ ...d, areaSqFt: Number(e.target.value) || 0 }))
                      }
                      className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Parking Spaces</label>
                    <input
                      type="number"
                      min={0}
                      value={hallDraft.parkingSpaces}
                      onChange={(e) =>
                        setHallDraft((d) => ({ ...d, parkingSpaces: Number(e.target.value) || 0 }))
                      }
                      className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">Open Time</label>
                      <input
                        type="time"
                        value={hallDraft.openTime}
                        onChange={(e) => setHallDraft((d) => ({ ...d, openTime: e.target.value }))}
                        className="w-full h-10 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">Close Time</label>
                      <input
                        type="time"
                        value={hallDraft.closeTime}
                        onChange={(e) => setHallDraft((d) => ({ ...d, closeTime: e.target.value }))}
                        className="w-full h-10 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100">
                  <label className="block text-xs font-medium text-slate-700 mb-2">Facilities</label>
                  <div className="flex gap-2 mb-3">
                    <input
                      type="text"
                      placeholder="Add a facility (e.g., Bridal Suite)"
                      value={newFacility}
                      onChange={(e) => setNewFacility(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const trimmed = newFacility.trim();
                          if (trimmed && !hallDraft.facilities.includes(trimmed)) {
                            setHallDraft((d) => ({
                              ...d,
                              facilities: [...d.facilities, trimmed],
                            }));
                            setNewFacility('');
                          }
                        }
                      }}
                      className="flex-1 h-9 px-3 text-xs bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = newFacility.trim();
                        if (trimmed && !hallDraft.facilities.includes(trimmed)) {
                          setHallDraft((d) => ({
                            ...d,
                            facilities: [...d.facilities, trimmed],
                          }));
                          setNewFacility('');
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 h-9 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                    {hallDraft.facilities.map((fac) => (
                      <div
                        key={fac}
                        className="px-3 py-2 flex items-center justify-between text-xs text-slate-700"
                      >
                        <span>{fac}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setHallDraft((d) => ({
                              ...d,
                              facilities: d.facilities.filter((f) => f !== fac),
                            }))
                          }
                          aria-label={`Remove ${fac}`}
                          className="text-slate-400 hover:text-red-700"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    {!isCreatingHall && halls.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = halls.find((h) => h.id === editingHallId);
                          if (target) setDeleteHallTarget(target);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-md transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Hall
                      </button>
                    )}
                    {isCreatingHall && halls.length > 0 && (
                      <button
                        type="button"
                        onClick={() => switchEditingHall(halls[0])}
                        className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={savingHall}
                    className="px-5 py-2.5 text-sm font-medium text-white bg-[#0A192F] hover:bg-[#183153] disabled:bg-slate-400 rounded-md transition-colors"
                  >
                    {savingHall
                      ? isCreatingHall
                        ? 'Adding Hall...'
                        : 'Saving...'
                      : isCreatingHall
                        ? 'Create Hall'
                        : 'Save Hall Changes'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* HALL PHOTOS TAB (Section 8) */}
          {activeTab === 'photos' && (
            <div className="space-y-4">
              {!hallsSeeded && (
                <div className="p-4 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  Please click &ldquo;Initialize Default Halls&rdquo; above before uploading hall photos to the cloud database.
                </div>
              )}
              <AdminPhotoManager
                halls={halls}
                photosByHall={photosByHall}
                onUploadPhotos={onUploadPhotos}
                onReplacePhoto={onReplacePhoto}
                onDeletePhoto={onDeletePhoto}
                onSetCoverPhoto={onSetCoverPhoto}
                onUpdateCaption={onUpdatePhotoCaption}
              />
            </div>
          )}

          {/* ACCOUNT & MULTI-ADMIN TAB */}
          {activeTab === 'settings' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Authorized Administrators
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Add other Google email addresses (such as teachers, staff, or co-admins) so they can sign in and manage halls, bookings, and photos.
                  </p>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setAdminEmailError('');
                    const cleaned = newAdminEmail.trim().toLowerCase();
                    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
                      setAdminEmailError('Please enter a valid Google email address.');
                      return;
                    }
                    if (
                      cleaned === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() ||
                      adminEmails.some((a) => a.email.toLowerCase() === cleaned)
                    ) {
                      setAdminEmailError('This email already has administrator access.');
                      return;
                    }
                    setAddingAdmin(true);
                    try {
                      await onAddAdminEmail(cleaned);
                      setNewAdminEmail('');
                    } finally {
                      setAddingAdmin(false);
                    }
                  }}
                  className="flex flex-col sm:flex-row gap-3"
                >
                  <input
                    type="email"
                    placeholder="Enter Gmail address (e.g., coadmin@gmail.com)"
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    className="flex-1 h-10 px-3 text-sm bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={addingAdmin}
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-4 text-sm font-medium text-white bg-[#0A192F] hover:bg-[#183153] disabled:bg-slate-400 rounded-md whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    {addingAdmin ? 'Adding...' : 'Add Admin'}
                  </button>
                </form>

                {adminEmailError && (
                  <p className="text-xs text-red-700 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    {adminEmailError}
                  </p>
                )}

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                  <div className="px-4 py-3 flex items-center justify-between gap-3 bg-slate-50/70">
                    <div className="min-w-0">
                      <p className="font-mono text-xs sm:text-sm font-medium text-slate-900 truncate">
                        {BOOTSTRAPPED_ADMIN_EMAIL}
                      </p>
                      <p className="text-[11px] text-slate-500">Primary Owner</p>
                    </div>
                  </div>
                  {adminEmails.map((admin) => (
                    <div
                      key={admin.email}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-xs sm:text-sm text-slate-900 truncate">
                          {admin.email}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Added by {admin.addedBy || 'admin'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRemoveAdminTarget(admin.email)}
                        className="text-xs font-medium text-red-700 hover:text-red-800 whitespace-nowrap"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  {adminEmails.length === 0 && (
                    <div className="px-4 py-3 text-xs text-slate-500">
                      No additional administrators added yet.
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Your Signed-In Account</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Protected by Firebase Authentication and Firestore Security Rules.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm pt-2 border-t border-slate-100">
                  <div>
                    <p className="text-xs text-slate-500">Signed-In Name</p>
                    <p className="font-medium text-slate-900 mt-0.5">
                      {currentUser.displayName || 'Administrator'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Email</p>
                    <p className="font-mono text-xs text-slate-900 mt-1">{currentUser.email}</p>
                  </div>
                </div>
                <div className="pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => void onLogout()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </div>
              </div>

              <ConfirmDialog
                open={removeAdminTarget !== null}
                title="Remove Administrator?"
                description={`${removeAdminTarget ?? ''} will immediately lose access to the Admin Panel and photo uploads.`}
                confirmLabel="Remove Admin"
                destructive
                onCancel={() => setRemoveAdminTarget(null)}
                onConfirm={async () => {
                  if (removeAdminTarget) await onRemoveAdminEmail(removeAdminTarget);
                  setRemoveAdminTarget(null);
                }}
              />
            </div>
          )}
        </main>
      </div>

      {/* Booking Detail & Review Modal */}
      {selectedBooking && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedBooking(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-6 animate-modal-enter space-y-5 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <p className="font-mono text-xs text-slate-500 tabular-nums">{selectedBooking.id}</p>
                <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
                  {selectedBooking.customerName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                aria-label="Close booking details"
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs text-slate-500">Hall</p>
                <p className="font-medium text-slate-900">
                  {hallsById[selectedBooking.hallId]?.name || selectedBooking.hallName}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <p className={`font-semibold capitalize ${statusColor(selectedBooking.status)}`}>
                  {selectedBooking.status}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Event Date</p>
                <p className="text-slate-900">{formatDateDisplay(selectedBooking.date)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Time Slot</p>
                <p className="font-mono text-xs text-slate-900 tabular-nums">
                  {formatTimeDisplay(selectedBooking.startTime)} –{' '}
                  {formatTimeDisplay(selectedBooking.endTime)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Phone</p>
                <p className="font-mono text-xs text-slate-900 tabular-nums">
                  {selectedBooking.phone}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Email</p>
                <p className="text-xs text-slate-900 break-all">{selectedBooking.email}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Event Type</p>
                <p className="text-slate-900">{selectedBooking.eventType}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Guests / Total</p>
                <p className="font-mono text-xs text-slate-900 tabular-nums">
                  {selectedBooking.guests} guests · {formatCurrency(selectedBooking.estimatedTotal)}
                </p>
              </div>
              {selectedBooking.hourlySubtotal !== undefined &&
                selectedBooking.guestSubtotal !== undefined && (
                  <div className="col-span-2 p-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 space-y-1">
                    <p className="font-semibold text-slate-900">Price Breakdown</p>
                    <div className="flex justify-between font-mono tabular-nums">
                      <span>
                        Hall time ({selectedBooking.durationHours} hrs
                        {selectedBooking.hourlyRateSnapshot !== undefined
                          ? ` × ${formatCurrency(selectedBooking.hourlyRateSnapshot)}`
                          : ''}
                        )
                      </span>
                      <span>{formatCurrency(selectedBooking.hourlySubtotal)}</span>
                    </div>
                    <div className="flex justify-between font-mono tabular-nums">
                      <span>
                        Guest charge ({selectedBooking.guests} guests
                        {selectedBooking.perGuestRateSnapshot !== undefined
                          ? ` × ${formatCurrency(selectedBooking.perGuestRateSnapshot)}`
                          : ''}
                        )
                      </span>
                      <span>{formatCurrency(selectedBooking.guestSubtotal)}</span>
                    </div>
                  </div>
                )}
            </div>

            {selectedBooking.notes && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700">
                <p className="font-semibold text-slate-900 mb-1">Customer Notes</p>
                <p>{selectedBooking.notes}</p>
              </div>
            )}

            {selectedBooking.status === 'pending' &&
              findConflictingSlots(
                availabilitySlots,
                selectedBooking.hallId,
                selectedBooking.date,
                selectedBooking.startTime,
                selectedBooking.endTime,
                { excludeBookingId: selectedBooking.id, approvedOnly: true }
              ).length > 0 && (
                <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    An approved booking already overlaps this hall, date, and time window. Approval is blocked to prevent double booking.
                  </span>
                </div>
              )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Administrator Remark (visible to customer)
              </label>
              <textarea
                rows={2}
                value={adminNoteDraft}
                onChange={(e) => setAdminNoteDraft(e.target.value)}
                placeholder="Optional note about deposit, setup timing, or reason for rejection..."
                className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-md focus:border-[#D4AF37] focus:outline-none resize-none"
              />
            </div>

            {actionError && (
              <p className="text-xs text-red-700 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {actionError}
              </p>
            )}

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={busyBookingId === selectedBooking.id}
                onClick={() => void handleStatusChange(selectedBooking, 'rejected', adminNoteDraft)}
                className="px-4 py-2 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 disabled:opacity-50 rounded-md"
              >
                Reject Request
              </button>
              <button
                type="button"
                disabled={busyBookingId === selectedBooking.id}
                onClick={() => void handleStatusChange(selectedBooking, 'approved', adminNoteDraft)}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0A192F] hover:bg-[#183153] disabled:bg-slate-400 rounded-md"
              >
                Approve Booking
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteBookingTarget !== null}
        title="Delete Booking Record?"
        description={`Booking ${deleteBookingTarget?.id ?? ''} (${deleteBookingTarget?.customerName ?? ''}) will be permanently deleted from the cloud database.`}
        confirmLabel="Delete Booking"
        destructive
        onCancel={() => setDeleteBookingTarget(null)}
        onConfirm={async () => {
          if (deleteBookingTarget) {
            await onDeleteBooking(deleteBookingTarget.id);
            if (selectedBooking?.id === deleteBookingTarget.id) setSelectedBooking(null);
          }
          setDeleteBookingTarget(null);
        }}
      />
      <ConfirmDialog
        open={deleteHallTarget !== null}
        title="Delete Community Hall?"
        description={(() => {
          if (!deleteHallTarget) return '';
          const relatedCount = bookings.filter((b) => b.hallId === deleteHallTarget.id).length;
          return relatedCount > 0
            ? `${deleteHallTarget.name} and its gallery photos will be deleted. Note: ${relatedCount} existing booking record(s) reference this hall name and will remain in booking history.`
            : `${deleteHallTarget.name} and its uploaded gallery photos will be permanently deleted from Cloud Firestore.`;
        })()}
        confirmLabel="Delete Hall"
        destructive
        onCancel={() => setDeleteHallTarget(null)}
        onConfirm={async () => {
          if (deleteHallTarget) {
            const remaining = halls.filter((h) => h.id !== deleteHallTarget.id);
            await onDeleteHall(deleteHallTarget.id);
            if (remaining[0]) {
              switchEditingHall(remaining[0]);
            } else {
              startCreatingHall();
            }
          }
          setDeleteHallTarget(null);
        }}
      />
    </div>
  );
}
