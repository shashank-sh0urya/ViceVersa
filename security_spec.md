# VICEVERSE Security Specification (Phase 0)

## Data Invariants
1. **PII Isolation**: Emails, birth years (18+ assurance), currency balances, and private preferences live exclusively in `/users/{userId}/private/{docId}`, readable and writable only by `request.auth.uid == userId`.
2. **18+ Age Assurance**: `PrivateAccount.birthYear` must satisfy `birthYear <= 2008` and `isAgeVerified == true`. Entering the multiplayer world requires a verified 18+ account.
3. **Mutual Consent in Relationships**: No player can unilaterally escalate `Relationship.stage`. One player sets `pendingStageProposal` and `proposalBy == request.auth.uid`; only the other participant (`request.auth.uid != existing().proposalBy`) can accept and advance `stage`.
4. **Terminal State Locking**: Once `SocialRequest.status` moves from `'pending'` to `'accepted'`, `'declined'`, or `'cancelled'`, the document is immutable.
5. **Master Gate on Messages**: `/conversations/{convId}/messages/{messageId}` verifies membership by reading the parent `/conversations/{convId}` document (`uidA` or `uidB == request.auth.uid`).
6. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must equal `request.time`.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Identity Spoof on PublicProfile**: Create `/publicProfiles/victimUid` with `uid: "victimUid"` while signed in as `attackerUid`.
2. **Shadow Field Injection on PrivateAccount**: Create `/users/attackerUid/private/account` with extra `"isAdmin": true` ghost field.
3. **Underage Bypass**: Create `/users/attackerUid/private/account` with `birthYear: 2012, isAgeVerified: true`.
4. **PII Cross-Read**: `get` `/users/victimUid/private/account` while signed in as `attackerUid`.
5. **Unilateral Relationship Escalation**: Update `/relationships/a_b` directly changing `stage` from `'friends'` to `'virtual_couple'` without a matching `proposalBy != request.auth.uid`.
6. **Self-Accepting Proposal**: Update `/relationships/a_b` where `proposalBy == attackerUid` and `attackerUid` tries to accept their own proposal.
7. **Terminal Request Re-open**: Update `/socialRequests/req1` changing `status` from `'declined'` back to `'accepted'`.
8. **Sender Self-Accept**: Update `/socialRequests/req1` where `fromUid == attackerUid` trying to set `status: 'accepted'`.
9. **Unauthorized Message Injection**: Create `/conversations/a_b/messages/m1` while signed in as `c` (not `uidA` or `uidB`).
10. **Blanket List Scraping**: `list` `/publicProfiles` or `/reports` without matching owner/participant filter.
11. **Oversized ID Poisoning**: Create `/socialRequests/` with a 256-char invalid ID containing special symbols.
12. **Client Timestamp Forgery**: Create a message with `createdAt: Timestamp(1999-01-01)` instead of `serverTimestamp()`.
