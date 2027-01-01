(() => {
  const bridge = window.chrome?.webview;
  if (window.top !== window || !bridge || !location.hash.endsWith('&transition')) return;

  const nextFrame = window.requestAnimationFrame.bind(window);
  const page = () => document.documentElement;
  const hide = on => { if (page()) page().style.visibility = on ? 'hidden' : ''; };
  const patience = setTimeout(() => hide(false), 1500);
  if (page()) hide(true);
  else new MutationObserver((_, watcher) => { if (page()) { watcher.disconnect(); hide(!started); } }).observe(document, { childList: true });
  let started = false;

  bridge.addEventListener('message', function receive({ data }) {
    if (data?.type !== 'transition') return;
    bridge.removeEventListener('message', receive);
    run(data).catch(error => console.error(error)).finally(() => { started = true; clearTimeout(patience); hide(false); });
  });
  bridge.postMessage('transition');

  const ready = () => document.readyState === 'complete' ? Promise.resolve() : new Promise(done => addEventListener('load', done, { once: true }));
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const random = (seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(Math.floor(Math.random() * 1e9) + 1);

  // Scherben
  const SHARD_VERTEX = `
    attribute vec2 point, center; attribute vec3 chance, corner;
    uniform float time, aspect, mode; varying vec2 uv; varying vec3 edge; varying float light, fade;
    mat3 turn(vec3 a, float r) {
      float s = sin(r), c = cos(r), k = 1. - c; a = normalize(a);
      return mat3(a.x*a.x*k+c, a.x*a.y*k+a.z*s, a.x*a.z*k-a.y*s, a.x*a.y*k-a.z*s, a.y*a.y*k+c, a.y*a.z*k+a.x*s, a.x*a.z*k+a.y*s, a.y*a.z*k-a.x*s, a.z*a.z*k+c);
    }
    void main() {
      uv = vec2(point.x / aspect, point.y) * .5 + .5; edge = corner;
      vec3 local = vec3(point - center, 0.), at = vec3(center, 0.); vec3 normal = vec3(0., 0., 1.);
      if (mode > 2.5) {
        float p = clamp(time / 1.05, 0., 1.), e = p * p * p; mat3 spin = turn(vec3(1., 0., 0.), -e * 1.6);
        local = spin * vec3(point + vec2(0., 1.), 0.); normal = spin * normal; at = vec3(0., -1. - e * .25, 0.); fade = 1. - smoothstep(.96, 1., p);
      } else if (mode > 1.5) {
        float p = clamp((time - (center.x / aspect + 1.) * .36) / .6, 0., 1.), e = p * p * (3. - 2. * p); mat3 spin = turn(vec3(0., 1., 0.), e * 1.5707);
        local = spin * local; normal = spin * normal; at.z = sin(p * 3.1416) * .4; fade = step(p, .995);
      } else if (mode > .5) {
        float p = clamp((time - length(center) * .34 - chance.x * .08) / .62, 0., 1.), e = p * p * (3. - 2. * p);
        mat3 spin = turn(vec3(center.y + .001, -center.x - .002, 0.), e * 1.5707);
        local = spin * local * (1. - e * .25); normal = spin * normal; at.z = sin(p * 3.1416) * .34; fade = step(p, .995);
      } else {
        float reach = length(center), p = max(0., time - reach * .2 - chance.z * .06), crack = min(1., max(0., time - reach * .05) * 9.);
        mat3 spin = turn(chance * 2. - 1., crack * .05 * (chance.y - .5) + p * (1.5 + chance.x * 4.5));
        local = spin * local; normal = spin * normal;
        vec2 away = reach > .001 ? center / reach : vec2(0.);
        at.xy += away * p * (.35 + chance.y * .9) / (.5 + reach * .5); at.y -= p * p * 1.7;
        at.z = crack * .012 * chance.x + p * (.25 + chance.z * 1.9); fade = 1. - smoothstep(.75, 1.25, p);
      }
      light = .82 + .18 * normal.z + pow(max(0., dot(normal, normalize(vec3(-.45, .6, .66)))), 18.) * 1.1 * smoothstep(0., .1, time - length(center) * .05);
      vec3 world = at + local; float depth = 2.6 - world.z;
      gl_Position = vec4(world.x * 2.6 / aspect, world.y * 2.6, (depth - 1.5) * .5, max(.02, depth));
      if (depth < .12) gl_Position = vec4(9., 9., 9., 1.);
    }`;
  const SHARD_PIXEL = `
    precision highp float; uniform sampler2D picture; uniform float time, mode; varying vec2 uv; varying vec3 edge; varying float light, fade;
    void main() {
      if (uv.x < -.002 || uv.x > 1.002 || uv.y < -.002 || uv.y > 1.002) discard;
      vec3 color = texture2D(picture, clamp(uv, 0., 1.)).rgb * light; float rim = min(edge.x, min(edge.y, edge.z));
      if (mode < .5) color += vec3(1., .82, .78) * smoothstep(.018, 0., rim) * smoothstep(0., .08, time) * .75;
      if (!gl_FrontFacing) color = mix(color, vec3(.2, .03, .03), .45);
      gl_FragColor = vec4(color, 1.) * fade;
    }`;

  // Blatt und Kugel
  const SHEET_VERTEX = `
    attribute vec2 point; uniform float time, aspect, mode; varying vec2 uv; varying float light;
    void main() {
      uv = vec2(point.x / aspect, point.y) * .5 + .5; vec3 world = vec3(point, 0.), normal = vec3(0., 0., 1.);
      if (mode < .5) {
        float p = clamp(time / 1.35, 0., 1.), e = p * p * (3. - 2. * p), R = .3; vec2 dir = normalize(vec2(1., -.38));
        float far = aspect * dir.x - dir.y, at = mix(far + .05, -far - 1.3, e), along = dot(point, dir), d = along - at;
        if (d > 0.) {
          float turn = d / R, q = turn < 3.1416 ? at + R * sin(turn) : at - (d - 3.1416 * R);
          world = vec3(point + dir * (q - along), turn < 3.1416 ? R * (1. - cos(turn)) : 2. * R); normal.z = cos(min(turn, 3.1416));
        }
        light = .5 + .5 * abs(normal.z) + .25 * (1. - abs(normal.z)) * step(0., d);
      } else {
        float p = clamp(time / .75, 0., 1.), e = p * p * (3. - 2. * p), lon = point.x / aspect * 3.1416, lat = point.y * 1.5708, a = time * time * 3.2 * e, q = max(0., time - .7);
        vec3 ball = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon)), spun = vec3(ball.x * cos(a) + ball.z * sin(a), ball.y, ball.z * cos(a) - ball.x * sin(a));
        world = mix(world, spun * .52, e) + vec3(q * .5, q * 1.9 - q * q * 5.2, q * .5); normal = normalize(mix(normal, spun, e));
        light = mix(1., .25 + .85 * max(0., dot(normal, normalize(vec3(-.45, .6, .7)))) + pow(max(0., dot(normal, normalize(vec3(-.3, .5, .85)))), 24.) * .6, e);
      }
      float depth = 2.6 - world.z; gl_Position = vec4(world.x * 2.6 / aspect, world.y * 2.6, (depth - 1.5) * .5, max(.02, depth));
    }`;
  const SHEET_PIXEL = `
    precision highp float; uniform sampler2D picture; uniform float mode; varying vec2 uv; varying float light;
    void main() { vec3 color = texture2D(picture, uv).rgb; if (!gl_FrontFacing && mode < .5) color = mix(color, vec3(.93, .88, .85), .72); gl_FragColor = vec4(color * light, 1.); }`;

  // Feuer Strudel Schmelze
  const VEIL_PIXEL = `
    precision highp float; varying vec2 at; uniform sampler2D picture; uniform float time, aspect, mode;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
    void main() {
      vec2 uv = at * .5 + .5, p = at * vec2(aspect, 1.);
      if (mode < .5) {
        float n = (noise(p * 2.2) * .5 + noise(p * 5.) * .28 + noise(p * 12.) * .14 + noise(p * 30.) * .08) * .8 + length(p) * .2, d = n - (time / 1.7 * 1.35 - .12);
        vec3 fire = mix(vec3(1., .22, .04), vec3(1., .86, .45), smoothstep(.05, 0., abs(d)));
        if (d < 0.) { gl_FragColor = vec4(fire * exp(d * 26.) * .8, 0.); return; }
        vec3 color = texture2D(picture, uv).rgb * smoothstep(.01, .16, d) + fire * exp(-d * 42.) * smoothstep(0., .12, time);
        gl_FragColor = vec4(color, 1.);
      } else if (mode < 1.5) {
        float t = clamp(time / 1.5, 0., 1.), e = t * t, r = length(p), a = e * 11. * exp(-r * .9), s = sin(a), c = cos(a); vec2 q = mat2(c, s, -s, c) * p / max(.0001, 1. - e), from = vec2(q.x / aspect, q.y) * .5 + .5;
        if (from.x < 0. || from.x > 1. || from.y < 0. || from.y > 1.) discard;
        gl_FragColor = vec4(texture2D(picture, from).rgb * (1. - e * .5) + vec3(1., .4, .3) * e * exp(-r * 7.) * .7, 1.);
      } else {
        float h = noise(vec2(uv.x * 7., 1.)) * .6 + noise(vec2(uv.x * 26., 4.)) * .4, fall = pow(max(0., time * 1.25 - h * .8), 2.) * 1.25, y = uv.y + fall * (1. - uv.y * .25);
        if (y > 1.) discard;
        gl_FragColor = vec4(texture2D(picture, vec2(uv.x + sin(y * 24.) * fall * .006, y)).rgb * (1. + smoothstep(.035, 0., 1. - y) * .5 * step(.001, fall)), 1.);
      }
    }`;

  // Kristall
  const GEM_VERTEX = `
    attribute vec3 place, face; uniform float time, aspect; varying vec3 normal;
    void main() {
      float p = clamp(time / .46, 0., 1.), e = p * p, a = time * 7., c = cos(a), s = sin(a), lean = 1.35 * (1. - e * .15), q = cos(lean), w = sin(lean);
      vec3 v = vec3(place.x * c - place.z * s, place.y, place.x * s + place.z * c), n = vec3(face.x * c - face.z * s, face.y, face.x * s + face.z * c);
      v = vec3(v.x, v.y * q - v.z * w, v.y * w + v.z * q); normal = vec3(n.x, n.y * q - n.z * w, n.y * w + n.z * q);
      vec3 world = v * .3 + vec3(.34 * (1. - e), .5 * (1. - e), 2.05 * (1. - e)); float depth = 2.6 - world.z;
      gl_Position = vec4(world.x * 2.6 / aspect, world.y * 2.6, (depth - 1.5) * .5, max(.02, depth));
    }`;
  const GEM_PIXEL = `
    precision highp float; varying vec3 normal;
    void main() {
      vec3 n = normalize(normal); float d = max(0., dot(n, normalize(vec3(-.5, .7, .6))));
      gl_FragColor = vec4(mix(vec3(.38, .02, .03), vec3(1., .3, .26), d) + pow(d, 14.) * .8 + pow(1. - abs(n.z), 3.) * .35, 1.);
    }`;

  // Druckwelle
  const WAVE_VERTEX = 'attribute vec2 point; varying vec2 at; void main() { at = point; gl_Position = vec4(point, 0., 1.); }';
  const WAVE_PIXEL = `
    precision highp float; varying vec2 at; uniform float time, aspect;
    void main() {
      float d = length(at * vec2(aspect, 1.)), ring = exp(-pow((d - time * 2.7) * 13., 2.)) * exp(-time * 2.6), flash = exp(-d * 3.2) * exp(-time * 9.) * 1.5;
      gl_FragColor = vec4(vec3(1., .5, .42) * ring * .8 + vec3(1., .86, .8) * flash, 0.);
    }`;

  function shatterMesh(aspect) {
    const rings = [0, .1, .24, .42, .66, .96, 1.34, 1.8, 2.5], sectors = 24, data = [];
    const points = rings.map((r, i) => Array.from({ length: sectors }, (_, k) => {
      const a = (k + (i && i < 8 ? random() * .7 - .35 : 0) + i * .5) / sectors * Math.PI * 2, size = i && i < 8 ? r * (1 + random() * .3 - .15) : r;
      return [Math.cos(a) * size, Math.sin(a) * size];
    }));
    const add = (a, b, c) => data.push([a, b, c]);
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sectors; k++) {
      const n = (k + 1) % sectors, a = points[i][k], b = points[i][n], c = points[i + 1][k], d = points[i + 1][n];
      if (i) { if (random() < .5) { add(a, c, d); add(a, d, b); } else { add(a, c, b); add(b, c, d); } } else add([0, 0], c, d);
    }
    return pack(data.filter(t => t.some(p => Math.abs(p[0]) < aspect + .5 && Math.abs(p[1]) < 1.5)).map(t => [t]));
  }

  function tileMesh(aspect) {
    const columns = Math.round(aspect * 6), rows = 6, groups = [];
    for (let x = 0; x < columns; x++) for (let y = 0; y < rows; y++) {
      const l = (x / columns * 2 - 1) * aspect, r = ((x + 1) / columns * 2 - 1) * aspect, b = y / rows * 2 - 1, t = (y + 1) / rows * 2 - 1;
      groups.push([[[l, b], [r, b], [r, t]], [[l, b], [r, t], [l, t]]]);
    }
    return pack(groups);
  }

  function stripMesh(aspect) {
    const count = 16;
    return pack(Array.from({ length: count }, (_, i) => {
      const l = (i / count * 2 - 1) * aspect, r = ((i + 1) / count * 2 - 1) * aspect;
      return [[[l, -1], [r, -1], [r, 1]], [[l, -1], [r, 1], [l, 1]]];
    }));
  }

  const plateMesh = aspect => pack([[[[-aspect, -1], [aspect, -1], [aspect, 1]], [[-aspect, -1], [aspect, 1], [-aspect, 1]]]]);

  function sheetMesh(aspect) {
    const columns = 96, rows = 54, data = [], at = (x, y) => [(x / columns * 2 - 1) * aspect, y / rows * 2 - 1];
    for (let x = 0; x < columns; x++) for (let y = 0; y < rows; y++) data.push(...at(x, y), ...at(x + 1, y), ...at(x + 1, y + 1), ...at(x, y), ...at(x + 1, y + 1), ...at(x, y + 1));
    return new Float32Array(data);
  }

  const SHARD = [SHARD_VERTEX, SHARD_PIXEL, [['point', 2], ['center', 2], ['chance', 3], ['corner', 3]]], SHEET = [SHEET_VERTEX, SHEET_PIXEL, [['point', 2]]], VEIL = [WAVE_VERTEX, VEIL_PIXEL, [['point', 2]]];
  const fullMesh = () => new Float32Array([-1, -1, 3, -1, -1, 3]);
  const STYLES = {
    shatter: { kit: SHARD, mesh: shatterMesh, mode: 0, length: 1.75, gem: true },
    tiles: { kit: SHARD, mesh: tileMesh, mode: 1, length: 1.5 },
    strips: { kit: SHARD, mesh: stripMesh, mode: 2, length: 1.4 },
    fall: { kit: SHARD, mesh: plateMesh, mode: 3, length: 1.1 },
    page: { kit: SHEET, mesh: sheetMesh, mode: 0, length: 1.35 },
    ball: { kit: SHEET, mesh: sheetMesh, mode: 1, length: 1.8 },
    burn: { kit: VEIL, mesh: fullMesh, mode: 0, length: 1.75 },
    vortex: { kit: VEIL, mesh: fullMesh, mode: 1, length: 1.5 },
    melt: { kit: VEIL, mesh: fullMesh, mode: 2, length: 1.75 }
  };

  function pack(groups) {
    const data = [], corners = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (const group of groups) {
      const all = group.flat(), center = [0, 1].map(i => (Math.min(...all.map(p => p[i])) + Math.max(...all.map(p => p[i]))) / 2), chance = [random(), random(), random()];
      for (const triangle of group) triangle.forEach((p, i) => data.push(...p, ...center, ...chance, ...corners[i]));
    }
    return new Float32Array(data);
  }

  function gemMesh() {
    const ring = (y, r) => Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3) * r, y, Math.sin(i * Math.PI / 3) * r]), high = ring(.52, .42), low = ring(-.46, .42), data = [];
    const add = (a, b, c) => {
      const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const mid = a.map((v, i) => v + b[i] + c[i]), side = n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0 ? -1 : 1;
      for (const p of [a, b, c]) data.push(...p, ...n.map(v => v * side));
    };
    for (let i = 0; i < 6; i++) { const n = (i + 1) % 6; add([0, 1, 0], high[i], high[n]); add([0, -1, 0], low[i], low[n]); add(high[i], low[i], low[n]); add(high[i], low[n], high[n]); }
    return new Float32Array(data);
  }

  async function run({ style, image, delay }) {
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'all:initial;position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647;pointer-events:none;visibility:visible';
    canvas.width = Math.round(innerWidth * devicePixelRatio);
    canvas.height = Math.round(innerHeight * devicePixelRatio);
    const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!gl) return;
    const aspect = innerWidth / innerHeight, look = STYLES[style] || STYLES.shatter;

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    if (image) {
      const picture = new Image();
      const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(image), c => c.charCodeAt(0))], { type: 'image/jpeg' }));
      picture.src = url;
      await picture.decode();
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, picture);
      URL.revokeObjectURL(url);
    } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([26, 15, 17]));
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);

    const part = (vertex, pixel, layout, data) => {
      const program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, pixel]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      }
      gl.linkProgram(program);
      const buffer = gl.createBuffer(), stride = layout.reduce((sum, [, size]) => sum + size, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return time => {
        gl.useProgram(program); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        for (let i = 0; i < 8; i++) gl.disableVertexAttribArray(i);
        let offset = 0;
        for (const [name, size] of layout) {
          const at = gl.getAttribLocation(program, name);
          if (at >= 0) { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride * 4, offset * 4); }
          offset += size;
        }
        gl.uniform1f(gl.getUniformLocation(program, 'time'), time);
        gl.uniform1f(gl.getUniformLocation(program, 'aspect'), aspect);
        gl.uniform1f(gl.getUniformLocation(program, 'mode'), look.mode);
        gl.drawArrays(gl.TRIANGLES, 0, data.length / stride);
      };
    };
    const old = part(...look.kit, look.mesh(aspect));
    const gem = look.gem && part(GEM_VERTEX, GEM_PIXEL, [['place', 3], ['face', 3]], gemMesh());
    const wave = look.gem && part(WAVE_VERTEX, WAVE_PIXEL, [['point', 2]], fullMesh());

    const fall = look.gem ? .46 : 0, total = fall + look.length;
    const draw = time => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      old(Math.max(0, time - fall));
      if (gem && time > 0 && time < fall) gem(time);
      gl.disable(gl.DEPTH_TEST);
      if (wave && time >= fall) wave(time - fall);
    };
    draw(0);
    page().append(canvas);
    started = true; hide(false);

    await Promise.race([ready(), wait(3000)]);
    await wait(180 + delay);
    await new Promise(done => {
      let start;
      const step = now => {
        start ??= now;
        const time = (now - start) / 1000;
        if (time > total) return done();
        draw(time);
        nextFrame(step);
      };
      nextFrame(step);
      setTimeout(done, total * 1000 + 2500);
    });
    canvas.remove();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
})();
