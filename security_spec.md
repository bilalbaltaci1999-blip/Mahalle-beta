# Firestore Security Specification — MAHALLE KRALI

## Collections and access model

The rules file is the source of truth. The default catch-all denies every path not explicitly matched below.

- `supportReports/{reportId}`: verified users may create a strictly validated report for themselves; owners may read their own reports; only the verified admin email in `firestore.rules` may change status/admin notes or delete reports.
- `playerUidLinks/{uid}`: a verified user may create a link for their own UID; links cannot be updated by clients; only admin can list/delete links.
- `players/{playerId}`: verified owners can read their own profile and update a limited set of fields; admin can list/read, moderate status fields, and delete profiles.
- `playerGifts/{giftId}`: only admin can create/delete gifts; the recipient may claim an unclaimed gift by changing claim fields only; admin may edit gift metadata.

## Critical security note — economy is not server-authoritative yet

The current client-owned profile update rule permits the owner to change `level`, `money`, `bankBalance`, `activeBikeId`, and `ownedBikeCount` within schema bounds. Bounds prevent malformed values but do **not** prevent cheating. Do not treat cloud profile economy values as trusted for competitive play or paid items. A proper fix requires moving rewards, purchases, ownership validation, and balance changes behind a trusted server endpoint / Cloud Function and migrating the client sync flow together. Simply denying these fields in rules would break the current profile sync, so that change must be shipped as one coordinated migration.

## Required security tests

Use the Firebase Local Emulator and `@firebase/rules-unit-testing` to test at least:

1. Unauthenticated and unverified report creation is denied.
2. Spoofed report owner UID/email and extra fields are denied.
3. Cross-user report/profile/gift reads are denied.
4. Owners cannot change report status/admin notes.
5. A player cannot update another player's profile or change immutable owner/player IDs.
6. Non-admin users cannot create gifts, moderate player status, or list all players.
7. Gift claims cannot change recipient/sender/type/amount fields.
8. Resolved support reports cannot be reopened.
9. All unsupported collections remain denied.

The existing `firestore.rules.test.ts` file is a checklist, not an executable emulator test suite. CI must not describe it as a passing rules test until real emulator tests are installed and run.
