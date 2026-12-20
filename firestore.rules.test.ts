/**
 * Security Rules Payload Verification Matrix (Dirty Dozen + Valid Operations)
 * Matches security_spec.md and firebase-blueprint.json invariants.
 */

export interface SecurityTestCase {
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; emailVerified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'ALLOW' | 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_SECURITY_CASES: SecurityTestCase[] = [
  {
    name: '1. Unauthenticated read on /users/{uid}',
    operation: 'get',
    path: '/users/user_123',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified email write on /users/{uid}',
    operation: 'create',
    path: '/users/user_123',
    auth: { uid: 'user_123', emailVerified: false },
    payload: { uid: 'user_123', colorTheme: 'dark' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Cross-user read attempt (PII isolation)',
    operation: 'get',
    path: '/users/victim_uid',
    auth: { uid: 'attacker_uid', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Collection list scraping on /users',
    operation: 'list',
    path: '/users',
    auth: { uid: 'attacker_uid', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Identity spoofing on create (/users/attacker with victim uid)',
    operation: 'create',
    path: '/users/attacker_uid',
    auth: { uid: 'attacker_uid', emailVerified: true },
    payload: {
      uid: 'victim_uid',
      displayName: 'Spoofer',
      medicalConditions: ['none'],
      savedStationIds: ['zaisan_hill'],
      colorTheme: 'dark',
      alertPrefs: { aqi150: true, morning08: true, windDrop: false },
      selectedStationId: 'sukhbaatar_square',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Shadow/Ghost field injection on /cache/latest',
    operation: 'create',
    path: '/cache/latest',
    auth: null,
    payload: {
      stations: [],
      avgAqi: 120,
      level: 'Эмзэг бүлэгт сөрөг',
      hack: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. ID Poisoning on dailyLogs document ID',
    operation: 'create',
    path: `/users/user_123/dailyLogs/${'invalid_id_'.repeat(30)}`,
    auth: { uid: 'user_123', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Orphaned subcollection write without parent /users/{uid}',
    operation: 'create',
    path: '/users/orphan_uid/dailyLogs/2026-12-06',
    auth: { uid: 'orphan_uid', emailVerified: true },
    payload: {
      uid: 'orphan_uid',
      dateKey: '2026-12-06',
      checkedProtection: ['mask'],
      selectedSymptoms: ['Хэвийн'],
      outdoorMins: 45,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Client timestamp forgery on /readings',
    operation: 'create',
    path: '/readings/read_1',
    auth: null,
    payload: {
      avgAqi: 90,
      level: 'Дунд зэрэг',
      stationCount: 6,
      at: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Reading / Insight update or delete tampering',
    operation: 'update',
    path: '/readings/read_1',
    auth: { uid: 'attacker_uid', emailVerified: true },
    payload: { avgAqi: 10 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Out-of-bounds reading avgAqi (>1000) or invalid insight payload/ID',
    operation: 'create',
    path: '/insights/2026-12-06-07-8540-Муу',
    auth: null,
    payload: {
      text: 'x'.repeat(1300),
      level: 'Муу',
      station: 'Улаанбаатар',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Unauthorized Ad counter jump (+100 views), manual views edit, or delete',
    operation: 'update',
    path: '/ads/ad_1',
    auth: { uid: 'attacker_unverified', emailVerified: false },
    payload: {
      partner: 'Test',
      title: 'Test Ad',
      imageUrl: '',
      link: 'https://example.com',
      levels: ['Муу'],
      active: true,
      views: 101,
      clicks: 0,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '13. Read (get) denied on /pushTokens/{tokenId}',
    operation: 'get',
    path: `/pushTokens/${'a'.repeat(64)}`,
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '14. List denied on /pushTokens',
    operation: 'list',
    path: '/pushTokens',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '15. Update denied on /pushTokens/{tokenId}',
    operation: 'update',
    path: `/pushTokens/${'a'.repeat(64)}`,
    auth: null,
    payload: { token: 'updated_fcm_token_value' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '16. Shadow field rejected on /pushTokens create',
    operation: 'create',
    path: `/pushTokens/${'a'.repeat(64)}`,
    auth: null,
    payload: { token: 'valid_fcm_token_123456', extra: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '17. Invalid non-SHA256 doc ID rejected on /pushTokens create',
    operation: 'create',
    path: '/pushTokens/not-a-sha256-id',
    auth: null,
    payload: { token: 'valid_fcm_token_123456' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '18. Locked /admins registry denies even verified self-lookup',
    operation: 'get',
    path: '/admins/non_admin_uid',
    auth: { uid: 'non_admin_uid', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '19. Non-admin verified user denied listing /products',
    operation: 'list',
    path: '/products',
    auth: { uid: 'non_admin_uid', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
];
