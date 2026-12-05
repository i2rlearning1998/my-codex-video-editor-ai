// SPIKE ONLY (branch spike-mouse): an in-page "performer" that animates a ghost
// cursor and drives the editor's REAL UI paths (pointer events for the drag
// controller, input/change for sliders). No product code; nothing here is
// imported by the app. Injected by the spike spec with addInitScript.
(() => {
  const state = { speed: 1, skip: false, log: [] };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  let cur = null;
  let pos = { x: 40, y: 40 };
  const ensure = () => {
    if (cur || state.skip) return;
    cur = document.createElement('div');
    cur.id = 'spike-cursor';
    cur.style.cssText =
      'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;' +
      'transition:none;will-change:transform;';
    cur.innerHTML =
      '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M3 2l7 19 3-8 8-3z" fill="#7c5cff" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>' +
      '<span id="spike-tag" style="position:absolute;left:20px;top:20px;background:#7c5cff;color:#fff;font:600 11px system-ui;padding:2px 7px;border-radius:9px;white-space:nowrap">Agent 1</span>';
    document.body.append(cur);
    place(pos.x, pos.y);
  };
  const place = (x, y) => {
    pos = { x, y };
    if (cur) cur.style.transform = `translate(${x}px,${y}px)`;
  };
  const ms = (n) => (state.skip ? 0 : n * state.speed);
  const ripple = (x, y) => {
    if (state.skip) return;
    const r = document.createElement('div');
    r.style.cssText = `position:fixed;left:${x - 14}px;top:${y - 14}px;width:28px;height:28px;border-radius:50%;border:2px solid #7c5cff;z-index:2147483646;pointer-events:none;transition:transform .35s,opacity .35s;`;
    document.body.append(r);
    requestAnimationFrame(() => {
      r.style.transform = 'scale(1.8)';
      r.style.opacity = '0';
    });
    setTimeout(() => r.remove(), 400);
  };
  // Move the cursor with easing; returns the real elapsed time.
  const moveTo = async (x, y, dur, onStep) => {
    ensure();
    const d = ms(dur);
    const x0 = pos.x,
      y0 = pos.y;
    if (d <= 0) {
      place(x, y);
      onStep?.(x, y, 1);
      return;
    }
    const t0 = performance.now();
    await new Promise((res) => {
      const f = (now) => {
        const t = Math.min(1, (now - t0) / d);
        const e = ease(t);
        const nx = x0 + (x - x0) * e,
          ny = y0 + (y - y0) * e;
        place(nx, ny);
        onStep?.(nx, ny, t);
        t < 1 ? requestAnimationFrame(f) : res();
      };
      requestAnimationFrame(f);
    });
  };
  const centre = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  };
  const ptr = (type, x, y, extra = {}) => {
    const target = document.elementFromPoint(x, y) || document.body;
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        clientX: x,
        clientY: y,
        pointerId: 7,
        pointerType: 'mouse',
        isPrimary: true,
        button: 0,
        buttons: type === 'pointerup' ? 0 : 1,
        ...extra,
      }),
    );
  };
  const tag = (text) => {
    const t = document.getElementById('spike-tag');
    if (t) t.textContent = text;
  };
  const time = async (name, fn) => {
    const t0 = performance.now();
    await fn();
    const dt = Math.round(performance.now() - t0);
    state.log.push({ name, ms: dt });
    return dt;
  };

  window.__perf = {
    state,
    sleep,
    setSkip: (v) => (state.skip = !!v),
    setSpeed: (v) => (state.speed = v),
    tag,
    log: () => state.log,
    clearLog: () => (state.log = []),
    // Click an element (e.g. a rail category) with the ghost cursor.
    async click(el) {
      const c = centre(el);
      await moveTo(c.x, c.y, 500);
      ripple(c.x, c.y);
      await sleep(ms(120));
      el.click();
      await sleep(ms(80));
    },
    // Library card -> point (timeline lane / canvas): the real drag path.
    async dragTo(from, to, opts = {}) {
      const a = centre(from);
      await moveTo(a.x, a.y, opts.approach ?? 600);
      ripple(a.x, a.y);
      await sleep(ms(150));
      ptr('pointerdown', a.x, a.y);
      await moveTo(to.x, to.y, opts.carry ?? 800, (x, y) => ptr('pointermove', x, y));
      await sleep(ms(120));
      ptr('pointerup', to.x, to.y);
      ripple(to.x, to.y);
      await sleep(ms(60));
    },
    // Slider: cursor to the thumb, then values stream in `input` events and
    // one `change` at the end (exactly what a real drag produces).
    async slide(range, value, opts = {}) {
      const r = range.getBoundingClientRect();
      const min = Number(range.min),
        max = Number(range.max);
      const frac = (v) => (v - min) / (max - min || 1);
      const thumb = { x: r.x + r.width * frac(Number(range.value)), y: r.y + r.height / 2 };
      await moveTo(thumb.x, thumb.y, opts.approach ?? 500);
      ripple(thumb.x, thumb.y);
      await sleep(ms(100));
      const from = Number(range.value);
      const dest = { x: r.x + r.width * frac(value), y: thumb.y };
      await moveTo(dest.x, dest.y, opts.carry ?? 700, (x, y, t) => {
        range.value = String(from + (value - from) * ease(t));
        range.dispatchEvent(new Event('input', { bubbles: true }));
      });
      range.value = String(value);
      range.dispatchEvent(new Event('input', { bubbles: true }));
      range.dispatchEvent(new Event('change', { bubbles: true }));
      await sleep(ms(60));
    },
    time,
    // "Writing" overlay: no mouse; a card streams text like the AI writing.
    async writing(label, text, cps = 220) {
      if (state.skip) return;
      const box = document.createElement('div');
      box.id = 'spike-writing';
      box.style.cssText =
        'position:fixed;right:24px;bottom:24px;width:420px;max-height:240px;overflow:hidden;z-index:2147483645;background:#14141c;color:#cfd2ff;border:1px solid #7c5cff;border-radius:12px;padding:12px 14px;font:12px/1.5 ui-monospace,monospace;box-shadow:0 8px 40px #0008';
      box.innerHTML = `<div style="font:600 12px system-ui;color:#fff;margin-bottom:6px">${label}</div><pre style="margin:0;white-space:pre-wrap"></pre>`;
      document.body.append(box);
      const pre = box.querySelector('pre');
      const per = 1000 / cps;
      for (let i = 0; i < text.length; i += 4) {
        pre.textContent = text.slice(0, i + 4);
        await sleep(per * 4 * state.speed);
      }
      await sleep(ms(200));
      box.remove();
    },
  };
})();
