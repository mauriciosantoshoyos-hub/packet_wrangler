import { app } from './state.svelte.js';

/**
 * Attachment (`{@attach tip(text)}`): show text as a tooltip on hover or
 * keyboard focus, unless tooltips are turned off in Settings.
 * @param {string} text What the tooltip says; empty shows nothing.
 * @returns {(node: Element) => () => void} The attachment.
 */
export function tip(text) {
  return (node) => {
    let el = null;
    const show = () => {
      if (!app.ui.tooltips || !text) return;
      el = document.createElement('div');
      el.className = 'tooltip';
      el.setAttribute('role', 'tooltip');
      el.textContent = text;
      document.body.appendChild(el);
      const r = node.getBoundingClientRect();
      const w = el.offsetWidth, h = el.offsetHeight;
      const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8);
      let top = r.bottom + 8;
      if (top + h > innerHeight - 8) top = r.top - h - 8;
      el.style.left = left + 'px';
      el.style.top = top + 'px';
    };
    const hide = () => { el?.remove(); el = null; };
    const events = [['mouseenter', show], ['mouseleave', hide], ['focus', show], ['blur', hide], ['click', hide]];
    for (const [e, f] of events) node.addEventListener(e, f);
    return () => {
      hide();
      for (const [e, f] of events) node.removeEventListener(e, f);
    };
  };
}
