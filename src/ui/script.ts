// ABOUTME: Browser-side helpers shared by the webviews: toggle switch, icons, sizes, JSON colours.
// ABOUTME: Each panel inlines this string into its nonce-guarded script, before its own code.

export const baseScript = /* js */ `
  const ICON_CLOSE = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';

  const ICON_CHECK = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.5 3.5L13 4.5"/></svg>';

  function formatBytes(bytes) {
    if (bytes < 1024) { return bytes + ' B'; }
    if (bytes < 1024 * 1024) { return (bytes / 1024).toFixed(1) + ' KB'; }
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function toggle(checked, title, onChange) {
    const label = document.createElement('label');
    label.className = 'switch';
    label.title = title;
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = checked;
    box.addEventListener('change', () => onChange(box.checked));
    const slider = document.createElement('span');
    slider.className = 'slider';
    label.appendChild(box);
    label.appendChild(slider);
    return label;
  }

  function colourJson(text) {
    const all = document.createElement('span');
    all.className = 'json';
    const pattern = /("(?:\\\\.|[^"\\\\])*"\\s*:)|("(?:\\\\.|[^"\\\\])*")|(-?\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?)|(true|false|null)/g;
    let last = 0;
    let m;
    while ((m = pattern.exec(text)) !== null) {
      if (m.index > last) { all.appendChild(document.createTextNode(text.slice(last, m.index))); }
      const span = document.createElement('span');
      span.className = m[1] ? 'k-json' : m[2] ? 's-json' : m[3] ? 'n-json' : 'b-json';
      span.textContent = m[0];
      all.appendChild(span);
      last = pattern.lastIndex;
    }
    all.appendChild(document.createTextNode(text.slice(last)));
    return all;
  }
`;
