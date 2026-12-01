/* Device-local presentation only. Never reads member records or frame storage. */
(function () {
  'use strict';
  const key = 'rally-one:appearance:v1';
  const valid = value => ['system', 'light', 'dark'].includes(value);
  let preference = null, media;
  try {
    const saved = localStorage.getItem(key);
    if (valid(saved)) preference = saved;
  } catch {}
  try { media = matchMedia('(prefers-color-scheme: dark)'); } catch {}
  const resolved = () => preference === 'system' ? (media?.matches ? 'dark' : 'light') : preference;

  function applyDocument(doc) {
    if (!doc?.documentElement) return;
    const value = resolved();
    if (value) doc.documentElement.dataset.rallyAppearance = value;
    else delete doc.documentElement.dataset.rallyAppearance;
    const meta = doc.querySelector('meta[name=theme-color]');
    if (meta) meta.content = value === 'light' ? '#f7efe4' : value === 'dark' ? '#191a1b' : '#202124';
  }
  function apply() {
    applyDocument(document);
    for (const frame of document.querySelectorAll('#premium-connect')) {
      try { applyDocument(frame.contentDocument); } catch {}
    }
    window.dispatchEvent(new Event('rally-appearance-change'));
  }
  function set(value) {
    if (!valid(value)) return false;
    try { localStorage.setItem(key, value); } catch { return false; }
    preference = value;
    apply();
    return true;
  }
  window.RallyAppearance = Object.freeze({ get: () => preference, set, applyDocument });

  function syncControls() {
    for (const input of document.querySelectorAll('[name=appearance]')) input.checked = input.value === preference;
    const note = document.getElementById('appearance-status');
    if (note) {
      const text = preference
        ? 'Appearance: ' + preference + '. Saved on this device.'
        : 'Current demo appearance · choose a preference to change it.';
      if (note.textContent !== text) note.textContent = text;
    }
  }
  document.addEventListener('DOMContentLoaded', syncControls);
  window.addEventListener('rally-appearance-change', syncControls);
  document.addEventListener('change', event => {
    if (event.target.matches?.('[name=appearance]')) {
      const ok = set(event.target.value);
      syncControls();
      document.getElementById('appearance-status').textContent = ok
        ? 'Appearance saved on this device.'
        : 'Appearance could not be saved. Previous preference preserved.';
    }
  });
  applyDocument(document);
  media?.addEventListener?.('change', () => { if (preference === 'system') apply(); });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      preference = valid(event.newValue) ? event.newValue : null;
      apply();
    }
  });
  document.addEventListener('load', event => {
    if (event.target?.id === 'premium-connect') applyDocument(event.target.contentDocument);
  }, true);
})();
