import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from './firebase';
import type {
  AdminEmailRecord,
  AvailabilitySlot,
  Booking,
  BookingStatus,
  Hall,
  HallPhoto,
} from '../types';
import { getDefaultHalls } from './storage';
import { findConflictingSlots } from './bookingUtils';

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function checkIsUserAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  const emailLower = (user.email || '').trim().toLowerCase();
  if (emailLower === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  try {
    const [uidSnap, emailSnap] = await Promise.all([
      getDoc(doc(db, 'admins', user.uid)),
      emailLower ? getDoc(doc(db, 'adminEmails', emailLower)) : Promise.resolve(null),
    ]);
    return uidSnap.exists() || Boolean(emailSnap?.exists());
  } catch (error) {
    console.warn('Admin check failed:', error);
    return false;
  }
}

export async function fetchAdminEmailsFromCloud(): Promise<AdminEmailRecord[]> {
  const path = 'adminEmails';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          email: String(data.email || d.id),
          addedBy: String(data.addedBy || ''),
          addedAt: timestampToIso(data.addedAt),
        };
      })
      .sort((a, b) => a.email.localeCompare(b.email));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAdminEmailToCloud(email: string): Promise<AdminEmailRecord> {
  const normalized = email.trim().toLowerCase();
  const addedBy = (auth.currentUser?.email || '').trim().toLowerCase();
  const path = `adminEmails/${normalized}`;
  try {
    await setDoc(doc(db, 'adminEmails', normalized), {
      email: normalized,
      addedBy,
      addedAt: serverTimestamp(),
    });
    return {
      email: normalized,
      addedBy,
      addedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAdminEmailFromCloud(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase();
  const path = `adminEmails/${normalized}`;
  try {
    await deleteDoc(doc(db, 'adminEmails', normalized));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Halls
// ------------------------------------------------------------------
export async function fetchHallsFromCloud(): Promise<{ halls: Hall[]; seeded: boolean }> {
  const path = 'halls';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    if (snap.empty) {
      return { halls: getDefaultHalls(), seeded: false };
    }
    const list: Hall[] = snap.docs
      .map((d) => {
        const data = d.data();
        const capacity = Number(data.capacity || 0);
        const rawPerGuest = data.perGuestRate;
        const perGuestRate =
          typeof rawPerGuest === 'number' && !Number.isNaN(rawPerGuest) && rawPerGuest >= 0
            ? rawPerGuest
            : capacity >= 300
              ? 50
              : 40;
        return {
          id: d.id,
          name: String(data.name || ''),
          tagline: String(data.tagline || ''),
          description: String(data.description || ''),
          location: String(data.location || ''),
          address: String(data.address || ''),
          capacity,
          areaSqFt: Number(data.areaSqFt || 0),
          parkingSpaces: Number(data.parkingSpaces || 0),
          hourlyRate: Number(data.hourlyRate || 0),
          perGuestRate,
          fullDayRate: Number(data.fullDayRate || 0),
          openTime: String(data.openTime || '08:00'),
          closeTime: String(data.closeTime || '22:00'),
          facilities: Array.isArray(data.facilities) ? data.facilities.map(String) : [],
          status: (data.status === 'maintenance' ? 'maintenance' : 'open') as Hall['status'],
          updatedAt: timestampToIso(data.updatedAt),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    return { halls: list, seeded: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function initializeDefaultHallsInCloud(): Promise<Hall[]> {
  const defaults = getDefaultHalls();
  const path = 'halls';
  try {
    const batch = writeBatch(db);
    for (const hall of defaults) {
      batch.set(doc(db, 'halls', hall.id), {
        name: hall.name,
        tagline: hall.tagline,
        description: hall.description,
        location: hall.location,
        address: hall.address,
        capacity: Math.round(hall.capacity),
        areaSqFt: Math.round(hall.areaSqFt),
        parkingSpaces: Math.round(hall.parkingSpaces),
        hourlyRate: Number(hall.hourlyRate),
        perGuestRate: Math.max(0, Number(hall.perGuestRate)),
        fullDayRate: Math.max(1, Number(hall.fullDayRate || hall.hourlyRate * 8)),
        openTime: hall.openTime,
        closeTime: hall.closeTime,
        facilities: hall.facilities.slice(0, 40),
        status: hall.status,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return defaults;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveHallToCloud(hall: Hall): Promise<void> {
  const path = `halls/${hall.id}`;
  const hourlyRate = Math.max(1, Number(hall.hourlyRate));
  try {
    await setDoc(doc(db, 'halls', hall.id), {
      name: hall.name.slice(0, 100),
      tagline: hall.tagline.slice(0, 200),
      description: hall.description.slice(0, 1500),
      location: hall.location.slice(0, 160),
      address: hall.address.slice(0, 240),
      capacity: Math.round(hall.capacity),
      areaSqFt: Math.max(100, Math.round(hall.areaSqFt || 1000)),
      parkingSpaces: Math.max(0, Math.round(hall.parkingSpaces || 0)),
      hourlyRate,
      perGuestRate: Math.max(0, Number(hall.perGuestRate || 0)),
      fullDayRate: Math.max(1, Number(hall.fullDayRate || hourlyRate * 8)),
      openTime: hall.openTime,
      closeTime: hall.closeTime,
      facilities: hall.facilities.slice(0, 40),
      status: hall.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteHallFromCloud(hallId: string): Promise<void> {
  const path = `halls/${hallId}`;
  try {
    const photosSnap = await getDocs(collection(db, 'halls', hallId, 'photos'));
    const batch = writeBatch(db);
    for (const p of photosSnap.docs) {
      batch.delete(p.ref);
    }
    batch.delete(doc(db, 'halls', hallId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Hall Photo Galleries (/halls/{hallId}/photos/{photoId})
// ------------------------------------------------------------------
export async function fetchHallPhotosFromCloud(hallId: string): Promise<HallPhoto[]> {
  const path = `halls/${hallId}/photos`;
  try {
    const snap = await getDocs(query(collection(db, 'halls', hallId, 'photos'), limit(30)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          hallId: String(data.hallId || hallId),
          dataUrl: String(data.dataUrl || ''),
          fileName: String(data.fileName || ''),
          mimeType: String(data.mimeType || 'image/jpeg'),
          sizeBytes: Number(data.sizeBytes || 0),
          width: Number(data.width || 0),
          height: Number(data.height || 0),
          caption: String(data.caption || ''),
          isCover: Boolean(data.isCover),
          sortOrder: Number(data.sortOrder || 0),
          uploadedAt: timestampToIso(data.uploadedAt),
        };
      })
      .sort((a, b) => {
        if (a.isCover !== b.isCover) return a.isCover ? -1 : 1;
        return a.sortOrder - b.sortOrder;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllPhotosForHalls(hallIds: string[]): Promise<HallPhoto[]> {
  const results = await Promise.all(hallIds.map((id) => fetchHallPhotosFromCloud(id)));
  return results.flat();
}

export async function uploadHallPhotoToCloud(photo: HallPhoto): Promise<void> {
  const path = `halls/${photo.hallId}/photos/${photo.id}`;
  try {
    await setDoc(doc(db, 'halls', photo.hallId, 'photos', photo.id), {
      hallId: photo.hallId,
      dataUrl: photo.dataUrl,
      fileName: photo.fileName.slice(0, 200),
      mimeType: photo.mimeType,
      sizeBytes: Math.round(photo.sizeBytes),
      width: Math.round(photo.width),
      height: Math.round(photo.height),
      caption: photo.caption.slice(0, 160),
      isCover: photo.isCover,
      sortOrder: Math.round(photo.sortOrder),
      uploadedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateHallPhotoInCloud(
  hallId: string,
  photoId: string,
  updates: Partial<
    Pick<
      HallPhoto,
      'dataUrl' | 'fileName' | 'mimeType' | 'sizeBytes' | 'width' | 'height' | 'caption' | 'isCover' | 'sortOrder'
    >
  >
): Promise<void> {
  const path = `halls/${hallId}/photos/${photoId}`;
  try {
    await updateDoc(doc(db, 'halls', hallId, 'photos', photoId), {
      ...updates,
      uploadedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setHallCoverPhotoInCloud(
  hallId: string,
  targetPhotoId: string,
  hallPhotos: HallPhoto[]
): Promise<void> {
  const path = `halls/${hallId}/photos`;
  try {
    const batch = writeBatch(db);
    for (const p of hallPhotos) {
      batch.update(doc(db, 'halls', hallId, 'photos', p.id), {
        isCover: p.id === targetPhotoId,
        uploadedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteHallPhotoFromCloud(hallId: string, photoId: string): Promise<void> {
  const path = `halls/${hallId}/photos/${photoId}`;
  try {
    await deleteDoc(doc(db, 'halls', hallId, 'photos', photoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Public Non-PII Availability Slots (/availability/{bookingId})
// ------------------------------------------------------------------
export async function fetchAvailabilitySlotsFromCloud(): Promise<AvailabilitySlot[]> {
  const path = 'availability';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        bookingId: String(data.bookingId || d.id),
        ownerId: String(data.ownerId || ''),
        hallId: String(data.hallId || ''),
        date: String(data.date || ''),
        startTime: String(data.startTime || ''),
        endTime: String(data.endTime || ''),
        status: data.status === 'approved' ? 'approved' : 'pending',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ------------------------------------------------------------------
// Bookings (PII-Protected)
// ------------------------------------------------------------------
function mapBookingDoc(id: string, data: Record<string, unknown>): Booking {
  return {
    id,
    ownerId: String(data.ownerId || ''),
    hallId: String(data.hallId || ''),
    hallName: String(data.hallName || ''),
    customerName: String(data.customerName || ''),
    phone: String(data.phone || ''),
    email: String(data.email || ''),
    eventType: String(data.eventType || 'Other') as Booking['eventType'],
    date: String(data.date || ''),
    startTime: String(data.startTime || ''),
    endTime: String(data.endTime || ''),
    guests: Number(data.guests || 0),
    durationHours: Number(data.durationHours || 0),
    estimatedTotal: Number(data.estimatedTotal || 0),
    hourlySubtotal:
      typeof data.hourlySubtotal === 'number' ? data.hourlySubtotal : undefined,
    guestSubtotal:
      typeof data.guestSubtotal === 'number' ? data.guestSubtotal : undefined,
    hourlyRateSnapshot:
      typeof data.hourlyRateSnapshot === 'number' ? data.hourlyRateSnapshot : undefined,
    perGuestRateSnapshot:
      typeof data.perGuestRateSnapshot === 'number' ? data.perGuestRateSnapshot : undefined,
    pricingType: data.pricingType === 'full-day' ? 'full-day' : 'hourly',
    notes: String(data.notes || ''),
    status: (data.status || 'pending') as BookingStatus,
    adminNote: String(data.adminNote || ''),
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export async function fetchUserBookingsFromCloud(uid: string): Promise<Booking[]> {
  const path = 'bookings';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapBookingDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllBookingsFromCloud(): Promise<Booking[]> {
  const path = 'bookings';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs
      .map((d) => mapBookingDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createBookingAtomic(
  booking: Omit<Booking, 'createdAt' | 'updatedAt' | 'ownerId' | 'status' | 'adminNote'>,
  hallsSeeded: boolean
): Promise<{ ok: true; booking: Booking } | { ok: false; error: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, error: 'Please sign in with a verified Google account to submit a booking.' };
  }
  if (!hallsSeeded) {
    return {
      ok: false,
      error: 'The community halls have not been initialized in the cloud database yet. Please sign in as admin and click Initialize Halls.',
    };
  }

  // Fresh overlap check against latest cloud availability slots
  const freshSlots = await fetchAvailabilitySlotsFromCloud();
  const conflicts = findConflictingSlots(
    freshSlots,
    booking.hallId,
    booking.date,
    booking.startTime,
    booking.endTime
  );
  if (conflicts.length > 0) {
    return {
      ok: false,
      error: 'This time slot was just reserved by someone else. Please pick another date or time.',
    };
  }

  const nowIso = new Date().toISOString();
  const path = `bookings/${booking.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'bookings', booking.id), {
      ownerId: user.uid,
      hallId: booking.hallId,
      hallName: booking.hallName.slice(0, 100),
      customerName: booking.customerName.slice(0, 120),
      phone: booking.phone.slice(0, 24),
      email: booking.email.slice(0, 160),
      eventType: booking.eventType,
      date: booking.date,
      startTime: booking.startTime,
      endTime: booking.endTime,
      guests: Math.round(booking.guests),
      durationHours: Number(booking.durationHours),
      estimatedTotal: Number(booking.estimatedTotal),
      ...(booking.hourlySubtotal !== undefined ? { hourlySubtotal: Number(booking.hourlySubtotal) } : {}),
      ...(booking.guestSubtotal !== undefined ? { guestSubtotal: Number(booking.guestSubtotal) } : {}),
      ...(booking.hourlyRateSnapshot !== undefined ? { hourlyRateSnapshot: Number(booking.hourlyRateSnapshot) } : {}),
      ...(booking.perGuestRateSnapshot !== undefined ? { perGuestRateSnapshot: Number(booking.perGuestRateSnapshot) } : {}),
      pricingType: booking.pricingType,
      notes: booking.notes.slice(0, 1000),
      status: 'pending',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'availability', booking.id), {
      bookingId: booking.id,
      ownerId: user.uid,
      hallId: booking.hallId,
      date: booking.date,
      startTime: booking.startTime,
      endTime: booking.endTime,
      status: 'pending',
    });
    await batch.commit();
    return {
      ok: true,
      booking: {
        ...booking,
        ownerId: user.uid,
        status: 'pending',
        adminNote: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cancelBookingAtomic(bookingId: string): Promise<void> {
  const path = `bookings/${bookingId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'bookings', bookingId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(db, 'availability', bookingId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateBookingStatusAtomic(
  booking: Booking,
  status: BookingStatus,
  adminNote?: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  // Double-check overlap against approved cloud slots before approving
  if (status === 'approved') {
    const freshSlots = await fetchAvailabilitySlotsFromCloud();
    const conflicts = findConflictingSlots(
      freshSlots,
      booking.hallId,
      booking.date,
      booking.startTime,
      booking.endTime,
      { excludeBookingId: booking.id, approvedOnly: true }
    );
    if (conflicts.length > 0) {
      return {
        ok: false,
        error: `Cannot approve: overlaps approved booking ${conflicts[0].bookingId}.`,
      };
    }
  }

  const path = `bookings/${booking.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'bookings', booking.id), {
      status,
      adminNote: (adminNote !== undefined ? adminNote : booking.adminNote).trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });

    const slotRef = doc(db, 'availability', booking.id);
    if (status === 'approved' || status === 'pending') {
      const slotSnap = await getDoc(slotRef);
      if (slotSnap.exists()) {
        batch.update(slotRef, { status });
      } else {
        batch.set(slotRef, {
          bookingId: booking.id,
          ownerId: booking.ownerId,
          hallId: booking.hallId,
          date: booking.date,
          startTime: booking.startTime,
          endTime: booking.endTime,
          status,
        });
      }
    } else {
      batch.delete(slotRef);
    }
    await batch.commit();
    return { ok: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBookingAtomic(bookingId: string): Promise<void> {
  const path = `bookings/${bookingId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'bookings', bookingId));
    batch.delete(doc(db, 'availability', bookingId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
