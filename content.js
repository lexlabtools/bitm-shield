/**
 * content.js — runs in the extension's isolated world at document_start.
 *
 * Responsibilities:
 *   1. Inject injected.js into the page world BEFORE any page JS runs.
 *   2. Listen for signals from injected.js via CustomEvents.
 *   3. Run DOM-level analysis (canvas-only login, origin mismatch).
 *   4. Maintain a weighted risk score and re-evaluate every 2 s.
 *   5. Inject a Shadow DOM warning overlay when risk crosses a threshold.
 *   6. Report state to background.js for badge updates.
 *
 * Risk thresholds:
 *   SAFE      0 – 39  — no warning shown
 *   CAUTION  40 – 79  — yellow banner (something unusual)
 *   DANGER   80+      — red blocking overlay (stop, do not type)
 */

'use strict';

// ── Constants ──────────────────────────────────────────────────────────────────

const RISK = {
  SAFE:    { level: 'safe',    min: 0,  label: 'No threats detected' },
  CAUTION: { level: 'caution', min: 40, label: 'Suspicious activity' },
  DANGER:  { level: 'danger',  min: 80, label: 'BitM Attack Detected' },
};

// Weighted signals. Each is { weight, label, active: bool, detail: string }
const SIGNALS = {
  rfbHandshake: {
    weight: 100,
    label:  'RFB/VNC remote desktop protocol detected on WebSocket',
    active: false, detail: '',
  },
  noVncDetected: {
    weight: 90,
    label:  'noVNC library or elements detected on page',
    active: false, detail: '',
  },
  wsToNonIdp: {
    weight: 40,
    label:  'WebSocket connection to non-IdP host during sign-in',
    active: false, detail: '',
  },
  canvasOnlyLogin: {
    weight: 50,
    label:  'Sign-in form present but no real password input in DOM',
    active: false, detail: '',
  },
  originMismatch: {
    weight: 55,
    label:  'Page mimics Google/Microsoft login but origin is wrong',
    active: false, detail: '',
  },
  lurePath: {
    weight: 20,
    label:  'URL matches BitM lure path pattern (/f/<slug>)',
    active: false, detail: '',
  },
};

// Legitimate IdP origins — WebSockets on these are fine
const IDP_ORIGINS = new Set([
  'accounts.google.com',
  'login.microsoftonline.com',
  'login.live.com',
  'account.microsoft.com',
  'login.windows.net',
  'www.linkedin.com',
  'github.com',
  'gitlab.com',
  'auth0.com',
  'okta.com',
  'ping.identity',
  'idp.ssocircle.com',
]);

// Patterns that suggest this page intends to collect credentials
const LOGIN_URL_PATTERNS = [
  /\/login\b/i, /\/signin\b/i, /\/sign-in\b/i,
  /\/auth\b/i, /\/authenticate\b/i, /\/sso\b/i,
  /\/account\b/i, /\/session\b/i, /accounts?\./i,
];

// Visual IdP cues — if current origin is NOT accounts.google.com but the page
// looks exactly like Google's login, that's an origin mismatch.
const GOOGLE_LOGIN_CUES = [
  () => !!document.querySelector('meta[content*="accounts.google.com"]'),
  () => !!document.querySelector('link[href*="accounts.google.com"]'),
  () => document.title.toLowerCase().includes('google') &&
        (document.title.toLowerCase().includes('sign') || document.title.toLowerCase().includes('log')),
  () => {
    const h1 = document.querySelector('h1');
    return h1 && /sign\s+in|google/i.test(h1.textContent);
  },
];

const MS_LOGIN_CUES = [
  () => !!document.querySelector('meta[content*="microsoftonline.com"]'),
  () => !!document.querySelector('link[href*="microsoft.com"]'),
  () => document.title.toLowerCase().includes('microsoft') &&
        (document.title.toLowerCase().includes('sign') || document.title.toLowerCase().includes('work')),
];

// ── State ──────────────────────────────────────────────────────────────────────

let riskScore     = 0;
let currentLevel  = 'safe';
let warningRoot   = null; // the shadow-host element
let dismissTimer  = null;
const openWsSockets = new Set(); // URLs of currently-open WS connections

