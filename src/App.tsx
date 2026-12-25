import { useState, useEffect, useMemo, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type {
  AdminEmailRecord,
  AppView,
  AuthUserProfile,
  AvailabilitySlot,
  Booking,
  BookingStatus,
  EventType,
  Hall,
  HallPhoto,
  ToastMessage,
} from './types';
import { calculateEstimatedPrice, generateBookingId } from './lib/bookingUtils';
import { auth, googleProvider } from './lib/firebase';
import {
  addAdminEmailToCloud,
  cancelBookingAtomic,
  checkIsUserAdmin,
  createBookingAtomic,
  deleteBookingAtomic,
  deleteHallFromCloud,
  deleteHallPhotoFromCloud,
  fetchAdminEmailsFromCloud,
  fetchAllBookingsFromCloud,
  fetchAllPhotosForHalls,
  fetchAvailabilitySlotsFromCloud,
  fetchHallsFromCloud,
  fetchUserBookingsFromCloud,
  initializeDefaultHallsInCloud,
  removeAdminEmailFromCloud,
  saveHallToCloud,
  setHallCoverPhotoInCloud,
  updateBookingStatusAtomic,
  updateHallPhotoInCloud,
  uploadHallPhotoToCloud,
} from './lib/firestoreService';
import { getDefaultHalls } from './lib/storage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { HomeView } from './components/HomeView';
import { HallDetailView } from './components/HallDetailView';
import { BookingFormView } from './components/BookingFormView';
import { BookingConfirmationView } from './components/BookingConfirmationView';
import { MyBookingsView } from './components/MyBookingsView';
import { AdminLoginView } from './components/AdminLoginView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { ToastContainer } from './components/ToastContainer';

function AppContent() {
  const [halls, setHalls] = useState<Hall[]>(() => getDefaultHalls());
  const [hallsSeeded, setHallsSeeded] = useState(false);
  const [photos, setPhotos] = useState<HallPhoto[]>([]);
  const [availabilitySlots, setAvailabilitySlots] = useState<AvailabilitySlot[]>([]);
  const [userBookings, setUserBookings] = useState<Booking[]>([]);
  const [adminBookings, setAdminBookings] = useState<Booking[]>([]);
  const [adminEmails, setAdminEmails] = useState<AdminEmailRecord[]>([]);

  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUserProfile | null>(null);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [loadingPublic, setLoadingPublic] = useState(true);
  const [loadingBookings, setLoadingBookings] = useState(false);

  const [view, setView] = useState<AppView>('home');
  const [selectedHallId, setSelectedHallId] = useState<string>(halls[0]?.id || '');
  const [prefillHallId, setPrefillHallId] = useState<string | undefined>(undefined);
  const [prefillDate, setPrefillDate] = useState<string | undefined>(undefined);
  const [latestBooking, setLatestBooking] = useState<Booking | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: ToastMessage['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshPublicData = useCallback(async () => {
    setLoadingPublic(true);
    try {
      const [{ halls: fetchedHalls, seeded }, slots] = await Promise.all([
        fetchHallsFromCloud(),
        fetchAvailabilitySlotsFromCloud(),
      ]);
      setHalls(fetchedHalls);
      setHallsSeeded(seeded);
      setAvailabilitySlots(slots);
      if (seeded && fetchedHalls.length > 0) {
        const loadedPhotos = await fetchAllPhotosForHalls(fetchedHalls.map((h) => h.id));
        setPhotos(loadedPhotos);
      } else {
        setPhotos([]);
      }
    } catch (error) {
      console.error('Failed loading public cloud data:', error);
      notify('error', 'Could not load venue data from the cloud database.');
    } finally {
      setLoadingPublic(false);
    }
  }, [notify]);

  const refreshBookingsForUser = useCallback(
    async (profile: AuthUserProfile | null) => {
      if (!profile) {
        setUserBookings([]);
        setAdminBookings([]);
        setAdminEmails([]);
        return;
      }
      setLoadingBookings(true);
      try {
        const mine = await fetchUserBookingsFromCloud(profile.uid);
        setUserBookings(mine);
        if (profile.isAdmin) {
          const [all, allowedAdmins] = await Promise.all([
            fetchAllBookingsFromCloud(),
            fetchAdminEmailsFromCloud(),
          ]);
          setAdminBookings(all);
          setAdminEmails(allowedAdmins);
        } else {
          setAdminBookings([]);
          setAdminEmails([]);
        }
      } catch (error) {
        console.error('Failed loading bookings:', error);
        notify('error', 'Could not load bookings from the cloud database.');
      } finally {
        setLoadingBookings(false);
      }
    },
    [notify]
  );

  // Initial public load
  useEffect(() => {
    void refreshPublicData();
  }, [refreshPublicData]);

  // Firebase Auth state listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setCurrentUser(null);
        setUserBookings([]);
        setAdminBookings([]);
        setAuthReady(true);
        return;
      }
      const isAdmin = await checkIsUserAdmin(fbUser);
      const profile: AuthUserProfile = {
        uid: fbUser.uid,
        email: fbUser.email || '',
        displayName: fbUser.displayName || '',
        photoURL: fbUser.photoURL || '',
        emailVerified: fbUser.emailVerified,
        isAdmin,
      };
      setCurrentUser(profile);
      setAuthReady(true);
      await refreshBookingsForUser(profile);
    });
    return unsub;
  }, [refreshBookingsForUser]);

  const hallsById = useMemo(() => {
    const map: Record<string, Hall> = {};
    halls.forEach((h) => {
      map[h.id] = h;
    });
    return map;
  }, [halls]);

  const photosByHall = useMemo(() => {
    const map: Record<string, HallPhoto[]> = {};
    for (const h of halls) map[h.id] = [];
    for (const p of photos) {
      if (!map[p.hallId]) map[p.hallId] = [];
      map[p.hallId].push(p);
    }
    Object.keys(map).forEach((hallId) => {
      map[hallId].sort((a, b) => {
        if (a.isCover !== b.isCover) return a.isCover ? -1 : 1;
        return a.sortOrder - b.sortOrder;
      });
    });
    return map;
  }, [halls, photos]);

  const handleSignInWithGoogle = async (redirectToAdmin = false) => {
    setAuthError('');
    setSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const isAdmin = await checkIsUserAdmin(cred.user);
      const profile: AuthUserProfile = {
        uid: cred.user.uid,
        email: cred.user.email || '',
        displayName: cred.user.displayName || '',
        photoURL: cred.user.photoURL || '',
        emailVerified: cred.user.emailVerified,
        isAdmin,
      };
      setCurrentUser(profile);
      await refreshBookingsForUser(profile);
      if (redirectToAdmin) {
        if (isAdmin) {
          setView('admin');
          notify('success', 'Signed in to Administrator Panel.');
        } else {
          setAuthError('This Google account does not have administrator access.');
        }
      } else {
        notify('success', `Signed in as ${profile.email}`);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Google sign-in was cancelled.';
      setAuthError(msg.includes('popup-closed') ? 'Sign-in popup was closed.' : 'Google sign-in failed. Please try again.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setCurrentUser(null);
    setUserBookings([]);
    setAdminBookings([]);
    if (view === 'admin') setView('home');
    notify('info', 'Signed out successfully.');
  };

  const navigate = useCallback(
    (nextView: AppView, sectionId?: string) => {
      if (nextView === 'admin' && !currentUser?.isAdmin) {
        setView('admin-login');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      setView(nextView);
      if (sectionId) {
        window.setTimeout(() => {
          const el = document.getElementById(sectionId);
          el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [currentUser]
  );

  const handleViewHall = (hallId: string) => {
    setSelectedHallId(hallId);
    setView('hall-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartBooking = (hallId?: string, date?: string) => {
    setPrefillHallId(hallId);
    setPrefillDate(date);
    setView('book');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitBooking = async (payload: {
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
  }): Promise<{ ok: true; booking: Booking } | { ok: false; error: string }> => {
    const hall = halls.find((h) => h.id === payload.hallId);
    if (!hall) return { ok: false, error: 'Selected hall was not found.' };

    const pricing = calculateEstimatedPrice(
      hall,
      payload.startTime,
      payload.endTime,
      payload.guests
    );
    const id = generateBookingId(availabilitySlots.map((s) => s.bookingId));

    const result = await createBookingAtomic(
      {
        id,
        hallId: hall.id,
        hallName: hall.name,
        customerName: payload.customerName,
        phone: payload.phone,
        email: payload.email,
        eventType: payload.eventType,
        date: payload.date,
        startTime: payload.startTime,
        endTime: payload.endTime,
        guests: payload.guests,
        durationHours: pricing.durationHours,
        estimatedTotal: pricing.total,
        hourlySubtotal: pricing.hourlySubtotal,
        guestSubtotal: pricing.guestSubtotal,
        hourlyRateSnapshot: pricing.hourlyRateSnapshot,
        perGuestRateSnapshot: pricing.perGuestRateSnapshot,
        pricingType: pricing.pricingType,
        notes: payload.notes,
      },
      hallsSeeded
    );

    if (!result.ok) return result;

    const [freshSlots] = await Promise.all([
      fetchAvailabilitySlotsFromCloud(),
      refreshBookingsForUser(currentUser),
    ]);
    setAvailabilitySlots(freshSlots);
    setLatestBooking(result.booking);
    setView('confirmation');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    notify('success', `Booking ${result.booking.id} saved to cloud database.`);
    return result;
  };

  const handleCancelBooking = async (bookingId: string) => {
    await cancelBookingAtomic(bookingId);
    const [freshSlots] = await Promise.all([
      fetchAvailabilitySlotsFromCloud(),
      refreshBookingsForUser(currentUser),
    ]);
    setAvailabilitySlots(freshSlots);
    notify('info', `Booking ${bookingId} has been cancelled.`);
  };

  // Admin-only cloud actions
  const handleInitializeHalls = async () => {
    const created = await initializeDefaultHallsInCloud();
    setHalls(created);
    setHallsSeeded(true);
    notify('success', 'Default community halls saved to Firestore.');
  };

  const handleAddAdminEmail = async (email: string) => {
    const record = await addAdminEmailToCloud(email);
    setAdminEmails((prev) =>
      [...prev.filter((a) => a.email !== record.email), record].sort((a, b) =>
        a.email.localeCompare(b.email)
      )
    );
    notify('success', `${record.email} granted administrator access.`);
  };

  const handleRemoveAdminEmail = async (email: string) => {
    await removeAdminEmailFromCloud(email);
    setAdminEmails((prev) => prev.filter((a) => a.email !== email));
    notify('info', `${email} removed from administrators.`);
  };

  const handleUpdateBookingStatus = async (
    booking: Booking,
    status: BookingStatus,
    adminNote?: string
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    const res = await updateBookingStatusAtomic(booking, status, adminNote);
    if (!res.ok) return res;
    const [freshSlots] = await Promise.all([
      fetchAvailabilitySlotsFromCloud(),
      refreshBookingsForUser(currentUser),
    ]);
    setAvailabilitySlots(freshSlots);
    return { ok: true };
  };

  const handleDeleteBooking = async (bookingId: string) => {
    await deleteBookingAtomic(bookingId);
    const [freshSlots] = await Promise.all([
      fetchAvailabilitySlotsFromCloud(),
      refreshBookingsForUser(currentUser),
    ]);
    setAvailabilitySlots(freshSlots);
    notify('info', `Booking ${bookingId} permanently deleted.`);
  };

  const handleCreateHall = async (newHall: Hall) => {
    await saveHallToCloud(newHall);
    setHalls((prev) => [...prev, newHall].sort((a, b) => a.name.localeCompare(b.name)));
    setHallsSeeded(true);
    setSelectedHallId((prev) => prev || newHall.id);
  };

  const handleUpdateHall = async (updatedHall: Hall) => {
    await saveHallToCloud(updatedHall);
    setHalls((prev) =>
      prev
        .map((h) => (h.id === updatedHall.id ? updatedHall : h))
        .sort((a, b) => a.name.localeCompare(b.name))
    );
    setHallsSeeded(true);
  };

  const handleDeleteHall = async (hallId: string) => {
    await deleteHallFromCloud(hallId);
    setHalls((prev) => {
      const next = prev.filter((h) => h.id !== hallId);
      setSelectedHallId((curr) => (curr === hallId ? next[0]?.id || '' : curr));
      return next;
    });
    setPhotos((prev) => prev.filter((p) => p.hallId !== hallId));
    notify('info', 'Community hall deleted from cloud database.');
  };

  const refreshPhotos = async () => {
    if (!hallsSeeded) return;
    const loaded = await fetchAllPhotosForHalls(halls.map((h) => h.id));
    setPhotos(loaded);
  };

  const handleUploadPhotos = async (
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
  ) => {
    if (!currentUser?.isAdmin) {
      notify('error', 'Only an authenticated admin can upload hall photos.');
      return;
    }
    if (!hallsSeeded) {
      notify('error', 'Click "Initialize Default Halls" first before uploading photos.');
      return;
    }
    const existing = photosByHall[hallId] || [];
    const hasCover = existing.some((p) => p.isCover);
    const maxOrder = existing.reduce((max, p) => Math.max(max, p.sortOrder), 0);

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const photo: HallPhoto = {
        id: `photo-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        hallId,
        dataUrl: item.dataUrl,
        fileName: item.fileName,
        mimeType: item.mimeType,
        sizeBytes: item.sizeBytes,
        width: item.width,
        height: item.height,
        caption: item.caption,
        isCover: !hasCover && i === 0,
        sortOrder: maxOrder + i + 1,
        uploadedAt: new Date().toISOString(),
      };
      await uploadHallPhotoToCloud(photo);
    }
    await refreshPhotos();
    notify('success', `Uploaded ${items.length} ${items.length === 1 ? 'photo' : 'photos'} to cloud database.`);
  };

  const handleReplacePhoto = async (
    photo: HallPhoto,
    replacement: {
      dataUrl: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      width: number;
      height: number;
    }
  ) => {
    await updateHallPhotoInCloud(photo.hallId, photo.id, replacement);
    await refreshPhotos();
    notify('success', 'Photograph replaced in cloud database.');
  };

  const handleDeletePhoto = async (photoId: string) => {
    const target = photos.find((p) => p.id === photoId);
    if (!target) return;
    await deleteHallPhotoFromCloud(target.hallId, photoId);
    if (target.isCover) {
      const remaining = (photosByHall[target.hallId] || []).filter((p) => p.id !== photoId);
      if (remaining.length > 0) {
        await setHallCoverPhotoInCloud(target.hallId, remaining[0].id, remaining);
      }
    }
    await refreshPhotos();
    notify('info', 'Photograph deleted from cloud gallery.');
  };

  const handleSetCoverPhoto = async (hallId: string, photoId: string) => {
    const list = photosByHall[hallId] || [];
    await setHallCoverPhotoInCloud(hallId, photoId, list);
    await refreshPhotos();
    notify('success', 'Cover photograph updated.');
  };

  const handleUpdatePhotoCaption = async (photo: HallPhoto, caption: string) => {
    await updateHallPhotoInCloud(photo.hallId, photo.id, { caption });
    await refreshPhotos();
    notify('success', 'Photo caption saved.');
  };

  const activeHall = halls.find((h) => h.id === selectedHallId) || halls[0];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      <Navbar
        currentView={view}
        isAdminLoggedIn={Boolean(currentUser?.isAdmin)}
        onNavigate={navigate}
      />

      <main className="flex-1">
        {loadingPublic && !authReady ? (
          <div className="max-w-7xl mx-auto px-4 py-20 text-center text-sm text-slate-500">
            Loading community halls...
          </div>
        ) : (
          <>
            {view === 'home' && (
              <HomeView
                halls={halls}
                availabilitySlots={availabilitySlots}
                photosByHall={photosByHall}
                onViewHall={handleViewHall}
                onBookHall={handleStartBooking}
                onScrollToAvailability={() => navigate('home', 'availability-section')}
              />
            )}

            {view === 'hall-detail' && activeHall && (
              <HallDetailView
                hall={activeHall}
                photos={photosByHall[activeHall.id] || []}
                availabilitySlots={availabilitySlots}
                onBack={() => navigate('home', 'halls-section')}
                onBookHall={handleStartBooking}
              />
            )}

            {view === 'book' && (
              <BookingFormView
                halls={halls}
                availabilitySlots={availabilitySlots}
                currentUser={currentUser}
                hallsSeeded={hallsSeeded}
                initialHallId={prefillHallId}
                initialDate={prefillDate}
                onCancel={() => navigate('home')}
                onSignInWithGoogle={() => handleSignInWithGoogle(false)}
                onSubmitBooking={handleSubmitBooking}
              />
            )}

            {view === 'confirmation' && latestBooking && (
              <BookingConfirmationView
                booking={latestBooking}
                hall={halls.find((h) => h.id === latestBooking.hallId)}
                onViewMyBookings={() => navigate('my-bookings')}
                onGoHome={() => navigate('home')}
              />
            )}

            {view === 'my-bookings' && (
              <MyBookingsView
                currentUser={currentUser}
                bookings={userBookings}
                hallsById={hallsById}
                loading={loadingBookings}
                onSignInWithGoogle={() => handleSignInWithGoogle(false)}
                onSignOut={handleSignOut}
                onCancelBooking={handleCancelBooking}
                onStartBooking={() => handleStartBooking()}
              />
            )}

            {view === 'admin-login' && (
              <AdminLoginView
                currentUser={currentUser}
                authError={authError}
                signingIn={signingIn}
                onSignInWithGoogle={() => handleSignInWithGoogle(true)}
                onSignOut={handleSignOut}
                onBack={() => navigate('home')}
              />
            )}

            {view === 'admin' && currentUser?.isAdmin && (
              <AdminDashboardView
                currentUser={currentUser}
                halls={halls}
                hallsSeeded={hallsSeeded}
                bookings={adminBookings}
                availabilitySlots={availabilitySlots}
                adminEmails={adminEmails}
                photosByHall={photosByHall}
                onInitializeHalls={handleInitializeHalls}
                onAddAdminEmail={handleAddAdminEmail}
                onRemoveAdminEmail={handleRemoveAdminEmail}
                onUpdateBookingStatus={handleUpdateBookingStatus}
                onDeleteBooking={handleDeleteBooking}
                onCreateHall={handleCreateHall}
                onUpdateHall={handleUpdateHall}
                onDeleteHall={handleDeleteHall}
                onUploadPhotos={handleUploadPhotos}
                onReplacePhoto={handleReplacePhoto}
                onDeletePhoto={handleDeletePhoto}
                onSetCoverPhoto={handleSetCoverPhoto}
                onUpdatePhotoCaption={handleUpdatePhotoCaption}
                onLogout={handleSignOut}
                onNotify={notify}
              />
            )}
          </>
        )}
      </main>

      <footer className="bg-[#060E18] border-t border-[#D4AF37]/30 mt-auto no-print text-slate-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs">
          <div>
            <p className="font-serif-brand font-bold text-base text-[#F3D066] tracking-wide">
              Community Hall Booking
            </p>
            <p className="mt-1 text-slate-400">
              Central Civic Precinct · 42 Maple Avenue · Office Hours: 9:00 AM – 6:00 PM
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => navigate('home', 'halls-section')}
              className="hover:text-[#F3D066] transition-colors"
            >
              Halls
            </button>
            <button
              type="button"
              onClick={() => navigate('home', 'availability-section')}
              className="hover:text-[#F3D066] transition-colors"
            >
              Availability
            </button>
            <button
              type="button"
              onClick={() => navigate('my-bookings')}
              className="hover:text-[#F3D066] transition-colors"
            >
              My Bookings
            </button>
            <button
              type="button"
              onClick={() => navigate(currentUser?.isAdmin ? 'admin' : 'admin-login')}
              className="hover:text-[#F3D066] transition-colors"
            >
              Admin
            </button>
            <span className="text-slate-500">© {new Date().getFullYear()} Community Hall Booking</span>
          </div>
        </div>
      </footer>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
