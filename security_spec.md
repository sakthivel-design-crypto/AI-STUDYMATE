# AI StudyMate Security Specification

## 1. Data Invariants
- Every private user resource (`/users/{userId}` and its subcollections: `documents`, `chunks`, `summaries`, `messages`, `quizAttempts`, `flashcardSets`, `activities`, `dailyChallenges`) is owned strictly by `userId` (`request.auth.uid == userId`).
- Public leaderboard documents (`/leaderboard/{userId}`) NEVER contain email addresses, phone numbers, or other PII. Users can opt out by setting `showOnLeaderboard: false` or deleting their entry.
- All document IDs match `^[a-zA-Z0-9_\-]+$` and are bounded to 128 characters.
- All string fields enforce explicit `.size()` bounds to prevent resource exhaustion.
- Immutable ownership fields (`uid`, `ownerId`, `createdAt`) cannot be reassigned after creation.
- XP, level, and quiz records enforce bounded numeric ranges and prevent unauthenticated writes.
- All Gemini AI requests execute strictly on the server (`/api/ai/*`) using `process.env.GEMINI_API_KEY`; no API key is ever exposed to the browser.

## 2. Adversarial Test Scenarios ("Dirty Dozen")
1. Unauthenticated read of `/users/alice`.
2. User Bob attempting to read or list Alice's `/users/alice/documents`.
3. User Bob attempting to create a document under `/users/alice/documents/d1`.
4. Shadow field injection (`isAdmin: true`) during `/users/alice` profile create.
5. Reassigning `ownerId` from `alice` to `bob` on document update.
6. Injecting `email` into public `/leaderboard/alice` entry.
7. Oversized `fileName` (> 200 chars) on `StudyDocument` creation.
8. Invalid `preferredLanguage` enum on profile update.
9. Overwriting `createdAt` during profile or document update.
10. Invalid document ID containing special characters or > 128 chars.
11. Unauthenticated write to `/leaderboard/alice`.
12. Deleting another user's flashcard set or quiz attempt.
