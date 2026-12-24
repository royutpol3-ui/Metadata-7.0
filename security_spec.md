# Security Specification — Roy Metadata Pro

## 1. Data Invariants
1. **Identity Integrity:** A `/users/{userId}` document can only be created when `userId == request.auth.uid`, `email == request.auth.token.email`, `email_verified == true`, and initial plan is `'free'` with `dailyUsageCount == 0`.
2. **Quota Enforcement:** Free users can increment `dailyUsageCount` by at most `+1` per request up to `5` on the same `dailyUsageDate`, or reset to `1` only when `dailyUsageDate` strictly advances. Users cannot decrement or zero out usage on the same day.
3. **Atomic Pass-Key Redemption:** A user can only set `plan: 'pro'` and `proExpiresAt` on their own profile inside a single atomic batch that simultaneously transitions an `'active'` `/passKeys/{code}` document to `'used'` with their own `uid` and `email`.
4. **Terminal State Locking:** Once a pass-key transitions to `'used'` or `'revoked'`, non-admin users can never re-activate or reuse it.
5. **PII Isolation:** `/users/{userId}` is readable only by the owner or the verified admin (`royutpol3@gmail.com`). Pass-key listing is restricted strictly to the admin.
6. **Payment Settings Protection:** Only the verified admin can modify `/settings/payment` (bKash, Nagad, Rocket numbers and price).

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Self-Upgrade Without Key:** User updates `/users/{uid}` with `{ plan: "pro", proExpiresAt: "+30d" }` without redeeming an active pass-key -> DENIED.
2. **Quota Reset Attack:** Free user at `dailyUsageCount: 5` updates `{ dailyUsageCount: 0 }` on the same date -> DENIED.
3. **Quota Skip Attack:** Free user jumps `dailyUsageCount` from `1` to `0` or backdates `dailyUsageDate` -> DENIED.
4. **Spoofed Admin Email:** Unverified token claims `email: "royutpol3@gmail.com"` with `email_verified: false` -> DENIED.
5. **Cross-User Read (PII Leak):** User A calls `get('/users/userB')` -> DENIED.
6. **Pass-Key Enumeration:** Non-admin calls `list('/passKeys')` -> DENIED.
7. **Reuse Redeemed Key:** User B attempts to redeem a pass-key whose status is already `'used'` -> DENIED.
8. **Extended Expiry Forgery:** User redeems a valid pass-key while setting `proExpiresAt` to +365 days -> DENIED.
9. **Non-Atomic Key Steal:** User updates `/passKeys/{code}` to `'used'` without updating their own `/users/{uid}` atomically -> DENIED.
10. **Shadow Field Injection:** User writes `{ uid, ..., isAdmin: true }` to `/users/{uid}` -> DENIED by `hasOnly`.
11. **ID Poisoning:** Attacker writes `/passKeys/` with a 500-char ID or invalid characters -> DENIED by `isValidPassKeyCode`.
12. **Payment Hijack:** Non-admin updates `/settings/payment` with their own bKash number -> DENIED.
