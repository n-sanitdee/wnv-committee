# World News & Views: committee meeting page

A static page (English and Thai) where the World News & Views committee marks when it can meet and chooses, before the
meeting, the month each member hosts (Jan–May 2027, first and second choice), a day/time and format, and at least two
roles. The duties and the "From the project document" part follow the project document (sections 1, 7, 8, 9, Appendix A). Everyone sees everyone's
answers live, with a suggested host plan, so the meeting only has to go through the details.

- **Hosting:** GitHub Pages (this repo, `main` root). Plain HTML/CSS/JS, no build step.
- **Data:** the Realtime Database of the Hakoot project (`ge5072-live-quiz`), under `wnvMeet/<code>`.
- **Access:** no sign-ins. The 24-character `<code>` is in the link after `#k=`, so it never reaches GitHub's
  servers. Without the code nothing can be read; `wnvMeet/` itself cannot be listed. Anyone with the link can read
  and edit every member's answers. Keep the link inside the committee.
- **No names in this repo.** Member names and the Teams link live in `wnvMeet/<code>/meta`, written by
  `tests/seed.mjs` from `meeting.local.json` (git-ignored; it holds the code).

## Meeting dates

The 14 Dec 2026 kick-off was postponed, so question 2 asks which slots work (`MEET_DAYS`, `MEET_TIMES` in `app.js`).
Those answers live in a second node, `wnvMeet/<derived code>/resp/<member>/time`, as a string such as `d18a d21b`
(or `none`). The derived code is made from the link's code (SHA-256, see `derivedCode` in `app.js`), so the same link
opens both, and the shared rules did not have to change. `node tests/seed.mjs --live --dates-only` writes that node's
meta once. When the date is agreed, put it in `T.en.when` / `T.th.when`, set `SHOW_JOIN` to `true`, and put the Teams
link in `meeting.local.json` (then `node tests/seed.mjs --live`).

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
