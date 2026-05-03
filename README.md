# 🛡️ BitM Shield

**Real-time defense against Browser-in-the-Middle (BitM) phishing attacks.**

Built by [LexLab Tools](https://lexlabtools.com) — a security research lab
focused on adversary tradecraft analysis and free, open defensive tooling.

---

## What is BitM and why does it need a dedicated defense?

A **Browser-in-the-Middle** attack streams a real attacker-controlled
browser to you via noVNC. You see and type into what looks like the genuine
Google or Microsoft login page — because it *is* the genuine page, just
rendered through an attacker's relay. Your password, your 2FA push, your
session cookies, and (worst of all) your **OAuth refresh token** are
captured live. Rotating your password later doesn't undo the damage:
the OAuth grant survives password rotation and gives the attacker
indefinite mailbox access.

Traditional anti-phishing defenses miss BitM:

| Defense | Bypassed because |
|---|---|
| Domain blocklists | The lure URL is fresh; HTML is real Google's |
| HTTPS / cert pinning | Connection from attacker to Google is direct, valid TLS |
| Phishkit signature scanners | No HTML clone exists — nothing to fingerprint |
| FIDO2 / passkeys | Operator already holds the live authenticated session via VNC |
| 2FA awareness training | Victim *did* initiate the sign-in — they're typing in real Google |

**BitM Shield closes the gap** by detecting the one thing a BitM page
cannot hide: the noVNC remote-desktop stream itself.

---

## How it works

BitM Shield watches for fingerprints that real login pages never produce:

- **The RFB protocol handshake.** noVNC's first server message is the literal
  string `RFB 003.xxx\n` (the VNC version negotiation). Nothing legitimate on
  the web sends this byte sequence in a WebSocket frame.
- **noVNC library globals.** `window.RFB`, `window.WebUtil`, the
  `#noVNC_canvas` element, `rfb.js` script imports — present whenever a
  noVNC client is loaded, absent on every real login page.
- **Canvas-only logins.** A page with sign-in cues (URL, title) but
  zero `<input type="password">` in the real DOM means the form is being
  rendered to a `<canvas>` — i.e. it's a stream, not a real form.
- **Origin mismatch.** Page mimics Google or Microsoft login but
  `location.hostname` is something else.

Each signal contributes to a weighted risk score:

- **0–39:** safe (no warning)
- **40–79:** caution (amber banner — page is suspicious)
- **80+:** danger (red blocking banner — do not enter credentials)

The warning is injected via **Shadow DOM** so the page's own CSS and
JavaScript cannot remove or hide it. A mandatory 8-second cooldown on
the *"I understand, continue anyway"* button prevents accidental dismissal.

---

## Privacy

BitM Shield does **not**:

- Send any data to any server (LexLab's or anyone else's)
- Track which sites you visit
- Use analytics or telemetry of any kind
- Modify any page content beyond injecting its own warning overlay

All detection runs locally in your browser. The extension makes zero
network requests of its own. See [PRIVACY.md](PRIVACY.md) for the full
privacy statement.

---

## Install

### From the Chrome Web Store *(recommended once published)*

> Coming soon — LexLab Tools will publish to the Chrome Web Store after
> a review period. Watch [lexlabtools.com](https://lexlabtools.com) for
> the listing.

### Manual / developer install

1. Download or clone this folder.
2. Open `chrome://extensions/` in Chrome, Edge, Brave, or any other
   Chromium-based browser.
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the folder containing this README.
5. The shield icon appears in your toolbar — you're protected.

---

## Test it without a real BitM attacker

Open `test/index.html` in your browser after loading the extension.
Click *"Run All Tests"* — the extension should fire all detection
signals and show the red DANGER banner within 2 seconds.

This lets you verify the extension is working without needing to run
a full Browser-in-the-Middle framework yourself.

---

## What the icon means

The shield icon in your toolbar shows the current tab's risk:

| Badge | Meaning |
|---|---|
| (no badge) | Safe — no BitM indicators |
| amber `!` | Caution — some suspicious patterns |
| red `!!` | Danger — BitM attack detected, do not enter credentials |

Click the icon to see the full list of signals that triggered, and
the risk score breakdown.

---

## FAQ

**Does it slow down my browser?**
No measurable impact. Detection runs once per page load (and on
DOM mutations). No CPU-heavy work, no network requests.

**Does it work on Firefox?**
Not yet — current build targets Chrome MV3. Firefox port is on the
roadmap (manifest needs minor changes for `browser.*` API).

**What if a legitimate site uses noVNC?**
Some remote-IT and cloud-VM sites use noVNC legitimately. If you trust
the site and need to keep using it, the *"I understand, continue anyway"*
button (after the 8-second cooldown) dismisses the warning for that
session.

**Does it block pages, or just warn?**
Warns prominently. The page remains functional underneath; the warning
overlays it but does not interrupt page JavaScript or break the site.
This means false positives (rare) don't lock users out — they read the
warning, decide it's safe, and dismiss.

**Where can I report a false positive or suggest a new detection?**
GitHub issues (link below) or `security@lexlabtools.com`.

---

## Source and research

- Source code: this repository
- Research paper covering the full BitM threat model:
  [Gmail BitM Defense Bundle](https://lexlabtools.com/security/gmail-bitm-defense/) *(by LexLab)* — four-part write-up covering threat model, detection, mitigations, and incident response
- LexLab Tools is a defender-first security research lab — every attack class we study, we ship a free defense for. This extension is the matching defense against the BitM technique, which we replicated in our research lab to study its detection surface in detail.

---

## License

MIT — see [LICENSE](LICENSE).

Free to use, modify, and redistribute. If you fork it, please credit
LexLab Tools.

---

## About LexLab Tools

LexLab Tools is a security research lab founded by **Leo**, a red team
operator and Python/Django developer. We research attacker tradecraft and
ship free, open defenses for every attack class we study.

🌐 [lexlabtools.com](https://lexlabtools.com)
📧 security@lexlabtools.com

> *Research the attack. Ship the defense.*
