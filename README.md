# still.

**A calm sticky-note board that lets you focus on seven things at a time.**

[Open the board in your browser](https://haiderimran019.github.io/still-board/app/). No sign-up is needed.

<p>
  <img src="mockups/5-app-step1-light.jpg" width="260" alt="The phone app in light mode">
  <img src="mockups/6-app-step1-dark.jpg" width="260" alt="The phone app in dark mode">
</p>

Most task apps let you store endless tasks, so the list only grows. Here, everything sits in one of three lanes:

| Lane | What goes in it | Limit |
|---|---|---|
| **Now** | What you're focusing on | 7 notes |
| **Next** | Soon, but not today | None |
| **Someday** | Ideas with no pressure | None |

## Two versions

- **Web board** (`web/`): plain HTML, CSS and JavaScript. Notes stay in your browser. Use *Download backup* and *Import backup* to move them.
- **Phone app** (repo root): Expo and TypeScript, with notes in SQLite on the device. It can keep a backup copy in a private folder in your own Google Drive.

The two don't sync with each other.

## Run it

```bash
npm install
npx expo start      # phone app
npm test            # board, database, backup and sync tests
npm run typecheck
```

For the web board, open `web/app/index.html`. Pushes to `main` publish `web/` to GitHub Pages.

## How it was built

I ran this as a small Agile project, and each step is written down.

| Stage | Documents |
|---|---|
| Planning | [Vision](docs/01-vision.md) · [Backlog](docs/02-backlog.md) |
| Sprint 1, web prototype | [Plan](docs/03-sprint-1-plan.md) · [Test notes](docs/04-test-notes.md) · [Review](docs/05-sprint-1-review.md) |
| Sprint 2, design and accessibility | [Plan](docs/06-sprint-2-plan.md) · [Design tokens](docs/07-design-tokens.md) · [Test notes](docs/08-sprint-2-test-notes.md) · [Closeout](docs/09-sprint-2-closeout.md) |
| Sprint 3, phone app | [Plan](docs/10-mobile-plan.md) · [Build log](docs/11-sprint-3-log.md) · [Google sign-in](docs/12-google-signin.md) · [Play Store notes](docs/13-play-store.md) · [First run and accessibility](docs/14-onboarding-and-accessibility.md) |
| Prototypes | [Board](prototypes/board.html) · [Canvas idea](prototypes/canvas.html) · [Phone screens](prototypes/screens.html) · [Design directions](prototypes/directions.html) |

## License

See [LICENSE](LICENSE).
