/* Touch input only: a floating joystick and a dash button. main.js merges it with the keyboard. */
(function (CS) {
  const $ = id => document.getElementById(id);
  const T = CS.touch = { x: 0, y: 0, active: matchMedia('(pointer: coarse)').matches };
  let id = null, ox = 0, oy = 0;
  const RADIUS = 48;

  function release() {
    id = null; T.x = T.y = 0;
    const s = $('stick');
    s.style.left = s.style.top = ''; s.classList.remove('held');
    s.firstElementChild.style.transform = '';
  }
  function move(e) {
    if (e.pointerId !== id) return;
    const dx = e.clientX - ox, dy = e.clientY - oy, d = Math.hypot(dx, dy) || 1, k = Math.min(d, RADIUS) / d;
    $('stick').firstElementChild.style.transform = 'translate(' + dx * k + 'px,' + dy * k + 'px)';
    const power = d < 8 ? 0 : Math.min(1, (d - 8) / 30);
    T.x = dx / d * power; T.y = dy / d * power;
  }

  T.init = dash => {
    const zone = $('zone'), btn = $('dashBtn');
    zone.addEventListener('pointerdown', e => {
      if (id !== null) return;
      e.preventDefault();
      id = e.pointerId; ox = e.clientX; oy = e.clientY;
      zone.setPointerCapture(id);
      const s = $('stick'), r = zone.getBoundingClientRect();
      s.style.left = ox - r.left - s.offsetWidth / 2 + 'px';
      s.style.top = oy - r.top - s.offsetHeight / 2 + 'px';
      s.classList.add('held');
    });
    zone.addEventListener('pointermove', move);
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'])
      zone.addEventListener(n, e => { if (e.pointerId === id) release(); });
    btn.addEventListener('pointerdown', e => { e.preventDefault(); dash(); });
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') T.active = true; }, true);
    addEventListener('blur', release);
    for (const n of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(n, e => e.preventDefault());
  };
  T.sync = running => {
    const show = running && T.active;
    $('touch').hidden = !show;
    document.body.classList.toggle('touch', T.active);
    if (!show && id !== null) release();
  };
})(window.CS);
