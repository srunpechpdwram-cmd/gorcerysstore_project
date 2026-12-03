# Security Specification — Grocery Store Management System (POS & Admin)

## 1. Data Invariants
1. **Store Isolation**: Every store record (`/stores/{storeId}`) has a single immutable `ownerId` matching the creator's `request.auth.uid` (or bootstrapped owner `srunpechtube@gmail.com`). Every subcollection document (`staff`, `products`, `inventoryMovements`, `suppliers`, `purchases`, `customers`, `sales`, `shifts`, `promotions`, `expenses`, `auditLogs`) must reference an existing parent `/stores/{storeId}` and carry matching `ownerId`.
2. **Email Verification & No Spoofing**: All authenticated reads/writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Self-Assigned Role Prevention**: Only the store Owner (or bootstrapped Owner) can assign or change `role` (`Owner`, `Manager`, `Cashier`, `Stock keeper`) and `permissions` on `/stores/{storeId}/staff/{staffId}`. Cashiers/Stock keepers cannot elevate their own role.
4. **Strict Server Timestamps**: `createdAt` and `updatedAt` must equal `request.time` on creation; `createdAt` and `ownerId` are immutable after creation; `updatedAt` must equal `request.time` on update.
5. **Immutable Audit Logs**: Documents in `/stores/{storeId}/auditLogs/{logId}` are append-only (`update` and `delete` strictly forbidden).
6. **Terminal State Locking**: Closed shifts (`status == 'closed'`) and returned sales (`status == 'returned'`) cannot be modified by non-owners.
7. **Schema & Bounds Integrity**: Every string has explicit `.size()` bounds; every array has explicit `.size() <= MAX` bounds; `keys().hasAll(...)` and `keys().hasOnly(...)` block shadow fields; `isValidId()` guards against ID poisoning.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: Read `/stores/main-store/products` with `auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Write `/stores/main-store` with `email: 'srunpechtube@gmail.com'`, `email_verified: false` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection**: Create product with extra `{ isVerified: true, adminBypass: true }` -> `PERMISSION_DENIED`.
4. **Self-Role Escalation**: Cashier updates `/stores/{storeId}/staff/{uid}` setting `role: 'Owner'` -> `PERMISSION_DENIED`.
5. **ID Poisoning**: Create product with document ID `'invalid/id?with#bad*chars'` or 200-char string -> `PERMISSION_DENIED`.
6. **Timestamp Forgery**: Create sale with backdated `createdAt` (`2020-01-01`) instead of `request.time` -> `PERMISSION_DENIED`.
7. **OwnerId Hijack on Update**: Update product changing `ownerId` to attacker UID -> `PERMISSION_DENIED`.
8. **Audit Log Tampering**: Attempt `update` or `delete` on `/stores/{storeId}/auditLogs/{logId}` -> `PERMISSION_DENIED`.
9. **Closed Shift Re-open**: Cashier updates `/stores/{storeId}/shifts/{shiftId}` after `status == 'closed'` -> `PERMISSION_DENIED`.
10. **Cross-Store List Scraping**: User B runs `list` query on User A's `/stores/{storeA}/customers` -> `PERMISSION_DENIED`.
11. **Type/Value Poisoning**: Update product `sellPrice` with string `"free"` or negative `-50` -> `PERMISSION_DENIED`.
12. **Unbounded Array Exhaustion**: Create sale with `items` array of length 100 (> max 50) -> `PERMISSION_DENIED`.
