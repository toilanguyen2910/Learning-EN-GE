# Security Specification — Brücke & Bridge

## Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`flashcards`, `pronunciationLogs`, `savedDialogues`, `chatMessages`) is strictly private to the authenticated user matching `userId`.
2. Subcollection documents cannot be created unless the parent `/users/{userId}` document exists (Master Gate).
3. All write operations require an authenticated, email-verified user (`request.auth.token.email_verified == true`).
4. All `createdAt` and `updatedAt` timestamps must equal `request.time`; `createdAt` and `ownerId`/`uid` are immutable on update.
5. Every string field is bounded by exact `maxLength` constants matching `firebase-blueprint.json`; no shadow fields are permitted (`hasAll` + `hasOnly`).
6. `pronunciationLogs` and `chatMessages` are immutable logs after creation (`allow update: if false;`), while owners may delete their own records.

## The Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: Read `/users/u1/flashcards/c1` with `auth == null`.
2. **Cross-Tenant Read**: Authenticated user `u2` reads `/users/u1/flashcards/c1`.
3. **Unverified Email Write**: Authenticated user `u1` with `email_verified: false` creates `/users/u1`.
4. **Identity Spoofing on Create**: User `u1` creates `/users/u1/flashcards/c1` with `ownerId: "u2"`.
5. **Shadow Field Injection**: User `u1` creates `/users/u1` with extra field `isAdmin: true`.
6. **ID Poisoning**: User `u1` creates `/users/u1/flashcards/bad id with spaces and $$$` or >128-char ID.
7. **Orphaned Subcollection Write**: User `u1` creates `/users/u1/flashcards/c1` when `/users/u1` does not exist.
8. **Client-Spoofed Timestamp**: User `u1` creates `/users/u1/flashcards/c1` with `createdAt` not equal to `request.time`.
9. **Immutable Owner Mutation**: User `u1` updates `/users/u1/flashcards/c1` changing `ownerId` or `createdAt`.
10. **Value Poisoning on Update**: User `u1` updates `/users/u1/flashcards/c1` setting `easeFactor: 999` or `german: <300-char string>`.
11. **Mutating Immutable Pronunciation Log**: User `u1` attempts `update` on `/users/u1/pronunciationLogs/l1` to inflate `overallScore: 100`.
12. **Blanket List / Cross-User Query**: User `u2` lists `/users/u1/flashcards` without matching ownership.