// ── Step 1: Inject page-world script ──────────────────────────────────────────

(function injectPageScript() {
  const el = document.createElement('script');
  el.src = chrome.runtime.getURL('injected.js');
  el.async = false; // execute synchronously so WS patch is in place before any page code
  (document.head || document.documentElement).appendChild(el);
  el.addEventListener('load',  () => el.remove());
  el.addEventListener('error', () => el.remove());
})();

// ── Step 2: Listen for signals from injected.js ────────────────────────────────

window.addEventListener('__bitm_shield__', (evt) => {
  const { type, url, signals, handshake } = evt.detail || {};

  switch (type) {

    case 'rfb-handshake':
      activateSignal('rfbHandshake', `RFB server at ${url}: "${handshake}"`);
      break;

    case 'novnc-detected':
      activateSignal('noVncDetected', `Found: ${signals.join(', ')}`);
      break;

    case 'ws-opened': {
      if (!url) break;
      openWsSockets.add(url);
      // Only flag WS-to-non-IdP if we're in a login context
      try {
        const wsHost = new URL(url).hostname;
        if (!IDP_ORIGINS.has(wsHost) && isLoginContext()) {
          activateSignal('wsToNonIdp', `${wsHost} (not a known IdP)`);
        }
      } catch (_) {}
      break;
    }

    case 'ws-closed':
    case 'ws-error':
      openWsSockets.delete(url);
      break;
  }

  recalculate();
});

// ── Step 3: DOM analysis ───────────────────────────────────────────────────────

function analyzeDOM() {
  // --- Lure path pattern (/f/<alphanumeric slug>) ---
  if (/\/f\/[A-Za-z0-9_-]{1,64}\/?$/.test(location.pathname)) {
    activateSignal('lurePath', location.pathname);
  }

  // --- Canvas-only login ---
  // The page appears to be asking for a password (title/URL suggests login),
  // but there is no <input type="password"> in the real DOM.
  // In a real login page this ALWAYS exists. In a noVNC stream it never does.
  if (isLoginContext()) {
    const hasPwInput = !!document.querySelector('input[type="password"]');
    const hasCanvas  = !!document.querySelector('canvas');
    if (!hasPwInput && hasCanvas) {
      activateSignal('canvasOnlyLogin', 'Canvas present, zero password inputs in DOM');
    } else if (hasPwInput) {
      // Real password field found — deactivate this signal
      deactivateSignal('canvasOnlyLogin');
    }
  }

  // --- Origin mismatch ---
  const origin = location.hostname;
  if (!IDP_ORIGINS.has(origin)) {
    const googleCue = GOOGLE_LOGIN_CUES.some(fn => { try { return fn(); } catch(_) { return false; } });
    const msCue     = MS_LOGIN_CUES.some(fn => { try { return fn(); } catch(_) { return false; } });
    if (googleCue) activateSignal('originMismatch',
      `Page has Google login cues but origin is ${origin} (not accounts.google.com)`);
    else if (msCue) activateSignal('originMismatch',
      `Page has Microsoft login cues but origin is ${origin} (not login.microsoftonline.com)`);
  }
}

function isLoginContext() {
  const url = location.href + ' ' + location.pathname;
  if (LOGIN_URL_PATTERNS.some(p => p.test(url))) return true;
  const title = document.title.toLowerCase();
  if (/sign.?in|log.?in|password|authenticate/.test(title)) return true;
  return false;
}

// Run DOM analysis now and after DOM settles
analyzeDOM();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', analyzeDOM);
}
const domObserver = new MutationObserver(analyzeDOM);
// Observe after a tick so we don't slow down document_start too much
setTimeout(() => {
  if (document.documentElement) {
    domObserver.observe(document.documentElement, { childList: true, subtree: true });
  }
}, 0);

// Periodic re-evaluation (catches late-loading noVNC + WS connections)
setInterval(() => {
  analyzeDOM();
  recalculate();
}, 2000);

// ── Signal management ──────────────────────────────────────────────────────────

