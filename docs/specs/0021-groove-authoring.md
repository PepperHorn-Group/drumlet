# 0021 — Groove authoring and member copies

- **Status:** draft, for the owner's approval
- **Ledger:** 0021 · **Plan:** ../plans/0021-groove-authoring.md (written after approval)
- **Author:** lead · **Date:** 2026-12-20
- **Repos:** drumlet (the editor), crf-admin (schema, grants), crf-staff, becreative
- **Builds on:** [0017](0017-drumlet-block.md)

## Problem

0017 puts a playable groove in a lesson message, but staff can only add one in Directus Studio. The Staff app shows a Groove block as "Kept as is — edit in Directus". Members can play a groove but can't change it, and staff can't see what a member did with it.

## Goals

1. Staff add a groove block to a message in the Staff app, from an existing pattern or a new one.
2. Staff and BeCreative edit grooves with the same component.
3. A member can edit a groove they receive as their own copy.
4. The staff member who sent the groove is alerted when a member saves a copy, and can play it and comment on it.
5. A family can share a member's copy publicly under the member's rockstar name or as "Anonymous".

## Non-goals

- A separate web app for creating grooves. The editor opens full screen inside the Staff app.
- Member replies to staff comments.
- A public gallery, search, likes, or copies of publicly shared grooves.
- Titles, captions or any other text typed by members.
- Uploaded or recorded sounds.
- Scoring, version history, or editing one groove together.
- Changes to the existing internal Staff message comments.

## Decisions

Agreed by the owner on 2026-12-20:
- Three releases: staff authoring, then member copies with alerts and comments, then public sharing.
- Members see staff comments on their copies and can't reply at first.
- Repeat saves of one copy update one unread alert.
- Only a parent's family sign-in can turn on public sharing. It creates a link, which can be turned off at any time.
- A shared groove shows the rockstar name or "Anonymous", never a real name.

## User-visible behaviour

### The shared editor (drumlet)

`@pepperhorn/drumlet-player` gains a `DrumletEditor` component, loaded from its own entry point so pages that only play grooves don't download it.

- It takes a v4 payload and reports a v4 payload back. The host app saves it. The editor makes no network request of its own except to load kit samples.
- It can edit hits, accents and sticking; add, remove and reorder drum tracks; change each track's built-in sound and volume; add and remove bars; and change tempo, time signature and swing.
- It has play, stop, undo, redo and "Back to the original".
- It uses the host's shared audio, so starting it stops any other player on the page.
- It works by touch at 375px wide and by keyboard, and every control has a screen-reader name.
- Anything in a payload that the editor can't change is kept as it was.

### Release 1: staff authoring

- "Groove" joins the block choices in the Staff message composer. Staff then choose **Pick a groove** or **Make a groove**.
- **Pick a groove** lists published patterns, with search by name and filters for style and level. Staff can play one before choosing it.
- **Make a groove** opens the editor full screen. Saving needs a name; style and level are optional. It creates a published library pattern, records who made it, and attaches it to the block.
- **Edit** on an attached groove always saves a new pattern and attaches that. The original is never changed, because other messages may use it. The new name starts as "<original name> (edited)".
- The block's title, caption and tempo can be set. Other display options keep their current values.
- The composer and the sent message show the groove in the same player that BeCreative uses.
- Closing the editor with unsaved changes asks first. A failed save keeps the groove in the editor.
- Groove blocks that were added in Studio become editable here. Their position and other fields survive a save (0019).

### Release 2: member copies, alerts and comments

- A signed-in family or member sees **Make it mine** on a groove they received. It opens the editor with the groove loaded.
- The first save creates the member's copy. Later saves update it. There is one copy per member for each groove block.
- A member sign-in saves only for that member. A family sign-in saves for the member whose page is open. On a message page it uses the member who received the message, and asks if there's more than one.
- Someone who isn't signed in can play the groove. **Make it mine** asks them to sign in.
- The message shows the original and, next to it, a link to the member's copy. Copies are also listed under **My grooves** on the member page, and stay there if the message is archived.
- Before the first save, the editor says: "Your teacher will see this when you save."
- **Alert:** each save alerts the staff member the message is from. If their alert for that copy is still unread, it's updated and moves to the top, without another push notification. After they've read it, the next save sends a new alert and push. If that staff member is no longer active, no alert is sent.
- The alert opens a Staff page with the member's name, their copy, the original and the comments. The staff member and administrators can open it.
- **Comments:** they can add a text comment there, and delete their own. The member sees the comment, the staff member's name and the date with their copy, and a "New comment" marker until they open it. Families get no email, SMS or push for it.
- A copy can be deleted by the member or the family. Its comments, alerts and public link go with it.

