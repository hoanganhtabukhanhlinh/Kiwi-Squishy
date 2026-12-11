// Phase 0 Security Rules Test Specification for Kiwi Squishy
// Documents verification assertions against the "Dirty Dozen" attack payloads in security_spec.md.

export const DIRTY_DOZEN_CASES = [
  {
    id: 1,
    name: 'Unauthenticated PII Get on /orders/KS-1042',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unauthenticated PII List on /orders',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Secret Enumeration on /orders/KS-1042/secrets',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Forged editTokenCheck on /orders/KS-1042 update',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified Admin Email Spoof (email_verified: false)',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Self-Assigned Admin Escalation on /admins/{uid}',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Shadow Field Injection (isVerified: true) on /orders create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Product Stock Tampering Without Atomic Order Write',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Non-Admin Product Price/Name Hijack',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Non-Admin Update on Terminal/Cancelled Order',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Customer Order Status Escalation or Discount Tampering',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Oversized Document ID or Forged Client Timestamp',
    expected: 'PERMISSION_DENIED',
  },
] as const;
