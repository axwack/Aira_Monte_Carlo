/**
 * Theme initialisation — runs once at app start.
 * Reads `?theme=brand` or localStorage.theme and sets [data-theme] on <html>.
 * No React dependency; safe to import from index.js before render.
 */
export function initTheme() {
  const html = document.documentElement;
  const params = new URLSearchParams(window.location.search);
  const urlTheme = params.get('theme');
  const stored = localStorage.getItem('theme');
  const theme = urlTheme || stored || 'default';
  html.setAttribute('data-theme', theme);
}

export function setTheme(theme) {
  const html = document.documentElement;
  html.setAttribute('data-theme', theme);
  localStorage.setItem('theme', theme);
}
