# How still. was built

This was run as a small Agile project: short sprints, each with a plan, test notes and a review. These are the documents, in order.

| Stage | Documents |
|---|---|
| Planning | [Vision](01-vision.md) · [Backlog](02-backlog.md) |
| Sprint 1, web prototype | [Plan](03-sprint-1-plan.md) · [Test notes](04-test-notes.md) · [Review](05-sprint-1-review.md) |
| Sprint 2, design and accessibility | [Plan](06-sprint-2-plan.md) · [Design tokens](07-design-tokens.md) · [Test notes](08-sprint-2-test-notes.md) · [Closeout](09-sprint-2-closeout.md) |
| Sprint 3, phone app | [Plan](10-mobile-plan.md) · [Build log](11-sprint-3-log.md) · [Google sign-in](12-google-signin.md) · [Play Store notes](13-play-store.md) · [First run and accessibility](14-onboarding-and-accessibility.md) |
| Prototypes | [Board](../prototypes/board.html) · [Canvas idea](../prototypes/canvas.html) · [Phone screens](../prototypes/screens.html) · [Design directions](../prototypes/directions.html) |

Early pictures are in [`mockups/`](../mockups): four of a zoomable canvas idea that was dropped, and two of the first phone screen.

## Where the code is

| Path | What it does |
|---|---|
| `web/app/board.js` | The web board's rules: order, the limit of seven, filters, backups |
| `web/app/app.js` | Draws the web board, saves it in the browser, handles dragging |
| `web/index.html` | The introduction page |
| `src/db/` | The phone app's SQLite database: tables, upgrades and queries |
| `src/board/` | The phone app's rules, kept free of any screen code |
| `src/store/useBoard.ts` | Every change the phone app can make to the board |
| `src/screens/`, `src/components/` | What you see on the phone |
| `src/sync/`, `src/backup/` | The backup file, and the copy in your own Google Drive |

## How order is stored

Each note has a decimal position. Dropping a note between two others gives it the number halfway between them, so one row changes instead of the whole list. When a gap has been halved until the numbers run out, that list is spaced out again. Both versions do this, and both are tested by moving notes into the same gap again and again.