function activateSignal(key, detail = '') {
  if (!SIGNALS[key]) return;
  SIGNALS[key].active = true;
  if (detail) SIGNALS[key].detail = detail;
}

function deactivateSignal(key) {
  if (!SIGNALS[key]) return;
  SIGNALS[key].active  = false;
  SIGNALS[key].detail  = '';
}

// ── Risk calculation ───────────────────────────────────────────────────────────

function recalculate() {
  let score = 0;
  for (const s of Object.values(SIGNALS)) {
    if (s.active) score += s.weight;
  }
  riskScore = score;

  const newLevel =
    score >= RISK.DANGER.min  ? 'danger'  :
    score >= RISK.CAUTION.min ? 'caution' : 'safe';

  if (newLevel !== currentLevel) {
    currentLevel = newLevel;
    updateUI();
  }

  // Keep background.js and popup.js in sync
  try {
    chrome.runtime.sendMessage({
      type: 'risk-update',
      level: currentLevel,
      score: riskScore,
      url: location.href,
      signals: activeSignals(),
    });
  } catch (_) { /* extension context invalidated on navigation */ }
}

function activeSignals() {
  return Object.entries(SIGNALS)
    .filter(([, s]) => s.active)
    .map(([k, s]) => ({ key: k, label: s.label, detail: s.detail, weight: s.weight }));
}

// ── Warning UI (Shadow DOM) ────────────────────────────────────────────────────
// The warning is injected into a Shadow DOM attached to a host element appended
// to <html> (not <body>). This makes it immune to page CSS and hard for the
// page to query-select or style away.

function updateUI() {
  if (currentLevel === 'safe') {
    removeWarning();
    return;
  }
  if (currentLevel === 'caution') {
    showWarning('caution');
  } else {
    showWarning('danger');
  }
}

