# Security Specification & Payload-First TDD (`firestore.rules`)

## 1. Data Invariants
1. **Strict Ownership & PII Isolation (`/users/{userId}`)**:
   - Medical sensitivity data (`medicalConditions`), display names, and saved locations are strictly private to the authenticated user whose verified Firebase Auth UID equals `userId` (`request.auth.uid == userId && request.auth.token.email_verified == true`).
   - Blanket collection queries (`allow list` on `/users`) are explicitly denied (`false`).
2. **Master Gate & Relational Sync (`/users/{userId}/dailyLogs/{dateKey}`)**:
   - Every operation on `dailyLogs/{dateKey}` enforces `userId == request.auth.uid`, `exists(/databases/$(database)/documents/users/$(userId))`, and `dateKey` matching `^[0-9]{4}-[0-9]{2}-[0-9]{2}$`.
3. **Rate-Limited Public Air Cache (`/cache/{cacheId}`)**:
   - Publicly readable cache document (`cache/latest`) strictly constrained to `['stations', 'avgAqi', 'level', 'updatedAt']`, bounded array size (`<= 100`), numeric `avgAqi` (`0..1000`), server timestamp `request.time`, and minimum 5-minute cooldown between updates.
4. **Append-Only History & Insights (`/readings/{readingId}`, `/insights/{insightId}`)**:
   - Publicly readable `/readings`; creates require exact allowed keys, strict bounds (`avgAqi` `0..1000`), and server timestamps (`request.time`).
   - `/insights/{insightId}` document IDs must strictly match `YYYY-MM-DD-HH-<uid>-<allowedLevel>` (`isValidInsightId`), payloads must strictly contain `['text', 'level', 'station', 'createdAt']` with `text.size() <= 1200`, `station.size() <= 140`, allowed `level` enum, and `createdAt == request.time`. `list` is strictly restricted to `isAdmin()` for dashboard latest-insight inspection. Updates and deletes are permanently denied (`false`).
5. **Admin-Authored Ads with Counter Integrity (`/ads/{adId}`)**:
   - `isAdmin()` exclusively recognizes verified admin email `erkhembayar1ch@gmail.com` (`/admins/{uid}` is locked).
   - Only `active == true` ads or `isAdmin()` can be read/listed.
   - Only `isAdmin()` can create ads (requiring `partner`, `title`, `imageUrl`, `link`, `levels`, `active`, `views == 0`, `clicks == 0`, server timestamps) or update ad fields (`partner`, `title`, `imageUrl`, `link`, `levels`, `active`, `updatedAt`) while preserving `views`, `clicks`, and `createdAt` immutable.
   - Public increments are restricted to `existing().active == true` and either `views == existing.views + 1` or `clicks == existing.clicks + 1` on single fields only. Deletes are permanently disabled (`false`); ads are deactivated via `active = false`.
6. **FCM Push Tokens (`/pushTokens/{tokenId}`)**:
   - Document IDs must be valid 64-character SHA-256 hex digests (`isValidSha256Hex`).
   - `create` strictly requires only `['token', 'createdAt']`, bounded string `token` (`10..4096`), and server timestamp `createdAt == request.time`.
   - `delete` is allowed for valid SHA-256 hex IDs.
   - `get`, `list`, and `update` are strictly denied (`false`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Fail with `PERMISSION_DENIED`)
1. **Unauthenticated Read**: Anonymous client attempts `get /users/user_123`. -> Rejected by `isSignedIn()`.
2. **Unverified Email Write**: Signed-in user with `email_verified: false` attempts `create /users/user_123`. -> Rejected by `isVerifiedUser()`.
3. **Cross-User Read (PII Leak)**: Verified user `attacker_uid` attempts `get /users/victim_uid`. -> Rejected by `isOwner(userId)`.
4. **User Directory Scraping**: Verified user attempts `list /users`. -> Rejected by `allow list: if false`.
5. **Identity Spoofing on Create**: User `attacker_uid` writes `/users/attacker_uid` with `uid: "victim_uid"`. -> Rejected by `data.uid == request.auth.uid`.
6. **Ghost Field / Privilege Escalation**: User writes `/users/attacker_uid` including `"isAdmin": true`. -> Rejected by `hasOnly(...)`.
7. **Cache Shadow Field / Rapid Flood**: Client writes `/cache/latest` with extra field `hack: true` or within 5 minutes of `existing().updatedAt`. -> Rejected by `isValidAirCache` and 5-minute cooldown.
8. **Orphaned Subcollection Write**: User attempts `create /users/user_123/dailyLogs/2026-12-06` before parent `/users/user_123` exists. -> Rejected by Master Gate `exists(...)`.
9. **Client Timestamp Forgery**: Client submits `at`, `createdAt`, or `updatedAt` != `request.time`. -> Rejected by `== request.time`.
10. **Reading Mutability Bypass**: Client attempts `update` or `delete` on `/readings/r1` or `/insights/2026-12-06-07-8540-Муу`, or non-admin attempts `list /insights`. -> Rejected by `allow update, delete: if false` and `allow list: if isAdmin()`.
11. **Out-of-Bounds Reading / Insight**: Client submits `/readings/r1` with `avgAqi: 9999`, `/insights/invalid-id`, or `/insights/2026-12-06-07-8540-Муу` with >1200-char `text` or missing `station`. -> Rejected by `avgAqi <= 1000`, `isValidInsightId`, and `isValidInsight`.
12. **Ad Counter Manipulation / Ad Delete / Non-Admin Create**: Non-admin creates `/ads/a1`, admin tries to manually alter `views`/`clicks` or delete `/ads/a1`, or client increments `views` by `+100`. -> Rejected by `isAdmin()`, immutable `views`/`clicks`, `allow delete: if false`, and `views == existing().views + 1`.
