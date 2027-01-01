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
    bubbles: { spawn: p => { p.r = 4 + Math.random() * 15; p.vx = (Math.random() - .5) * 10; p.vy = -(16 + Math.random() * 44); }, sway: 18, ring: true }
  };

  const painters = {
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
    flicker: (t, a) => ({ o: 1 - Math.max(0, Math.sin(t * 9) * Math.sin(t * 5.3) * Math.sin(t * 2.1)) * a / 60 })
  };

  class TrsScene {
    constructor(root, scene, options = {}) {
      this.root = root;
      this.base = options.base || '';
      this.editing = !!options.editing;
      this.time = 0;
      this.sample = options.sample || null;
      this.mouse = { x: 0, y: 0, tx: 0, ty: 0 };
      this.nodes = new Map();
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

    source(src) { return src ? this.base + src.split('/').map(encodeURIComponent).join('/') : ''; }

    update(scene) {
      this.scene = scene;
      this.updateBackdrop(scene.background || {});
      const seen = new Set();
      (scene.layers || []).forEach((layer, index) => {
        seen.add(layer.id);
        let entry = this.nodes.get(layer.id);
        if (!entry || entry.type !== layer.type) {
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
      const key = JSON.stringify(bg);
      if (key === this.backdropKey) return;
      this.backdropKey = key;
      const node = this.backdrop;
      node.style.background = bg.type === 'gradient'
        ? `linear-gradient(${bg.angle ?? 160}deg,${bg.color},${bg.color2})`
        : bg.type === 'radial' ? `radial-gradient(circle at 50% 42%,${bg.color2},${bg.color} 75%)` : bg.color || '#120c0d';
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
      const entry = { node, type: layer.type, memory: {}, sized: '' };
      if (layer.type === 'image' || layer.type === 'video') {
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

    style(entry) {
      const { layer, node, content } = entry;
      node.style.width = layer.w + 'px';
      node.style.height = layer.h + 'px';
      node.style.display = layer.hidden ? 'none' : '';
      node.style.mixBlendMode = layer.blend || 'normal';
      const s = content.style;
      if (layer.type === 'image' || layer.type === 'video') {
        if (entry.src !== layer.src) { entry.src = layer.src; content.src = this.source(layer.src); }
        s.objectFit = layer.fit || 'cover';
        s.borderRadius = layer.mask === 'circle' ? '50%' : (layer.radius || 0) + 'px';
        s.clipPath = SHAPES[layer.mask] || '';
        s.filter = `blur(${layer.blur || 0}px) brightness(${layer.brightness ?? 100}%) saturate(${layer.saturate ?? 100}%)`;
        node.style.filter = layer.shadow ? `drop-shadow(0 ${layer.shadow * .3}px ${layer.shadow}px rgba(0,0,0,.6))` : '';
      } else if (layer.type === 'text' || layer.type === 'clock') {
        s.cssText = `width:100%;height:100%;display:flex;align-items:center;white-space:pre-wrap;line-height:1.08;justify-content:${{ left: 'flex-start', right: 'flex-end' }[layer.align] || 'center'};text-align:${layer.align || 'center'}`;
        s.fontFamily = `"${(layer.font || 'Bahnschrift').replace(/["\\]/g, '')}","Segoe UI",sans-serif`;
        s.fontSize = (layer.size || 90) + 'px';
        s.fontWeight = layer.weight || 600;
        s.letterSpacing = (layer.spacing || 0) + 'px';
        s.color = layer.color;
        s.fontVariantNumeric = 'tabular-nums';
        const thick = Math.round(layer.thick || 0), deep = mixColor(layer.color || '#ffffff', '#000000', .55, 1);
        s.textShadow = [...Array.from({ length: thick }, (_, i) => `${(i + 1) * .5}px ${i + 1}px 0 ${deep}`), thick && `${thick}px ${thick * 1.6}px ${thick * 1.4}px rgba(0,0,0,.55)`, layer.glow && `0 0 ${layer.glow}px ${rgba(layer.glowColor || layer.color, .75)}`].filter(Boolean).join(',');
        if (layer.type === 'text') content.textContent = layer.text ?? '';
        else entry.shown = '';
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
      const motion = (MOTIONS[layer.motion] || MOTIONS.none)(t * (layer.motionSpeed ?? 100) / 100 + (layer.phase || 0), layer.motionAmount ?? 40);
      const beat = entry.ctx ? 0 : live().audio.bass * (layer.audio || 0) / 250;
      const depth = (layer.depth || 0) * .9;
      const x = layer.x - layer.w / 2 + (motion.x || 0) - this.mouse.x * depth;
      const y = layer.y - layer.h / 2 + (motion.y || 0) - this.mouse.y * depth;
      const face = layer.faceMouse || 0, rx = (layer.tiltX || 0) + (motion.rx || 0) - this.mouse.y * face, ry = (layer.tiltY || 0) + (motion.ry || 0) + this.mouse.x * face;
      const space = rx || ry ? ` perspective(1600px) rotateX(${rx}deg) rotateY(${ry}deg)` : '';
      node.style.transform = `translate(${x}px,${y}px)${space} rotate(${(layer.rotation || 0) + (motion.r || 0)}deg) scale(${(motion.s || 1) * (1 + beat)})`;
      node.style.opacity = clamp((layer.opacity ?? 100) / 100 * (motion.o ?? 1), 0, 1);
    }

    frame(delta) {
      sample = this.sample;
      this.time += delta;
      const m = this.mouse, follow = Math.min(1, delta * 4);
      m.x += (m.tx - m.x) * follow; m.y += (m.ty - m.y) * follow;
      const now = new Date();
      for (const entry of this.nodes.values()) {
        const layer = entry.layer;
        if (layer.hidden) continue;
        if (layer.type === 'clock') {
          const text = (FORMATS[layer.format] || FORMATS.time)(now);
          if (text !== entry.shown) entry.content.textContent = entry.shown = text;
        }
        if (entry.ctx) this.paint(entry, delta);
        if ((layer.motion && layer.motion !== 'none') || layer.audio || layer.depth || layer.faceMouse) this.place(entry);
      }
      sample = null;
    }

    paint(entry, delta) {
      const { layer, ctx, content } = entry;
      const ratio = Math.min(1.5, this.scale * (window.devicePixelRatio || 1), 1800 / Math.max(layer.w, layer.h));
      const key = `${layer.w}x${layer.h}x${ratio.toFixed(2)}`;
      if (key !== entry.sized) {
        entry.sized = key;
        content.width = Math.max(1, layer.w * ratio);
        content.height = Math.max(1, layer.h * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, layer.w, layer.h);
      painters[layer.type](ctx, layer.w, layer.h, layer, entry.memory, delta, this.time);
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
  TrsScene.needs = scene => ({
    audio: scene.layers.some(l => !l.hidden && (l.type === 'bars' || l.audio > 0)),
    stats: scene.layers.some(l => !l.hidden && l.type === 'gauge'),
    mouse: scene.layers.some(l => !l.hidden && (l.depth > 0 || l.faceMouse > 0))
  });
  window.TrsScene = TrsScene;
})();