### Release 3: public sharing

- In a family sign-in, a copy has **Share publicly**, which is off at first. Turning it on asks for **Rockstar name** or **Anonymous** and gives a link. If the member has no rockstar name, only Anonymous is offered.
- A member sign-in sees whether sharing is on, but can't change it.
- The public page plays the latest saved copy and shows the pattern's name with the rockstar name or "Anonymous". It shows no real name, avatar, family, location, message, teacher or comment. Search engines are told not to list it.
- Turning sharing off stops the link working straight away. Turning it on again makes a new link.
- The staff member who sent the groove and administrators can turn a link off. The family then sees that staff turned it off and can't turn it back on for that copy.
- If a member changes their rockstar name, shared pages show the new one. If the name is removed, they show "Anonymous".

## Constraints

- **One source of truth:** every groove is a v4 payload, checked by the package's `validateV4` on the server before it's stored. Invalid or oversized payloads are refused.
- **Access is checked on the server:** for every read and write, BeCreative checks that the member belongs to the signed-in family, and that the member received the message containing that block. Hiding a button isn't enough.
- **No real names in public responses:** the public page's HTML, data and analytics contain no member, family, message or staff ids or names. Its link has an unguessable token, which is kept out of analytics.
- **New data:** member copies and their comments get their own collections. They don't reuse `thread`, which is internal to staff. `groove_pattern` gets a field for who made it. Grants are explicit field lists, and the public has no Directus access.
- **No schema, grant or flow change in production without the owner's OK** on its dry run, after a rehearsal on the test Directus.
- **Alerts:** a failed alert never loses a member's save. Alerts are retried, and a retry doesn't create a duplicate.
- **Each release has its own switch in Staff or BeCreative,** off when first deployed. Turning it off hides the feature and keeps the saved data.
- **Order:** 0017's production check must pass before release 1 goes live. 0017's BeCreative block must be on for families before release 2 does.
- Staff must never go back to a build without the 0019 fix.
- The editor follows `DESIGN.md`. Its styles stay inside its own container, and it adds no audio or notation code to the server render.
- BeCreative and Staff both use React 19, Astro 7 and Tailwind 4, so one package build serves both.

## Acceptance criteria

**Editor**
- [ ] AC1 — Opening and saving each of the 98 stock patterns without editing returns an equivalent payload. Every edit listed above produces a payload that passes `validateV4` and plays the same in `DrumletPlayer`.
- [ ] AC2 — A page that uses only `DrumletPlayer` loads no editor code. An editor, a player and a PepperScore score on one page use one AudioContext, and starting one stops the others.
- [ ] AC3 — All edits work at 375px wide by touch and by keyboard, and an automated accessibility check reports no serious issue.

**Release 1**
- [ ] AC4 — In Staff, a message with a picked groove and one with a new groove save, reopen unchanged, and play in BeCreative.
- [ ] AC5 — Editing an attached groove creates a new pattern. The original row and other messages that use it are unchanged.
- [ ] AC6 — A failed or refused save keeps the edits on screen and attaches nothing.

**Release 2**
- [ ] AC7 — A member's save creates one copy, a second save updates it, and the original pattern is unchanged.
- [ ] AC8 — Direct requests from another family, from another member's sign-in, without a sign-in, or for a message the member didn't receive can't read, save or delete a copy.
- [ ] AC9 — Three saves before the alert is read leave one unread alert and send one push. A save after it's read creates a second. If the alert fails, the copy is still saved and the alert arrives on retry.
- [ ] AC10 — Only the sending staff member and administrators can open the copy in Staff. Their comment appears to that member and to no other family.

**Release 3**
- [ ] AC11 — A direct request from a member sign-in can't turn sharing on. A family sign-in can.
- [ ] AC12 — The public page's HTML, data and analytics contain none of the forbidden details, checked with a fixture whose real and rockstar names are known.
- [ ] AC13 — After sharing is turned off by the family or staff, or the copy is deleted, the old link returns "not found" on the next request.

**All releases**
- [ ] AC14 — With a release's switch off, its pages and API routes behave as they did before the release, and saved data is kept.

## Open questions

None, once the owner approves the defaults written into this draft:
1. Staff edits always make a new pattern.
2. Members can't type a title or any other text.
3. There is one copy per member for each groove block.
4. Only the sending staff member and administrators can open a member's copy.
5. Staff can permanently turn off a public link for a copy.
