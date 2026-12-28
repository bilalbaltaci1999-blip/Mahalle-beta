/**
 * Security Rules Verification Checklist (Dirty Dozen)
 * Run against the Firebase Local Emulator with @firebase/rules-unit-testing
 * if performing local emulator verification.
 */
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated create denied', expected: 'DENY' },
  { id: 2, name: 'Unverified email create denied', expected: 'DENY' },
  { id: 3, name: 'Spoofed ownerUid on create denied', expected: 'DENY' },
  { id: 4, name: 'Spoofed ownerEmail on create denied', expected: 'DENY' },
  { id: 5, name: 'Extra injected field on create denied', expected: 'DENY' },
  { id: 6, name: 'Pre-resolved status on create denied', expected: 'DENY' },
  { id: 7, name: 'Cross-user get denied', expected: 'DENY' },
  { id: 8, name: 'Cross-user list without owner filter denied', expected: 'DENY' },
  { id: 9, name: 'Non-admin status update denied', expected: 'DENY' },
  { id: 10, name: 'Client-forged createdAt timestamp denied', expected: 'DENY' },
  { id: 11, name: 'Oversized message (>1200) or logs (>2400) denied', expected: 'DENY' },
  { id: 12, name: 'Terminal status resolved -> open denied', expected: 'DENY' },
  { id: 13, name: 'Client-created profile with nonzero currency denied', expected: 'DENY' },
  { id: 14, name: 'Client-created profile with forged level denied', expected: 'DENY' },
  { id: 15, name: 'Owner update of currency, level, or bike ownership denied', expected: 'DENY' },
] as const;
