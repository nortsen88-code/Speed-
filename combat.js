/* Damage resolution, the auto-weapons, projectiles, hazard zones and effects. */
(function (CS) {
  const TAU = Math.PI * 2;

  function nearest(g, x, y, range, skip) {
    let best = null, bd = range * range;
    for (const e of g.enemies) {
      if (e.dead || e.ally || (skip && skip.has(e))) continue;
      const dx = e.x - x, dy = e.y - y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  /* The single route by which the player's side hurts anything. */
  function hit(g, e, base, source, o) {
    if (!e || e.dead || e.ally || g.over) return 0;
    o = o || {};
    const s = g.player.stats;
    const crit = !o.noCrit && g.rng() < s.crit;
    let dmg = base * s.damage * (g.player.buffs.rage ? 1.4 : 1) * (crit ? s.critMult : 1);
    dmg *= 1 + 0.05 * Math.floor((g.player.planT || 0) / 20); /* Five-Year Plan */
    if (e.marked > 0) dmg *= 1.35;
    if (e.armor) dmg *= 1 - e.armor;
    const dealt = Math.min(dmg, Math.max(0, e.hp));
    e.hp -= dmg;
    e.flash = 0.09;
    g.run.damage += dealt;
    g.run.damageBy[source] = (g.run.damageBy[source] || 0) + dealt;
    if (o.knock && !e.boss) {
      const dx = o.kx !== undefined ? o.kx : e.x - g.player.x, dy = o.ky !== undefined ? o.ky : e.y - g.player.y;
      const d = Math.hypot(dx, dy) || 1;
      e.kx += dx / d * o.knock / e.mass; e.ky += dy / d * o.knock / e.mass;
    }
    if (s.slowHit && !o.noSlow) { e.slowT = 1.3; e.slow = Math.min(e.boss ? 0.25 : 0.7, s.slowHit); }
    if (g.settings.numbers && (crit || !o.quiet) && g.texts.length < 60)
      g.text(e.x + (g.rng() - 0.5) * 8, e.y - e.r - 4, Math.max(1, Math.round(dmg)), crit ? '#ffd84a' : '#f4f1ff', crit ? 0.7 : 0.45);
    if (CS.onHit) CS.onHit(g, e, crit, source);
    if (e.hp <= 0) g.killEnemy(e, source);
    else CS.sfx('hit');
    return dealt;
  }

  function explode(g, x, y, radius, base, source, color) {
    g.ring(x, y, radius, color || '#ff8a2a');
    for (let i = 0; i < 10; i++) {
      const a = g.rng() * TAU, v = 40 + g.rng() * 90;
      g.particle(x, y, color || '#ff8a2a', Math.cos(a) * v, Math.sin(a) * v, 0.35, 3);
    }
    g.shake(2.5);
    CS.sfx('boom');
    const list = g.enemies.slice();
    for (const e of list) {
      const dx = e.x - x, dy = e.y - y, rr = radius + e.r;
      if (dx * dx + dy * dy <= rr * rr) hit(g, e, base, source, { knock: 150, kx: dx, ky: dy });
    }
  }

  function addProj(g, p) {
    p.hit = p.hit || new Set();
    g.projs.push(p);
    return p;
  }

  function aimAt(g, range) {
    const p = g.player;
    if (g.input.aim) return Math.atan2(g.input.aim.y - p.y, g.input.aim.x - p.x);
    const t = nearest(g, p.x, p.y, range);
    return t ? Math.atan2(t.y - p.y, t.x - p.x) : null;
  }

  /* Each weapon: cd = seconds between attacks; fire() returns false when there is nothing to attack. */
  const WEAPONS = {
    stapler: {
      name: 'Industrial Stapler', cd: 0.4,
      fire(g) {
        const p = g.player, s = p.stats;
        const a = aimAt(g, 210 * Math.sqrt(s.area));
        if (a === null) return false;
        const n = 1 + s.projectiles;
        for (let i = 0; i < n; i++) {
          const an = a + (i - (n - 1) / 2) * 0.15;
          addProj(g, { kind: 'staple', x: p.x, y: p.y, vx: Math.cos(an) * 330, vy: Math.sin(an) * 330,
            r: 3 * Math.sqrt(s.area), dmg: 11, pierce: s.pierce, bounce: s.bounce, life: 0.8, source: 'Industrial Stapler' });
        }
        CS.sfx('shoot');
        return true;
      }
    },
    mop: {
      name: 'Regulation Mop', cd: 0.72,
      fire(g) {
        const p = g.player, s = p.stats;
        const reach = 50 * s.area * s.size;
        const a = aimAt(g, reach + 26);
        if (a === null) return false;
        const n = 1 + s.projectiles, arc = 2.3;
        for (let i = 0; i < n; i++) {
          const an = a + i * TAU / n;
          g.fx.push({ kind: 'slash', x: p.x, y: p.y, a: an, arc, r: reach, t: 0, dur: 0.18, follow: true });
          for (const e of g.enemies.slice()) {
            const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
            if (d > reach + e.r) continue;
            let diff = Math.abs(Math.atan2(dy, dx) - an) % TAU;
            if (diff > Math.PI) diff = TAU - diff;
            if (diff <= arc / 2 || d < e.r + p.r + 4) hit(g, e, 24 + s.pierce * 5, 'Regulation Mop', { knock: 190 });
          }
          /* The mop also swats incoming projectiles. */
          for (const sh of g.shots) {
            const dx = sh.x - p.x, dy = sh.y - p.y;
            let diff = Math.abs(Math.atan2(dy, dx) - an) % TAU;
            if (diff > Math.PI) diff = TAU - diff;
            if (Math.hypot(dx, dy) < reach && diff <= arc / 2) sh.life = 0;
          }
        }
        CS.sfx('swing');
        return true;
      }
    },
    invoice: {
      name: 'Returning Invoices', cd: 0.95,
      fire(g) {
        const p = g.player, s = p.stats;
        const a = aimAt(g, 170 * s.area);
        if (a === null) return false;
        const n = 1 + s.projectiles;
        for (let i = 0; i < n; i++) {
          const an = a + (i - (n - 1) / 2) * 0.45;
          const v = 290 * Math.sqrt(s.area);
          addProj(g, { kind: 'invoice', x: p.x, y: p.y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, ax: -Math.cos(an) * 520,
            ay: -Math.sin(an) * 520, r: 6 * Math.sqrt(s.area), dmg: 13 + s.pierce * 3, pierce: 999, bounce: 0, life: 2.4,
            back: false, spin: 0, source: 'Returning Invoices' });
        }
        CS.sfx('shoot');
        return true;
      }
    },
    binders: {
      name: 'Policy Binders', cd: 0,
      tick(g, w, dt) {
        const p = g.player, s = p.stats;
        const n = 2 + s.projectiles, rad = 36 * s.area * s.size;
        w.a += dt * 2.7 * s.atkSpeed;
        w.pts = [];
        for (let i = 0; i < n; i++) {
          const a = w.a + i * TAU / n;
          const x = p.x + Math.cos(a) * rad, y = p.y + Math.sin(a) * rad;
          w.pts.push([x, y]);
          for (const e of g.enemies) {
            if (e.dead || e.ally || e.binderT > g.time) continue;
            const dx = e.x - x, dy = e.y - y, rr = e.r + 7;
            if (dx * dx + dy * dy < rr * rr) {
              e.binderT = g.time + 0.38 / Math.sqrt(s.atkSpeed);
              hit(g, e, 13 + s.pierce * 3, 'Policy Binders', { knock: 120 });
            }
          }
          for (const sh of g.shots) if (Math.hypot(sh.x - x, sh.y - y) < 8) sh.life = 0;
        }
      },
      draw(ctx, g, w) {
        for (const [x, y] of w.pts || []) {
          ctx.fillStyle = '#0b0812'; ctx.fillRect((x | 0) - 5, (y | 0) - 6, 10, 12);
          ctx.fillStyle = '#b45cff'; ctx.fillRect((x | 0) - 4, (y | 0) - 5, 8, 10);
          ctx.fillStyle = '#f4f1ff'; ctx.fillRect((x | 0) - 2, (y | 0) - 3, 5, 2);
        }
      }
    },
    citation: {
      name: 'Citation Gun', cd: 0.78,
      fire(g) {
        const p = g.player, s = p.stats;
        const used = new Set();
        const chains = 1 + s.projectiles;
        let any = false;
        for (let c = 0; c < chains; c++) {
          let from = p;
          let t = c === 0 && g.input.aim ? nearest(g, g.input.aim.x, g.input.aim.y, 70) : null;
          if (t && Math.hypot(t.x - p.x, t.y - p.y) > 200 * s.area) t = null;
          t = t || nearest(g, p.x, p.y, 165 * s.area, used);
          let jumps = 3 + s.pierce + s.bounce, dmg = 13;
          while (t) {
            any = true; used.add(t);
            g.fx.push({ kind: 'bolt', x1: from.x, y1: from.y, x2: t.x, y2: t.y, t: 0, dur: 0.14, color: '#7dff5a' });
            hit(g, t, dmg, 'Citation Gun', { knock: 40 });
            if (--jumps <= 0) break;
            from = { x: t.x, y: t.y };
            dmg *= 0.88;
            t = nearest(g, from.x, from.y, 80 * s.area, used);
          }
        }
        if (any) CS.sfx('zap');
        return any;
      }
    }
  };

  function updateWeapons(g, dt) {
    const p = g.player;
    for (const w of p.weapons) {
      const def = WEAPONS[w.id];
      if (def.tick) def.tick(g, w, dt);
      if (!def.fire) continue;
      w.t -= dt;
      if (w.t <= 0) {
        const rate = p.stats.atkSpeed * (p.buffs.rage ? 1.3 : 1);
        w.t = def.fire(g, w) === false ? 0.08 : def.cd / rate;
      }
    }
  }

  function updateProjectiles(g, dt) {
    const p = g.player;
    for (const q of g.projs) {
      q.life -= dt;
      if (q.kind === 'invoice') {
        q.vx += q.ax * dt; q.vy += q.ay * dt; q.spin += dt * 16;
        if (!q.back && q.vx * q.ax + q.vy * q.ay > 0) { q.back = true; q.hit.clear(); }
        if (q.back) {
          const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1;
          const v = Math.min(360, Math.hypot(q.vx, q.vy) + 500 * dt);
          q.vx = dx / d * v; q.vy = dy / d * v;
          if (d < 9) q.life = 0;
        }
      }
      q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.x < 0 || q.y < 0 || q.x > g.W || q.y > g.H) q.life = 0;
      if (q.life <= 0) continue;
      for (const e of g.near(q.x, q.y, q.r + 24)) {
        if (e.dead || e.ally || q.hit.has(e)) continue;
        const dx = e.x - q.x, dy = e.y - q.y, rr = e.r + q.r;
        if (dx * dx + dy * dy > rr * rr) continue;
        q.hit.add(e);
        hit(g, e, q.dmg, q.source, { knock: 70, kx: q.vx, ky: q.vy });
        if (q.onHit) q.onHit(g, q, e);
        if (q.kind === 'invoice') continue;
        if (q.bounce > 0) {
          const t = nearest(g, q.x, q.y, 120, q.hit);
          if (t) {
            const a = Math.atan2(t.y - q.y, t.x - q.x), v = Math.hypot(q.vx, q.vy);
            q.vx = Math.cos(a) * v; q.vy = Math.sin(a) * v; q.bounce--; q.life = Math.max(q.life, 0.5);
            break;
          }
        }
        if (q.pierce > 0) { q.pierce--; continue; }
        q.life = 0;
        break;
      }
    }
    g.projs = g.projs.filter(q => q.life > 0);
  }

  function updateZones(g, dt) {
    for (const z of g.zones) {
      z.t -= dt;
      z.tick -= dt;
      if (z.tick <= 0) {
        z.tick = 0.3;
        for (const e of g.near(z.x, z.y, z.r + 24)) {
          if (e.dead || e.ally) continue;
          if (Math.hypot(e.x - z.x, e.y - z.y) < z.r + e.r) {
            if (z.slow) { e.slowT = 0.5; e.slow = e.boss ? 0.2 : z.slow; }
            hit(g, e, z.dmg, z.source, { quiet: true, noCrit: true, noSlow: true });
          }
        }
      }
    }
    g.zones = g.zones.filter(z => z.t > 0);
    if (g.zones.length > 90) g.zones.splice(0, g.zones.length - 90);
  }

  function drawProjectiles(ctx, g) {
    for (const q of g.projs) {
      const x = q.x | 0, y = q.y | 0;
      if (q.kind === 'invoice') {
        const s = Math.max(5, q.r * 1.5) | 0;
        ctx.save(); ctx.translate(x, y); ctx.rotate(q.spin);
        ctx.fillStyle = '#0b0812'; ctx.fillRect(-s / 2 - 1, -s / 2 - 1, s + 2, s + 2);
        ctx.fillStyle = '#f4f1ff'; ctx.fillRect(-s / 2, -s / 2, s, s);
        ctx.fillStyle = '#2a7a36'; ctx.fillRect(-s / 2 + 1, -1, s - 2, 2);
        ctx.restore();
      } else {
        const d = Math.hypot(q.vx, q.vy) || 1, ux = q.vx / d, uy = q.vy / d, len = q.kind === 'shard' ? 4 : 7;
        ctx.strokeStyle = q.kind === 'shard' ? '#ffd84a' : '#7dff5a';
        ctx.lineWidth = Math.max(2, q.r * 0.8);
        ctx.beginPath(); ctx.moveTo(x - ux * len, y - uy * len); ctx.lineTo(x, y); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }
  }

  function drawFx(ctx, g) {
    for (const f of g.fx) {
      const k = f.t / f.dur;
      ctx.globalAlpha = Math.max(0, 1 - k);
      if (f.kind === 'slash') {
        const x = f.follow ? g.player.x : f.x, y = f.follow ? g.player.y : f.y;
        const sweep = Math.min(1, k * 1.8);
        ctx.fillStyle = 'rgba(125,255,90,.35)';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, f.r, f.a - f.arc / 2, f.a - f.arc / 2 + f.arc * sweep); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#e8ffe0'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y, f.r - 1, f.a - f.arc / 2, f.a - f.arc / 2 + f.arc * sweep); ctx.stroke();
      } else if (f.kind === 'ring') {
        ctx.strokeStyle = f.color; ctx.lineWidth = 1 + 3 * (1 - k);
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.35 + 0.65 * Math.sqrt(k)), 0, TAU); ctx.stroke();
      } else if (f.kind === 'bolt') {
        ctx.strokeStyle = f.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(f.x1, f.y1);
        for (let i = 1; i < 4; i++) ctx.lineTo(f.x1 + (f.x2 - f.x1) * i / 4 + (Math.random() - 0.5) * 9, f.y1 + (f.y2 - f.y1) * i / 4 + (Math.random() - 0.5) * 9);
        ctx.lineTo(f.x2, f.y2); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  CS.combat = { nearest, hit, explode, addProj, WEAPONS, updateWeapons, updateProjectiles, updateZones, drawProjectiles, drawFx };
})(window.CS);
