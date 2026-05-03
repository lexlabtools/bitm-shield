/**
 * injected.js — runs in the PAGE WORLD (main execution context).
 *
 * Content scripts live in an isolated world and cannot see page globals like
 * window.RFB or intercept the page's WebSocket constructor. This file is
 * loaded via a <script> tag injected by content.js so it runs in the same
 * JavaScript context as the page — giving us direct access to everything.
 *
 * What this does:
 *   1. Patches window.WebSocket to intercept every connection the page makes.
 *   2. Reads each WebSocket's first server message and checks for the RFB
 *      protocol handshake ("RFB 003.xxx\n") that noVNC sends immediately.
 *   3. Scans window globals and DOM for noVNC fingerprints.
 *   4. Dispatches CustomEvents on window so content.js can hear them across
 *      the world boundary.
 *
 * Communication channel: window CustomEvent "__bitm_shield__" with a
 * {type, ...detail} payload. content.js listens and aggregates signals.
 */

(function () {
  'use strict';

  if (window.__BITM_INJECTED__) return;
  Object.defineProperty(window, '__BITM_INJECTED__', { value: true, writable: false });

  // ── Dispatch helper ────────────────────────────────────────────────────────

  function emit(type, detail) {
    window.dispatchEvent(new CustomEvent('__bitm_shield__', {
      detail: { type, ts: Date.now(), ...detail },
    }));
  }

  // ── noVNC global + DOM fingerprinting ─────────────────────────────────────
  // noVNC exposes these globals when its core.js bundle loads.
  // The DOM IDs and class names are stable across noVNC versions 1.x-4.x.

  const NOVNC_GLOBALS  = ['RFB', 'WebUtil', 'Keyboard', 'Mouse', 'Websock'];
  const NOVNC_IDS      = ['noVNC_canvas', 'noVNC_screen', 'noVNC_container',
                           'noVNC_connect_button', 'noVNC_status'];
  const NOVNC_CLASSES  = ['.noVNC_container', '.noVNC_canvas', '.noVNC_screen'];
  const NOVNC_ATTRS    = ['data-novnc', 'data-rfb-version'];

  function scanNoVnc() {
    const found = [];

    for (const g of NOVNC_GLOBALS)
      if (typeof window[g] !== 'undefined') found.push('window.' + g);

    for (const id of NOVNC_IDS)
      if (document.getElementById(id)) found.push('#' + id);

    for (const sel of NOVNC_CLASSES)
      if (document.querySelector(sel)) found.push(sel);

    for (const attr of NOVNC_ATTRS)
      if (document.querySelector('[' + attr + ']')) found.push('[' + attr + ']');

    // Check script src tags for novnc bundle paths
    const scripts = Array.from(document.querySelectorAll('script[src]'));
    for (const s of scripts) {
      if (/novnc|rfb\.js|websockify/i.test(s.src)) {
        found.push('script:' + s.src.split('/').pop());
      }
    }

    if (found.length > 0) {
      emit('novnc-detected', { signals: found });
    }
  }

  // Run immediately and re-check after the DOM settles
  scanNoVnc();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scanNoVnc, { once: true });
  }

  // MutationObserver so we catch dynamically loaded noVNC (most common case —
  // the lure page loads synchronously, then noVNC JS is injected/executed)
  const mo = new MutationObserver(scanNoVnc);
  mo.observe(document.documentElement, { childList: true, subtree: true });

  // ── WebSocket patching ─────────────────────────────────────────────────────

  const OriginalWebSocket = window.WebSocket;
  if (!OriginalWebSocket) return; // very old/restricted browser

  function BitMWebSocket(url, protocols) {
    // Construct the real WebSocket first so connection is not delayed
    const ws = protocols !== undefined
      ? new OriginalWebSocket(url, protocols)
      : new OriginalWebSocket(url);

    const urlStr = String(url);
    emit('ws-opened', { url: urlStr });

    // ── RFB handshake detection ──────────────────────────────────────────────
    // The VNC server's very first message is its protocol version string.
    // Format: "RFB 003.008\n" (exactly 12 bytes).
    // noVNC/websockify wraps the TCP stream in WebSocket frames, so the
    // browser sees this as the first message event.

    let handshakeChecked = false;

    function checkForRfb(data) {
      if (handshakeChecked) return;

      let text = null;
      try {
        if (typeof data === 'string') {
          text = data;
        } else if (data instanceof ArrayBuffer) {
          text = new TextDecoder('utf-8', { fatal: false })
            .decode(new Uint8Array(data).subarray(0, 32));
        } else if (data instanceof Blob) {
          // Blobs need async read — use FileReader
          const fr = new FileReader();
          fr.onload = () => {
            const t = new TextDecoder('utf-8', { fatal: false })
              .decode(new Uint8Array(fr.result).subarray(0, 32));
            if (isRfbHandshake(t)) {
              handshakeChecked = true;
              emit('rfb-handshake', { url: urlStr, handshake: t.trim() });
            }
          };
          fr.readAsArrayBuffer(data);
          return;
        }
      } catch (_) { return; }

      if (text && isRfbHandshake(text)) {
        handshakeChecked = true;
        emit('rfb-handshake', { url: urlStr, handshake: text.trim() });
      }
    }

    ws.addEventListener('message', function rfbListener(evt) {
      checkForRfb(evt.data);
      if (handshakeChecked) {
        ws.removeEventListener('message', rfbListener);
      }
    });

    ws.addEventListener('close', () => emit('ws-closed', { url: urlStr }));
    ws.addEventListener('error', () => emit('ws-error',  { url: urlStr }));

    return ws;
  }

  function isRfbHandshake(text) {
    return /^RFB \d{3}\.\d{3}\n/.test(text);
  }

  // Copy prototype chain and static constants so instanceof checks still work
  BitMWebSocket.prototype = OriginalWebSocket.prototype;
  Object.setPrototypeOf(BitMWebSocket, OriginalWebSocket);
  ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'].forEach(k => {
    BitMWebSocket[k] = OriginalWebSocket[k];
  });

  try {
    window.WebSocket = BitMWebSocket;
  } catch (_) {
    // Frozen globals in some sandboxed contexts — degrade silently
  }

})();
