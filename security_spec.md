# KRYPT TRADER — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants & Relationship Mapping
1. **Default-Deny Catch-All**: All paths under `/databases/{database}/documents` default to `allow read, write: if false;`.
2. **Master Source of Truth (`/operators/{operatorId}`)**:
   - An `OperatorProfile` document at `/operators/{operatorId}` can only be read, created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == operatorId`.
   - Zero PII (`email`, `phone`, `address`) is stored in `OperatorProfile`, `PortfolioSnapshot`, `OpenPosition`, or `RestingOrder`.
   - `uid` must strictly match `request.auth.uid` and `operatorId`, and `uid` + `createdAt` are immutable across updates.
   - `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
3. **Subcollection Relational Sync (`/operators/{operatorId}/snapshots/{snapshotId}`, `/operators/{operatorId}/openPositions/{positionId}`, `/operators/{operatorId}/restingOrders/{orderId}`)**:
   - Subcollection documents cannot exist without an existing parent `/operators/{operatorId}` document owned by `request.auth.uid` (`get(/databases/$(database)/documents/operators/$(operatorId)).data.uid == request.auth.uid`).
   - `allow list` enforces `resource.data.operatorId == request.auth.uid` and `request.auth.uid == operatorId` without `get()`/`exists()` calls inside `list`.
   - **Terminal State Lock**:
     - Snapshot: Once `existing().status == 'archived'`, no further updates are permitted.
     - OpenPosition: Once `existing().status == 'closed'`, no further updates are permitted.
     - RestingOrder: Once `existing().status == 'filled' || existing().status == 'cancelled'`, no further updates are permitted.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Payload #1 (Identity Spoofing on Profile Create)**: Authenticated user `uid_alice` attempts to create `/operators/uid_alice` with `{ uid: "uid_bob", ... }` -> `PERMISSION_DENIED`.
2. **Payload #2 (Unverified Email Spoof Attack)**: Authenticated user with `email_verified: false` attempts to create or update `/operators/uid_alice` or any trading subcollection -> `PERMISSION_DENIED`.
3. **Payload #3 (Shadow/Ghost Field Injection on Create)**: Payload includes all required keys plus `{ isAdmin: true }` -> `PERMISSION_DENIED` via `.keys().hasOnly(...)`.
4. **Payload #4 (Shadow/Ghost Field Injection on Update)**: Update modifies `{ councilEnabled: false, role: "superadmin" }` -> `PERMISSION_DENIED` via `affectedKeys().hasOnly(...)`.
5. **Payload #5 (ID Poisoning / Resource Exhaustion)**: Document ID contains invalid characters or >128 chars, `displayName` exceeds 64 chars, or `ticker` contains lowercase/invalid symbols -> `PERMISSION_DENIED`.
6. **Payload #6 (Client Timestamp Forgery)**: Payload supplies a past or future timestamp instead of `request.time` for `createdAt` or `updatedAt` -> `PERMISSION_DENIED`.
7. **Payload #7 (Immortal Field Mutation)**: Update attempts to mutate `uid`, `operatorId`, `id`, `ticker`, `side`, or `createdAt` -> `PERMISSION_DENIED`.
8. **Payload #8 (Orphaned Subcollection Write)**: User attempts to create `/operators/uid_alice/openPositions/pos-1` or `/operators/uid_alice/restingOrders/ord-1` when parent `/operators/uid_alice` does not exist -> `PERMISSION_DENIED`.
9. **Payload #9 (Cross-Tenant Subcollection Read/List)**: User `uid_mallory` attempts to `get` or `list` `/operators/uid_alice/openPositions` or `/operators/uid_alice/restingOrders` -> `PERMISSION_DENIED`.
10. **Payload #10 (Terminal State Bypass)**: User attempts to update an `archived` snapshot, a `closed` position, or a `cancelled`/`filled` resting order -> `PERMISSION_DENIED`.
11. **Payload #11 (Value Poisoning on Whitelisted Update Key)**: User updates `limitPriceCents` to `150` (outside Kalshi `1..99`¢ contract bounds) or `currentMarkCents` to `0` -> `PERMISSION_DENIED` because `isValid[Entity](incoming(), ...)` wraps the entire `allow update` block.
12. **Payload #12 (Invalid Enum State Transition)**: User updates `side` to `"BOTH"` or `status` to `"deleted"` -> `PERMISSION_DENIED`.
