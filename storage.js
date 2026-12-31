/* LocalStorage persistence. Every access is guarded: the game runs (without saving) if storage is blocked. */
window.CS = window.CS || {};
(function (CS) {
  const KEY = 'lunginc.save.v1';
  const defaults = () => ({
    v: 1,
    currency: 0,
    chars: ['intern'],
    contracts: ['standard'],
    perks: {},
    owned: ['hat_none', 'trail_none', 'skin_default'],
    equipped: { hat: 'hat_none', trail: 'trail_none', skin: 'skin_default' },
    achievements: {},
    stats: {
      runs: 0, wins: 0, kills: 0, bosses: 0, time: 0, bestTime: 0, fastestWin: 0, bestLevel: 0,
      damage: 0, taken: 0, coins: 0, dashes: 0, abilities: 0, events: 0, chests: 0, bestKills: 0,
      bestPromotion: 0, chars: {}, picks: {}, synergies: {}, bossKinds: {}
    },
    daily: { lastClaim: '' },
    promotion: 0,
    last: { char: 'intern', contract: 'standard' },
    settings: { sfx: 0.6, music: 0.35, shake: true, crt: true, numbers: true }
  });

  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  /* Merge a loaded save over the defaults, discarding values whose type no longer matches. */
  function merge(base, got) {
    if (!isObj(got)) return base;
    for (const k of Object.keys(got)) {
      const b = base[k], g = got[k];
      if (b === undefined) base[k] = g;
      else if (isObj(b)) base[k] = merge(b, g);
      else if (Array.isArray(b)) { if (Array.isArray(g)) base[k] = Array.from(new Set(b.concat(g))); }
      else if (typeof b === typeof g && (typeof g !== 'number' || Number.isFinite(g))) base[k] = g;
    }
    return base;
  }

  CS.storage = {
    KEY,
    available: true,
    data: defaults(),
    load() {
      try {
        const raw = window.localStorage.getItem(KEY);
        this.data = raw ? merge(defaults(), JSON.parse(raw)) : defaults();
      } catch (e) {
        this.data = defaults();
        try { window.localStorage.getItem(KEY); } catch (e2) { this.available = false; }
      }
      return this.data;
    },
    save() {
      try { window.localStorage.setItem(KEY, JSON.stringify(this.data)); this.available = true; }
      catch (e) { this.available = false; }
      return this.available;
    },
    reset() { this.data = defaults(); this.save(); }
  };
  CS.storage.load();
})(window.CS);
