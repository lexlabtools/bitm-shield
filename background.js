/**
 * background.js — MV3 service worker.
 *
 * Receives risk-update messages from content.js and updates the extension
 * badge to give the operator (or researcher) instant visual feedback on
 * every tab. Green shield = safe, amber = caution, red = danger.
 */

'use strict';

// Per-tab state: { level, score, signals, url }
const tabState = new Map();

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg.type !== 'risk-update') return;
  if (!sender.tab) return;

  const tid = sender.tab.id;
  tabState.set(tid, {
    level:   msg.level,
    score:   msg.score,
    signals: msg.signals || [],
    url:     msg.url || '',
    ts:      Date.now(),
  });

  updateBadge(tid, msg.level, msg.score);
});

// Clean up when a tab is closed
chrome.tabs.onRemoved.addListener(tid => tabState.delete(tid));

// When the active tab changes, update the badge to reflect that tab's state
chrome.tabs.onActivated.addListener(({ tabId }) => {
  const s = tabState.get(tabId);
  if (s) updateBadge(tabId, s.level, s.score);
  else    clearBadge(tabId);
});

function updateBadge(tabId, level, score) {
  const cfg = {
    safe:    { text: '',    color: '#22c55e', title: 'BitM Shield — Safe'          },
    caution: { text: '!',   color: '#f59e0b', title: `BitM Shield — Suspicious (${score})` },
    danger:  { text: '!!',  color: '#dc2626', title: `BitM Shield — ATTACK DETECTED (${score})` },
  }[level] || { text: '', color: '#6b7280', title: 'BitM Shield' };

  chrome.action.setBadgeText({ text: cfg.text, tabId });
  chrome.action.setBadgeBackgroundColor({ color: cfg.color, tabId });
  chrome.action.setTitle({ title: cfg.title, tabId });

  // Desktop notification on first danger detection for this tab URL
  if (level === 'danger') {
    const state = tabState.get(tabId);
    if (state && !state.notified) {
      state.notified = true;
      chrome.notifications.create(`bitm-alert-${tabId}`, {
        type:    'basic',
        iconUrl: 'icons/icon48.png',
        title:   '⚠ BitM Shield: Attack Detected',
        message: 'A Browser-in-the-Middle attack was detected on the active tab. Do not enter credentials.',
        priority: 2,
      });
    }
  }
}

function clearBadge(tabId) {
  chrome.action.setBadgeText({ text: '', tabId });
  chrome.action.setTitle({ title: 'BitM Shield', tabId });
}

// Allow popup.js to request the current tab's state
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type !== 'get-tab-state') return;
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    if (!tab) { sendResponse(null); return; }
    sendResponse(tabState.get(tab.id) || null);
  });
  return true; // keep channel open for async sendResponse
});
