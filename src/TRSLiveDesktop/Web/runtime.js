(() => {
  if (window.trs) return;

  const framed = window.top !== window;
  const bridge = window.chrome && window.chrome.webview;
  const listeners = {};
  const state = { fps: 60, paused: false, props: {}, audio: { bands: new Array(64).fill(0), bass: 0, level: 0 }, stats: null, media: null, safe: { top: 0, bottom: 0, left: 0, right: 0 }, span: null };

  // Startwerte
  const hash = location.hash.match(/trs=([^&]+)/);
  if (hash) {
    try {
      const start = JSON.parse(decodeURIComponent(hash[1]));
      if (start.fps != null) state.fps = start.fps;
      Object.assign(state.props, start.props);
      Object.assign(state.safe, start.safe);
      state.span = start.span || null;
    } catch { }
  }

  const emit = (type, value) => (listeners[type] || []).forEach(fn => {
    try { fn(value); } catch (error) { console.error(error); }
  });

  // Taskleiste
  function markSafe() {
    if (!document.documentElement) return;
    for (const side in state.safe) document.documentElement.style.setProperty('--safe-' + side, state.safe[side] * 100 + (side === 'top' || side === 'bottom' ? 'vh' : 'vw'));
  }
  if (document.documentElement) markSafe();
  addEventListener('DOMContentLoaded', markSafe);

  // Bildrate
  const nativeFrame = window.requestAnimationFrame.bind(window);
  const queue = new Map();
  let nextId = 1, armed = false, lastFrame = 0;

  function arm() {
    if (armed || state.paused || !queue.size) return;
    armed = true;
    const wait = frameStep() - (performance.now() - lastFrame) - 12;
    if (wait > 6) setTimeout(() => nativeFrame(tick), wait);
    else nativeFrame(tick);
  }

  function frameStep() {
    const fps = Math.min(state.fps || Infinity, state.limit || Infinity);
    return Number.isFinite(fps) ? 1000 / fps : 0;
  }

  function tick(time) {
    armed = false;
    if (state.paused) return;
    const step = frameStep();
    if (step && time - lastFrame < step - 1.5) return arm();
    lastFrame = step ? Math.max(lastFrame + step, time - step) : time;
    const callbacks = [...queue.values()];
    queue.clear();
    for (const callback of callbacks) {
      try { callback(time); } catch (error) { console.error(error); }
    }
    arm();
  }

  window.requestAnimationFrame = callback => {
    const id = nextId++;
    queue.set(id, callback);
    arm();
    return id;
  };
  window.cancelAnimationFrame = id => queue.delete(id);

  function setPaused(paused) {
    if (state.paused === paused) return;
    state.paused = paused;
    for (const animation of document.getAnimations ? document.getAnimations() : []) {
      if (paused) animation.pause(); else animation.play();
    }
    emit('visibility', !paused);
    arm();
  }

  // Panorama
  const area = () => state.span || { w: innerWidth, h: innerHeight, x: 0, y: 0, mw: innerWidth, mh: innerHeight, ax: 0, ay: 0, aw: innerWidth, ah: innerHeight };
  const skew = Date.now() - performance.now();
  const inside = (v, low, high) => Math.min(high, Math.max(low, v));
  const wide = m => {
    const s = area(), x = inside(s.x + m.x * s.mw, 0, s.w), y = inside(s.y + m.y * s.mh, 0, s.h);
    return { px: (x - s.ax - s.aw / 2) / s.ah, py: (s.ay + s.ah / 2 - y) / s.ah };
  };

  const near = v => Math.min(1.15, Math.max(-.15, v));

  function receive(message) {
    if (!message || typeof message !== 'object') return;
    switch (message.type) {
      case 'visibility': setPaused(!message.visible); break;
      case 'config': if (message.fps != null) state.fps = message.fps; break;
      case 'props': Object.assign(state.props, message.values); emit('props', state.props); break;
      case 'audio': Object.assign(state.audio, message.data); emit('audio', state.audio); break;
      case 'safe': Object.assign(state.safe, message.data); markSafe(); emit('safe', state.safe); break;
      case 'span': state.span = message.data || null; emit('span', trs.span); break;
      case 'stats': state.stats = message.data; emit('stats', message.data); break;
      case 'media': state.media = message.data; emit('media', message.data); break;
      case 'mouse': emit('mouse', { ...message, x: near(message.x), y: near(message.y), ...wide(message) }); break;
    }
  }

  if (framed) window.addEventListener('message', e => { if (e.source === window.parent) receive(e.data); });
  else if (bridge) bridge.addEventListener('message', e => receive(e.data));

  const channels = hex => {
    let h = String(hex || '#dc2626').replace('#', '');
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    const n = parseInt(h, 16) || 0;
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  };

  window.trs = {
    get props() { return state.props; },
    get audio() { return state.audio; },
    get stats() { return state.stats; },
    get media() { return state.media; },
    get safe() { const s = state.safe; return { top: s.top * innerHeight, bottom: s.bottom * innerHeight, left: s.left * innerWidth, right: s.right * innerWidth }; },
    get span() {
      const s = area(), place = x => (x - s.ax - s.aw / 2) / s.ah, rise = y => (s.ay + s.ah / 2 - y) / s.ah;
      return { shared: !!state.span, left: place(s.x), right: place(s.x + s.mw), top: rise(s.y), bottom: rise(s.y + s.mh), stage: [place(0), place(s.w), rise(s.h), rise(0)] };
    },
    clock: () => state.span ? (performance.now() + skew - state.span.epoch) / 1000 % 10800 + 20 : performance.now() / 1000 + 20,
    get paused() { return state.paused; },
    on(type, fn) { (listeners[type] ||= []).push(fn); return () => { listeners[type] = listeners[type].filter(f => f !== fn); }; },
    receive,
    limit(fps) { state.limit = fps; },
    prop(key, fallback) { const v = state.props[key]; return v === undefined || v === '' && typeof fallback !== 'string' ? fallback : v; },

    loop(draw) {
      let last = 0, time = 0, stopped = false;
      const frame = now => {
        if (stopped) return;
        const delta = Math.min(0.1, last ? (now - last) / 1000 : 0) * (Number(state.props.speed ?? 100) / 100);
        last = now;
        time += delta;
        draw(delta, time);
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
      return () => { stopped = true; };
    },

    canvas(onResize, maxPixels = 2600000) {
      const element = document.createElement('canvas');
      element.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block';
      document.body.prepend(element);
      const view = { element, ctx: element.getContext('2d'), W: 0, H: 0 };
      const resize = () => {
        view.W = innerWidth; view.H = innerHeight;
        const ratio = Math.min(devicePixelRatio || 1, Math.sqrt(maxPixels / Math.max(1, view.W * view.H)));
        element.width = Math.max(1, Math.round(view.W * ratio));
        element.height = Math.max(1, Math.round(view.H * ratio));
        view.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        onResize?.(view);
      };
      addEventListener('resize', resize);
      resize();
      return view;
    },

    shader(fragment, uniforms, scale = 0.5) {
      const element = document.createElement('canvas');
      element.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block';
      document.body.prepend(element);
      const gl = element.getContext('webgl', { antialias: false, powerPreference: 'low-power' });
      if (!gl) return;
      const compile = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(shader));
        return shader;
      };
      const program = gl.createProgram();
      gl.attachShader(program, compile(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, 'precision highp float;uniform vec2 size;uniform float time;\n' + fragment));
      gl.linkProgram(program);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
      const at = name => gl.getUniformLocation(program, name);
      const resize = () => {
        element.width = Math.max(1, Math.round(innerWidth * scale));
        element.height = Math.max(1, Math.round(innerHeight * scale));
        gl.viewport(0, 0, element.width, element.height);
      };
      addEventListener('resize', resize);
      resize();
      trs.loop((delta, time) => {
        gl.uniform2f(at('size'), element.width, element.height);
        gl.uniform1f(at('time'), time);
        for (const [name, value] of Object.entries(uniforms(delta, time))) {
          if (Array.isArray(value)) gl['uniform' + value.length + 'fv'](at(name), value);
          else gl.uniform1f(at(name), value);
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      });
    },

    cover: song => song && typeof song.cover === 'string' && song.cover.startsWith('data:image/jpeg;base64,') ? song.cover : '',
    tone: (song, fallback) => song && /^#[0-9a-f]{6}$/i.test(song.tone || '') ? song.tone : fallback,
    songKey: song => song ? `${song.title}\n${song.artist}\n${(song.cover || '').length}` : '',
    async pixels(song, size) {
      const source = trs.cover(song);
      if (!source) return null;
      const image = new Image();
      image.src = source;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const g = canvas.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingQuality = 'high';
      g.drawImage(image, 0, 0, size, size);
      return g.getImageData(0, 0, size, size).data;
    },
    rgb: channels,
    unit: hex => channels(hex).map(c => c / 255),
    rgba: (hex, alpha) => `rgba(${channels(hex).join(',')},${alpha})`,
    mix(a, b, amount) {
      const x = channels(a), y = channels(b);
      return '#' + x.map((c, i) => Math.round(c + (y[i] - c) * amount).toString(16).padStart(2, '0')).join('');
    },
    text(element, key, fallback) {
      const apply = () => {
        const value = trs.prop(key, fallback);
        element.textContent = value;
        element.hidden = !value;
      };
      trs.on('props', apply);
      apply();
    }
  };
})();
