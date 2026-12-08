# Firestore Security Specification

## Phase 1 & 2: Data Invariants & Master Source of Truth

- **Collections**:
  - `/students/{studentId}`: Stores non-PII student directory entries (`name`, `schoolName`, `score`, `avatarId`, `profileImageUrl`, `visibility`, `registeredBy`, `createdAt`, `updatedAt`).
  - `/userPreferences/{userId}`: Stores per-user initialization sentinel (`uid`, `sampleSeeded`, `updatedAt`) strictly owned by `userId`.
  - `/admins/{adminId}`: Read-only admin marker documents; client writes are completely forbidden.
- **Invariants**:
  1. Unauthenticated users cannot read or write any Firestore collection.
  2. Authenticated writes require `request.auth.token.email_verified == true`.
  3. Every document ID path variable must satisfy `isValidId(id)` (`^[a-zA-Z0-9_\\-]+$`, length `<= 128`).
  4. On `students` creation, `registeredBy` must equal `request.auth.uid`, and `createdAt`/`updatedAt` must equal `request.time`.
  5. On `students` update, `registeredBy` and `createdAt` are immutable, `updatedAt == request.time`, and only the creator (`existing().registeredBy == request.auth.uid`) or an admin can update allowed fields (`name`, `schoolName`, `score`, `avatarId`, `profileImageUrl`, `visibility`, `updatedAt`).
  6. Numeric `score` must be a number in `[0, 100]`.
  7. `profileImageUrl` must match either one of the 6 system portrait paths or an `https://` URL (`<= 300` chars).
  8. `list` queries on `/students` enforce `resource.data.registeredBy == request.auth.uid || resource.data.visibility == 'directory'`.

## Phase 0: The "Dirty Dozen" Adversarial Payloads

1. **Unauthenticated Student Creation**: `auth = null`, create `/students/stu_1` with valid payload -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: `auth = { uid: 'u1', token: { email_verified: false } }`, create `/students/stu_1` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: `auth = { uid: 'u1', token: { email_verified: true } }`, create `/students/stu_1` with `registeredBy: 'u2'` -> `PERMISSION_DENIED`.
4. **Shadow Ghost Field Injection**: `auth = u1`, create `/students/stu_1` including extra field `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Client-Forged Timestamp**: `auth = u1`, create `/students/stu_1` with `createdAt` in the past instead of `request.time` -> `PERMISSION_DENIED`.
6. **Out-of-Range Score (Over 100)**: `auth = u1`, create `/students/stu_1` with `score: 150` -> `PERMISSION_DENIED`.
7. **Value Poisoning on Update (String Score)**: `auth = u1`, update `/students/stu_1` with `score: "100"` -> `PERMISSION_DENIED`.
8. **Cross-User Update Hijack**: `auth = u2`, update `/students/stu_1` owned by `u1` -> `PERMISSION_DENIED`.
9. **Immutable Owner Tampering on Update**: `auth = u1`, update `/students/stu_1` changing `registeredBy` to `'u2'` -> `PERMISSION_DENIED`.
10. **Path ID Poisoning**: `auth = u1`, create `/students/bad$id..with..chars` -> `PERMISSION_DENIED`.
11. **Arbitrary JavaScript/Data URI in Profile Image**: `auth = u1`, create `/students/stu_1` with `profileImageUrl: "javascript:alert(1)"` -> `PERMISSION_DENIED`.
12. **Admin Email Spoof Without Verification**: `auth = { uid: 'u9', token: { email: 'brighterdayscodelab@gmail.com', email_verified: false } }`, delete `/students/stu_1` owned by `u1` -> `PERMISSION_DENIED`.
