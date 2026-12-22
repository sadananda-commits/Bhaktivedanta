export function copyLink(url, flash) {
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(flash).catch(() => window.prompt('Copy this link:', url));
  else window.prompt('Copy this link:', url);
}
