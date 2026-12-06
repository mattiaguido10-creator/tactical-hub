// Runtime dark/light theme switch with localStorage persistence.
// The saved value is a plain string under `th_theme`, so the inline head
// script can restore it before the first paint and avoid a flash.

const STORAGE_KEY = 'th_theme';

const BUTTON_META = {
  dark: { label: 'Chiaro', icon: '#i-sun', title: 'Passa allo stile chiaro' },
  light: { label: 'Scuro', icon: '#i-moon', title: 'Passa allo stile scuro' },
};

export function currentTheme() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

function syncToggle(theme) {
  const button = document.getElementById('theme-toggle');
  const icon = document.querySelector('#theme-icon use');
  const text = document.getElementById('theme-text');
  const meta = BUTTON_META[theme] || BUTTON_META.dark;
  if (icon) icon.setAttribute('href', meta.icon);
  if (text) text.textContent = meta.label;
  if (button) {
    button.title = meta.title;
    button.setAttribute('aria-label', meta.title);
    button.dataset.theme = theme;
  }
}

export function applyTheme(theme, { persist = true } = {}) {
  const next = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch (err) {
      /* storage may be unavailable (private mode / file://) */
    }
  }
  syncToggle(next);
  return next;
}

export function toggleTheme() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  window.dispatchEvent(new CustomEvent('th:theme-change', { detail: { theme: next } }));
  return next;
}

export function initTheme() {
  let saved = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch (err) {
    /* ignore unavailable storage */
  }
  const theme = applyTheme(saved === 'light' ? 'light' : 'dark', { persist: false });
  document.getElementById('theme-toggle')?.addEventListener('click', toggleTheme);
  return theme;
}

export function themePalette() {
  const styles = getComputedStyle(document.documentElement);
  const read = (name, fallback) => styles.getPropertyValue(name).trim() || fallback;
  return {
    canvas: read('--canvas', '#181c24'),
    surface: read('--surface', '#202632'),
    ink: read('--ink', '#e2e8f0'),
    ink2: read('--ink-2', '#b6c2d2'),
    muted: read('--muted', '#8c9ab0'),
    redDeep: read('--red-deep', '#b9333f'),
    blueDeep: read('--blue-deep', '#2e59b8'),
    onAccent: read('--on-accent', '#f1f5f9'),
    bannerInk: read('--banner-ink', '#f1f5f9'),
    chartBg: read('--chart-bg', '#1b212c'),
    chartGrid: read('--chart-grid', 'rgba(226, 232, 240, 0.12)'),
    chartGridStrong: read('--chart-grid-strong', 'rgba(226, 232, 240, 0.26)'),
    chartSpoke: read('--chart-spoke', 'rgba(226, 232, 240, 0.10)'),
    chartValue: read('--chart-value', '#181c24'),
    compareA: read('--compare-a', '#c2453b'),
    compareASoft: read('--compare-a-soft', 'rgba(194, 69, 59, 0.16)'),
    compareB: read('--compare-b', '#5b7fa6'),
    compareBSoft: read('--compare-b-soft', 'rgba(91, 127, 166, 0.10)'),
    pitch: read('--pitch', '#162820'),
    pitchLines: read('--pitch-lines', 'rgba(226, 232, 240, 0.20)'),
    pitchArrow: read('--pitch-arrow', 'rgba(226, 232, 240, 0.38)'),
    pitchArrowActive: read('--pitch-arrow-active', '#dce4ef'),
    pitchFootnote: read('--pitch-footnote', 'rgba(226, 232, 240, 0.55)'),
    pitchZoneA: read('--pitch-zone-a', 'rgba(226, 232, 240, 0.04)'),
    pitchZoneB: read('--pitch-zone-b', 'rgba(226, 232, 240, 0.03)'),
    pitchZoneC: read('--pitch-zone-c', 'rgba(226, 232, 240, 0.02)'),
    pitchZoneTarget: read('--pitch-zone-target', 'rgba(209, 82, 92, 0.14)'),
    pitchZoneRule: read('--pitch-zone-rule', 'rgba(226, 232, 240, 0.28)'),
    pitchZoneInk: read('--pitch-zone-ink', 'rgba(226, 232, 240, 0.72)'),
    pinBg: read('--pin-bg', '#232b3a'),
    pinInk: read('--pin-ink', '#e2e8f0'),
    tagBg: read('--tag-bg', '#181e28'),
    tagInk: read('--tag-ink', '#e2e8f0'),
    tagBorder: read('--tag-border', 'rgba(226, 232, 240, 0.16)'),
  };
}
