# Security Specification — مكتبة أُفق (Ofoq Bookstore & Reader)

## 1. Data Invariants
1. **Owner-Only PII Isolation**: A `users/{userId}` document (containing `email` and `displayName`) can only be read, created, or updated by the verified authenticated user whose `request.auth.uid == userId`.
2. **Master Gate on Library & Orders**: No document in `users/{userId}/library/{bookId}` or `users/{userId}/orders/{orderId}` can be created or read unless the user is verified, `request.auth.uid == userId`, and the parent `users/{userId}` document exists.
3. **Immutable Identity & Timestamps**: `uid`, `userId`, `bookId`, `orderId`, `createdAt`, and `addedAt` cannot be modified after creation. All creation/update timestamps must equal `request.time`.
4. **Order Terminal State**: Once a `BookOrder` is created with `status: 'confirmed'`, client SDKs cannot mutate its amount, items, or status.
5. **Bounded Arrays & Strings**: Every string enforces explicit `.size()` bounds and IDs enforce `^[a-zA-Z0-9_\-]+$`. `bookmarkedChapters` and `bookIds` arrays are strictly capped at `<= 50` entries with first-element type validation.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unverified Email Write**: Creating `users/u1` with `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`.
2. **Cross-User Profile Read**: User `u2` reading `users/u1` -> `PERMISSION_DENIED`.
3. **UID Spoofing**: User `u2` creating `users/u2` with `uid: "u1"` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Creating `users/u1` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Invalid Reader Theme Enum**: Updating `readerTheme: "neon"` -> `PERMISSION_DENIED`.
6. **Out-of-Bounds Font Size**: Updating `readerFontSize: 999` -> `PERMISSION_DENIED`.
7. **Timestamp Forgery**: Creating `library/b1` with backdated `addedAt` not equal to `request.time` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Creating `library/invalid!id$1500chars` -> `PERMISSION_DENIED`.
9. **Orphaned Subcollection Write**: Creating `users/u1/orders/o1` when parent `users/u1` does not exist -> `PERMISSION_DENIED`.
10. **Order Total Tampering**: Creating `BookOrder` with `totalAmount: -50` or `status: "delivered"` -> `PERMISSION_DENIED`.
11. **Order Post-Creation Mutation**: Updating `BookOrder` after creation -> `PERMISSION_DENIED`.
12. **Unbounded Array Exhaustion**: Sending `bookmarkedChapters` with 51+ items or non-number elements -> `PERMISSION_DENIED`.
