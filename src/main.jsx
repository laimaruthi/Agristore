import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
// Inter, bundled — this is an offline-first desktop app, so the typeface has
// to ship with it. Latin subset only, and only the four weights the UI uses.
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

// ── Hand over from the boot splash ────────────────────────────────────────────
// index.html paints a splash on the browser's first frame, before any of this
// bundle has run. Removing it is done here rather than from a component so the
// hand-off can be tied to React having actually PAINTED: a double
// requestAnimationFrame fires after the first commit is on screen, so the
// splash never lifts to reveal a blank frame underneath.
//
// But rAF is an OPTIMISATION here, never the guarantee. It does not fire at
// all while the window is hidden, minimised or fully occluded — and an app
// launched behind another window would then come back to a "Starting up…"
// screen covering everything, for good. The timer below is what actually
// guarantees dismissal; whichever fires first wins, and the second is a no-op.
const boot = document.getElementById('boot');
if (boot) {
  const drop = () => {
    boot.removeEventListener('transitionend', drop);
    boot.remove();
  };
  const dismiss = () => {
    if (!boot.isConnected || boot.classList.contains('boot-done')) return;
    boot.classList.add('boot-done');
    // The fade is 350ms. transitionend is itself unreliable on a window that
    // is not compositing, so it too gets a timer behind it.
    boot.addEventListener('transitionend', drop, { once: true });
    setTimeout(drop, 800);
  };

  requestAnimationFrame(() => requestAnimationFrame(dismiss));
  setTimeout(dismiss, 1500);
}
