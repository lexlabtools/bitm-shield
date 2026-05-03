# Changelog — BitM Shield

All notable changes to this extension are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Versioning follows [Semantic Versioning](https://semver.org/).

---

## [1.0.0] — 2026-05-02

Initial public release. Built and verified live against an active
Browser-in-the-Middle attack framework (LexLab's own offensive research
implementation).

### Detection capabilities

- **RFB/VNC protocol handshake detection** via WebSocket constructor
  patching (page-world injection at `document_start`). Fires on the first
  server frame matching `RFB \d{3}\.\d{3}\n`. Weight: 100.
- **noVNC library fingerprinting** — global variables (`window.RFB`,
  `window.WebUtil`, `window.Keyboard`, `window.Mouse`, `window.Websock`),
  DOM element IDs (`#noVNC_canvas`, `#noVNC_screen`, `#noVNC_container`,
  `#noVNC_connect_button`, `#noVNC_status`), classes, and script imports
  containing `rfb.js` / `websockify`. Weight: 90.
- **Origin mismatch with IdP visual cues** — page mimics Google/Microsoft
  login but `location.hostname` is not in the legitimate-IdP allowlist.
  Weight: 55.
- **Canvas-only login pattern** — login-context page (URL or title
  suggests authentication) with a `<canvas>` element but zero
  `<input type="password">` in the real DOM. Weight: 50.
- **WebSocket to non-IdP host during login** — any WS connection while
  the page is in login context, host not on the IdP allowlist. Weight: 40.
- **BitM lure path pattern** — URL matches `/f/<alphanumeric-slug>`
  matching the framework's lure routing convention. Weight: 20.

### User experience

- Shadow DOM-isolated warning overlay attached to `<html>` element —
  immune to page CSS and JS attempts at removal.
- Three risk levels: SAFE (0–39), CAUTION (40–79, amber banner),
  DANGER (80+, red blocking banner).
- Toolbar badge reflects current tab's risk level (no badge / amber `!` /
  red `!!`).
- 8-second mandatory cooldown on the dismiss button to prevent
  accidental click-through.
- One-click "Close This Tab" and "Report URL to Google Safe Browsing"
  actions in the warning banner.
- Popup view (toolbar icon click) shows full signal breakdown with
  individual signal weights and detail strings.
- OS-level desktop notification on first DANGER detection per tab.

### Privacy & security

- Zero outbound network requests by the extension.
- No telemetry, analytics, or tracking of any kind.
- Local-only ephemeral storage (per-tab risk state, cleared on close).
- Minimal permission set: `storage`, `notifications`, `activeTab`,
  `<all_urls>` host permission.
- Open-source under MIT — fully auditable.

### Verified against

- LexLab BitM offensive framework v1.0 (the matching offensive research
  tool by the same author). 1.5-second detection latency end-to-end:
  page load → WebSocket open → RFB handshake → red banner injected.

---

By **LexLab Tools** — [lexlabtools.com](https://lexlabtools.com).