function showWarning(level) {
  if (warningRoot) {
    // Update level class without rebuilding
    const bar = warningRoot.shadowRoot.querySelector('.bitm-bar');
    if (bar) {
      bar.className = 'bitm-bar ' + level;
      bar.querySelector('.bitm-signals-list').innerHTML = buildSignalsList();
    }
    return;
  }

  // Build the shadow host
  const host = document.createElement('div');
  host.id = 'bitm-shield-host';
  host.style.cssText = [
    'all: initial',
    'position: fixed',
    'top: 0',
    'left: 0',
    'width: 100%',
    'z-index: 2147483647', // max z-index
    'display: block',
    'pointer-events: auto',
  ].join(';');
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: 'closed' });

  shadow.innerHTML = `
<style>
  :host { all: initial; }
  .bitm-bar {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    padding: 14px 18px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
    font-size: 14px;
    line-height: 1.4;
    color: #fff;
    box-shadow: 0 4px 24px rgba(0,0,0,.5);
    position: relative;
    border-bottom: 3px solid rgba(255,255,255,.25);
  }
  .bitm-bar.danger  { background: linear-gradient(135deg, #b91c1c 0%, #7f1d1d 100%); }
  .bitm-bar.caution { background: linear-gradient(135deg, #b45309 0%, #78350f 100%); }
  .bitm-icon { font-size: 28px; flex-shrink: 0; margin-top: 2px; }
  .bitm-body { flex: 1; min-width: 0; }
  .bitm-title {
    font-size: 16px;
    font-weight: 700;
    letter-spacing: .3px;
    margin-bottom: 4px;
  }
  .bitm-sub { opacity: .9; margin-bottom: 8px; }
  .bitm-signals-list {
    margin: 6px 0 0;
    padding: 0;
    list-style: none;
    font-size: 12px;
    opacity: .85;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .bitm-signals-list li {
    background: rgba(255,255,255,.15);
    border-radius: 4px;
    padding: 2px 8px;
  }
  .bitm-actions {
    display: flex;
    flex-direction: column;
    gap: 6px;
    flex-shrink: 0;
    align-items: flex-end;
  }
  .bitm-btn {
    padding: 8px 16px;
    border: none;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    font-family: inherit;
    transition: opacity .15s;
  }
  .bitm-btn:hover { opacity: .85; }
  .bitm-btn-close  { background: #fff; color: #b91c1c; }
  .bitm-btn-report { background: rgba(255,255,255,.2); color: #fff; border: 1px solid rgba(255,255,255,.4); }
  .bitm-btn-dismiss {
    background: transparent;
    color: rgba(255,255,255,.6);
    border: 1px solid rgba(255,255,255,.3);
    font-size: 12px;
    padding: 4px 10px;
  }
  .bitm-btn-dismiss:not(:disabled) { color: rgba(255,255,255,.9); }
  .bitm-badge {
    font-size: 10px;
    font-weight: 700;
    background: rgba(255,255,255,.2);
    border-radius: 3px;
    padding: 1px 5px;
    margin-left: 8px;
    letter-spacing: .5px;
    vertical-align: middle;
  }
  .bitm-score {
    font-size: 11px;
    opacity: .7;
    margin-top: 4px;
  }
  @media (max-width: 600px) {
    .bitm-bar { flex-direction: column; }
    .bitm-actions { flex-direction: row; align-items: center; flex-wrap: wrap; }
  }
</style>

<div class="bitm-bar ${level}" id="bitm-bar">
  <div class="bitm-icon">${level === 'danger' ? '🛡️' : '⚠️'}</div>
  <div class="bitm-body">
    <div class="bitm-title">
      ${level === 'danger'
        ? 'Browser-in-the-Middle Attack Detected'
        : 'Suspicious Page — Possible BitM Attack'}
      <span class="bitm-badge">LEXLAB BitM SHIELD</span>
    </div>
    <div class="bitm-sub">
      ${level === 'danger'
        ? '<strong>Do NOT enter your username or password.</strong> This page is streaming a remote browser via VNC — your credentials go directly to an attacker.'
        : 'This page has characteristics of a BitM phishing attack. Verify you are on the real site before entering any credentials.'}
    </div>
    <ul class="bitm-signals-list">${buildSignalsList()}</ul>
    <div class="bitm-score">Risk score: <strong>${riskScore}</strong> / ${level === 'danger' ? '100+' : '40–79'}</div>
  </div>
  <div class="bitm-actions">
    <button class="bitm-btn bitm-btn-close"  id="bitm-close-tab">Close This Tab</button>
    <button class="bitm-btn bitm-btn-report" id="bitm-report">Report URL</button>
    <button class="bitm-btn bitm-btn-dismiss" id="bitm-dismiss" disabled data-secs="8">
      I understand (8)
    </button>
  </div>
</div>`;

  // Wire up buttons
  shadow.getElementById('bitm-close-tab').addEventListener('click', () => {
    window.close();
    // If window.close() doesn't work (page wasn't opened by script), redirect away
    setTimeout(() => { location.href = 'about:blank'; }, 200);
  });

  shadow.getElementById('bitm-report').addEventListener('click', () => {
    const encoded = encodeURIComponent(location.href);
    window.open(`https://safebrowsing.google.com/safebrowsing/report_phish/?url=${encoded}`, '_blank');
  });

  // Countdown dismiss button — user must wait 8 s to prevent accidental click
  const dismissBtn = shadow.getElementById('bitm-dismiss');
  let secsLeft = 8;
  dismissTimer = setInterval(() => {
    secsLeft--;
    if (secsLeft <= 0) {
      clearInterval(dismissTimer);
      dismissTimer = null;
      dismissBtn.textContent = 'I understand, continue anyway';
      dismissBtn.disabled = false;
    } else {
      dismissBtn.textContent = `I understand (${secsLeft})`;
    }
  }, 1000);

  dismissBtn.addEventListener('click', () => {
    if (!dismissBtn.disabled) removeWarning();
  });

  warningRoot = host;
}

function buildSignalsList() {
  const active = activeSignals();
  if (!active.length) return '<li>Analyzing…</li>';
  return active.map(s =>
    `<li title="${escHtml(s.detail || '')}">⚡ ${escHtml(s.label)}</li>`
  ).join('');
}

function removeWarning() {
  if (dismissTimer) { clearInterval(dismissTimer); dismissTimer = null; }
  if (warningRoot) { warningRoot.remove(); warningRoot = null; }
}

function escHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
