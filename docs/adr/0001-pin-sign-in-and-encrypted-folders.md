# ADR 0001: PIN Sign-In and an Encrypted Folder per User

Date: 2026-12-22. Replaces the shared app password. Follows Uriel's ADR 0008.

## Decision

- Users sign in with an email and an 8-digit PIN, on the device only. Nothing is sent anywhere.
- Each user has a random AES-256 key, stored twice: wrapped by the PIN and by a random 8-digit reset PIN (PBKDF2-SHA-256, 310,000 rounds).
- The reset PIN is shown once. Using it, or changing the PIN, issues a new one and cancels the old one.
- Files live in IndexedDB under `users/<hash of email>/`. If IndexedDB is unavailable, localStorage is used.
- Five wrong tries start a 30-second wait that doubles each time, up to 10 minutes, and survives a reload.
- Locking saves, then reloads the page, so nothing readable stays in memory. The app locks after 15 idle minutes by default.
- Work from earlier versions moves in after the first PIN is set. The old copy is deleted only after the new one is read back.

## Why the Old Password Went

The password's hash was in the source. In a public repository anyone can copy it and guess offline, every visitor needed the same password, and "Keep me signed in" stored the encryption key next to the data.

## Consequences

- An 8-digit PIN has 100 million values. Someone with a copy of the files can try them all with enough computing time. The wait only slows guessing inside the app.
- Losing both PINs loses the data. An encrypted backup needs the PIN that was in use when it was saved.
- Exports meant for other programs (HTML, Markdown, CSV, calendar, project file) are readable by design.
- Theme choices are kept outside the vault so the sign-in screen can use them.
- The last email used is remembered on the device, in readable form, to fill the sign-in form.
