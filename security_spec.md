# Firestore Security Specification — MAHALLE KRALI

## Phase 0: Core Invariants
1. **Default Deny**: All paths outside `/supportReports/{reportId}` are strictly denied (`allow read, write: if false`).
2. **Verified Authentication**: Creating any report requires a signed-in Google account with `request.auth.token.email_verified == true`.
3. **Strict Ownership**: `ownerUid == request.auth.uid` and `ownerEmail == request.auth.token.email` are enforced on create and immutable on update.
4. **No Cross-User Leakage on List**: `list` requires `isSignedIn() && (resource.data.ownerUid == request.auth.uid || isAdmin())`.
5. **Single-Doc Existence Safety**: `get` denies missing docs (`resource != null`) and restricts reads to owner or verified admin.
6. **Role / Admin Gate**: Only `request.auth.token.email == 'bilallalalala734@gmail.com' && request.auth.token.email_verified == true` may update ticket status/notes or delete reports.
7. **Status Transition Integrity**: On create, `status` must equal `'open'` and `adminNote` must equal `''`. Terminal status `'resolved'` cannot regress except stays locked. Allowed transitions: `open -> reviewing`, `open -> resolved`, `reviewing -> resolved`.
8. **Temporal & Schema Hygiene**: `createdAt == request.time` and `updatedAt == request.time` on create; `updatedAt == request.time` and `createdAt` immutable on update. Strict `hasAll`/`hasOnly` keys and bounded string sizes match `firebase-blueprint.json`.

## Dirty Dozen Adversarial Test Cases
1. **Unauthenticated Create** — must DENY.
2. **Unverified Email Create** (`email_verified: false`) — must DENY.
3. **Spoofed Owner UID** (`ownerUid != request.auth.uid`) — must DENY.
4. **Spoofed Owner Email** (`ownerEmail != request.auth.token.email`) — must DENY.
5. **Extra Unexpected Field** (`isAdmin: true` injected on create) — must DENY.
6. **Pre-Resolved Status on Create** (`status: 'resolved'`) — must DENY.
7. **Cross-User Read** (User B calls `get` on User A's ticket) — must DENY.
8. **Blanket List Without Owner Filter** (User B lists all tickets) — must DENY.
9. **Owner Escalating Own Ticket Status** (owner tries `update` on `status`) — must DENY.
10. **Forged Timestamp** (`createdAt` set to client date instead of `request.time`) — must DENY.
11. **Oversized Payload** (`message` > 1200 chars or `errorLogsSummary` > 2400 chars) — must DENY.
12. **Terminal Status Reopen** (admin tries `resolved -> open`) — must DENY.
