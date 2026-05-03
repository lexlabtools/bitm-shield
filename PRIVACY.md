# Privacy Policy — BitM Shield

**Effective:** 2026-05-02
**Publisher:** LexLab Tools — [lexlabtools.com](https://lexlabtools.com)

This policy is plain-English and short on purpose. The summary fits in
two sentences: **BitM Shield runs entirely in your browser. It does not
send any data anywhere.**

---

## What data the extension processes

To detect Browser-in-the-Middle attacks, BitM Shield reads — locally,
inside your browser — the following information about each web page you
visit:

- The page's URL and origin (hostname).
- The contents of the page's DOM (specifically: presence/absence of
  `<input type="password">`, `<canvas>` elements, and `<script>` tags
  whose `src` attribute references noVNC).
- The first message of any WebSocket connection the page opens, to
  detect the RFB/VNC protocol handshake.
- A small set of `window` global variables (`window.RFB`, `window.WebUtil`,
  etc.) used by the noVNC library.

This data is read **synchronously, in your browser's process, and is
never copied, transmitted, stored, or relayed anywhere.** The extension
makes zero outbound network requests of its own.

## What data the extension stores

The extension uses Chrome's local storage API for one purpose only:
remembering which tabs the warning was already shown on (so it does not
re-fire on the same tab). This data:

- Is keyed by tab ID (an integer that resets when you restart Chrome).
- Contains no URLs, no page contents, no personally identifiable info.
- Is deleted when the tab is closed or the browser restarts.
- Is stored in your browser only — not synced to any cloud account.

## What the extension does NOT do

- ❌ Send analytics, telemetry, crash reports, or any other data to
  LexLab Tools or anyone else.
- ❌ Track which sites you visit.
- ❌ Read or modify the contents of forms (passwords, credit cards, etc.).
- ❌ Inject ads or third-party scripts into pages.
- ❌ Use cookies, fingerprinting, or any cross-site tracking.
- ❌ Sell, share, or monetize any user data — there *is* no user data.

## Permissions, explained

The extension's manifest requests these Chrome permissions:

| Permission | Why |
|---|---|
| `<all_urls>` (host permission) | Detection runs on every page — that's the point. We cannot know in advance which page hosts a BitM lure. |
| `storage` | Local-only state (see above) — never synced. |
| `notifications` | OS-level desktop alert when a high-confidence BitM attack is detected on the active tab. |
| `activeTab` | Reads the active tab's URL for the popup's risk-score display. |

The extension does **not** request `webRequest`, `webRequestBlocking`,
`history`, `tabs` (full), or any other privacy-sensitive API.

## Source code transparency

BitM Shield is open-source under the MIT license. Anyone can audit
exactly what it does:

- Source repo: [github.com/lexlabtools/bitm-shield](https://github.com/lexlabtools/bitm-shield)
- Every file is plain JavaScript / HTML / CSS / JSON — no minification,
  no obfuscation, no third-party bundles.

If you find anything in the code that contradicts this policy, please
report it: `security@lexlabtools.com`.

## Changes to this policy

If we ever change this policy in a way that affects what data the
extension reads or where it goes, the version number in `manifest.json`
will be incremented and a note will be added to this file with the date
of the change. We do not silently change privacy practices.

## Contact

LexLab Tools
🌐 [lexlabtools.com](https://lexlabtools.com)
📧 security@lexlabtools.com
