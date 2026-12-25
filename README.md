# still.

A calm to-do board for people whose lists only ever grow. "Now" holds seven notes, and when it is full you have to choose what leaves.

**[Open the board](https://haiderimran019.github.io/still-board/app/)** · [About it](https://haiderimran019.github.io/still-board/) · No sign-up.

![The still. board with three lanes: Now with 4 of 7 notes, Next, and Someday](docs/screenshot.png)

## What you can do

- Write a note and put it in **Now**, **Next**, **Next week** or **Someday**.
- Move notes by dragging, with buttons on a phone, or with Alt and the arrow keys.
- Mark how urgent a note is. The colour always comes with a word.
- Finish or delete a note and undo it. Finished notes stay listed for 30 days.
- See only the notes you added today, this week or earlier.
- Download the whole board as one file and open it in another browser.

## How it works

There are two versions in this repo. They do not sync with each other, but they read the same backup file.

| Version | Where | Built with | Notes are kept |
|---|---|---|---|
| Web board | `web/` | Plain HTML, CSS and JavaScript | In your browser |
| Phone app | the main folder | Expo (React Native) and TypeScript | In SQLite, a small database on the phone |

The rules, such as the limit of seven and the order of notes, are separate from the screens. That lets the tests run them directly, including against a real SQLite file. GitHub runs the tests on every pull request.

## Run it

You need Node 22.

```bash
npm ci
npm test
npm run typecheck
npx expo start      # phone app, needs Expo Go or an emulator
```

The web board has no build step. Open `web/app/index.html` in a browser.

## Limits

- The phone app is not released. It passes its tests and bundles for Android, but has not been tried on a real phone.
- Clearing your browser data deletes the web board. Download a backup first.
- Reminders are only in the phone app. So is the optional copy in your own Google Drive, which is not set up for Android yet.
- The Drive copy only adds notes. A note deleted on one phone stays on the other.

## More

The project was run in short sprints, and every plan, test note and review is in [docs](docs/README.md). [Privacy policy](https://haiderimran019.github.io/still-board/privacy.html).

## License

MIT. See [LICENSE](LICENSE).
