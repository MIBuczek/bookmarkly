# Phone uniqueness and sign-up migration

This runbook covers the one-user-per-phone guarantee introduced for issue #64. Run the audit and cleanup before production cutover.

## Runtime guarantees

- The `users` container uses `/phone` as its partition key.
- New users use the phone number as the document `id`. Cosmos DB therefore rejects a second create for the same phone atomically.
- `userModel.createIfAbsent` reads first, then creates. If a concurrent request wins, the resulting `409` conflict is resolved by reading and returning the winner.
- Sign-up is idempotent for an existing phone. It leaves the profile unchanged and sends a new OTP instead of returning `409`.
- If OTP creation or SMS delivery fails, sign-up deletes the OTP and deletes the user only when this request created it. Retrying the request is safe.
- Existing users with UUID document IDs remain valid. Sign-up finds them by phone and reuses them, so they do not gain a duplicate document.

## Audit existing data

Run this query in the Cosmos DB Data Explorer against the `users` container:

```sql
SELECT c.phone, COUNT(1) AS userCount
FROM c
GROUP BY c.phone
```

Treat any row with `userCount > 1` as a duplicate phone. Export or snapshot the container before changing data.

## Cleanup procedure

1. Pick one canonical document per phone. Prefer the oldest `createdAt`, then the document referenced by recent activity.
2. Keep the canonical profile and settings. Links are already partitioned by `userPhone`, so duplicate users share the same link partition.
3. Set the canonical `tokenVersion` to one more than the highest `tokenVersion` among the duplicate documents. This revokes tokens issued for every duplicate and forces a fresh sign-in.
4. Delete the non-canonical documents with `container.item(id, phone).delete()`.
5. Re-run the audit query and confirm every phone has `userCount = 1`.
6. Optionally recreate canonical documents with `id = phone`. This is not required for correctness; new users already use the phone as their ID.

## Verification

- Create two sign-up requests for a new phone at the same time. Exactly one user document must exist.
- Force an OTP failure and confirm no user document remains for a new phone.
- Force an SMS failure and confirm the user and OTP documents are removed.
- Sign up again for the same phone and confirm a new OTP is sent without `409`.
- Sign in with an existing legacy UUID user and confirm authentication still works.

## Rollback

Restore the pre-cleanup export if a canonical document was chosen incorrectly. Runtime code does not require existing documents to use the phone as their ID, so rollback does not need an ID rewrite.
