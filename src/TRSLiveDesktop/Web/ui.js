const ui = (() => {
  const bridge = window.chrome?.webview;
  const calls = new Map();
  const handlers = {};
  let nextCall = 1;

  function send(name, args = {}, files) {
    return new Promise((resolve, reject) => {
      const call = nextCall++;
      calls.set(call, { resolve, reject });
      const message = { call, name, args };
      if (files) bridge.postMessageWithAdditionalObjects(message, files);
      else bridge.postMessage(message);
    });
  }

  bridge?.addEventListener('message', ({ data }) => {
    if (data.type !== 'reply') return handlers[data.type]?.(data);
    const waiting = calls.get(data.call);
    calls.delete(data.call);
    if (!waiting) return;
    if (data.error) waiting.reject(new Error(data.error));
    else waiting.resolve(data.cancelled ? undefined : data.value);
  });

  async function run(name, args, files) {
    try { return await send(name, args, files); }
    catch (error) { toast(error.message, true); return undefined; }
  }

  function h(tag, options = {}, ...children) {
    const element = document.createElement(tag);
    for (const [key, value] of Object.entries(options)) {
      if (value === undefined || value === null) continue;
      if (key.startsWith('on')) element.addEventListener(key.slice(2), value);
      else if (key === 'class') element.className = value;
      else if (key === 'dataset') Object.assign(element.dataset, value);
      else if (key in element && key !== 'list') element[key] = value;
      else element.setAttribute(key, value);
    }
    element.append(...children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false));
    return element;
  }

  let toastTimer;
  function toast(text, bad = false) {
    const box = document.getElementById('toast');
    box.textContent = text;
    box.className = 'shown' + (bad ? ' bad' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.className = bad ? 'bad' : ''; }, bad ? 6000 : 2600);
  }

  function menu(anchor, items) {
    const open = anchor.querySelector('.menu');
    document.querySelectorAll('.menu').forEach(m => m.remove());
    if (open) return;
    const box = h('div', { class: 'menu', role: 'menu' }, items.map(item => h('button', {
      role: 'menuitem', onclick: event => { event.stopPropagation(); box.remove(); item.run(); }
    }, item.label, item.note ? h('small', {}, item.note) : null)));
    anchor.append(box);
    box.querySelector('button').focus({ preventScroll: true });
    const close = event => {
      if (event.type === 'keydown' ? event.key !== 'Escape' : anchor.contains(event.target)) return;
      box.remove();
      removeEventListener('pointerdown', close); removeEventListener('keydown', close);
    };
    addEventListener('pointerdown', close); addEventListener('keydown', close);
  }

  // Eingabefelder
  function field(spec, value, change) {
    const id = 'f' + Math.random().toString(36).slice(2);
    const label = h('label', { htmlFor: id }, spec.label);
    if (spec.type === 'range') {
      const output = h('output');
      const input = h('input', { id, type: 'range', class: 'wide', min: spec.min, max: spec.max, step: spec.step ?? 1, value });
      const show = () => {
        output.textContent = `${input.value}${spec.unit ? ' ' + spec.unit : ''}`;
        input.style.setProperty('--fill', (input.value - spec.min) / (spec.max - spec.min) * 100 + '%');
      };
      input.addEventListener('input', () => { show(); change(Number(input.value)); });
      input.addEventListener('dblclick', () => { if (spec.reset !== undefined) { input.value = spec.reset; show(); change(spec.reset); } });
      show();
      return h('div', { class: 'field' }, label, output, input);
    }
    if (spec.type === 'color') return h('div', { class: 'field' }, label, h('input', { id, type: 'color', value: value || '#000000', oninput: e => change(e.target.value) }));
    if (spec.type === 'toggle') return h('div', { class: 'field' }, label, h('input', { id, type: 'checkbox', checked: !!value, onchange: e => change(e.target.checked) }));
    if (spec.type === 'select') {
      const select = h('select', { id, class: 'wide', onchange: e => change(e.target.value) }, Object.entries(spec.options).map(([key, text]) => h('option', { value: key }, text)));
      select.value = value;
      return h('div', { class: 'field' }, label, select);
    }
    if (spec.type === 'image') return h('div', { class: 'field' }, label, h('button', { class: 'plain', onclick: () => spec.pick() }, value ? 'Ändern' : 'Wählen'));
    if (spec.type === 'area') return h('div', { class: 'field' }, label, h('textarea', { id, class: 'wide', rows: 3, value: value ?? '', oninput: e => change(e.target.value) }));
    return h('div', { class: 'field' }, label, h('input', { id, type: 'text', class: 'wide', maxLength: 200, value: value ?? '', oninput: e => change(e.target.value) }));
  }

  function throttle(fn, wait) {
    const pending = new Map();
    return (key, ...args) => {
      const waiting = pending.get(key);
      if (waiting) { waiting.args = args; return; }
      const entry = { args: null };
      pending.set(key, entry);
      fn(key, ...args);
      setTimeout(function flush() {
        if (!entry.args) { pending.delete(key); return; }
        const next = entry.args;
        entry.args = null;
        fn(key, ...next);
        setTimeout(flush, wait);
      }, wait);
    };
  }

  return { send, run, h, toast, menu, field, throttle, on: (type, fn) => { handlers[type] = fn; } };
})();
