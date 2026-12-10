# World News & Views: committee meeting page

A static page where the World News & Views committee chooses, before a meeting, the month each member hosts
(Jan–May 2027, first and second choice), a day/time and format, and at least two roles. Everyone sees everyone's
answers live, with a suggested host plan, so the meeting only has to go through the details.

- **Hosting:** GitHub Pages (this repo, `main` root). Plain HTML/CSS/JS, no build step.
- **Data:** the Realtime Database of the Hakoot project (`ge5072-live-quiz`), under `wnvMeet/<code>`.
- **Access:** no sign-ins. The 24-character `<code>` is in the link after `#k=`, so it never reaches GitHub's
  servers. Without the code nothing can be read; `wnvMeet/` itself cannot be listed. Anyone with the link can read
  and edit every member's answers. Keep the link inside the committee.
- **No names in this repo.** Member names and the Teams link live in `wnvMeet/<code>/meta`, written by
  `tests/seed.mjs` from `meeting.local.json` (git-ignored; it holds the code).

## Rules

The database has ONE rules document, shared with Hakoot and Ladpet (`../ge5072-live-quiz/database.rules.json` and
`../ge5072-class-wall/database.rules.json`, identical). `scripts/add-rules.py` writes the `wnvMeet` part into the
Hakoot copy, then runs the class wall's `merge-rules.py`, which syncs both. Publish the merged file in the Firebase
console (Realtime Database > Rules). Never paste an older copy: it would drop this page's or the wall's rules.

## Test locally

```sh
cd ../ge5072-class-wall && sh scripts/emulators.sh        # emulators on 9010/9109, loads the merged rules
node tests/rules-test.mjs                                   # rules checks (27)
node tests/seed.mjs                                         # meta for the test code EmuTestCode0000000000001
python3 -m http.server 8765                                 # then open:
# http://localhost:8765/?emu=1#k=EmuTestCode0000000000001
```

`?emu=1` works only on localhost.

## A new meeting

Generate a new 24-character code in `meeting.local.json`, adjust `meta` (members, Teams link), run
`node tests/seed.mjs --live`, and change the meeting text in `app.js` (`T.en` / `T.th`). The page itself is
written for the kick-off; a wrap-up meeting would need its own questions.
