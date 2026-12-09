// P2-R1: the editor's first script. A logged-out visitor is sent to the
// website's log-in page and the editor never starts.
// Studio M3: opened by the Studio shell (/editor/?video=<id>) the editor asks the Core instead
// (src/studio-mode/start.ts); without that address it starts exactly as before.
import { loginUrl, signedInUserId } from './auth-gate';
import { readStudioParams } from './studio-mode/params';
// The editor's styles load with this first script (as they did before the
// login check), so the page is styled from its first paint.
import './style.css';

let storage: Storage | null = null;
try {
  storage = window.localStorage;
} catch {
  storage = null;
}
const studio = readStudioParams(location.search);
if (studio && studio.editor !== 'video')
  void import('./studio-mode/editor-kinds').then((m) =>
    m.showComingSoon(studio.editor),
  );
else if (studio)
  void import('./studio-mode/start').then(async (m) => {
    if (await m.startStudioMode(studio)) await import('./main');
  });
else if (signedInUserId(storage)) void import('./main');
else location.replace(loginUrl(location.pathname + location.search));
