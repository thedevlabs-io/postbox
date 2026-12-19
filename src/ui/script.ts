// ABOUTME: Browser-side helpers shared by the webviews: the toggle switch and JSON colouring.
// ABOUTME: Each panel inlines this string into its nonce-guarded script, before its own code.

export const baseScript = /* js */ `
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
    const frag = document.createDocumentFragment();
    const pattern = /("(?:\\\\.|[^"\\\\])*"\\s*:)|("(?:\\\\.|[^"\\\\])*")|(-?\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?)|(true|false|null)/g;
    let last = 0;
    let m;
    while ((m = pattern.exec(text)) !== null) {
      if (m.index > last) { frag.appendChild(document.createTextNode(text.slice(last, m.index))); }
      const span = document.createElement('span');
      span.className = m[1] ? 'k-json' : m[2] ? 's-json' : m[3] ? 'n-json' : 'b-json';
      span.textContent = m[0];
      frag.appendChild(span);
      last = pattern.lastIndex;
    }
    frag.appendChild(document.createTextNode(text.slice(last)));
    return frag;
  }
`;
