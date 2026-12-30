// ABOUTME: The few line icons of the pages, as SVG text. The scripts of the pages use them too.
// ABOUTME: They take the colour of the text around them, and a button names itself beside them.

const icon = (size: number, box: number, width: number, paths: string): string =>
  `<svg viewBox="0 0 ${box} ${box}" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

const small = (paths: string): string => icon(16, 16, 1.3, paths);

export const ICONS = {
  close: small('<path d="M4 4l8 8M12 4l-8 8"/>'),
  more: small('<path d="M3.5 8h.01M8 8h.01M12.5 8h.01" stroke-width="2"/>'),
  plus: small('<path d="M8 3v10M3 8h10"/>'),
  chevron: small('<path d="M6 4l4 4-4 4"/>'),
  again: small('<path d="M13 8a5 5 0 1 1-1.6-3.7M13 2.5v2.8h-2.8"/>'),
  copy: small('<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5"/>'),
  save: small('<path d="M8 2.5v7.5M4.8 7L8 10.2 11.2 7M3 13.5h10"/>'),
  search: small('<circle cx="7" cy="7" r="4.2"/><path d="M10.2 10.2L13.5 13.5"/>'),
  wrap: small('<path d="M2.5 4h11M2.5 8h8.5a2.25 2.25 0 0 1 0 4.5H8.5M10 11l-1.5 1.5L10 14M2.5 12.5h3"/>'),
  beside: small('<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="M8 3v10"/>'),
  under: small('<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="M2.5 8h11"/>'),
  grow: small('<path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5L9.3 6.7M2.5 13.5l4.2-4.2"/>'),
  shrink: small('<path d="M13 6.5H9.5V3M3 9.5h3.5V13M9.5 6.5L13.5 2.5M6.5 9.5l-4 4"/>'),
  up: small('<path d="M4 10l4-4 4 4"/>'),
  down: small('<path d="M4 6l4 4 4-4"/>'),
  eye: icon(16, 24, 1.8, '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: icon(16, 24, 1.8, '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>'),
};
