(() => {
  if (window.trs) return;

  const framed = window.top !== window;
  const bridge = window.chrome && window.chrome.webview;
  const listeners = {};
  const state = { fps: 60, paused: false, props: {}, audio: { bands: new Array(64).fill(0), bass: 0, level: 0 }, stats: null, media: null, safe: { top: 0, bottom: 0, left: 0, right: 0 } };

  // Startwerte
  const hash = location.hash.match(/trs=([^&]+)/);
  if (hash) {
    try {
      const start = JSON.parse(decodeURIComponent(hash[1]));
      if (start.fps != null) state.fps = start.fps;
      Object.assign(state.props, start.props);
      Object.assign(state.safe, start.safe);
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

  const near = v => Math.min(1.15, Math.max(-.15, v));

  function receive(message) {
    if (!message || typeof message !== 'object') return;
    switch (message.type) {
      case 'visibility': setPaused(!message.visible); break;
      case 'config': if (message.fps != null) state.fps = message.fps; break;
      case 'props': Object.assign(state.props, message.values); emit('props', state.props); break;
      case 'audio': Object.assign(state.audio, message.data); emit('audio', state.audio); break;
      case 'safe': Object.assign(state.safe, message.data); markSafe(); emit('safe', state.safe); break;
      case 'stats': state.stats = message.data; emit('stats', message.data); break;
      case 'media': state.media = message.data; emit('media', message.data); break;
      case 'mouse': emit('mouse', { ...message, x: near(message.x), y: near(message.y) }); break;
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

    space({ fov = 48, maxPixels = 2600000 } = {}) {
      const element = document.createElement('canvas');
      element.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block';
      document.body.prepend(element);
      const gl = element.getContext('webgl2', { antialias: true, alpha: false });
      if (!gl) return null;

      // Körper
      const shapes = {}, FLOATS = 13;
      const solid = (name, faces) => {
        const data = [];
        for (const face of faces) {
          const [a, b, c] = face, u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
          let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
          const mid = [0, 1, 2].map(i => face.reduce((sum, p) => sum + p[i], 0)), side = n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0 ? -1 : 1, length = Math.hypot(...n) * side;
          n = n.map(v => v / length);
          for (let i = 1; i < face.length - 1; i++) for (const p of [a, face[i], face[i + 1]]) data.push(...p, ...n);
        }
        const array = gl.createVertexArray();
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
        const instances = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, instances);
        [3, 3, 3, 3, 1].reduce((offset, size, i) => {
          gl.enableVertexAttribArray(i + 2); gl.vertexAttribPointer(i + 2, size, gl.FLOAT, false, FLOATS * 4, offset * 4); gl.vertexAttribDivisor(i + 2, 1);
          return offset + size;
        }, 0);
        shapes[name] = { array, instances, vertices: data.length / 6 };
      };
      const prism = (sides, radius, high, low) => {
        const ring = y => Array.from({ length: sides }, (_, i) => { const a = (i + .5) / sides * Math.PI * 2; return [Math.sin(a) * radius, y, Math.cos(a) * radius]; });
        return { top: ring(high), bottom: ring(low), walls: ring(high).map((p, i, all) => [p, all[(i + 1) % sides], ring(low)[(i + 1) % sides], ring(low)[i]]) };
      };
      const box = prism(4, Math.SQRT1_2, .5, -.5), hex = prism(6, 1, .5, -.5), gem = prism(6, .44, .5, -.44);
      solid('box', [box.top, box.bottom, ...box.walls]);
      solid('hex', [hex.top, hex.bottom, ...hex.walls]);
      solid('crystal', [...gem.walls, ...gem.top.map((p, i) => [[0, 1, 0], p, gem.top[(i + 1) % 6]]), ...gem.bottom.map((p, i) => [[0, -1, 0], p, gem.bottom[(i + 1) % 6]])]);

      const link = (vertex, pixel) => {
        const program = gl.createProgram();
        for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, pixel]]) {
          const shader = gl.createShader(type);
          gl.shaderSource(shader, '#version 300 es\nprecision highp float;\n' + source); gl.compileShader(shader);
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(shader));
          gl.attachShader(program, shader);
        }
        gl.linkProgram(program);
        const places = {};
        return { program, at: name => places[name] ??= gl.getUniformLocation(program, name) };
      };
      const AIR = 'uniform vec2 size, sun; uniform vec3 back, shine; uniform float spread; vec3 air() { vec2 p = (gl_FragCoord.xy / size - sun) * vec2(size.x / size.y, 1.); return back + shine * exp(-dot(p, p) * spread); }';
      const sky = link('void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.), 1., 1.); }', AIR + 'out vec4 color; void main() { color = vec4(air(), 1.); }');
      const body = link(`
        layout(location=0) in vec3 place; layout(location=1) in vec3 face; layout(location=2) in vec3 offset; layout(location=3) in vec3 scale; layout(location=4) in vec3 angle; layout(location=5) in vec3 tint; layout(location=6) in float glow;
        uniform mat4 view; out vec3 world, normal, paint; out float shineOut;
        mat3 turn(vec3 r) { vec3 s = sin(r), c = cos(r); return mat3(c.z, s.z, 0., -s.z, c.z, 0., 0., 0., 1.) * mat3(c.y, 0., -s.y, 0., 1., 0., s.y, 0., c.y) * mat3(1., 0., 0., 0., c.x, s.x, 0., -s.x, c.x); }
        void main() { mat3 spin = turn(angle); world = spin * (place * scale) + offset; normal = normalize(spin * (face / scale)); paint = tint; shineOut = glow; gl_Position = view * vec4(world, 1.); }`, AIR + `
        in vec3 world, normal, paint; in float shineOut; uniform vec3 eye, lamp; uniform float fog, gloss; out vec4 color;
        void main() {
          vec3 n = normalize(normal), v = normalize(eye - world), l = normalize(lamp); float d = max(0., dot(n, l)), rim = pow(1. - max(0., dot(n, v)), 3.);
          float gleam = pow(max(0., dot(n, normalize(l + v))), 42.) * gloss, low = .5 + .5 * n.y;
          vec3 c = paint * (.2 + low * .16 + d * .78) + shine * rim * .9 + vec3(1., .93, .9) * gleam + paint * shineOut;
          color = vec4(mix(air(), c, exp(-length(eye - world) * fog)), 1.);
        }`);

      // Kamera
      const view = { W: 0, H: 0, eye: [0, 0, 5], look: [0, 0, 0], FLOATS };
      const resize = () => {
        view.W = innerWidth; view.H = innerHeight;
        const ratio = Math.min(devicePixelRatio || 1, Math.sqrt(maxPixels / Math.max(1, view.W * view.H)));
        element.width = Math.max(1, Math.round(view.W * ratio)); element.height = Math.max(1, Math.round(view.H * ratio));
      };
      addEventListener('resize', resize);
      resize();
      const minus = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
      const axes = () => { const z = unit(minus(view.eye, view.look)), x = unit(cross([0, 1, 0], z)); return { x, y: cross(z, x), z }; };
      const zoom = () => 1 / Math.tan(fov * Math.PI / 360);

      view.begin = ({ back = '#120a0c', shine = '#dc2626', strength = .3, sun = [.5, .5], spread = 2.4, fog = .03, lamp = [-.5, .9, .7], gloss = .5 } = {}) => {
        const { x, y, z } = axes(), e = view.eye, f = zoom(), aspect = view.W / view.H, near = .1, far = 300, k = (far + near) / (near - far);
        const m = [[x, -dot(x, e), f / aspect], [y, -dot(y, e), f]].map(([a, t, s]) => [a[0] * s, a[1] * s, a[2] * s, t * s]), depth = [...z, -dot(z, e)];
        m.push([depth[0] * k, depth[1] * k, depth[2] * k, depth[3] * k + 2 * far * near / (near - far)], depth.map(v => -v));
        const matrix = new Float32Array(16);
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) matrix[c * 4 + r] = m[r][c];
        gl.viewport(0, 0, element.width, element.height);
        gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST);
        for (const part of [sky, body]) {
          gl.useProgram(part.program);
          gl.uniform2f(part.at('size'), element.width, element.height); gl.uniform2f(part.at('sun'), ...sun);
          gl.uniform3fv(part.at('back'), trs.unit(back)); gl.uniform3fv(part.at('shine'), trs.unit(shine).map(v => v * strength)); gl.uniform1f(part.at('spread'), spread);
          if (part === sky) { gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3); }
        }
        gl.enable(gl.DEPTH_TEST);
        gl.uniformMatrix4fv(body.at('view'), false, matrix); gl.uniform3fv(body.at('eye'), e); gl.uniform3fv(body.at('lamp'), lamp);
        gl.uniform1f(body.at('fog'), fog); gl.uniform1f(body.at('gloss'), gloss);
      };
      view.draw = (name, data, count) => {
        const shape = shapes[name];
        gl.bindVertexArray(shape.array); gl.bindBuffer(gl.ARRAY_BUFFER, shape.instances);
        gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * FLOATS), gl.DYNAMIC_DRAW);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, shape.vertices, count);
      };
      view.ground = (mx, my, height = 0) => {
        const { x, y, z } = axes(), f = zoom(), sx = (mx * 2 - 1) * view.W / view.H / f, sy = (1 - my * 2) / f, ray = [0, 1, 2].map(i => x[i] * sx + y[i] * sy - z[i]);
        if (ray[1] > -.01) return null;
        const t = (height - view.eye[1]) / ray[1];
        return [view.eye[0] + ray[0] * t, view.eye[2] + ray[2] * t];
      };
      view.put = (data, i, x, y, z, sx, sy, sz, ax, ay, az, r, g, b, glow) => {
        const o = i * FLOATS;
        data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = sx; data[o + 4] = sy; data[o + 5] = sz; data[o + 6] = ax; data[o + 7] = ay; data[o + 8] = az; data[o + 9] = r; data[o + 10] = g; data[o + 11] = b; data[o + 12] = glow;
      };
      return view;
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
