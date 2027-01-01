(() => {
  if (!window.trs || trs.paint) return;

  const FULL = 'void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.), 1., 1.); }';
  const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\n';

  let drawn;
  trs.drawn = Promise.resolve();
  const expectFrame = () => { trs.drawn = new Promise(done => { drawn = done; }); };

  function stage(options) {
    const element = document.createElement('canvas');
    element.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block';
    document.body.prepend(element);
    const gl = element.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance', ...options });
    if (gl) expectFrame();
    return { element, gl };
  }

  function linker(gl) {
    return (vertex, pixel) => {
      const program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, pixel]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, HEAD + source); gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      const places = {};
      return { program, at: name => places[name] ??= gl.getUniformLocation(program, name) };
    };
  }

  // Ausgabe
  function finisher(gl, element) {
    const link = linker(gl), float = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    const format = float ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
    const shrink = link(FULL, `uniform sampler2D picture; uniform vec2 texel; uniform float first; out vec4 color;
      vec3 take(vec2 p) { vec3 c = min(texture(picture, p).rgb, vec3(24.)); return c; }
      void main() { vec2 p = gl_FragCoord.xy * 2. * texel; vec3 a = vec3(0.); float sum = 0.;
        for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1) * 2. - 1.; vec3 c = take(p + o * texel); float w = first > .5 ? 1. / (1. + max(c.r, max(c.g, c.b))) : 1.; a += c * w; sum += w; }
        a /= sum; if (first > .5) { float m = max(a.r, max(a.g, a.b)); a *= smoothstep(.5, 1.6, m); } color = vec4(a, 1.); }`);
    const grow = link(FULL, `uniform sampler2D picture; uniform vec2 texel, size; out vec4 color;
      void main() { vec2 p = gl_FragCoord.xy / size; vec3 a = vec3(0.);
        for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) a += texture(picture, p + vec2(x, y) * texel).rgb * float((2 - abs(x)) * (2 - abs(y))); color = vec4(a / 16., 1.); }`);
    const show = link(FULL, `uniform sampler2D picture, haze; uniform vec4 crop; uniform vec2 size; uniform float bloom, exposure, vignette, seed, smooth_; out vec4 color;
      float chance(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float weight(vec2 p) { vec3 c = texture(picture, p).rgb; return sqrt(dot(c, vec3(.3, .59, .11)) / (1. + dot(c, vec3(.3, .59, .11)))); }
      vec3 soften(vec2 p) {
        vec3 c = texture(picture, p).rgb; if (smooth_ < .5) return c;
        vec2 t = 1. / vec2(textureSize(picture, 0)); float m = weight(p), a = weight(p + vec2(-.5, -.5) * t), b = weight(p + vec2(.5, -.5) * t), d = weight(p + vec2(-.5, .5) * t), e = weight(p + vec2(.5, .5) * t), low = min(m, min(min(a, b), min(d, e))), high = max(m, max(max(a, b), max(d, e)));
        if (high - low < max(.02, high * .07)) return c;
        vec2 way = vec2(-((a + b) - (d + e)), (a + d) - (b + e)); way = clamp(way / (min(abs(way.x), abs(way.y)) + max((a + b + d + e) * .03, .004)), -6., 6.) * t;
        vec3 one = .5 * (min(texture(picture, p - way / 6.).rgb, 6.) + min(texture(picture, p + way / 6.).rgb, 6.)), two = one * .5 + .25 * (min(texture(picture, p - way * .5).rgb, 6.) + min(texture(picture, p + way * .5).rgb, 6.));
        float k = sqrt(dot(two, vec3(.3, .59, .11)) / (1. + dot(two, vec3(.3, .59, .11)))); return k < low || k > high ? one : two;
      }
      void main() {
        vec2 uv = gl_FragCoord.xy / size, p = crop.xy + uv * crop.zw; vec3 c = soften(p) + texture(haze, p).rgb * bloom * .3;
        vec2 q = uv * 2. - 1.; c *= exposure * (1. - vignette * dot(q, q) * .5);
        float m = max(1e-5, max(c.r, max(c.g, c.b))), k = m < .5 ? m : .5 + .5 * (1. - exp(-(m - .5) * 2.)); c = mix(c / m * k, vec3(k), smoothstep(1., 9., m) * .75);
        c = mix(12.92 * c, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c));
        color = vec4(c + (chance(gl_FragCoord.xy + seed) + chance(gl_FragCoord.xy + seed + 71.) - 1.) / 255., 1.);
      }`);
    const target = (w, h) => {
      const texture = gl.createTexture(), frame = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, format[0], w, h, 0, format[1], format[2], null);
      for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
      for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      return { texture, frame, w, h, free() { gl.deleteTexture(texture); gl.deleteFramebuffer(frame); } };
    };
    let picture, levels = [];
    const pass = (part, from, to, more) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.frame : null);
      gl.viewport(0, 0, to ? to.w : element.width, to ? to.h : element.height);
      gl.useProgram(part.program); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from.texture);
      gl.uniform1i(part.at('picture'), 0); gl.uniform2f(part.at('texel'), 1 / from.w, 1 / from.h);
      more?.(); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    return {
      get picture() { return picture; }, float,
      resize(w, h) {
        picture?.free(); levels.forEach(l => l.free()); levels = [];
        picture = target(w, h);
        for (let i = 0; i < 5; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); levels.push(target(w, h)); }
      },
      finish({ pad = 0, bloom = .3, exposure = 1, vignette = 0, smooth = 0 } = {}) {
        gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
        levels.forEach((level, i) => pass(shrink, i ? levels[i - 1] : picture, level, () => gl.uniform1f(shrink.at('first'), i ? 0 : 1)));
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        for (let i = levels.length - 1; i > 0; i--) pass(grow, levels[i], levels[i - 1], () => gl.uniform2f(grow.at('size'), levels[i - 1].w, levels[i - 1].h));
        gl.disable(gl.BLEND);
        pass(show, picture, null, () => {
          gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, levels[0].texture); gl.uniform1i(show.at('haze'), 1); gl.activeTexture(gl.TEXTURE0);
          const x = pad / picture.w, y = pad / picture.h;
          gl.uniform4f(show.at('crop'), x, y, 1 - 2 * x, 1 - 2 * y); gl.uniform2f(show.at('size'), element.width, element.height);
          gl.uniform1f(show.at('bloom'), bloom); gl.uniform1f(show.at('exposure'), exposure); gl.uniform1f(show.at('vignette'), vignette); gl.uniform1f(show.at('smooth_'), smooth); gl.uniform1f(show.at('seed'), Math.random() * 97);
        });
        if (drawn) { drawn(); drawn = null; }
      }
    };
  }

  // Gemälde
  const TOOLS = `
    uniform vec2 place; uniform float grain, time; uniform vec2 mouse; uniform vec4 stage; uniform vec2 size; out vec4 result;
    const float PI = 3.14159265;
    float hash(float n) { uint x = floatBitsToUint(n + .5) * 1597334677u; x = (x ^ (x >> 15u)) * 2246822519u; return float((x ^ (x >> 13u)) >> 8u) / 16777215.; }
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float hash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
    float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.);
      return mix(mix(mix(hash(i), hash(i + e.yxx), f.x), mix(hash(i + e.xyx), hash(i + e.yyx), f.x), f.y), mix(mix(hash(i + e.xxy), hash(i + e.yxy), f.x), mix(hash(i + e.xyy), hash(i + e.yyy), f.x), f.y), f.z); }
    const mat2 TWIST = mat2(.8, .6, -.6, .8);
    float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = TWIST * p * 2.03 + 7.1; a *= .5; } return v; }
    float fbm(vec3 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 7.1; p.xz = TWIST * p.xz; a *= .5; } return v; }
    vec3 linear(vec3 c) { return pow(c, vec3(2.2)); }
    mat2 turn(float a) { float s = sin(a), c = cos(a); return mat2(c, s, -s, c); }
  `;

  trs.paint = (fragment, uniforms = () => ({}), { maxPixels = 1500000, fps = 0, ...look } = {}) => {
    const { element, gl } = stage();
    if (!gl) return null;
    const link = linker(gl), out = finisher(gl, element), part = link(FULL, TOOLS + fragment + '\nvoid main() { result = vec4(max(scene(place + gl_FragCoord.xy * grain), vec3(0.)), 1.); }');
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    let pad = 0;
    if (fps) trs.limit(fps);
    trs.on('mouse', m => { mouse.tx = m.px; mouse.ty = m.py; });
    const resize = () => {
      const ratio = devicePixelRatio || 1, W = Math.max(2, Math.round(innerWidth * ratio)), H = Math.max(2, Math.round(innerHeight * ratio)), scale = Math.min(1, Math.sqrt(maxPixels / (W * H)));
      element.width = W; element.height = H;
      pad = trs.span.shared ? 48 : 0;
      out.resize(Math.round(W * scale) + pad * 2, Math.round(H * scale) + pad * 2);
    };
    addEventListener('resize', resize); trs.on('span', resize); resize();
    trs.loop(delta => {
      const s = trs.span, { picture } = out, follow = 1 - Math.exp(-delta * 2.2), step = (s.top - s.bottom) / (picture.h - pad * 2);
      mouse.x += (mouse.tx - mouse.x) * follow; mouse.y += (mouse.ty - mouse.y) * follow;
      const time = trs.frozen ?? trs.clock(), values = { ...look, ...uniforms(delta, time, mouse) };
      gl.bindFramebuffer(gl.FRAMEBUFFER, picture.frame); gl.viewport(0, 0, picture.w, picture.h);
      gl.useProgram(part.program);
      gl.uniform2f(part.at('place'), s.left - pad * step, s.bottom - pad * step); gl.uniform1f(part.at('grain'), step); gl.uniform1f(part.at('time'), time);
      gl.uniform2f(part.at('mouse'), mouse.x, mouse.y); gl.uniform4f(part.at('stage'), ...s.stage); gl.uniform2f(part.at('size'), picture.w, picture.h);
      for (const [name, value] of Object.entries(values)) {
        if (name in look || ['bloom', 'exposure', 'vignette', 'smooth'].includes(name)) continue;
        if (value.length > 4) gl.uniform4fv(part.at(name + '[0]'), value); else if (Array.isArray(value)) gl['uniform' + value.length + 'fv'](part.at(name), value); else gl.uniform1f(part.at(name), value);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      out.finish({ pad, bloom: values.bloom, exposure: values.exposure, vignette: s.shared ? 0 : values.vignette, smooth: values.smooth });
    });
    return { element, gl };
  };

  // Skulptur
  const SCULPT = `
    vec2 map(vec3 p);
    float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
    float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
    float pill(vec3 p, vec3 a, vec3 b, float r) { vec3 q = p - a, c = b - a; return length(q - c * clamp(dot(q, c) / dot(c, c), 0., 1.)) - r; }
    float melt(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
    vec2 near(vec2 a, vec2 b) { return a.x < b.x ? a : b; }
    struct Hit { vec3 p, n; float t, id, lit, open; };
    Hit look(vec3 o, vec3 d, vec3 l, vec2 span, int steps, vec2 lamp, float reach) {
      Hit h; h.t = span.x; h.id = -1.; h.lit = 1.; h.open = 1.; h.n = vec3(0.); h.p = o; int phase = 0, k = 0; float s = .03, w = 1., v = 0.; vec3 q = o + d * h.t, e = vec3(0.);
      for (int i = 0; i < steps + 56; i++) {
        vec2 m = map(q);
        if (phase == 0) {
          if (m.x < (i < steps ? .0006 : .004) * h.t && m.y > -1.5) { h.id = m.y; h.p = q; phase = 1; }
          else { h.t += m.x; if (h.t > span.y || i > steps) { h.t = span.y; h.p = o + d * span.y; break; } q = o + d * h.t; continue; }
        } else if (phase == 1) { h.n += e * m.x; k++; if (k == 4) { h.n = normalize(h.n); phase = 2; k = 0; if (reach <= 0.) break; } }
        else if (phase == 2) {
          if (m.y > -1.5) v += (reach * (.12 + .88 * float(k) / 3.) - m.x) * w; w *= .62; k++;
          if (k == 4) { h.open = clamp(1. - v * 1.15 / reach, 0., 1.); phase = 3; if (dot(h.n, l) <= 0.) { h.lit = 0.; break; } if (lamp.x <= 0.) break; }
        } else { if (m.y > -1.5) h.lit = min(h.lit, lamp.y * m.x / s); s += clamp(m.x * .8, lamp.x * .010, lamp.x * lamp.y * .0062); if (h.lit < .004 || s > lamp.x) break; }
        if (phase == 1) { e = .5773 * (2. * vec3(((k + 3) >> 1) & 1, (k >> 1) & 1, k & 1) - 1.); q = h.p + e * .0016; }
        else if (phase == 2) q = h.p + h.n * reach * (.12 + .88 * float(k) / 3.);
        else q = h.p + h.n * .008 + l * s;
      }
      h.lit = clamp(h.lit, 0., 1.); h.lit *= h.lit * (3. - 2. * h.lit); return h;
    }
    float glint(vec3 n, vec3 v, vec3 l, float rough) { vec3 h = normalize(l + v); float a = rough * rough, a2 = a * a, nh = max(0., dot(n, h)), nl = max(0., dot(n, l)), nv = max(.03, dot(n, v)), k = a * .5 + .05, d = a2 / (PI * pow(nh * nh * (a2 - 1.) + 1., 2.)); return d * nl * .25 / ((nl * (1. - k) + k) * (nv * (1. - k) + k)); }
    float panel(vec2 q, vec2 b, float s) { q = abs(q) - b; return smoothstep(s, -s, max(q.x, q.y)); }
    vec3 studio(vec3 r, float rough, vec3 low, vec3 high) {
      float s = .05 + rough * .75; vec3 c = mix(low, high, smoothstep(-.7, .9, r.y));
      c += vec3(1., .97, .93) * panel(r.xz / max(.15, r.y + .25) - vec2(-.25, .35), vec2(.75, .42), s) * smoothstep(-.1, .25, r.y) * mix(3.4, 1.3, rough);
      c += vec3(1., .93, .84) * panel(vec2(r.y - .12, atan(r.x, r.z) + 1.25), vec2(.62, .16), s * .7) * mix(2.6, .7, rough);
      c += vec3(.78, .88, 1.) * panel(vec2(r.y - .05, atan(r.x, r.z) - 1.45), vec2(.55, .10), s * .7) * mix(2.2, .6, rough);
      c += vec3(1., .96, .90) * smoothstep(.45, 1., r.z) * (.16 + .10 * r.y) * (1. + high * 2.);
      return c;
    }
  `;
  trs.sculpt = (fragment, uniforms, options = {}) => trs.paint(SCULPT + fragment, uniforms, { smooth: 1, ...options });
  trs.light = hex => trs.unit(hex).map(v => v ** 2.2);

  // Raum
  trs.space = ({ fov = 48, maxPixels = 2600000 } = {}) => {
    const { element, gl } = stage();
    if (!gl) return null;
    const link = linker(gl), out = finisher(gl, element), FLOATS = 13, SHADE = 1536;

    // Körper
    const shapes = {};
    const solid = (name, faces) => {
      const data = [];
      for (const face of faces) {
        const [a, b, c] = face, u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
        let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        const mid = [0, 1, 2].map(i => face.reduce((sum, p) => sum + p[i], 0)), side = n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0 ? -1 : 1, length = Math.hypot(...n) * side;
        n = n.map(v => v / length);
        for (let i = 1; i < face.length - 1; i++) for (const p of [a, face[i], face[i + 1]]) data.push(...p, ...n);
      }
      const buffer = gl.createBuffer();
      gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      shapes[name] = { buffer, vertices: data.length / 6, round: name === 'box' ? 1 : name === 'crystal' ? -1 : 0, pool: [] };
    };
    const batchFor = shape => {
      const used = batches.filter(b => b.shape === shape).length;
      if (shape.pool[used]) return shape.pool[used];
      const array = gl.createVertexArray(), instances = gl.createBuffer();
      gl.bindVertexArray(array); gl.bindBuffer(gl.ARRAY_BUFFER, shape.buffer);
      for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
      gl.bindBuffer(gl.ARRAY_BUFFER, instances);
      [3, 3, 3, 3, 1].reduce((offset, size, i) => {
        gl.enableVertexAttribArray(i + 2); gl.vertexAttribPointer(i + 2, size, gl.FLOAT, false, FLOATS * 4, offset * 4); gl.vertexAttribDivisor(i + 2, 1);
        return offset + size;
      }, 0);
      gl.bindVertexArray(null);
      return shape.pool[used] = { array, instances };
    };
    const prism = (sides, radius, high, low) => {
      const ring = y => Array.from({ length: sides }, (_, i) => { const a = (i + .5) / sides * Math.PI * 2; return [Math.sin(a) * radius, y, Math.cos(a) * radius]; });
      return { top: ring(high), bottom: ring(low), walls: ring(high).map((p, i, all) => [p, all[(i + 1) % sides], ring(low)[(i + 1) % sides], ring(low)[i]]) };
    };
    const box = prism(4, Math.SQRT1_2, .5, -.5), hex = prism(6, 1, .5, -.5), gem = prism(6, .44, .5, -.44);
    solid('box', [box.top, box.bottom, ...box.walls]);
    solid('hex', [hex.top, hex.bottom, ...hex.walls]);
    solid('crystal', [...gem.walls, ...gem.top.map((p, i) => [[0, 1, 0], p, gem.top[(i + 1) % 6]]), ...gem.bottom.map((p, i) => [[0, -1, 0], p, gem.bottom[(i + 1) % 6]])]);

    // Licht
    const AIR = `uniform vec2 size, sun; uniform vec3 back, shine; uniform float spread;
      vec3 air() { vec2 p = (gl_FragCoord.xy / size - sun) * vec2(size.x / size.y, 1.); vec3 c = back + shine * exp(-dot(p, p) * spread); return pow(c, vec3(2.2)); }`;
    const PLACE = `layout(location=0) in vec3 place; layout(location=1) in vec3 face; layout(location=2) in vec3 offset; layout(location=3) in vec3 scale; layout(location=4) in vec3 angle; layout(location=5) in vec3 tint; layout(location=6) in float glow;
      mat3 turn(vec3 r) { vec3 s = sin(r), c = cos(r); return mat3(c.z, s.z, 0., -s.z, c.z, 0., 0., 0., 1.) * mat3(c.y, 0., -s.y, 0., 1., 0., s.y, 0., c.y) * mat3(1., 0., 0., 0., c.x, s.x, 0., -s.x, c.x); }`;
    const sky = link(FULL, AIR + 'out vec4 color; void main() { color = vec4(air(), 1.); }');
    const caster = link(PLACE + 'uniform mat4 lit; void main() { gl_Position = glow > .9 ? vec4(9., 9., 9., 1.) : lit * vec4(turn(angle) * (place * scale) + offset, 1.); }', 'void main() {}');
    const body = link(PLACE + `
      uniform mat4 view; out vec3 world, normal, paint, inner; flat out vec3 half_; flat out mat3 spin; out float shineOut;
      void main() { spin = turn(angle); world = spin * (place * scale) + offset; normal = face / scale; inner = place * scale; half_ = abs(scale) * .5; paint = tint; shineOut = glow; gl_Position = view * vec4(world, 1.); }`, AIR + `
      in vec3 world, normal, paint, inner; flat in vec3 half_; flat in mat3 spin; in float shineOut;
      uniform vec3 eye, lamp; uniform float fog, gloss, round_, shade; uniform mat4 lit; uniform highp sampler2DShadow dark; out vec4 color;
      float shadow(vec3 p, vec3 n) {
        if (shade < .5) return 1.;
        vec4 q = lit * vec4(p + n * .05, 1.); vec3 s = q.xyz * .5 + .5; if (any(greaterThan(abs(s - .5), vec3(.5)))) return 1.;
        float a = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) * 6.283, v = 0.;
        for (int i = 0; i < 8; i++) { float r = sqrt((float(i) + .5) / 8.) * 2.6, t = a + float(i) * 2.4; v += texture(dark, vec3(s.xy + vec2(cos(t), sin(t)) * r / ${SHADE}., s.z - .0012)); }
        float edge = max(abs(s.x - .5), abs(s.y - .5)) * 2.; return mix(v / 8., 1., smoothstep(.85, 1., edge));
      }
      vec3 around(vec3 r, vec3 l, float rough, vec3 low, vec3 high) {
        vec3 c = mix(low, high, smoothstep(-.35, .9, r.y)); float soft = mix(.02, .5, rough);
        c += vec3(1., .97, .93) * smoothstep(.62 - soft, .62 + soft, dot(r, l)) * mix(1.5, .5, rough);
        c += vec3(.82, .9, 1.) * smoothstep(soft, -soft, abs(r.y - .28) - .1) * smoothstep(-.2, .8, -r.x) * mix(.7, .2, rough);
        return c;
      }
      void main() {
        vec3 m = normal;
        if (round_ > .5) { float r = min(.07, .16 * min(half_.x, min(half_.y, half_.z)) * 2.); vec3 q = max(abs(inner) - half_ + r, 0.); m = mix(m / length(m), normalize(sign(inner) * q + 1e-5), smoothstep(.05, .0, fwidth(length(inner)) - r * .6)); }
        vec3 n = normalize(spin * m), v = normalize(eye - world), l = normalize(lamp), h = normalize(l + v), p = pow(paint, vec3(2.2)), ground = pow(back, vec3(2.2)), halo = pow(shine, vec3(1.6));
        float nl = max(0., dot(n, l)), nv = max(.02, dot(n, v)), nh = max(0., dot(n, h)), rough = mix(.62, .2, clamp(gloss, 0., 1.)), a = rough * rough, a2 = a * a, s = nl > 0. ? shadow(world, n) : 0.;
        float d = a2 / (3.14159 * pow(nh * nh * (a2 - 1.) + 1., 2.)), k = a * .5 + .08, g = .25 / ((nl * (1. - k) + k) * (nv * (1. - k) + k)), f0 = .05, fh = f0 + (1. - f0) * pow(1. - max(0., dot(h, v)), 5.), fv = f0 + (1. - f0) * pow(1. - nv, 5.) * (1. - rough * .6);
        vec3 low = ground * .7 + halo * .05, high = ground * 2.2 + vec3(.10) + halo * .75, fill = mix(low + .03, high, n.y * .5 + .5) * .9 + halo * .25 * pow(1. - nv, 2.);
        vec3 c = p * (fill + vec3(1.75, 1.68, 1.58) * nl * s) + min(d * g * fh * nl * s, 6.) * 1.8 + around(reflect(-v, n), l, rough, low, high) * fv * (.35 + .65 * s) * mix(.5, 1.4, gloss);
        if (round_ < -.5) {
          vec3 deep = refract(-v, n, .68), far = around(normalize(deep + n * .35), l, .25, low, high + p * .5); float vein = pow(1. - nv, 2.);
          c = c * .55 + p * (far * 2.6 + .25) + halo * p * 2. * pow(max(0., dot(-v, l) * .5 + .5), 3.) + around(reflect(-v, n), l, .08, low, high) * (fv * 1.6 + .03) + p * vein * .8;
        }
        c += p * shineOut * 1.9 + vec3(dot(p, vec3(.33))) * max(0., shineOut - .6) * .5;
        color = vec4(mix(air(), c, exp(-length(eye - world) * fog)), 1.);
      }`);

    const depth = gl.createTexture(), casterFrame = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADE, SHADE, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    gl.bindFramebuffer(gl.FRAMEBUFFER, casterFrame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.drawBuffers([gl.NONE]);

    // Kamera
    const view = { W: 0, H: 0, eye: [0, 0, 5], look: [0, 0, 0], FLOATS };
    const smooth = gl.createFramebuffer(), paintBuffer = gl.createRenderbuffer(), depthBuffer = gl.createRenderbuffer();
    const resize = () => {
      view.W = innerWidth; view.H = innerHeight;
      const ratio = Math.min(devicePixelRatio || 1, Math.sqrt(maxPixels / Math.max(1, view.W * view.H)));
      const w = element.width = Math.max(2, Math.round(view.W * ratio)), h = element.height = Math.max(2, Math.round(view.H * ratio));
      out.resize(w, h);
      const color = out.float ? gl.RGBA16F : gl.RGBA8, samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES), ...gl.getInternalformatParameter(gl.RENDERBUFFER, color, gl.SAMPLES).slice(0, 1));
      gl.bindFramebuffer(gl.FRAMEBUFFER, smooth);
      for (const [buffer, format, spot] of [[paintBuffer, color, gl.COLOR_ATTACHMENT0], [depthBuffer, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
        gl.bindRenderbuffer(gl.RENDERBUFFER, buffer); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, spot, gl.RENDERBUFFER, buffer);
      }
    };
    addEventListener('resize', resize);
    resize();
    const minus = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
    const axes = () => { const z = unit(minus(view.eye, view.look)), x = unit(cross([0, 1, 0], z)); return { x, y: cross(z, x), z }; };
    const zoom = () => 1 / Math.tan(fov * Math.PI / 360);
    const columns = rows => { const m = new Float32Array(16); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) m[c * 4 + r] = rows[r][c]; return m; };

    let batches = [], scene = null, due = false;
    view.begin = (options = {}) => {
      scene = { back: '#120a0c', shine: '#dc2626', strength: .3, sun: [.5, .5], spread: 2.4, fog: .03, lamp: [-.5, .9, .7], gloss: .5, shade: 0, bloom: .32, exposure: 1.05, vignette: .35, ...options };
      batches = [];
      if (!due) { due = true; queueMicrotask(render); }
    };
    view.draw = (name, data, count) => {
      if (!count) return;
      const shape = shapes[name], batch = batchFor(shape);
      gl.bindBuffer(gl.ARRAY_BUFFER, batch.instances); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * FLOATS), gl.DYNAMIC_DRAW);
      batches.push({ shape, array: batch.array, count });
    };
    const drawAll = part => { for (const b of batches) { if (part === body) gl.uniform1f(body.at('round_'), b.shape.round); gl.bindVertexArray(b.array); gl.drawArraysInstanced(gl.TRIANGLES, 0, b.shape.vertices, b.count); } };

    function render() {
      due = false;
      const { x, y, z } = axes(), e = view.eye, f = zoom(), aspect = view.W / view.H, near = .1, far = 300, k = (far + near) / (near - far);
      const rows = [[x, -dot(x, e), f / aspect], [y, -dot(y, e), f]].map(([a, t, s]) => [a[0] * s, a[1] * s, a[2] * s, t * s]), back = [...z, -dot(z, e)];
      rows.push([back[0] * k, back[1] * k, back[2] * k, back[3] * k + 2 * far * near / (near - far)], back.map(v => -v));

      // Schatten
      const reach = scene.shade > 0 ? scene.shade : Math.min(30, Math.hypot(...minus(view.eye, view.look)) * 1.05), lampZ = unit(scene.lamp), lampX = unit(cross([.01, 1, .02], lampZ)), lampY = cross(lampZ, lampX), c = view.look;
      const lit = columns([[...lampX.map(v => v / reach), -dot(lampX, c) / reach], [...lampY.map(v => v / reach), -dot(lampY, c) / reach], [...lampZ.map(v => -v / (reach * 2)), dot(lampZ, c) / (reach * 2)], [0, 0, 0, 1]]);
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
      if (scene.shade >= 0) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, casterFrame); gl.viewport(0, 0, SHADE, SHADE); gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
        gl.useProgram(caster.program); gl.uniformMatrix4fv(caster.at('lit'), false, lit); drawAll(caster);
        gl.disable(gl.POLYGON_OFFSET_FILL);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, smooth); gl.viewport(0, 0, element.width, element.height);
      gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST);
      for (const part of [sky, body]) {
        gl.useProgram(part.program);
        gl.uniform2f(part.at('size'), element.width, element.height); gl.uniform2f(part.at('sun'), ...scene.sun);
        gl.uniform3fv(part.at('back'), trs.unit(scene.back)); gl.uniform3fv(part.at('shine'), trs.unit(scene.shine).map(v => v * scene.strength)); gl.uniform1f(part.at('spread'), scene.spread);
        if (part === sky) { gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      }
      gl.enable(gl.DEPTH_TEST);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, depth); gl.uniform1i(body.at('dark'), 0); gl.uniform1f(body.at('shade'), scene.shade >= 0 ? 1 : 0);
      gl.uniformMatrix4fv(body.at('view'), false, columns(rows)); gl.uniformMatrix4fv(body.at('lit'), false, lit);
      gl.uniform3fv(body.at('eye'), e); gl.uniform3fv(body.at('lamp'), scene.lamp); gl.uniform1f(body.at('fog'), scene.fog); gl.uniform1f(body.at('gloss'), scene.gloss);
      drawAll(body);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, smooth); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, out.picture.frame);
      gl.blitFramebuffer(0, 0, element.width, element.height, 0, 0, element.width, element.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      out.finish(scene);
    }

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
  };
})();
