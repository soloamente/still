# Public roadmap

Status: approved 2026-12-22, built 2026-12-23. Migration `0060_roadmap` ran on the live database on 2026-12-23. The roadmap has no features yet.

A public page that shows what is coming to Sense, lets people vote for what they want most, and takes suggestions.

## What the references do

- **Star Citizen release view.** One column per release, each with a status (Released or Tentative) and a quarter. Inside, features are grouped by area with a count, and a feature opens its own address. The page says when it was last updated. Older releases are folded away.
- **uibrik Gantt chart.** Bars on a dated grid with a today line, a Today button and zoom buttons. Finished work has a tick, and arrows link work that depends on other work. Its bars are named for screen readers ("Wireframes, Nov 6 to Nov 10").
- **uibrik zoom and milestone timelines.** The first switches between years, months and days, and leaves plain scrolling to the page. The second is a vertical line that suits phones.

We take the ideas only. Those uibrik components are paid, so no code is copied. Not checked: how the uibrik chart feels to drag, and its phone layout.

## Approach

Build it into Sense. A hosted voting tool would need a second account and wouldn't match the design. A list kept in code would be quicker, but every change would need a deploy and people couldn't vote.

## The page

Address: `/roadmap`, with the landing page's nav and footer. Each feature has a shareable address, `/roadmap?item=<id>`, which opens its details.

Three views:

1. **Plan** (default): features grouped by period, soonest first. Released work is folded away at the end.
2. **Timeline**: the chart. A today line, a Today button and two zoom levels (one year, or everything). Drag or scroll sideways to move.
3. **Most wanted**: features open to votes, ordered by votes.

On phones, Timeline becomes a vertical line with the same features in date order. No sideways chart.

Left out: dependency arrows and percent done. They suit a team's own plan; in public they are extra promises to keep.

## Statuses and dates

| Status | Meaning | Votes |
| --- | --- | --- |
| Exploring | An idea, no date | Open |
| Planned | We intend to make it | Open |
| In progress | Being made now | Closed, count stays |
| Released | Out | Closed, count stays |

Votes close when work starts because they can no longer change what comes next. Every status has its own icon and word, never colour alone.

Dates are rough: "Early 2027" (January to April), "Mid 2027" (May to August), "Late 2027" (September to December), "2027", or "No date yet". A feature can span two periods. The page says plans can change and shows when it was last updated.

## Voting

- Signed-in people only, one vote per feature, and it can be taken back.
- A guest who votes sees the sign-in prompt and returns to the same feature. The vote is not cast for them.
- The database enforces one vote per person per feature.
- Limits: 30 vote changes a minute and 200 a day per person, counted in Redis so they hold across servers.
- The public sees totals only, never who voted.

## Suggestions

- Signed-in people send a title (4 to 80 characters) and an optional explanation (up to 600). Three a day.
- While they type, matching roadmap features appear so they can vote instead.
- Nothing is public until staff review it. Staff can:
  - **Add it** as a new feature, editing the wording first.
  - **Merge it** into an existing feature. If that feature is open to votes, the person's vote is added, once.
  - **Decline it**, with an optional note to the person.
- The person hears back in their Sense notifications in all three cases. Their name never appears on the roadmap.
- Text is stored and shown as plain text: no HTML and no links.

## Editing

A **Roadmap** view under Content in the staff panel, with two parts: features and suggestions. New features start as drafts; publishing is a separate step. Two features can be merged, which combines their votes without counting anyone twice.

Only Owner and Admin can edit or review, through a new `roadmap` permission checked by the server. Changes go in the staff audit log.

## Database

Three new tables. No existing table changes.

- `roadmap_item`: title, summary, details, area, status, start and end period, draft or published, private staff note, order, release date.
- `roadmap_vote`: person and feature, unique together. Deleted with the account.
- `roadmap_suggestion`: person, title, explanation, state, linked feature, note to the person, reviewer. Deleted with the account.

The public endpoint names each field it returns, so drafts, staff notes, suggestions and voters can't leak through it.

The next free migration number is 0060 today; it is checked again just before the file is created. The local setup uses the **same database as the live site**, so nothing is run there without a separate yes. Testing uses a throwaway Postgres in Docker with its own copies of the web and API servers.

## Empty, loading and error states

- No features yet: "Nothing on the roadmap yet", with the suggestion form.
- Loading: placeholders with the same shape as the view.
- Failed load: what happened and a Try again button.
- Failed vote: the count goes back and the message offers Retry.

## Smoothness

Nothing on the page may animate below 60 frames a second. This covers scrolling, zooming and dragging the timeline, vote feedback, and opening or closing details.

- Only transform and opacity animate. No animated layout, large blurs or shadows.
- Dragging uses the browser's own scrolling, and no React state changes on every frame.
- Zooming scales the chart while it moves and lays it out once at the end.
- Rows outside the view are skipped when there are many features.
- Frame times are measured in a visible browser window with a full test roadmap, at normal speed and with the processor slowed 4x. The numbers are reported, with anything that drops below 60. Whatever can't hold 60 is simplified.

## Also included

Footer link, sitemap entry, search indexing, share image entry and saved image, keyboard and screen reader support, reduced motion, 320px layout.

## Tests

Server: one vote per person, taking a vote back, closed statuses, limits, each staff role, merging, and that public responses hold no private fields. Web: period labels and chart positions, the list matching the chart, guest return address, and empty and error states. Then a browser check at wide, laptop, tablet, phone and 320px.

## Needed from the owner

The real features for launch: name, one sentence, status and rough period for each. Nothing will be taken from the repo's notes, and the page launches empty if there are none.
