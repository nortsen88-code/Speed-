/* Boot, canvas sizing, input and the frame loop. */
(function (CS) {
  const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
  const keys = new Set();
  let mouse = null, scale = 2, vw = 640, vh = 360, last = 0, paused = false;
  const main = CS.main = { game: null };
  const backdrop = new CS.Game({ seed: 7 });

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    /* Phones: fit 240 world pixels across the short side. Larger screens keep the desktop framing. */
    scale = Math.min(w, h) < 600 ? Math.max(1, Math.min(w, h) / 240) : Math.max(1, Math.min(w / 260, Math.max(w / 520, h / 380)));
    vw = canvas.width = Math.ceil(w / scale);
    vh = canvas.height = Math.ceil(h / scale);
  }
  function applySettings() { document.getElementById('crt').hidden = !CS.storage.data.settings.crt; }

  function start() {
    CS.ui.reset(); keys.clear(); mouse = null; paused = false;
    main.game = new CS.Game({ char: CS.storage.data.last.char });
  }
  function setPaused(v) {
    const g = main.game;
    if (!g || g.over || g.state !== (v ? 'running' : 'paused')) return;
    paused = v; g.state = v ? 'paused' : 'running';
    keys.clear(); mouse = null;
    if (v) CS.ui.pause(g); else CS.ui.close();
  }

  function axis(neg, pos) { return (pos.some(k => keys.has(k)) ? 1 : 0) - (neg.some(k => keys.has(k)) ? 1 : 0); }
  /* e.code is positional, so WASD also covers ZQSD on AZERTY keyboards. */
  function input() {
    const g = main.game;
    const t = CS.touch;
    return {
      x: t.x || axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']),
      y: t.y || axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']),
      aim: mouse && g.cam ? { x: mouse.x / scale + g.cam.x, y: mouse.y / scale + g.cam.y } : null
    };
  }

  addEventListener('keydown', e => {
    const g = main.game, c = e.code;
    if (!g) return;
    if (c === 'Escape' || c === 'KeyP') { if (!e.repeat) setPaused(!paused); return; }
    if (c === 'KeyB' && !e.repeat) { if (g.state === 'running') setPaused(true); if (g.state === 'paused') CS.ui.build(g); return; }
    if (g.state === 'levelup') {
      const m = /^(?:Digit|Numpad)([123])$/.exec(c);
      if (m && !e.repeat) g.choose(m[1] - 1);
      return;
    }
    if (g.state === 'event') {
      const m = /^(?:Digit|Numpad)([123])$/.exec(c);
      if (m && !e.repeat && performance.now() - CS.ui.openedAt > 350) CS.events.choose(g, m[1] - 1);
      return;
    }
    if (g.state !== 'running' || g.over) return;
    if (/^(Arrow|Space)/.test(c)) e.preventDefault();
    keys.add(c);
    if ((c === 'Space' || c.startsWith('Shift')) && !e.repeat) { const i = input(); g.player.dash(i.x, i.y); }
  });
  addEventListener('keyup', e => keys.delete(e.code));
  canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY }; });
  addEventListener('pointermove', e => { if (mouse && e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY }; });
  addEventListener('pointerup', () => { mouse = null; });
  addEventListener('blur', () => { keys.clear(); mouse = null; setPaused(true); });
  addEventListener('resize', resize);
  if (window.visualViewport) visualViewport.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });
  CS.touch.init(() => { const g = main.game; if (g && g.state === 'running' && !g.over) { const i = input(); g.player.dash(i.x, i.y); } });

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const [act, arg] = b.dataset.act.split(':');
    b.blur();
    if (act === 'start') start();
    else if (act === 'chars') CS.ui.characters();
    else if (act === 'char') { CS.storage.data.last.char = arg; CS.storage.save(); start(); }
    else if (act === 'menu') { main.game = null; paused = false; CS.ui.menu(); }
    else if (act === 'pause') setPaused(true);
    else if (act === 'resume') setPaused(false);
    else if (act === 'pick') { if (performance.now() - CS.ui.openedAt > 350) main.game.choose(Number(arg)); }
    else if (act === 'build') CS.ui.build(main.game);
    else if (act === 'ev') { if (performance.now() - CS.ui.openedAt > 350) CS.events.choose(main.game, Number(arg)); }
    else if (act === 'drawer') CS.ui.drawer();
    else if (act === 'wear') { CS.storage.data.equipped.hat = arg; CS.storage.save(); CS.ui.drawer(); }
    else if (act === 'records') CS.ui.records();
    else if (act === 'settings') CS.ui.settings();
    else if (act === 'back') { if (paused) CS.ui.pause(main.game); else { main.game = null; CS.ui.menu(); } }
    else if (act === 'set') {
      const o = CS.storage.data.settings;
      o[arg] = !o[arg]; CS.storage.save(); applySettings(); CS.ui.settings();
    }
  });

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const g = main.game;
    CS.touch.sync(!!g && g.state === 'running' && !g.over);
    if (g) {
      g.viewPad = CS.touch.active ? 60 : 0;
      g.update(dt, input());
      g.render(ctx, vw, vh);
      CS.ui.hud(g);
    } else backdrop.render(ctx, vw, vh); /* the office, idle behind the menus */
    requestAnimationFrame(frame);
  }

  resize(); applySettings(); CS.ui.menu();
  requestAnimationFrame(frame);
})(window.CS);
