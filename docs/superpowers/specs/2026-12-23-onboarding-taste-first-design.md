# Onboarding, taste first

Date: 2026-12-23. Direction approved in chat (one title at a time). Replaces the
wizard from `2026-06-14-onboarding-wizard-design.md` and the import placement
from `2026-08-13-onboarding-import-design.md`.

## Why

- Ten steps, and the first five are a form. The interesting part comes sixth.
- Films only, although Sense covers shows and games too.
- Eight ratings are required, on sliders under small posters.
- Import comes last, after the person has rated films by hand.
- Ratings live in memory. A refresh loses them.
- Ratings are posted one by one, each with its own taste recompute.

## The flow

| Step | What happens |
| --- | --- |
| 1. Interests | Films, Shows, Games, one or more. Or bring a diary from Letterboxd or Anilist. |
| 2. Rate | One title at a time. Continue unlocks at 5 ratings. |
| 3. Profile | One card, edited in place: photo, name, handle. Country for where to watch. |
| 4. Verify | Only for an unverified email, and required, even after **Skip for now**. The person enters the 6-digit code we email them. They can ask for a new code after 30 seconds, or correct a mistyped address. |
| 5. People | Members whose taste matches. Skipped when there are none. |
| 6. Reveal | The covers they rated highest, their taste line, and the way in. |

**Skip for now** is in the header on the interests, import and rate steps. It goes
to the profile step, because an account needs a handle, and the button there then
saves and opens Sense.

After an import the flow goes to the rate step with Continue already unlocked.

`onboardedAt` is still set only when the person enters Sense, so a refresh never
drops them on Home halfway. Matches are loaded on the way into the people step, so
a refresh there goes to the reveal.

## Rating

- The deck interleaves the chosen kinds. With more than one, pills narrow it.
- What follows depends on what they rated: genres they liked come sooner, genres
  they disliked later. The two cards already visible behind never change.
- Slide to score, or press 1 to 9 (0 is 10). Enter moves on. S skips.
- On touch, swipe left for "Haven't seen it", right to move on with a score.
- A scored cover flies to the shelf. Tapping a shelf cover brings it back.
- Back returns to the last title, whether it was scored or skipped.
- Search puts any film, show or game on top of the deck.
- The cover's own colour tints the stage.

## Saving

- Progress is a versioned draft in `localStorage`, per user id. Any draft that
  does not match the expected shape is dropped.
- `GET /api/onboarding/deck` returns the pool in one request.
- `POST /api/onboarding/taste` saves every rating at once: one log per title, no
  duplicates when it is sent again, one taste recompute, one streak sync.
- Nobody finishes setup with an unverified email. The server refuses it too
  (`EMAIL_VERIFICATION_REQUIRED` on `PATCH /api/profiles/me`), in development as
  well. Once confirmed, an email can't be changed by code
  (`packages/auth/src/lib/email-change-guard.ts`).
- The profile spotlight is filled only when it is empty: favorites first, then
  the highest scores of 6 or more. Four films or shows, four games.

## Prefilled, with care

The name comes from a social account. The name Better Auth makes from an email
address is not prefilled, because it would publish part of that address.

## Left out

- The bio step. It stays in Settings.
- Steam import. Its sign-in returns to Settings today.

## Testing it without a new account

`/zz-onboarding-preview` runs the same flow on the dev server with every write
replaced by a stand-in. It returns 404 in production.
