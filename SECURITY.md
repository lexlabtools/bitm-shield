# Security Policy

## Reporting a vulnerability

If you find a security issue in BitM Shield (a detection bypass, a
false-negative class, a way for a malicious page to disable the
extension's warning, an issue with the Shadow DOM overlay, or anything
else that affects the extension's ability to protect a user), please
report it privately first.

**Email:** `security@lexlabtools.com`

Reports go directly to Leo, the researcher who built and maintains
the extension.

Please do not open a public GitHub issue for security reports. Public
issues are appropriate for false positives, feature requests, install
problems, and detection-tuning discussion.

## What to include

A useful report contains:

- A short description of the issue and its impact
- Steps to reproduce, or a minimal example page that triggers it
- The Chrome (or other Chromium) version you tested against
- The BitM Shield version (see `manifest.json` or `chrome://extensions`)
- Optional: a suggested fix or mitigation

## Response

We acknowledge security reports within **3 business days** and aim to
ship a fix within **14 days** for confirmed issues, depending on
severity and complexity. For critical issues (active in-the-wild
exploitation, complete detection bypass), we will prioritize a same-week
release.

You will be credited in the changelog and release notes unless you
prefer to remain anonymous. We do not currently run a paid bug-bounty
program.

## Scope

In scope:

- The extension code itself (`background.js`, `content.js`,
  `injected.js`, `popup.html/js`)
- The detection logic and its bypass surface
- The Shadow DOM warning overlay's resistance to page-side removal
- The risk-scoring model's accuracy

Out of scope:

- Vulnerabilities in Chrome itself (report to Google)
- Vulnerabilities in noVNC, RFB, or other third-party libraries that
  the extension detects (report to the respective project)
- Issues in unrelated LexLab Tools properties (report to
  `security@lexlabtools.com` and we will route)

## Cryptographic verification

BitM Shield does not currently sign releases or publish a hash manifest
beyond what GitHub provides automatically. If you need cryptographic
provenance for a regulated environment, please reach out and we will
coordinate.

---

LexLab Tools (`security@lexlabtools.com`, `lexlabtools.com`)
