# Security Specification — Pavilion Halls Firestore Rules

## Data Invariants
1. **Default Deny**: No path outside `/halls`, `/halls/{hallId}/photos`, `/bookings`, `/availability`, and `/admins` may be read or written.
2. **Admin RBAC**: Only verified `bharathkb1318@gmail.com` (`email_verified == true`) or a UID present in `/admins/{uid}` may create/update/delete halls, upload/replace/delete hall photos, read all bookings, approve/reject bookings, or manage `/admins`.
3. **Photo Access Isolation**: Customers can only `get`/`list` photos under `/halls/{hallId}/photos`. Only admins may write photos, and each photo payload must reference the parent `hallId` and stay within size bounds (`dataUrl.size() <= 850000`).
4. **PII Isolation**: `/bookings/{bookingId}` contains customer name, phone, email, and notes. Non-admin users can only `get` or `list` bookings where `resource.data.ownerId == request.auth.uid`. Public availability lives separately in `/availability/{bookingId}` with zero PII.
5. **Booking Integrity & Atomicity**: Creating a booking requires verified auth, `ownerId == request.auth.uid`, initial `status == 'pending'`, empty `adminNote`, existing parent `/halls/{hallId}`, server timestamps (`request.time`), and an atomically written `/availability/{bookingId}` document in the same batch.
6. **Terminal State & Update Actions**: Customers can only transition their own `pending` booking to `cancelled`, atomically removing `/availability/{bookingId}`. Customers can never set `approved`, `rejected`, or modify prices/dates/hallId/ownerId.

## Dirty Dozen Adversarial Payloads
1. **Non-admin hall price edit**: `UPDATE /halls/hall-grand-emerald { hourlyRate: 1 }` as regular user -> `PERMISSION_DENIED`.
2. **Customer uploading hall photo**: `CREATE /halls/hall-grand-emerald/photos/p1 { ... }` as non-admin -> `PERMISSION_DENIED`.
3. **Unverified admin email spoof**: `CREATE /halls/hall-grand-emerald/photos/p2` with `email: 'bharathkb1318@gmail.com', email_verified: false` -> `PERMISSION_DENIED`.
4. **Self-approved booking**: `CREATE /bookings/PVH-2026-9999 { status: 'approved', ... }` as customer -> `PERMISSION_DENIED`.
5. **Identity spoofing**: `CREATE /bookings/PVH-2026-9998 { ownerId: 'other-uid', ... }` -> `PERMISSION_DENIED`.
6. **Orphan booking without availability slot**: `CREATE /bookings/PVH-2026-9997` without matching `writeBatch` creating `/availability/PVH-2026-9997` -> `PERMISSION_DENIED`.
7. **Shadow field injection**: `CREATE /bookings/PVH-2026-9996 { ..., isAdmin: true }` -> `PERMISSION_DENIED`.
8. **Cross-user PII read**: `GET /bookings/PVH-2026-1042` by non-owner, non-admin user -> `PERMISSION_DENIED`.
9. **Blanket booking list scrape**: `LIST /bookings` without `where('ownerId', '==', uid)` by regular user -> `PERMISSION_DENIED`.
10. **PII leak inside availability slot**: `CREATE /availability/PVH-2026-9995 { ..., customerName: 'Leak', email: 'leak@x.com' }` -> `PERMISSION_DENIED`.
11. **Customer modifying approved booking**: `UPDATE /bookings/PVH-2026-1042 { status: 'cancelled' }` when current status is `approved` -> `PERMISSION_DENIED`.
12. **Path variable / ID poisoning**: `CREATE /bookings/bad$id!...` or 1.5KB string ID -> `PERMISSION_DENIED`.
