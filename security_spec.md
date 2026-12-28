# Firestore Security Specification — MAHALLE KRALI

## Collections and access model

The rules file is the source of truth. The default catch-all denies every path not explicitly matched below.

- `supportReports/{reportId}`: verified users may create a strictly validated report for themselves; owners may read their own reports; only the verified admin email in `firestore.rules` may change status/admin notes or delete reports.
- `playerUidLinks/{uid}`: a verified user may create a link for their own UID; links cannot be updated by clients; only admin can list/delete links.
- `players/{playerId}`: verified owners can read their own profile and update a limited set of fields; admin can list/read, moderate status fields, and delete profiles.
- `playerGifts/{giftId}`: only admin can create/delete gifts; the recipient may claim an unclaimed gift by changing claim fields only; admin may edit gift metadata.

## Cloud player profile economy protections

New `players/{playerId}` documents must start with the fixed baseline `level: 1`, `money: 0`, `bankBalance: 0`, `activeBikeId: 'default'`, and `ownedBikeCount: 1`. A player can update only `playerName`, `lastSeenAt`, and `updatedAt`; profile synchronization no longer writes game-economy or vehicle-ownership fields from the browser. The static contract check runs in CI to guard these restrictions.

Legacy profile documents may contain values written before this restriction and those historical values must not be treated as authoritative. The single-player game save remains local and is still client-side by design; this change prevents cloud profile tampering, but it does not create a server-authoritative economy for competitive or paid gameplay. Any future server-authoritative economy must validate rewards, purchases, and ownership on a trusted backend.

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
