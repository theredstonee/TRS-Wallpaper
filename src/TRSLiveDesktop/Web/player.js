(() => {
  const STAGE_W = 1920, STAGE_H = 1080;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rgba = (hex, a) => {
    const n = parseInt(String(hex || '#ffffff').slice(1), 16) || 0;
    return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
  };
  const pad = n => String(n).padStart(2, '0');
  let sample = null;
  const live = () => sample || window.trs || { audio: { bands: new Array(64).fill(0), bass: 0, level: 0 }, stats: null, props: {} };

  const FORMATS = {
    'time': d => `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    'time-seconds': d => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`,
    'time-12': d => `${d.getHours() % 12 || 12}:${pad(d.getMinutes())} ${d.getHours() < 12 ? 'AM' : 'PM'}`,
    'date': d => d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }),
    'date-short': d => d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }),
    'weekday': d => d.toLocaleDateString('de-DE', { weekday: 'long' })
  };

  const SHAPES = {
    crystal: 'polygon(50% 0,100% 22%,100% 74%,50% 100%,0 74%,0 22%)',
    triangle: 'polygon(50% 0,100% 100%,0 100%)',
    hexagon: 'polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)',
    star: 'polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)'
  };

  const STATS = {
    cpu: { label: 'CPU', value: s => s.cpu, text: s => `${Math.round(s.cpu)} %` },
    ram: { label: 'RAM', value: s => s.ram, text: s => `${s.ramUsedGb} GB` },
    disk: { label: 'Speicher', value: s => s.disk, text: s => `${Math.round(s.disk)} %` },
    net: { label: 'Netzwerk', value: s => s.net, text: s => `${s.netDownMbps} Mbit/s` }
  };

  // Lied
  const COVER = 'data:image/jpeg;base64,';
  const minutes = s => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`;
  const SONG = {
    title: s => s.title, artist: s => s.artist, album: s => s.album,
    both: s => [s.title, s.artist].filter(Boolean).join(' – '),
    time: (s, at) => minutes(at), length: s => s.duration > 0 ? minutes(s.duration) : '',
    left: (s, at) => s.duration > 0 ? '-' + minutes(Math.max(0, s.duration - at)) : ''
  };
  const NO_SONG = { title: 'Titel des Lieds', artist: 'Künstler', album: 'Album', playing: false, position: 74, duration: 201 };

  const hexMix = (a, b, amount) => {
    const x = parseInt(String(a).slice(1), 16) || 0, y = parseInt(String(b).slice(1), 16) || 0;
    return '#' + [16, 8, 0].map(s => Math.round((x >> s & 255) + ((y >> s & 255) - (x >> s & 255)) * amount).toString(16).padStart(2, '0')).join('');
  };

  // Körper
  const SOLIDS = (() => {
    const ring = (n, r, y, shift = 0) => Array.from({ length: n }, (_, i) => { const a = (i + shift) / n * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
    const build = (points, faces) => ({ points, faces });
    const prism = (n, r, h) => build([...ring(n, r, h), ...ring(n, r, -h)], [Array.from({ length: n }, (_, i) => i), Array.from({ length: n }, (_, i) => 2 * n - 1 - i), ...Array.from({ length: n }, (_, i) => [i, n + i, n + (i + 1) % n, (i + 1) % n])]);
    const gem = (n, r, top, high, low, bottom) => build([[0, top, 0], ...ring(n, r, high), ...ring(n, r, low), [0, bottom, 0]], Array.from({ length: n }, (_, i) => { const k = (i + 1) % n; return [[0, 1 + i, 1 + k], [1 + i, 1 + n + i, 1 + n + k, 1 + k], [1 + n + i, 2 * n + 1, 1 + n + k]]; }).flat());
    const star = () => { const rim = Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? .42 : 1; return [Math.cos(a) * r, Math.sin(a) * r, 0]; }); return build([...rim, [0, 0, .34], [0, 0, -.34]], rim.flatMap((_, i) => [[i, (i + 1) % 10, 10], [(i + 1) % 10, i, 11]])); };
    const wrap = (columns, rows, at, closed) => { const points = [], faces = []; for (let y = 0; y < rows + (closed ? 0 : 1); y++) for (let x = 0; x < columns; x++) points.push(at(x / columns * Math.PI * 2, y / rows)); const total = closed ? rows : rows + 1; for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) { const k = (x + 1) % columns, d = (y + 1) % total; faces.push([y * columns + x, d * columns + x, d * columns + k, y * columns + k]); } return build(points, faces); };
    return {
      cube: prism(4, .96, .68), crystal: gem(6, .46, 1, .5, -.44, -1), diamond: gem(8, .92, .46, .2, .16, -.85),
      pyramid: build([[0, .85, 0], ...ring(4, .95, -.62)], [[0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 1, 4], [1, 2, 3, 4]]),
      prism: prism(6, .78, .56), star: star(),
      sphere: wrap(14, 8, (a, v) => { const b = (v - .5) * Math.PI; return [Math.cos(a) * Math.cos(b) * .9, Math.sin(b) * .9, Math.sin(a) * Math.cos(b) * .9]; }),
      torus: wrap(20, 9, (a, v) => { const b = v * Math.PI * 2, r = .68 + Math.cos(b) * .27; return [Math.cos(a) * r, Math.sin(b) * .27, Math.sin(a) * r]; }, true)
    };
  })();

  function turned([x, y, z], ax, ay, az) {
    let c = Math.cos(ay), s = Math.sin(ay); [x, z] = [x * c + z * s, z * c - x * s];
    c = Math.cos(ax); s = Math.sin(ax); [y, z] = [y * c - z * s, y * s + z * c];
    c = Math.cos(az); s = Math.sin(az); return [x * c - y * s, x * s + y * c, z];
  }

  const sprites = new Map();
  function glowSprite(color) {
    if (sprites.has(color)) return sprites.get(color);
    if (sprites.size > 40) sprites.clear();
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const g = sprite.getContext('2d'), fill = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fill.addColorStop(0, rgba(color, .9)); fill.addColorStop(.25, rgba(color, .35)); fill.addColorStop(1, rgba(color, 0));
    g.fillStyle = fill; g.fillRect(0, 0, 64, 64);
    sprites.set(color, sprite);
    return sprite;
  }

  // Partikel
  const PARTICLES = {
    embers: { spawn: (p, w, h) => { p.r = 1 + Math.random() * 2.6; p.vx = (Math.random() - .5) * 26; p.vy = -(24 + Math.random() * 70); }, sway: 26, glow: true },
    snow: { spawn: p => { p.r = 1.4 + Math.random() * 3.4; p.vx = (Math.random() - .5) * 18; p.vy = 22 + p.r * 15; }, sway: 20 },
    rain: { spawn: p => { p.r = .8 + Math.random() * 1.1; p.vx = -46; p.vy = 820 + Math.random() * 480; }, sway: 0, streak: .035 },
    stars: { spawn: p => { p.r = .5 + Math.random() * 1.7; p.vx = -(1 + p.r * 4); p.vy = 0; }, sway: 0, twinkle: true },
    dust: { spawn: p => { p.r = .8 + Math.random() * 2; p.vx = (Math.random() - .5) * 16; p.vy = (Math.random() - .5) * 16; }, sway: 12, twinkle: true },
    bubbles: { spawn: p => { p.r = 4 + Math.random() * 15; p.vx = (Math.random() - .5) * 10; p.vy = -(16 + Math.random() * 44); }, sway: 18, ring: true },
    notes: { spawn: p => { p.r = 9 + Math.random() * 13; p.vx = (Math.random() - .5) * 24; p.vy = -(26 + Math.random() * 54); p.sign = '♪♫♩♬'[Math.floor(Math.random() * 4)]; }, sway: 34 },
    hearts: { spawn: p => { p.r = 7 + Math.random() * 13; p.vx = (Math.random() - .5) * 18; p.vy = -(22 + Math.random() * 46); p.sign = '♥'; }, sway: 24 },
    confetti: { spawn: p => { p.r = 5 + Math.random() * 7; p.vx = (Math.random() - .5) * 40; p.vy = 60 + Math.random() * 90; p.hue = Math.random(); }, sway: 40, paper: true },
    fireflies: { spawn: p => { p.r = 1.6 + Math.random() * 2.2; p.vx = (Math.random() - .5) * 30; p.vy = (Math.random() - .5) * 24; }, sway: 46, glow: true, twinkle: true }
  };

  const CONFETTI = ['#ff5c4d', '#ffb02e', '#ffe45c', '#4fd18b', '#3fa9ff', '#a071ff', '#ff6fb5'];

  const painters = {
    solid(ctx, w, h, layer, memory, delta, time) {
      const shape = SOLIDS[layer.kind] || SOLIDS.cube, beat = live().audio.bass * (layer.audio || 0) / 100;
      memory.angle = (memory.angle || 0) + delta * (layer.turn ?? 60) / 60 * (1 + beat * 3);
      const size = Math.min(w, h) * .43 * (1 + beat * .28), tilt = (layer.lean ?? 18) * Math.PI / 180;
      const points = shape.points.map(p => { const [x, y, z] = turned(p, tilt + Math.sin(time * .5) * .08, memory.angle, (layer.roll || 0) * Math.PI / 180), k = 3.4 / (3.4 - z); return [w / 2 + x * size * k, h / 2 - y * size * k, x, y, z]; });
      const faces = shape.faces.map(face => {
        const [a, b, c] = [points[face[0]], points[face[1]], points[face[face.length - 1]]], u = [2, 3, 4].map(i => b[i] - a[i]), v = [2, 3, 4].map(i => c[i] - a[i]);
        let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const length = Math.hypot(...n) || 1, mid = [2, 3, 4].map(i => face.reduce((s, p) => s + points[p][i], 0) / face.length);
        if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0) n = n.map(q => -q);
        return { face, depth: mid[2], n: n.map(q => q / length), seen: n[0] * -mid[0] + n[1] * -mid[1] + n[2] * (3.4 - mid[2]) > 0 };
      }).sort((a, b) => a.depth - b.depth);
      const dark = layer.color2 || hexMix(layer.color, '#000000', .7), wire = layer.look === 'wire', glass = layer.look === 'glass';
      ctx.lineJoin = 'round';
      if (wire) {
        ctx.strokeStyle = layer.color; ctx.lineWidth = Math.max(1.5, size * .014);
        for (const front of [false, true]) {
          ctx.globalAlpha = front ? 1 : .28; ctx.beginPath();
          for (const { face, seen } of faces) if (seen === front) { face.forEach((p, i) => i ? ctx.lineTo(points[p][0], points[p][1]) : ctx.moveTo(points[p][0], points[p][1])); ctx.closePath(); }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        return;
      }
      for (const { face, n, seen } of faces) {
        if (!seen && !glass) continue;
        ctx.beginPath(); face.forEach((p, i) => i ? ctx.lineTo(points[p][0], points[p][1]) : ctx.moveTo(points[p][0], points[p][1])); ctx.closePath();
        const light = Math.max(0, n[0] * -.45 + n[1] * .62 + n[2] * .64), shine = light ** 12 * .55;
        const paint = hexMix(hexMix(dark, layer.color, Math.min(1, .15 + light * 1.05)), '#ffffff', shine + beat * .15);
        ctx.globalAlpha = glass ? (seen ? .5 : .3) : 1; ctx.fillStyle = ctx.strokeStyle = paint; ctx.lineWidth = 1; ctx.fill(); ctx.stroke();
        if (glass && seen) { ctx.globalAlpha = .8; ctx.strokeStyle = hexMix(layer.color, '#ffffff', .6); ctx.lineWidth = Math.max(1, size * .007); ctx.stroke(); }
      }
      ctx.globalAlpha = 1;
    },

    progress(ctx, w, h, layer, memory, delta, time, scene) {
      const share = scene.share(), moving = !!scene.song?.playing;
      ctx.lineCap = 'round';
      if (layer.style === 'ring') {
        const line = Math.min(w, h) * .05, r = Math.min(w, h) / 2 - line;
        ctx.lineWidth = line; ctx.strokeStyle = rgba(layer.color2 || '#ffffff', .22); ctx.beginPath(); ctx.arc(w / 2, h / 2, r, 0, 7); ctx.stroke();
        ctx.strokeStyle = layer.color; ctx.beginPath(); ctx.arc(w / 2, h / 2, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(.001, share)); ctx.stroke();
        return;
      }
      const edge = h * .3, span = w - edge * 2, at = edge + span * share, mid = h / 2;
      ctx.lineWidth = Math.max(3, h * .16);
      ctx.strokeStyle = rgba(layer.color2 || '#ffffff', .22); ctx.beginPath(); ctx.moveTo(at, mid); ctx.lineTo(w - edge, mid); ctx.stroke();
      ctx.strokeStyle = layer.color; ctx.beginPath();
      if (layer.style === 'wave') {
        memory.lift = (memory.lift || 0) + ((moving ? 1 : 0) - (memory.lift || 0)) * Math.min(1, delta * 4);
        for (let x = edge; x <= at; x += 4) ctx.lineTo(x, mid + Math.sin(x / h * 3.4 - time * 4) * h * .2 * memory.lift * Math.min(1, (at - x) / h, (x - edge) / h));
        ctx.lineTo(at, mid);
      } else { ctx.moveTo(edge, mid); ctx.lineTo(Math.max(edge + .1, at), mid); }
      ctx.stroke();
      if (layer.style !== 'plain') { ctx.fillStyle = layer.color; ctx.beginPath(); ctx.arc(at, mid, h * .26, 0, 7); ctx.fill(); }
    },

    particles(ctx, w, h, layer, memory, delta, time) {
      const kind = PARTICLES[layer.kind] || PARTICLES.embers;
      const count = Math.round(clamp(layer.count ?? 120, 1, 600));
      if (memory.kind !== layer.kind) { memory.kind = layer.kind; memory.items = []; }
      while (memory.items.length < count) {
        const p = { x: Math.random() * w, y: Math.random() * h, seed: Math.random() * 7 };
        kind.spawn(p, w, h);
        memory.items.push(p);
      }
      memory.items.length = count;
      const size = (layer.size ?? 100) / 100, flow = (layer.flow ?? 100) / 100;
      const boost = 1 + live().audio.bass * (layer.audio || 0) / 40;
      for (const p of memory.items) {
        p.x += (p.vx + Math.sin(time * .9 + p.seed) * kind.sway) * delta * flow * boost;
        p.y += p.vy * delta * flow * boost;
        const edge = p.r * size + 4;
        if (p.x < -edge) p.x = w + edge; else if (p.x > w + edge) p.x = -edge;
        if (p.y < -edge) p.y = h + edge; else if (p.y > h + edge) p.y = -edge;
        const alpha = kind.twinkle ? .35 + .65 * Math.abs(Math.sin(time * .8 + p.seed * 3)) : .85;
        ctx.globalAlpha = alpha;
        if (p.sign) {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.sin(time * 1.3 + p.seed) * .35);
          ctx.fillStyle = layer.color; ctx.font = `${p.r * 2 * size}px "Segoe UI Symbol"`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.sign, 0, 0); ctx.restore();
          continue;
        }
        if (kind.paper) {
          const spin = time * (1.5 + p.hue * 2) + p.seed, wide = p.r * size;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(spin * .6); ctx.scale(1, Math.cos(spin * 1.7));
          ctx.fillStyle = p.hue < .3 ? layer.color : CONFETTI[Math.floor(p.hue * CONFETTI.length)]; ctx.fillRect(-wide, -wide * .6, wide * 2, wide * 1.2); ctx.restore();
          continue;
        }
        if (kind.streak) {
          ctx.strokeStyle = layer.color; ctx.lineWidth = p.r * size;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * kind.streak, p.y - p.vy * kind.streak); ctx.stroke();
          continue;
        }
        if (kind.glow) {
          const reach = p.r * size * 7;
          ctx.globalAlpha = alpha * .6;
          ctx.drawImage(glowSprite(layer.color), p.x - reach, p.y - reach, reach * 2, reach * 2);
          ctx.globalAlpha = alpha;
        }
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * size, 0, 7);
        if (kind.ring) { ctx.strokeStyle = layer.color; ctx.lineWidth = 1.5; ctx.stroke(); }
        else { ctx.fillStyle = layer.color; ctx.fill(); }
      }
      ctx.globalAlpha = 1;
    },

    bars(ctx, w, h, layer, memory, delta, time) {
      const count = Math.round(clamp(layer.count ?? 48, 4, 64));
      const source = live().audio.bands;
      const silent = !source.some(v => v > 0);
      const value = i => {
        const v = source[Math.floor(i / count * source.length)] || 0;
        return silent ? .03 + .03 * Math.sin(time * 1.4 + i * .35) ** 2 : v;
      };
      const fill = ctx.createLinearGradient(0, h, 0, 0);
      fill.addColorStop(0, layer.color2 || layer.color); fill.addColorStop(1, layer.color);
      ctx.fillStyle = ctx.strokeStyle = fill;
      if (layer.style === 'ring') {
        const r = Math.min(w, h) * .29, reach = Math.min(w, h) * .2;
        ctx.lineWidth = Math.max(2, r * 6.28 / count * .5); ctx.lineCap = 'round';
        for (let i = 0; i < count; i++) {
          const a = i / count * Math.PI * 2 - Math.PI / 2, v = value(i < count / 2 ? i * 2 : (count - i) * 2 - 1) * reach + 2;
          ctx.beginPath();
          ctx.moveTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r);
          ctx.lineTo(w / 2 + Math.cos(a) * (r + v), h / 2 + Math.sin(a) * (r + v));
          ctx.stroke();
        }
      } else if (layer.style === 'arc') {
        const r = Math.min(w / 2, h) * .58, reach = Math.min(w / 2, h) * .4;
        ctx.lineWidth = Math.max(2, r * 3.14 / count * .55); ctx.lineCap = 'round';
        for (let i = 0; i < count; i++) {
          const a = Math.PI + (i + .5) / count * Math.PI, v = value(Math.abs(i - count / 2 + .5) * 2 | 0) * reach + 2;
          ctx.beginPath(); ctx.moveTo(w / 2 + Math.cos(a) * r, h + Math.sin(a) * r); ctx.lineTo(w / 2 + Math.cos(a) * (r + v), h + Math.sin(a) * (r + v)); ctx.stroke();
        }
      } else if (layer.style === 'dots') {
        const slot = w / count, step = Math.max(6, slot * .8), rows = Math.max(1, Math.floor(h / step)), r = Math.min(slot, step) * .34;
        const key = [w, h, count, layer.color, layer.color2].join();
        if (memory.key !== key) {
          const sheet = memory.sheet = document.createElement('canvas'), g = sheet.getContext('2d');
          memory.key = key; sheet.width = w; sheet.height = h; g.fillStyle = fill; g.beginPath();
          for (let i = 0; i < count; i++) for (let k = 0; k < rows; k++) { const x = i * slot + slot / 2, y = h - k * step - step / 2; g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); }
          g.fill();
        }
        for (let i = 0; i < count; i++) { const tall = Math.max(1, Math.round(value(i) * rows)) * step, top = Math.max(0, h - tall); ctx.drawImage(memory.sheet, i * slot, top, slot, h - top, i * slot, top, slot, h - top); }
      } else if (layer.style === 'area') {
        const at = i => [i / (count - 1) * w, h - 3 - value(i) * (h - 6)];
        ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(...at(0));
        for (let i = 1; i < count; i++) { const [x0, y0] = at(i - 1), [x1, y1] = at(i); ctx.bezierCurveTo((x0 + x1) / 2, y0, (x0 + x1) / 2, y1, x1, y1); }
        ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      } else if (layer.style === 'line') {
        ctx.lineWidth = 4; ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i <= count; i++) ctx.lineTo(i / count * w, h - 4 - value(Math.min(i, count - 1)) * (h - 8));
        ctx.stroke();
      } else {
        const slot = w / count, bar = slot * .62;
        for (let i = 0; i < count; i++) {
          const v = Math.max(3, value(i) * h);
          const y = layer.style === 'mirror' ? (h - v) / 2 : h - v;
          ctx.beginPath(); ctx.roundRect(i * slot + (slot - bar) / 2, y, bar, v, Math.min(bar / 2, 6)); ctx.fill();
        }
      }
    },

    waves(ctx, w, h, layer, memory, delta, time) {
      const count = Math.round(clamp(layer.count ?? 4, 1, 8));
      const lift = 1 + live().audio.bass * (layer.audio || 0) / 45;
      for (let n = 0; n < count; n++) {
        const share = n / Math.max(1, count - 1), amp = h * .11 * (1 - share * .35) * (layer.size ?? 100) / 100 * lift;
        ctx.beginPath(); ctx.moveTo(0, h);
        for (let x = 0; x <= w + 8; x += 8) {
          const u = x / w * 6.28;
          ctx.lineTo(x, h * (.24 + share * .5) + Math.sin(u * (1.3 - share * .5) + time * (.9 - share * .35) + n * 1.7) * amp
            + Math.sin(u * 2.9 + time * 1.3 + n) * amp * .25);
        }
        ctx.lineTo(w, h); ctx.closePath();
        ctx.fillStyle = mixColor(layer.color2 || '#7f1d1d', layer.color, share, .62);
        ctx.fill();
      }
    },

    gauge(ctx, w, h, layer, memory, delta) {
      const metric = STATS[layer.metric] || STATS.cpu, stats = live().stats;
      const target = stats ? clamp(metric.value(stats), 0, 100) : 0;
      memory.value = (memory.value ?? target) + (target - (memory.value ?? target)) * Math.min(1, delta * 4);
      const share = memory.value / 100, text = stats ? metric.text(stats) : '–';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (layer.style === 'bar') {
        const y = h * .68, t = Math.max(6, h * .14);
        ctx.fillStyle = rgba(layer.color, .18); ctx.beginPath(); ctx.roundRect(0, y, w, t, t / 2); ctx.fill();
        ctx.fillStyle = layer.color; ctx.beginPath(); ctx.roundRect(0, y, Math.max(t, w * share), t, t / 2); ctx.fill();
        ctx.fillStyle = layer.color2 || '#ffffff'; ctx.font = `600 ${h * .34}px Bahnschrift,"Segoe UI"`;
        ctx.textAlign = 'left'; ctx.fillText(metric.label, 0, h * .34);
        ctx.textAlign = 'right'; ctx.fillText(text, w, h * .34);
        return;
      }
      const r = Math.min(w, h) * .42, line = r * .16;
      ctx.lineWidth = line; ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(layer.color, .18); ctx.beginPath(); ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = layer.color; ctx.beginPath(); ctx.arc(w / 2, h / 2, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(.002, share)); ctx.stroke();
      ctx.fillStyle = layer.color2 || '#ffffff';
      ctx.font = `600 ${r * .38}px Bahnschrift,"Segoe UI"`; ctx.fillText(text, w / 2, h / 2 - r * .08);
      ctx.globalAlpha = .7; ctx.font = `400 ${r * .2}px Bahnschrift,"Segoe UI"`; ctx.fillText(metric.label, w / 2, h / 2 + r * .32);
      ctx.globalAlpha = 1;
    }
  };

  function mixColor(a, b, amount, alpha) {
    const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
    const part = s => Math.round((x >> s & 255) + ((y >> s & 255) - (x >> s & 255)) * amount);
    return `rgba(${part(16)},${part(8)},${part(0)},${alpha})`;
  }

  // Bewegung
  const MOTIONS = {
    none: () => ({}),
    float: (t, a) => ({ y: Math.sin(t * 1.1) * a * .6 }),
    sway: (t, a) => ({ r: Math.sin(t * .9) * a * .16 }),
    drift: (t, a) => ({ x: Math.sin(t * .31) * a * 1.6, y: Math.cos(t * .23) * a }),
    pulse: (t, a) => ({ s: 1 + Math.sin(t * 1.6) * a / 420 }),
    spin: (t, a) => ({ r: t * a * .4 }),
    zoom: (t, a) => ({ s: 1 + (Math.sin(t * .16) * .5 + .5) * a / 130 }),
    turn: (t, a) => ({ ry: t * a * .9 }),
    rock: (t, a) => ({ ry: Math.sin(t * .8) * a * .6, rx: Math.sin(t * .53 + 1) * a * .3 }),
    orbit: (t, a) => ({ x: Math.cos(t * .9) * a * 2, y: Math.sin(t * .9) * a * 2 }),
    eight: (t, a) => ({ x: Math.sin(t * .8) * a * 2.4, y: Math.sin(t * 1.6) * a }),
    wander: (t, a, l) => { const room = STAGE_W + l.w, from = l.x + l.w / 2; return { x: ((from + t * a * 2) % room + room) % room - from }; },
    bounce: (t, a) => { const p = Math.abs(Math.sin(t * 2.4)); return { y: -p * a * 1.8 }; },
    shake: (t, a) => ({ x: Math.sin(t * 47) * a * .09, y: Math.cos(t * 41) * a * .09, r: Math.sin(t * 37) * a * .03 }),
    heart: (t, a) => { const p = t * 1.15 % 1; return { s: 1 + (Math.exp(-(((p - .12) * 14) ** 2)) + Math.exp(-(((p - .34) * 14) ** 2)) * .6) * a / 260 }; },
    salto: (t, a) => { const p = clamp((t % 5 - 3.8) / 1.2, 0, 1), e = p * p * (3 - 2 * p); return { rx: e * 360, y: -Math.sin(p * Math.PI) * a * 2 }; },
    door: (t, a) => ({ ry: Math.sin(t * .7) * Math.min(80, a) }),
    helix: (t, a) => ({ ry: t * 50, x: Math.sin(t * .87) * a * 2, y: Math.cos(t * .5) * a }),
    glitch: (t, a) => { const k = Math.floor(t * 14), on = Math.sin(k * 12.9898) * 43758.5 % 1; return Math.abs(on) > .86 ? { x: on * a * .9, o: .7 } : {}; },
    flicker: (t, a) => ({ o: 1 - Math.max(0, Math.sin(t * 9) * Math.sin(t * 5.3) * Math.sin(t * 2.1)) * a / 60 })
  };

  // Auftritt
  const ENTER = {
    fade: () => ({}),
    up: q => ({ y: q * 420 }), down: q => ({ y: -q * 420 }), left: q => ({ x: -q * 900 }), right: q => ({ x: q * 900 }),
    zoom: q => ({ s: 1 - q * .9 }), far: q => ({ s: 1 + q * 2.4 }),
    flip: q => ({ rx: q * 110 }), door: q => ({ ry: -q * 110 }), spin: q => ({ r: -q * 220, s: 1 - q * .8 }), roll: q => ({ ry: q * 360, x: -q * 700 }),
    drop: (q, p) => { const n = 7.5625, f = p < .364 ? n * p * p : p < .727 ? n * (p - .545) ** 2 + .75 : p < .909 ? n * (p - .818) ** 2 + .9375 : n * (p - .955) ** 2 + .984; return { y: -(1 - f) * 760, solid: true }; }
  };

  // Buchstaben
  const LETTERS = {
    wave: (t, i) => ({ y: Math.sin(t * 2.6 - i * .5) * .16 }),
    jump: (t, i, n) => { const p = (t * 1.1 - i * .07) % 2.4; return { y: p > 0 && p < .5 ? -Math.sin(p / .5 * Math.PI) * .42 : 0 }; },
    spin: (t, i) => { const p = clamp((t - i * .12) % 5 / .9, 0, 1); return { ry: p * p * (3 - 2 * p) * 360 }; },
    jelly: (t, i) => ({ s: 1 + Math.sin(t * 3.2 - i * .7) * .13, r: Math.sin(t * 2.3 - i * .6) * 5 }),
    type: (t, i, n) => ({ o: t % (n * .09 + 4) > i * .09 ? 1 : 0 }),
    glow: (t, i) => ({ o: .35 + .65 * Math.max(0, Math.cos(t * 2 - i * .45)) ** 2 }),
    rainbow: (t, i) => ({ hue: (t * 60 - i * 18) % 360 }),
    music: (t, i, n, bands) => { const v = bands[Math.floor(i / n * 40)] || 0; return { y: -v * .55, s: 1 + v * .22 }; }
  };
  const BANDS = { bass: [0, 8], middle: [12, 34], high: [36, 62] };

  class TrsScene {
    constructor(root, scene, options = {}) {
      this.root = root;
      this.base = options.base || '';
      this.editing = !!options.editing;
      this.time = 0;
      this.sample = options.sample || null;
      this.mouse = { x: 0, y: 0, tx: 0, ty: 0 };
      this.nodes = new Map();
      this.song = null;
      this.songAt = 0;
      this.backdrop = document.createElement('div');
      this.backdrop.style.cssText = 'position:absolute;inset:0;overflow:hidden';
      this.stage = document.createElement('div');
      this.stage.style.cssText = `position:absolute;left:50%;top:50%;width:${STAGE_W}px;height:${STAGE_H}px;transform-origin:0 0`;
      root.append(this.backdrop, this.stage);
      this.resize = this.resize.bind(this);
      this.observer = new ResizeObserver(this.resize);
      this.observer.observe(root === document.body ? document.documentElement : root);
      this.update(scene);
      this.resize();
    }

    resize() {
      const box = this.root === document.body ? { width: innerWidth, height: innerHeight } : this.root.getBoundingClientRect();
      if (!box.width) return;
      this.scale = Math.max(box.width / STAGE_W, box.height / STAGE_H);
      this.stage.style.transform = `scale(${this.scale}) translate(-50%,-50%)`;
      for (const entry of this.nodes.values()) entry.sized = '';
    }

    // Lied
    get tone() { const tone = this.song?.tone; return /^#[0-9a-f]{6}$/i.test(tone || '') ? tone : null; }
    get shownSong() { return this.song || (this.editing || this.sample ? NO_SONG : null); }
    get picture() { const cover = this.song?.cover; return typeof cover === 'string' && cover.startsWith(COVER) ? cover : ''; }

    at() {
      const song = this.shownSong;
      if (!song) return 0;
      const passed = song.playing && !this.sample ? (performance.now() - this.songAt) / 1000 : 0;
      return clamp(song.position + passed, 0, song.duration > 0 ? song.duration : Infinity);
    }

    share() { const song = this.shownSong; return song && song.duration > 0 ? clamp(this.at() / song.duration, 0, 1) : 0; }

    takeSong(song) {
      const before = this.songKey;
      this.song = song; this.songAt = performance.now();
      this.songKey = song ? `${song.title}\n${song.artist}\n${(song.cover || '').length}\n${song.tone}` : '';
      if (before === this.songKey) return;
      this.updateBackdrop(this.scene.background || {});
      for (const entry of this.nodes.values()) {
        const { layer } = entry;
        if (layer.enterSong && before !== undefined) { entry.born = this.time; entry.settled = false; }
        if (layer.tint || layer.type === 'cover' || layer.type === 'song') this.style(entry);
      }
    }

    colors(layer) {
      if (!layer.tint || !this.tone) return layer;
      const tone = this.tone, soft = layer.type === 'gauge' || layer.type === 'progress';
      return { ...layer, color: tone, color2: soft ? layer.color2 : hexMix(tone, '#000000', .58), glowColor: layer.glowColor && tone };
    }

    source(src) { return src ? this.base + src.split('/').map(encodeURIComponent).join('/') : ''; }

    update(scene) {
      this.scene = scene;
      this.updateBackdrop(scene.background || {});
      const seen = new Set();
      (scene.layers || []).forEach((layer, index) => {
        seen.add(layer.id);
        let entry = this.nodes.get(layer.id);
        if (!entry || entry.type !== layer.type || entry.solid !== !!layer.solid) {
          entry?.node.remove();
          entry = this.create(layer);
          this.nodes.set(layer.id, entry);
        }
        entry.layer = layer;
        entry.node.style.zIndex = index + 1;
        this.style(entry);
      });
      for (const [id, entry] of this.nodes) if (!seen.has(id)) { entry.node.remove(); this.nodes.delete(id); }
    }

    updateBackdrop(bg) {
      const wall = bg.type === 'cover', tone = (wall || bg.tint) && this.tone;
      if (wall) bg = { ...bg, color: hexMix(tone || bg.color || '#3a1a1c', '#000000', tone ? .82 : 0), color2: hexMix(tone || bg.color2 || '#3a1a1c', '#000000', tone ? .5 : 0), type: 'radial' };
      else if (tone) bg = { ...bg, color: hexMix(tone, '#000000', .86), color2: hexMix(tone, '#000000', .5) };
      const key = JSON.stringify(bg) + (wall ? this.songKey : '');
      if (key === this.backdropKey) return;
      this.backdropKey = key;
      const node = this.backdrop;
      node.style.background = bg.type === 'gradient'
        ? `linear-gradient(${bg.angle ?? 160}deg,${bg.color},${bg.color2})`
        : bg.type === 'radial' ? `radial-gradient(circle at 50% 42%,${bg.color2},${bg.color} 75%)` : bg.color || '#120c0d';
      this.wall?.remove(); this.wall = null;
      if (wall && !bg.src && this.picture) {
        this.wall = document.createElement('div');
        this.wall.style.cssText = `position:absolute;inset:-14%;background:center/cover;filter:blur(${bg.blur ?? 40}px) brightness(${bg.brightness ?? 60}%) saturate(${bg.saturate ?? 120}%)`;
        this.wall.style.backgroundImage = `url("${this.picture}")`;
        node.append(this.wall);
        this.wall.animate([{ opacity: 0 }, { opacity: 1 }], 900);
      }
      const wanted = bg.src ? (bg.video ? 'VIDEO' : 'IMG') : '';
      if (this.media && (this.media.tagName !== wanted || this.mediaSrc !== bg.src)) { this.media.remove(); this.media = null; }
      if (wanted && !this.media) {
        this.media = document.createElement(wanted);
        if (bg.video) Object.assign(this.media, { autoplay: true, loop: true, muted: true, playsInline: true });
        this.media.src = this.source(bg.src);
        this.mediaSrc = bg.src;
        this.media.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover';
        node.append(this.media);
      }
      if (!this.media) return;
      this.media.style.filter = `blur(${bg.blur || 0}px) brightness(${bg.brightness ?? 100}%) saturate(${bg.saturate ?? 100}%)`;
      this.media.style.objectPosition = `${bg.focusX ?? 50}% ${bg.focusY ?? 50}%`;
    }

    create(layer) {
      const node = document.createElement('div');
      node.dataset.layer = layer.id;
      node.style.cssText = 'position:absolute;left:0;top:0;transform-origin:50% 50%';
      const entry = { node, type: layer.type, solid: !!layer.solid, memory: {}, sized: '', born: this.time, settled: false, seen: this.editing || !layer.when || layer.when === 'always' ? 1 : 0 };
      if (layer.type === 'image' && layer.solid) entry.content = this.cube();
      else if (layer.type === 'image' || layer.type === 'video') {
        entry.content = document.createElement(layer.type === 'image' ? 'img' : 'video');
        if (layer.type === 'video') Object.assign(entry.content, { autoplay: true, loop: true, muted: true, playsInline: true });
        entry.content.draggable = false;
        entry.content.style.cssText = 'width:100%;height:100%;display:block';
      } else if (painters[layer.type]) {
        entry.content = document.createElement('canvas');
        entry.content.style.cssText = 'width:100%;height:100%;display:block';
        entry.ctx = entry.content.getContext('2d');
      } else {
        entry.content = document.createElement('div');
      }
      node.append(entry.content);
      this.stage.append(node);
      return entry;
    }

    cube() {
      const box = document.createElement('div'), body = document.createElement('div');
      box.style.cssText = 'width:100%;height:100%;display:grid;place-items:center';
      body.style.cssText = 'position:relative;transform-style:preserve-3d';
      for (let i = 0; i < 6; i++) { const face = document.createElement('i'); face.style.cssText = 'position:absolute;inset:0;background:#1b1213 center/cover'; body.append(face); }
      box.append(body);
      return box;
    }

    shapeCube(entry, picture) {
      const { layer, content } = entry, body = content.firstChild, size = Math.min(layer.w, layer.h) * .66, tone = this.tone || '#d6453c';
      body.style.width = body.style.height = size + 'px';
      [...body.children].forEach((face, i) => {
        const turn = i < 4 ? `rotateY(${i * 90}deg)` : `rotateX(${i === 4 ? 90 : -90}deg)`;
        face.style.transform = `${turn} translateZ(${size / 2}px)`;
        const dark = `rgba(0,0,0,${[0, .3, .5, .3, 0, .65][i]})`;
        face.style.backgroundImage = `linear-gradient(${dark},${dark}),` + (picture ? `url("${picture}")` : `linear-gradient(135deg,${tone},#1b1213)`);
      });
      entry.body = body;
    }

    styleCover(entry) {
      const { layer, node, content } = entry, look = layer.style || 'plain', s = content.style, picture = this.picture;
      const key = look + picture.length + this.songKey + layer.w + 'x' + layer.h;
      const shade = layer.tint && this.tone ? rgba(this.tone, .55) : 'rgba(0,0,0,.6)', cut = look === 'plain' && SHAPES[layer.mask];
      node.style.filter = layer.shadow && cut ? `drop-shadow(0 ${layer.shadow * .3}px ${layer.shadow}px ${shade})` : '';
      s.cssText = 'position:relative;width:100%;height:100%';
      if (layer.shadow && look === 'cube') s.background = `radial-gradient(closest-side,${shade},transparent)`;
      else if (layer.shadow && !cut) s.boxShadow = `0 ${layer.shadow * .3}px ${layer.shadow * 1.6}px ${shade}`;
      if (look !== 'cube') { s.borderRadius = look === 'plain' && layer.mask !== 'circle' ? (layer.radius || 0) + 'px' : '50%'; s.clipPath = look === 'plain' ? SHAPES[layer.mask] || '' : ''; s.overflow = 'hidden'; }
      if (key === entry.faceKey) return;
      const first = entry.faceSong === undefined || entry.faceSong === this.songKey;
      entry.faceKey = key; entry.faceSong = this.songKey ?? ''; entry.body = null;
      if (look === 'cube') {
        const cube = this.cube();
        content.replaceChildren(cube);
        this.shapeCube({ ...entry, content: cube }, picture); entry.body = cube.firstChild;
        return;
      }
      const face = document.createElement('div'), art = document.createElement('div');
      face.style.cssText = 'position:absolute;inset:0;border-radius:inherit';
      art.style.cssText = 'position:absolute;inset:0;background:center/cover #1b1213;display:grid;place-items:center;color:' + (this.tone || '#ef4444');
      if (picture) art.style.backgroundImage = `url("${picture}")`;
      else { art.textContent = '♫'; art.style.fontSize = Math.min(layer.w, layer.h) * .38 + 'px'; }
      if (look === 'vinyl') {
        face.style.background = 'conic-gradient(from 20deg,#0000 0 6%,#ffffff26 12%,#0000 19% 50%,#ffffff1c 58%,#0000 66%),repeating-radial-gradient(circle,#0c0a0a 0 3px,#1d1919 4px 5px)';
        art.style.inset = '29%'; art.style.borderRadius = '50%'; art.style.boxShadow = '0 0 0 4px #0008'; art.style.fontSize = Math.min(layer.w, layer.h) * .16 + 'px';
      }
      if (look === 'disc') { const ring = document.createElement('div'); ring.style.cssText = 'position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 40deg,#f0f3,#0ff3,#ff03,#fff5,#f0f3,#0ff3,#fff4,#f0f3)'; face.append(art, ring); } else face.append(art);
      if (look !== 'plain') { const hole = document.createElement('div'); hole.style.cssText = `position:absolute;inset:${look === 'disc' ? 43 : 48.6}%;border-radius:50%;background:#0d090a;box-shadow:0 0 0 ${look === 'disc' ? 6 : 0}px #ffffff55`; face.append(hole); entry.body = face; }
      const old = [...content.children];
      content.append(face);
      if (first || layer.change === 'none') { old.forEach(o => o.remove()); return; }
      const moves = { fade: [{ opacity: 0 }, { opacity: 1 }], zoom: [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], slide: [{ transform: 'translateX(100%)' }, { transform: 'none' }] };
      if (layer.change === 'flip' || !moves[layer.change]) content.animate([{ transform: 'perspective(1400px) rotateY(-180deg)' }, { transform: 'perspective(1400px) rotateY(0)' }], { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)' });
      else art.animate(moves[layer.change], { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)' });
      setTimeout(() => old.forEach(o => o.remove()), layer.change === 'flip' ? 120 : 700);
    }

    // Text
    write(entry, text) {
      if (entry.shown === text) return;
      entry.shown = text;
      const { layer, content } = entry, line = document.createElement('span');
      entry.letters = null;
      if (LETTERS[layer.letters]) {
        entry.letters = [];
        for (const part of text.slice(0, 160).split(/(\s+)/)) {
          if (!part.trim()) { line.append(part); continue; }
          const word = document.createElement('span');
          word.style.cssText = 'display:inline-block;white-space:nowrap';
          for (const sign of part) { const letter = document.createElement('span'); letter.textContent = sign; letter.style.display = 'inline-block'; word.append(letter); entry.letters.push(letter); }
          line.append(word);
        }
        if (entry.letters.length <= 40) for (const letter of entry.letters) letter.style.willChange = 'transform';
      } else line.textContent = text;
      line.style.flex = 'none'; line.style.maxWidth = '100%';
      content.replaceChildren(line);
      content.style.justifyContent = { left: 'flex-start', right: 'flex-end' }[layer.align] || 'center';
      if (layer.type !== 'song' || layer.long === 'wrap') return;
      line.style.maxWidth = 'none'; line.style.whiteSpace = 'pre';
      content.style.fontSize = (layer.size || 90) + 'px';
      const room = layer.w, wide = line.offsetWidth;
      if (wide <= room) return;
      if (layer.long === 'scroll') {
        content.style.justifyContent = 'flex-start'; content.style.overflow = 'hidden';
        line.animate([{ transform: 'none', offset: 0 }, { transform: 'none', offset: .12 }, { transform: `translateX(${room - wide}px)`, offset: .88 }, { transform: `translateX(${room - wide}px)`, offset: 1 }], { duration: 4000 + (wide - room) * 14, iterations: Infinity, direction: 'alternate' });
      } else {
        content.style.fontSize = Math.max((layer.size || 90) * .3, (layer.size || 90) * room / wide * .99) + 'px';
        Object.assign(line.style, { maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', paddingBottom: '.15em' });
      }
    }

    songText(layer) {
      const song = this.shownSong;
      return song ? String((SONG[layer.show] || SONG.title)(song, this.at()) || '') : '';
    }

    replay(id) {
      const entry = this.nodes.get(id);
      if (entry) { entry.born = this.time; entry.settled = false; }
    }

    replayAll() { for (const id of this.nodes.keys()) this.replay(id); }

    style(entry) {
      const { node, content } = entry, layer = this.colors(entry.layer);
      entry.look = layer; entry.stamp = '';
      node.style.width = layer.w + 'px';
      node.style.height = layer.h + 'px';
      node.style.display = layer.hidden ? 'none' : '';
      node.style.mixBlendMode = layer.blend || 'normal';
      const s = content.style;
      if (layer.type === 'cover') this.styleCover(entry);
      else if (layer.type === 'image' && layer.solid) this.shapeCube(entry, this.source(layer.src));
      else if (layer.type === 'image' || layer.type === 'video') {
        if (entry.src !== layer.src) { entry.src = layer.src; content.src = this.source(layer.src); }
        s.objectFit = layer.fit || 'cover';
        s.borderRadius = layer.mask === 'circle' ? '50%' : (layer.radius || 0) + 'px';
        s.clipPath = SHAPES[layer.mask] || '';
        s.filter = `blur(${layer.blur || 0}px) brightness(${layer.brightness ?? 100}%) saturate(${layer.saturate ?? 100}%)`;
        node.style.filter = layer.shadow ? `drop-shadow(0 ${layer.shadow * .3}px ${layer.shadow}px rgba(0,0,0,.6))` : '';
      } else if (layer.type === 'text' || layer.type === 'clock' || layer.type === 'song') {
        s.cssText = `width:100%;height:100%;display:flex;align-items:center;white-space:pre-wrap;line-height:1.08;justify-content:${{ left: 'flex-start', right: 'flex-end' }[layer.align] || 'center'};text-align:${layer.align || 'center'}`;
        s.fontFamily = `"${(layer.font || 'Bahnschrift').replace(/["\\]/g, '')}","Segoe UI",sans-serif`;
        s.fontSize = (layer.size || 90) + 'px';
        s.fontWeight = layer.weight || 600;
        s.letterSpacing = (layer.spacing || 0) + 'px';
        s.color = layer.color;
        s.fontVariantNumeric = 'tabular-nums';
        const thick = Math.round(layer.thick || 0), deep = mixColor(layer.color || '#ffffff', '#000000', .55, 1);
        s.textShadow = [...Array.from({ length: thick }, (_, i) => `${(i + 1) * .5}px ${i + 1}px 0 ${deep}`), thick && `${thick}px ${thick * 1.6}px ${thick * 1.4}px rgba(0,0,0,.55)`, layer.glow && `0 0 ${layer.glow}px ${rgba(layer.glowColor || layer.color, .75)}`].filter(Boolean).join(',');
        entry.shown = undefined;
        this.write(entry, layer.type === 'text' ? layer.text ?? '' : layer.type === 'song' ? this.songText(layer) : (FORMATS[layer.format] || FORMATS.time)(new Date()));
      } else if (layer.type === 'shape') {
        s.cssText = 'width:100%;height:100%;box-sizing:border-box';
        s.background = layer.color2 && layer.gradient ? `linear-gradient(${layer.angle ?? 160}deg,${layer.color},${layer.color2})` : layer.color;
        s.borderRadius = layer.kind === 'circle' ? '50%' : layer.kind === 'rect' ? (layer.radius || 0) + 'px' : '';
        s.clipPath = SHAPES[layer.kind] || '';
        s.filter = layer.blur ? `blur(${layer.blur}px)` : '';
        node.style.filter = layer.glow ? `drop-shadow(0 0 ${layer.glow}px ${rgba(layer.color, .8)})` : '';
      }
      this.place(entry);
    }

    place(entry) {
      const { layer, node } = entry, t = this.time;
      const motion = { ...(MOTIONS[layer.motion] || MOTIONS.none)(t * (layer.motionSpeed ?? 100) / 100 + (layer.phase || 0), layer.motionAmount ?? 40, layer) };
      const mode = layer.audioMode || 'size', own = entry.ctx && (mode === 'size' || layer.type === 'particles' || layer.type === 'waves' || layer.type === 'solid');
      const hit = own ? 0 : this.loud(layer.audioOn) * (layer.audio || 0) / 100, beat = mode === 'size' ? hit * .4 : 0, add = (key, value) => { motion[key] = (motion[key] || 0) + value; };
      if (hit && mode === 'hop') add('y', -hit * 160);
      if (hit && mode === 'turn') add('r', hit * 24);
      if (hit && mode === 'tilt') add('ry', hit * 50);
      if (hit && mode === 'shake') { add('x', Math.sin(t * 53) * hit * 26); add('y', Math.cos(t * 47) * hit * 26); }
      if (mode === 'flash' && layer.audio) motion.o = (motion.o ?? 1) * (1 - layer.audio / 100 + hit);
      const enter = ENTER[layer.enter];
      if (enter && !entry.settled) {
        const p = clamp((t - entry.born - (layer.enterDelay || 0)) / Math.max(.1, layer.enterTime ?? 1), 0, 1), q = (1 - p) ** 3, from = enter(q, p);
        for (const key of ['x', 'y', 'r', 'rx', 'ry']) if (from[key]) add(key, from[key]);
        motion.s = (motion.s || 1) * (from.s ?? 1); motion.o = (motion.o ?? 1) * (from.solid ? (p > 0 ? 1 : 0) : Math.min(1, p * 1.8)); entry.settled = p >= 1;
      }
      const depth = (layer.depth || 0) * .9;
      const x = layer.x - layer.w / 2 + (motion.x || 0) - this.mouse.x * depth;
      const y = layer.y - layer.h / 2 + (motion.y || 0) - this.mouse.y * depth;
      const face = layer.faceMouse || 0, rx = (layer.tiltX || 0) + (motion.rx || 0) - this.mouse.y * face, ry = (layer.tiltY || 0) + (motion.ry || 0) + this.mouse.x * face;
      const space = rx || ry ? ` perspective(1600px) rotateX(${rx}deg) rotateY(${ry}deg)` : '';
      node.style.transform = `translate(${x}px,${y}px)${space} rotate(${(layer.rotation || 0) + (motion.r || 0)}deg) scale(${(motion.s || 1) * (1 + beat)})`;
      node.style.opacity = clamp((layer.opacity ?? 100) / 100 * (motion.o ?? 1) * entry.seen, 0, 1);
    }

    loud(name) {
      const { bands, bass } = live().audio, range = BANDS[name];
      if (!range || name === 'bass') return bass;
      let sum = 0;
      for (let i = range[0]; i < range[1]; i++) sum += bands[i];
      return Math.min(1, sum / (range[1] - range[0]) * 1.6);
    }

    animateLetters(entry) {
      const { layer, letters } = entry, move = LETTERS[layer.letters], t = this.time * (layer.lettersSpeed ?? 100) / 100, bands = live().audio.bands;
      letters.forEach((letter, i) => {
        const m = move(t, i, letters.length, bands);
        letter.style.transform = `translateY(${m.y || 0}em) rotate(${m.r || 0}deg) scale(${m.s ?? 1})` + (m.ry ? ` rotateY(${m.ry}deg)` : '');
        if (m.o !== undefined) letter.style.opacity = m.o;
        if (m.hue !== undefined) letter.style.color = `hsl(${m.hue} 90% 66%)`;
      });
    }

    frame(delta) {
      sample = this.sample;
      this.time += delta;
      const m = this.mouse, follow = Math.min(1, delta * 4);
      m.x += (m.tx - m.x) * follow; m.y += (m.ty - m.y) * follow;
      const now = new Date(), song = live().media || null, playing = !!song?.playing;
      if (song !== this.song || this.songKey === undefined) this.takeSong(song);
      for (const entry of this.nodes.values()) {
        const layer = entry.layer;
        if (layer.hidden) continue;
        if (layer.type === 'clock') {
          this.write(entry, (FORMATS[layer.format] || FORMATS.time)(now));
        } else if (layer.type === 'song') this.write(entry, this.songText(layer));
        if (entry.letters) this.animateLetters(entry);
        if (entry.body) this.turnBody(entry, delta, playing);
        const goal = this.editing || !layer.when || layer.when === 'always' || (layer.when === 'playing') === playing ? 1 : 0, fading = entry.seen !== goal;
        if (fading) entry.seen = goal > entry.seen ? Math.min(1, entry.seen + delta * 2) : Math.max(0, entry.seen - delta * 2);
        if (!entry.seen && !fading) continue;
        if (entry.ctx) this.paint(entry, delta);
        if (fading || (ENTER[layer.enter] && !entry.settled) || (layer.motion && layer.motion !== 'none') || layer.audio || layer.depth || layer.faceMouse) this.place(entry);
      }
      sample = null;
    }

    turnBody(entry, delta, playing) {
      const { layer, body } = entry, moving = layer.type === 'image' || layer.turning !== 'playing' || playing || (this.sample && !this.song);
      const speed = layer.turning === 'never' ? 0 : (layer.turnSpeed ?? 100) / 100;
      entry.angle = (entry.angle || 0) + (moving ? delta * speed * 60 : 0);
      const cube = layer.type === 'image' || layer.style === 'cube', beat = live().audio.bass * (layer.audio || 0) / 250;
      body.style.transform = cube ? `perspective(1800px) rotateX(${-16 + Math.sin(this.time * .6) * 9}deg) rotateY(${entry.angle * .7 - 28}deg) scale(${1 + beat})` : `rotate(${entry.angle * 1.6}deg)`;
    }

    paint(entry, delta) {
      const { ctx, content } = entry, layer = entry.look;
      if (layer.type === 'progress' && layer.style !== 'wave') {
        const stamp = `${Math.round(this.share() * Math.max(layer.w, layer.h) * 2)}|${this.scale}`;
        if (entry.stamp === stamp) return;
        entry.stamp = stamp;
      }
      const ratio = Math.min(1.5, this.scale * (window.devicePixelRatio || 1), 1800 / Math.max(layer.w, layer.h));
      const key = `${layer.w}x${layer.h}x${ratio.toFixed(2)}`;
      if (key !== entry.sized) {
        entry.sized = key;
        content.width = Math.max(1, layer.w * ratio);
        content.height = Math.max(1, layer.h * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, layer.w, layer.h);
      painters[layer.type](ctx, layer.w, layer.h, layer, entry.memory, delta, this.time, this);
    }

    start() {
      if (window.trs) {
        trs.on('mouse', e => { this.mouse.tx = clamp(e.x - .5, -.5, .5); this.mouse.ty = clamp(e.y - .5, -.5, .5); });
        trs.on('visibility', visible => this.root.querySelectorAll('video').forEach(v => visible ? v.play() : v.pause()));
        this.stop = trs.loop(delta => this.frame(delta));
      } else {
        let last = performance.now(), running = true;
        const loop = now => { if (!running) return; this.frame(Math.min(.1, (now - last) / 1000)); last = now; requestAnimationFrame(loop); };
        requestAnimationFrame(loop);
        this.stop = () => { running = false; };
      }
      return this;
    }

    destroy() {
      this.stop?.();
      this.observer.disconnect();
      this.backdrop.remove();
      this.stage.remove();
    }
  }

  TrsScene.WIDTH = STAGE_W;
  TrsScene.HEIGHT = STAGE_H;
  const SONG_LAYERS = ['cover', 'song', 'progress'];
  TrsScene.needs = scene => ({
    audio: scene.layers.some(l => !l.hidden && (l.type === 'bars' || l.audio > 0 || l.letters === 'music')),
    media: !!scene.background?.tint || scene.background?.type === 'cover' || scene.layers.some(l => !l.hidden && (SONG_LAYERS.includes(l.type) || l.tint || l.enterSong || (l.when && l.when !== 'always'))),
    stats: scene.layers.some(l => !l.hidden && l.type === 'gauge'),
    mouse: scene.layers.some(l => !l.hidden && (l.depth > 0 || l.faceMouse > 0))
  });
  window.TrsScene = TrsScene;
})();
