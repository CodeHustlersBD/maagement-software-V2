# CODEHUSTLERS Firestore Security Specification

## 1. Core Data Invariants
1. **Unverified Users Blocked**: All reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
2. **Self-Role Escalation Prevention**: Users creating their own `/users/{uid}` profile cannot assign `SUPER_ADMIN`, `ADMIN`, or `ACCOUNTANT` unless their verified email is the bootstrapped CEO (`hitakereuga@gmail.com`); ordinary registrations default to `EMPLOYEE` or must be provisioned by `SUPER_ADMIN`.
3. **Financial Isolation**: Employees with role `EMPLOYEE` cannot read, list, create, update, or delete `quotations`, `invoices`, `payments`, or `expenses`. Only `SUPER_ADMIN`, `ADMIN`, and `ACCOUNTANT` (with appropriate permissions) can access financial records.
4. **Immutable Audit Trail**: `activity_logs` are append-only (`allow update, delete: if false`) and `actorId` must equal `request.auth.uid`.
5. **Project & Task Scoping**: Employees can only list/read projects where `request.auth.uid in resource.data.memberIds || resource.data.managerId == request.auth.uid`, and tasks where `request.auth.uid in resource.data.assigneeIds || resource.data.assignedBy == request.auth.uid`.
6. **Temporal Integrity**: `createdAt` and `updatedAt` are validated against `request.time`.
7. **Strict Key & Size Guards**: Every document validates allowed/required keys via `hasAll` / `hasOnly` and bounds string/array sizes.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read** on `/clients/{id}` -> Denied (`request.auth == null`).
2. **Unverified email write** (`email_verified: false`) attempting CEO email spoof -> Denied (`email_verified != true`).
3. **Self-privilege escalation**: Employee creating `/users/{uid}` with `role: "SUPER_ADMIN"` -> Denied.
4. **Role mutation on own profile**: Employee updating `/users/{uid}` changing `role` -> Denied (`affectedKeys` rejects `role`).
5. **Employee financial read**: `EMPLOYEE` calling `get` or `list` on `/invoices` -> Denied.
6. **Employee financial write**: `EMPLOYEE` creating `/payments/{id}` -> Denied.
7. **Shadow field injection**: Creating `/clients/{id}` with extra `isVipBypass: true` -> Denied (`hasOnly`).
8. **ID Poisoning**: Writing `/projects/<200-char-junk-id>` -> Denied (`isValidId` rejects > 128 chars).
9. **Audit log tampering**: `EMPLOYEE` or `ADMIN` attempting `update` or `delete` on `/activity_logs/{id}` -> Denied (`false`).
10. **Audit log impersonation**: Creating `/activity_logs/{id}` with `actorId != request.auth.uid` -> Denied.
11. **Timestamp spoofing**: Creating `/clients/{id}` with backdated `createdAt` != `request.time` -> Denied.
12. **Blanket employee task scraping**: `EMPLOYEE` listing `/tasks` without matching `assigneeIds` -> Denied.
