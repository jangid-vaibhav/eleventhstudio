// Light (default) / dark / follow the device. The first paint is handled by the script in index.html.
const KEY = 'sb.theme';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

export const getTheme = () => localStorage.getItem(KEY) || 'light';

export function applyTheme(choice = getTheme()) {
  const dark = choice === 'dark' || (choice === 'system' && media().matches);
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#161719' : '#ffffff');
  return dark;
}

export function setTheme(choice) {
  if (choice === 'light') localStorage.removeItem(KEY); // light is the default
  else localStorage.setItem(KEY, choice);
  applyTheme(choice);
}

/** Re-apply when the device switches between light and dark (only matters for 'system'). */
export function watchSystemTheme(onChange) {
  const m = media();
  const fn = () => { if (getTheme() === 'system') { applyTheme('system'); onChange?.(); } };
  m.addEventListener('change', fn);
  return () => m.removeEventListener('change', fn);
}
