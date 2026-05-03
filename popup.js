'use strict';

const STATUS = {
  safe: {
    badge:  { text: 'Safe',    cls: 'badge-safe'    },
    card:   { cls: 'safe',    icon: '✅', title: 'No threats detected',
              sub:  'No Browser-in-the-Middle indicators found on this page.' },
    fill:   { pct: 0,   color: '#22c55e' },
  },
  caution: {
    badge:  { text: 'Caution', cls: 'badge-caution' },
    card:   { cls: 'caution', icon: '⚠️', title: 'Suspicious activity detected',
              sub:  'This page has some BitM characteristics. Do not enter credentials until you verify the URL.' },
    fill:   { pct: 55,  color: '#f59e0b' },
  },
  danger: {
    badge:  { text: 'DANGER',  cls: 'badge-danger'  },
    card:   { cls: 'danger',  icon: '🚨', title: 'BitM Attack Detected',
              sub:  'Remote desktop stream (VNC/RFB) detected. DO NOT enter any credentials. Close this tab immediately.' },
    fill:   { pct: 100, color: '#dc2626' },
  },
};

function render(state) {
  const level = (state && state.level) || 'safe';
  const score = (state && state.score) || 0;
  const cfg   = STATUS[level] || STATUS.safe;

  // Badge
  const badge = document.getElementById('hd-badge');
  badge.textContent  = cfg.badge.text;
  badge.className    = 'hd-badge ' + cfg.badge.cls;

  // Status card
  const card = document.getElementById('status-card');
  card.className = 'status-card ' + cfg.card.cls;
  document.getElementById('status-icon').textContent       = cfg.card.icon;
  document.getElementById('status-title-text').textContent = cfg.card.title;
  document.getElementById('status-sub').textContent        = cfg.card.sub;

  // Score bar
  const displayPct = Math.min(100, score);
  document.getElementById('score-label').textContent  = `Score: ${score}`;
  document.getElementById('score-pct').textContent    = displayPct + '%';
  const fill = document.getElementById('score-fill');
  fill.style.width      = displayPct + '%';
  fill.style.background = cfg.fill.color;

  // Signals
  const signals = (state && state.signals) || [];
  const sec  = document.getElementById('signals-section');
  const list = document.getElementById('signals-list');
  const about = document.getElementById('about-section');

  if (signals.length > 0) {
    sec.style.display  = 'block';
    about.style.display = 'none';
    list.innerHTML = signals.map(s => `
      <div class="signal-item">
        <div class="sig-icon">⚡</div>
        <div class="sig-body">
          <div class="sig-label">${esc(s.label)}</div>
          ${s.detail ? `<div class="sig-detail">${esc(s.detail)}</div>` : ''}
        </div>
        <div class="sig-weight">+${s.weight}</div>
      </div>
    `).join('');
  } else {
    sec.style.display  = 'none';
    about.style.display = 'block';
  }
}

function esc(s) {
  const d = document.createElement('div');
  d.textContent = String(s || '');
  return d.innerHTML;
}

// Ask background.js for the current tab's state
chrome.runtime.sendMessage({ type: 'get-tab-state' }, (state) => {
  render(state);
});

// Also listen for live updates while the popup is open
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'risk-update') render(msg);
});
