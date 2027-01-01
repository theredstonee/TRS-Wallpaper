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
  let state = 1;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;

  // Scherben
  const SHARD_VERTEX = `
    attribute vec2 point, center; attribute vec3 chance, corner;
    uniform float time, aspect, mode; uniform vec2 hit; uniform vec4 globe; varying vec2 uv; varying vec3 edge, lean; varying float light, fade;
    mat3 turn(vec3 a, float r) {
      float s = sin(r), c = cos(r), k = 1. - c; a = normalize(a);
      return mat3(a.x*a.x*k+c, a.x*a.y*k+a.z*s, a.x*a.z*k-a.y*s, a.x*a.y*k-a.z*s, a.y*a.y*k+c, a.y*a.z*k+a.x*s, a.x*a.z*k+a.y*s, a.y*a.z*k-a.x*s, a.z*a.z*k+c);
    }
    void main() {
      uv = vec2(point.x / aspect, point.y) * .5 + .5; edge = corner;
      vec3 local = vec3(point - center, 0.), at = vec3(center, 0.); vec3 normal = vec3(0., 0., 1.); vec2 wide = globe.xy + center * globe.z;
      if (mode > 2.5) {
        float p = clamp(time / 1.05, 0., 1.), e = p * p * p; mat3 spin = turn(vec3(1., 0., 0.), -e * 1.6);
        local = spin * vec3(point + vec2(0., 1.), 0.); normal = spin * normal; at = vec3(0., -1. - e * .25, 0.); fade = 1. - smoothstep(.96, 1., p);
      } else if (mode > 1.5) {
        float p = clamp((time - (wide.x - globe.w) * .21) / .62, 0., 1.), e = p * p * (3. - 2. * p); mat3 spin = turn(vec3(0., 1., 0.), e * 1.5707);
        local = spin * local; normal = spin * normal; at.z = sin(p * 3.1416) * .4; fade = step(p, .995);
      } else if (mode > .5) {
        float p = clamp((time - length(wide) * .26 - chance.x * .08) / .66, 0., 1.), e = p * p * (3. - 2. * p);
        mat3 spin = turn(vec3(center.y + .001, -center.x - .002, 0.), e * 1.5707);
        local = spin * local * (1. - e * .25); normal = spin * normal; at.z = sin(p * 3.1416) * .34; fade = step(p, .995);
      } else {
        vec2 from = center - hit; float reach = length(from), p = max(0., time - reach * .2 - chance.z * .06), crack = min(1., max(0., time - reach * .05) * 9.);
        mat3 spin = turn(chance * 2. - 1., crack * .05 * (chance.y - .5) + p * (1.5 + chance.x * 4.5));
        local = spin * local; normal = spin * normal;
        vec2 away = reach > .001 ? from / reach : vec2(0.);
        at.xy += away * p * (.35 + chance.y * .9) / (.5 + reach * .5); at.y -= p * p * 1.7;
        at.z = crack * .012 * chance.x + p * (.25 + chance.z * 1.9); fade = 1. - smoothstep(.75, 1.25, p);
      }
      lean = normal; light = .58 + .42 * clamp(dot(normal, normalize(vec3(-.25, .4, .88))) * 1.1, 0., 1.);
      vec3 world = at + local; float depth = 2.6 - world.z;
      gl_Position = vec4(world.x * 2.6 / aspect, world.y * 2.6, (depth - 1.5) * .5, max(.02, depth));
      if (depth < .12) gl_Position = vec4(9., 9., 9., 1.);
    }`;
  const SHARD_PIXEL = `
    precision highp float; uniform sampler2D picture; uniform float time, mode; varying vec2 uv; varying vec3 edge, lean; varying float light, fade;
    float window(vec3 r) { return smoothstep(.16, .05, abs(r.x + .42)) * smoothstep(.75, .25, abs(r.y - .35)) + smoothstep(.10, .03, abs(r.x + .05)) * smoothstep(.75, .25, abs(r.y - .35)) * .6; }
    void main() {
      if (uv.x < -.002 || uv.x > 1.002 || uv.y < -.002 || uv.y > 1.002) discard;
      vec3 n = normalize(lean); float side = gl_FrontFacing ? 1. : -1., rim = min(edge.x, min(edge.y, edge.z)), tilt = max(0., 1. - abs(n.z)), cut = mode < .5 ? smoothstep(.045, 0., rim) * smoothstep(0., .1, tilt * 6.) : 0.;
      vec2 bend = n.xy * (.018 + cut * .07) * step(mode, .5); vec3 color = vec3(texture2D(picture, clamp(uv + bend * 1.12, 0., 1.)).r, texture2D(picture, clamp(uv + bend, 0., 1.)).g, texture2D(picture, clamp(uv + bend * .88, 0., 1.)).b) * light;
      vec3 mirror = reflect(vec3(0., 0., -1.), n * side); float shine = window(mirror) * smoothstep(.02, .2, tilt), veil = pow(tilt, 2.5);
      if (mode < .5) { color = color * (1. - cut * .35) + vec3(.80, .92, 1.) * (shine * .55 + veil * .22 + pow(cut, 3.) * .6); if (side < 0.) color = color * .7 + vec3(.03, .05, .06); }
      else { color += vec3(1., .97, .93) * (shine * .30 + veil * .08); if (side < 0.) color = mix(color * .25, vec3(.09, .08, .085), .7) + shine * .12; }
      gl_FragColor = vec4(color, 1.) * fade;
    }`;

  // Blatt und Kugel
  const SHEET_VERTEX = `
    attribute vec2 point; uniform float time, aspect, mode; varying vec2 uv; varying float light, bent, curl;
    void main() {
      bent = 0.; curl = 0.; uv = vec2(point.x / aspect, point.y) * .5 + .5; vec3 world = vec3(point, 0.), normal = vec3(0., 0., 1.);
      if (mode < .5) {
        float p = clamp(time / 1.35, 0., 1.), e = p * p * (3. - 2. * p), R = .3; vec2 dir = normalize(vec2(1., -.38));
        float far = aspect * dir.x - dir.y, at = mix(far + .05, -far - 1.3, e), along = dot(point, dir), d = along - at;
        if (d > 0.) {
          float turn = d / R, q = turn < 3.1416 ? at + R * sin(turn) : at - (d - 3.1416 * R);
          world = vec3(point + dir * (q - along), turn < 3.1416 ? R * (1. - cos(turn)) : 2. * R); normal.z = cos(min(turn, 3.1416));
        }
        bent = d / R; light = smoothstep(0., .25, e);
      } else {
        float p = clamp(time / .75 * 1.45 - (1. - length(point / vec2(aspect, 1.)) / 1.415) * .45, 0., 1.), e = p * p * (3. - 2. * p), whole = smoothstep(0., .75, time), lon = point.x / aspect * 3.1416, lat = point.y * 1.5708, a = time * time * 3.2 * whole, q = max(0., time - .7);
        vec3 ball = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon)), spun = vec3(ball.x * cos(a) + ball.z * sin(a), ball.y, ball.z * cos(a) - ball.x * sin(a));
        world = mix(world, spun * .52, e) + vec3(q * .5, q * 1.9 - q * q * 5.2, q * .5); normal = normalize(mix(normal, spun, e) + vec3(0., 0., .001)); curl = e;
        light = mix(1., .14 + .95 * max(0., dot(normal, normalize(vec3(-.45, .6, .7)))) + pow(max(0., dot(normal, normalize(vec3(-.3, .5, .85)))), 60.) * 1.3 + pow(1. - max(0., normal.z), 3.) * .25, e);
      }
      float depth = 2.6 - world.z; gl_Position = vec4(world.x * 2.6 / aspect, world.y * 2.6, (depth - 1.5) * .5, max(.02, depth));
    }`;
  const SHEET_PIXEL = `
    precision highp float; uniform sampler2D picture; uniform float mode; varying vec2 uv; varying float light, bent, curl;
    void main() {
      vec3 color = texture2D(picture, uv).rgb; float lit = light, up = abs(cos(clamp(bent, 0., 3.1416)));
      if (mode < .5) lit = bent < 0. ? 1. - .38 * smoothstep(-1.1, 0., bent) * light : (.62 + .38 * up) * mix(1. - .38 * light, 1., smoothstep(0., 1.1, bent)) + .30 * pow(1. - up, 2.) * step(bent, 3.1416);
      else color = mix(color, texture2D(picture, vec2(1. - uv.x, uv.y)).rgb, .5 * curl * smoothstep(.07, 0., min(uv.x, 1. - uv.x)));
      if (!gl_FrontFacing && mode < .5) color = mix(color * .9, vec3(.95, .93, .90), .84); gl_FragColor = vec4(color * lit, 1.);
    }`;

  // Feuer Strudel Schmelze
  const VEIL_PIXEL = `
    precision highp float; varying vec2 at; uniform sampler2D picture; uniform float time, aspect, mode; uniform vec4 globe;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
    void main() {
      vec2 uv = at * .5 + .5, p = at * vec2(aspect, 1.), g = globe.xy + p * globe.z;
      if (mode < .5) {
        float n = (noise(g * 2.2) * .5 + noise(g * 5.) * .28 + noise(g * 12.) * .14 + noise(g * 30.) * .08) * .8 + length(g) * .2, d = n - (time / 1.7 * 1.35 - .12), flick = .7 + .6 * noise(g * 14. + vec2(0., -time * 9.));
        vec3 fire = mix(vec3(1., .22, .04), vec3(1., .86, .45), smoothstep(.05, 0., abs(d)));
        if (d < 0.) {
          vec2 q = vec2(g.x * 26. + sin(g.y * 7. + time * 3.) * .8, g.y * 26. - time * 15.), cell = floor(q); float s = hash(cell), spark = smoothstep(.16, .0, length(fract(q) - .25 - .5 * vec2(hash(cell + 3.), hash(cell + 7.)))) * step(.93, s) * smoothstep(-.42, -.02, d);
          gl_FragColor = vec4(fire * exp(d * 30.) * flick + vec3(1., .55, .18) * spark * 1.2, smoothstep(-.16, 0., d) * .22); return;
        }
        vec2 warp = vec2(noise(g * 9. - time * 2.), noise(g * 9. + 5. - time * 2.)) - .5; vec3 paper = texture2D(picture, clamp(uv + warp * .035 * exp(-d * 9.), 0., 1.)).rgb, scorch = mix(vec3(.012, .008, .006), paper * vec3(.62, .40, .24), smoothstep(.02, .10, d)); vec3 color = mix(scorch, paper, smoothstep(.07, .22, d)) + fire * exp(-d * 48.) * flick * 1.25 * smoothstep(0., .12, time) + vec3(1., .30, .06) * exp(-d * 11.) * .16 * flick * smoothstep(0., .2, time);
        gl_FragColor = vec4(color, 1.);
      } else if (mode < 1.5) {
        float t = clamp(time / 1.5, 0., 1.), e = t * t, r = length(p), a = e * 11. * exp(-r * .9), s = sin(a), c = cos(a); vec2 q = mat2(c, s, -s, c) * p / max(.0001, 1. - e), from = vec2(q.x / aspect, q.y) * .5 + .5;
        if (from.x < 0. || from.x > 1. || from.y < 0. || from.y > 1.) discard;
        vec2 split = (from - .5) * e * .035; vec3 color = vec3(texture2D(picture, clamp(from + split, 0., 1.)).r, texture2D(picture, from).g, texture2D(picture, clamp(from - split, 0., 1.)).b); float groove = sin(atan(p.y, p.x) * 3. - a * 1.6); color *= 1. - e * .35 + groove * .12 * e; gl_FragColor = vec4(color * (1. - .65 * e * exp(-r * 2.4)) + vec3(.75, .86, 1.) * e * exp(-abs(r - .16 * (1. - e)) * 26.) * .55, 1.);
      } else {
        float h = noise(vec2(g.x * 2.1, 1.)) * .6 + noise(vec2(g.x * 7.5, 4.)) * .4, h2 = noise(vec2(g.x * 2.1 + .03, 1.)) * .6 + noise(vec2(g.x * 7.5 + .11, 4.)) * .4, fall = pow(max(0., time * 1.25 - h * .8), 2.) * 1.25, y = uv.y + fall * (1. - uv.y * .25);
        if (y > 1.) discard;
        float slope = (h2 - h) * 14. * smoothstep(0., .25, fall), lip = smoothstep(.05, 0., 1. - y) * step(.001, fall), gloss = pow(max(0., 1. - abs(slope + .32) * 2.6), 5.) * smoothstep(.02, .3, fall); vec3 color = texture2D(picture, clamp(vec2(uv.x + slope * .030, y - lip * .03), 0., 1.)).rgb; gl_FragColor = vec4(color * (1. - .28 * clamp(slope, -1., 1.)) + vec3(1., .98, .95) * (gloss * .22 + pow(lip, 2.) * .30), 1.);
      }
    }`;

  // Kristall
  const GEM_VERTEX = `
    attribute vec3 place, face; uniform float time, aspect; uniform vec2 hit; varying vec3 normal; varying vec2 seen;
    void main() {
      float p = clamp(time / .46, 0., 1.), e = p * p, a = time * 7., c = cos(a), s = sin(a), lean = 1.35 * (1. - e * .15), q = cos(lean), w = sin(lean);
      vec3 v = vec3(place.x * c - place.z * s, place.y, place.x * s + place.z * c), n = vec3(face.x * c - face.z * s, face.y, face.x * s + face.z * c);
      v = vec3(v.x, v.y * q - v.z * w, v.y * w + v.z * q); normal = vec3(n.x, n.y * q - n.z * w, n.y * w + n.z * q);
      vec3 world = v * .3 + vec3(hit, 0.) + vec3(.34 * (1. - e), .5 * (1. - e), 2.05 * (1. - e)); float depth = 2.6 - world.z;
      gl_Position = vec4(world.x * 2.6 / aspect, world.y * 2.6, (depth - 1.5) * .5, max(.02, depth)); seen = gl_Position.xy / gl_Position.w * .5 + .5;
    }`;
  const GEM_PIXEL = `
    precision highp float; uniform sampler2D picture; varying vec3 normal; varying vec2 seen;
    void main() {
      vec3 n = normalize(normal); float d = max(0., dot(n, normalize(vec3(-.5, .7, .6))));
      vec3 behind = texture2D(picture, clamp(seen - n.xy * .16, 0., 1.)).rgb, r = reflect(vec3(0., 0., -1.), n); float pane = smoothstep(.22, .12, abs(r.x + .45)) * smoothstep(.8, .3, abs(r.y - .3)), rim = pow(1. - abs(n.z), 3.);
      gl_FragColor = vec4(mix(vec3(.16, .004, .012), vec3(.95, .10, .10), d * .8 + .1) * (.55 + behind * .9) + vec3(1., .55, .45) * rim * .55 + vec3(1., .95, .92) * (pow(d, 30.) * .9 + pane * .55), 1.);
    }`;

  // Druckwelle
  const WAVE_VERTEX = 'attribute vec2 point; varying vec2 at; void main() { at = point; gl_Position = vec4(point, 0., 1.); }';
  const WAVE_PIXEL = `
    precision highp float; varying vec2 at; uniform float time, aspect, late; uniform vec2 hit;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    void main() {
      vec2 p = at * vec2(aspect, 1.) - hit; float d = length(p), near = step(late, .001), ring = exp(-pow((d - time * 3.1) * 16., 2.)) * exp(-time * 2.8), flash = exp(-d * 4.5) * exp(-time * 11.) * 1.6 * near, spark = 0.;
      for (int i = 0; i < 26; i++) { float k = float(i), a = hash(vec2(k, 1.)) * 6.283, v = .6 + 2.4 * hash(vec2(k, 2.)), t = time; vec2 go = vec2(cos(a), sin(a)), q = go * v * (1. - exp(-t * 2.2)) / 1.6 - vec2(0., t * t * .55); vec2 o = p - q; float along = dot(o, go), off = length(o - go * along); spark += smoothstep(.0045, .0, off) * smoothstep(.05 * exp(-t * 2.) + .004, 0., abs(along)) * exp(-t * 2.4); }
      gl_FragColor = vec4(vec3(1., .62, .50) * ring * .34 + vec3(1., .88, .80) * flash + vec3(1., .72, .50) * spark * near * 1.3, 0.);
    }`;

  function shatterMesh(aspect, hit) {
    const rings = [0, .08, .18, .31, .47, .67, .92, 1.22, 1.58, 2, 2.5, 3.1, 4], sectors = 26, data = [];
    const points = rings.map((r, i) => Array.from({ length: sectors }, (_, k) => {
      const a = (k + (i && i < 12 ? random() * .8 - .4 : 0) + i * .5) / sectors * Math.PI * 2, size = i && i < 12 ? r * (1 + random() * .26 - .13) : r;
      return [hit[0] + Math.cos(a) * size, hit[1] + Math.sin(a) * size];
    }));
    const add = (a, b, c) => data.push([a, b, c]);
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sectors; k++) {
      const n = (k + 1) % sectors, a = points[i][k], b = points[i][n], c = points[i + 1][k], d = points[i + 1][n];
      if (i) { if (random() < .5) { add(a, c, d); add(a, d, b); } else { add(a, c, b); add(b, c, d); } } else add([...hit], c, d);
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
    tiles: { kit: SHARD, mesh: tileMesh, mode: 1, length: .78, wide: s => s.far * .26 },
    strips: { kit: SHARD, mesh: stripMesh, mode: 2, length: .66, wide: s => s.right * .21 },
    fall: { kit: SHARD, mesh: plateMesh, mode: 3, length: 1.1 },
    page: { kit: SHEET, mesh: sheetMesh, mode: 0, length: 1.35 },
    ball: { kit: SHEET, mesh: sheetMesh, mode: 1, length: 1.8 },
    burn: { kit: VEIL, mesh: fullMesh, mode: 0, length: 1.5, wide: s => s.far * .252 },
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

  // Bühne
  function placeOn(stage, aspect) {
    const unit = stage.ah / 2, scale = stage.mh / stage.ah, center = [(stage.x + stage.mw / 2 - stage.ax - stage.aw / 2) / unit, (stage.ay + stage.ah / 2 - stage.y - stage.mh / 2) / unit];
    const hit = [-center[0] / scale, -center[1] / scale], edge = [Math.min(aspect, Math.max(-aspect, hit[0])), Math.min(1, Math.max(-1, hit[1]))];
    const away = Math.hypot(edge[0] - hit[0], edge[1] - hit[1]) * scale, far = Math.hypot(Math.abs(center[0]) + aspect * scale, Math.abs(center[1]) + scale), left = -(stage.ax + stage.aw / 2) / unit;
    return { hit: edge, globe: [...center, scale, left], late: away * .11, far, right: center[0] + aspect * scale - left };
  }

  const SHADE_VERTEX = 'attribute vec2 point; varying vec2 uv; void main() { uv = point * .5 + .5; gl_Position = vec4(point, 0., 1.); }';
  const SHADE_PIXEL = `
    precision highp float; varying vec2 uv; uniform sampler2D mask; uniform vec2 dir; uniform float last, rise;
    void main() {
      vec2 at = uv - last * vec2(.010, -.018) * rise; float a = 0., sum = 0.;
      for (int i = -6; i < 7; i++) { float w = exp(-float(i * i) / 14.); a += texture2D(mask, at + dir * float(i)).a * w; sum += w; }
      gl_FragColor = vec4(0., 0., 0., a / sum * mix(1., .55 * min(1., rise * 3.), last));
    }`;

  async function run({ style, image, stage, seed, begin }) {
    state = seed % 2147483646 + 1;
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'all:initial;position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647;pointer-events:none;visibility:visible';
    canvas.width = Math.round(innerWidth * devicePixelRatio);
    canvas.height = Math.round(innerHeight * devicePixelRatio);
    const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!gl) return;
    const aspect = innerWidth / innerHeight, look = STYLES[style] || STYLES.shatter;
    const spot = placeOn(stage || { x: 0, y: 0, mw: innerWidth, mh: innerHeight, ax: 0, ay: 0, aw: innerWidth, ah: innerHeight }, aspect);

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
      return (time, more = {}) => {
        gl.useProgram(program);
        for (const [name, value] of Object.entries(more)) Array.isArray(value) ? gl.uniform2fv(gl.getUniformLocation(program, name), value) : gl.uniform1f(gl.getUniformLocation(program, name), value); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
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
        gl.uniform1f(gl.getUniformLocation(program, 'late'), spot.late);
        gl.uniform2fv(gl.getUniformLocation(program, 'hit'), spot.hit);
        gl.uniform4fv(gl.getUniformLocation(program, 'globe'), spot.globe);
        gl.drawArrays(gl.TRIANGLES, 0, data.length / stride);
      };
    };
    const old = part(...look.kit, look.mesh(aspect, spot.hit));
    const gem = look.gem && !spot.late && part(GEM_VERTEX, GEM_PIXEL, [['place', 3], ['face', 3]], gemMesh());
    const wave = look.gem && part(WAVE_VERTEX, WAVE_PIXEL, [['point', 2]], fullMesh());

    const masks = [0, 1].map(() => {
      const mask = gl.createTexture(), frame = gl.createFramebuffer(), w = canvas.width >> 2, h = canvas.height >> 2;
      gl.bindTexture(gl.TEXTURE_2D, mask); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mask, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { mask, frame, w, h };
    });
    gl.bindTexture(gl.TEXTURE_2D, texture);
    const shade = part(SHADE_VERTEX, SHADE_PIXEL, [['point', 2]], fullMesh());
    const own = look.wide ? 0 : spot.late, fall = (look.gem ? .46 : 0) + own, total = fall + look.length + (look.wide?.(spot) || 0);
    const castShadow = time => {
      const rise = Math.min(1, time * 1.6);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, masks[0].frame); gl.viewport(0, 0, masks[0].w, masks[0].h); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindTexture(gl.TEXTURE_2D, texture); old(time);
      gl.bindFramebuffer(gl.FRAMEBUFFER, masks[1].frame); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindTexture(gl.TEXTURE_2D, masks[0].mask);
      shade(0, { dir: [(1 + rise * 2) / masks[0].w, 0], last: 0, rise });
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.bindTexture(gl.TEXTURE_2D, masks[1].mask); gl.enable(gl.BLEND);
      shade(0, { dir: [0, (1 + rise * 2) / masks[0].h], last: 1, rise });
      gl.bindTexture(gl.TEXTURE_2D, texture);
    };
    const draw = time => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (time > fall) castShadow(time - fall);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND);
      old(Math.max(0, time - fall));
      if (gem && time > 0 && time < fall) gem(time);
      gl.disable(gl.DEPTH_TEST);
      if (wave && time >= fall) wave(time - fall);
    };
    draw(0);
    page().append(canvas);
    started = true; hide(false);

    await Promise.race([ready().then(() => window.trs?.drawn), wait(3500)]);
    await wait(Math.min(2500, Math.max(120, (begin || 0) - Date.now())));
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
