(() => {
  const { h, run, toast, menu, field, throttle } = ui;
  const $ = id => document.getElementById(id);
  const FILTERS = [['alle', 'Alle'], ['panorama', 'Panorama'], ['eigene', 'Eigene'], ['musik', 'Musik'], ['interaktiv', 'Interaktiv'], ['ruhig', 'Ruhig'], ['3d', '3D']];
  const app = { state: null, view: 'library', monitor: null, chosen: null, filter: 'alle', query: '', visible: true };
  window.app = app;

  const byId = id => app.state.wallpapers.find(w => w.id === id);
  const isOwn = w => w.scene || w.author !== 'TheRedStonee';
  const target = () => app.state.monitors.find(m => m.key === app.monitor) || null;

  // Live Daten
  const frames = () => [...document.querySelectorAll('iframe[data-id]')];
  const tell = (frame, message) => frame.contentWindow?.postMessage(message, '*');
  ui.on('audio', message => frames().forEach(f => { if (byId(f.dataset.id)?.audio) tell(f, message); }));
  ui.on('stats', message => frames().forEach(f => { if (byId(f.dataset.id)?.stats) tell(f, message); }));
  ui.on('media', message => { app.song = message; renderPlayer(message.data); frames().forEach(f => { if (byId(f.dataset.id)?.media) tell(f, message); }); });
  ui.on('window', message => { app.visible = message.visible; if (!app.visible) creator.flush(); pauseFrames(); });

  app.updateLive = () => {
    const active = app.view === 'creator' ? [creator.needs()] : app.view === 'library' ? frames().map(f => byId(f.dataset.id)).filter(Boolean) : [];
    const audio = app.visible && active.some(w => w.audio), stats = app.visible && active.some(w => w.stats), media = app.visible;
    if (audio === app.liveAudio && stats === app.liveStats && media === app.liveMedia) return;
    app.liveAudio = audio; app.liveStats = stats; app.liveMedia = media;
    run('live', { audio, stats, media });
  };

  function pauseFrames() {
    const visible = app.visible && app.view === 'library';
    frames().forEach(f => tell(f, { type: 'visibility', visible }));
    app.updateLive();
  }

  function liveFrame(wallpaper, width, height) {
    const frame = h('iframe', { src: wallpaper.url, tabIndex: -1, dataset: { id: wallpaper.id } });
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('aria-hidden', 'true');
    frame.addEventListener('load', () => { if (frame.span) tell(frame, { type: 'span', data: frame.span }); });
    if (wallpaper.media) frame.addEventListener('load', () => { if (app.song) tell(frame, app.song); });
    frame.style.width = width + 'px';
    frame.style.height = height + 'px';
    return frame;
  }

  // Musik steuern
  const control = action => run('song', { action });
  const songParts = {
    cover: h('img', { alt: '' }), title: h('b'), artist: h('span'),
    toggle: h('button', { class: 'glyph', onclick: () => control('Toggle') })
  };
  $('player').append(songParts.cover, h('div', {}, songParts.title, songParts.artist),
    h('button', { class: 'glyph', title: 'Vorheriges Lied', 'aria-label': 'Vorheriges Lied', onclick: () => control('Previous') }, '\uE892'), songParts.toggle,
    h('button', { class: 'glyph', title: 'Nächstes Lied', 'aria-label': 'Nächstes Lied', onclick: () => control('Next') }, '\uE893'));

  function renderPlayer(song) {
    $('player').hidden = !song;
    if (!song) return;
    const cover = String(song.cover || '').startsWith('data:image/jpeg;base64,') ? song.cover : '', label = song.playing ? 'Anhalten' : 'Fortsetzen';
    songParts.cover.hidden = !cover;
    if (songParts.cover.src !== cover && cover) songParts.cover.src = cover;
    songParts.title.textContent = song.title || 'Unbekanntes Lied'; songParts.artist.textContent = song.artist || '';
    $('player').title = [song.title, song.artist].filter(Boolean).join(' – ');
    songParts.toggle.textContent = song.playing ? '\uE769' : '\uE768';
    songParts.toggle.title = label; songParts.toggle.setAttribute('aria-label', label);
  }

  // Wechsel
  const CHANGES = { shatter: 'Zersplittern', tiles: 'Kacheln', page: 'Umblättern', ball: 'Kugel', fall: 'Umkippen', strips: 'Lamellen', burn: 'Verbrennen', vortex: 'Strudel', melt: 'Schmelzen' };
  const showChange = style => run('transitionShow', { style });

  // Bühne
  const screens = new Map();

  function layoutStage() {
    const stage = $('stage'), list = app.state.monitors;
    const left = Math.min(...list.map(m => m.x)), top = Math.min(...list.map(m => m.y));
    const wide = Math.max(...list.map(m => m.x + m.w)) - left, tall = Math.max(...list.map(m => m.y + m.h)) - top;
    const gap = 26, columns = new Set(list.map(m => m.x)).size;
    const scale = Math.min((stage.clientWidth - 70 - gap * (columns - 1)) / wide, (stage.clientHeight - 96) / tall);
    const order = [...new Set(list.map(m => m.x))].sort((a, b) => a - b);
    const offsetX = (stage.clientWidth - wide * scale - gap * (columns - 1)) / 2, offsetY = (stage.clientHeight - 34 - tall * scale) / 2;
    for (const m of list) {
      const entry = screens.get(m.key);
      if (!entry) continue;
      const box = { left: offsetX + (m.x - left) * scale + order.indexOf(m.x) * gap, top: offsetY + (m.y - top) * scale, width: m.w * scale, height: m.h * scale };
      for (const key in box) entry.node.style[key] = box[key] + 'px';
      Object.assign(entry.label.style, { left: box.left - 6 + 'px', top: box.top + box.height + 14 + 'px', width: box.width + 12 + 'px' });
      entry.node.style.setProperty('--turn', order.length > 1 ? (.5 - order.indexOf(m.x) / (order.length - 1)) * 30 + 'deg' : '0deg');
      entry.node.querySelectorAll('iframe').forEach(f => { f.style.transform = `scale(${box.width / f.offsetWidth})`; });
    }
  }

  function renderStage() {
    const stage = $('stage'), { monitors } = app.state;
    for (const [key, entry] of screens) if (!monitors.some(m => m.key === key)) { entry.node.remove(); entry.label.remove(); screens.delete(key); }

    monitors.forEach((m, index) => {
      let entry = screens.get(m.key);
      if (!entry) {
        const node = h('div', { class: 'screen', tabIndex: 0, role: 'button' }, h('div', { class: 'glass' }));
        const label = h('div', { class: 'screen-label' });
        node.style.animationDelay = index * 90 + 'ms';
        const select = () => { app.monitor = app.monitor === m.key ? null : m.key; if (entry.shown) app.chosen = entry.shown; renderSelection(); };
        node.addEventListener('click', select); label.addEventListener('click', select);
        node.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(); } });
        node.addEventListener('dragover', e => { if (app.dragged) { e.preventDefault(); node.classList.add('target'); } });
        node.addEventListener('dragleave', () => node.classList.remove('target'));
        node.addEventListener('drop', e => { node.classList.remove('target'); if (app.dragged) { e.preventDefault(); e.stopPropagation(); applyTo(app.dragged, m.key); } });
        entry = { node, label, shown: undefined };
        screens.set(m.key, entry);
        stage.append(node, label);
      }
      const wallpaper = m.wallpaper && byId(m.wallpaper);
      entry.label.replaceChildren(h('b', {}, `Monitor ${m.number}`), wallpaper ? wallpaper.title : 'Windows-Hintergrund');
      entry.node.setAttribute('aria-label', `Monitor ${m.number}, ${wallpaper ? wallpaper.title : 'Windows-Hintergrund'}`);
      const stamp = wallpaper ? wallpaper.id + (wallpaper.scene ? wallpaper.preview : '') : null;
      if (entry.stamp !== stamp) { showOn(entry, wallpaper, m, entry.stamp !== undefined); entry.stamp = stamp; }
      entry.shown = wallpaper?.id ?? null;
      entry.node.querySelectorAll('iframe').forEach(f => { if (f.dataset.id === m.wallpaper && JSON.stringify(f.span) !== JSON.stringify(m.span)) { f.span = m.span; tell(f, { type: 'span', data: m.span }); } });
    });

    if (!$('everywhere') && monitors.length > 1)
      stage.append(h('button', { id: 'everywhere', class: 'plain', onclick: () => { app.monitor = null; renderSelection(); } }, 'Alle Monitore'));
    layoutStage();
  }

  function showOn(entry, wallpaper, monitor, animated) {
    const glass = entry.node.querySelector('.glass'), old = [...glass.children];
    const content = wallpaper ? liveFrame(wallpaper, monitor.w / 2, monitor.h / 2) : h('div', { class: 'empty' }, 'Windows-Hintergrund');
    if (wallpaper) content.addEventListener('load', () => { if (!app.visible || app.view !== 'library') tell(content, { type: 'visibility', visible: false }); });
    glass.append(content);
    const clear = () => old.forEach(o => o.remove());
    if (!animated || !wallpaper || app.view !== 'library' || !app.visible) { clear(); return; }
    old.slice(1).forEach(o => o.remove());
    const gem = h('div', { class: 'gem' }), wave = h('div', { class: 'wave' });
    content.classList.add('waiting');
    content.addEventListener('load', () => setTimeout(() => { content.classList.replace('waiting', 'incoming'); glass.append(gem, wave); }, 220), { once: true });
    setTimeout(() => { clear(); gem.remove(); wave.remove(); content.classList.remove('waiting', 'incoming'); app.updateLive(); }, 1700);
  }

  async function applyTo(id, monitor) {
    app.chosen = id;
    app.monitor = monitor ?? null;
    await run('apply', monitor ? { id, monitor } : { id });
  }

  // Neigung
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  function lean(node, event) {
    if (calm.matches) return;
    const box = node.parentElement.getBoundingClientRect(), x = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)), y = Math.min(1, Math.max(0, (event.clientY - box.top) / node.offsetHeight));
    node.style.setProperty('--ry', (x - .5) * 22 + 'deg'); node.style.setProperty('--rx', (.5 - y) * 18 + 'deg');
    node.style.setProperty('--gx', x * 100 + '%'); node.style.setProperty('--gy', y * 100 + '%');
  }
  $('stage').addEventListener('pointermove', e => {
    if (calm.matches) return;
    const box = $('stage').getBoundingClientRect();
    $('stage').style.setProperty('--lean', (e.clientX - box.left - box.width / 2) / box.width * 12 + 'deg');
    $('stage').style.setProperty('--nod', (box.height / 2 - (e.clientY - box.top)) / box.height * 8 + 'deg');
  });
  $('stage').addEventListener('pointerleave', () => { $('stage').style.setProperty('--lean', '0deg'); $('stage').style.setProperty('--nod', '0deg'); });

  // Regal
  function matches(w) {
    if (app.filter === 'eigene' ? !isOwn(w) : app.filter !== 'alle' && !w.tags.includes(app.filter)) return false;
    return !app.query || `${w.title} ${w.description} ${w.tags.join(' ')}`.toLowerCase().includes(app.query);
  }

  const tiles = new Map();

  function renderShelf() {
    $('filters').replaceChildren(...FILTERS.map(([key, label]) => h('button', {
      'aria-pressed': String(app.filter === key), onclick: () => { app.filter = key; renderShelf(); renderSelection(); }
    }, label)));
    const list = app.state.wallpapers.filter(matches), nodes = [];
    for (const w of list) {
      const where = app.state.monitors.filter(m => m.wallpaper === w.id).map(m => m.number);
      const key = JSON.stringify([w.title, w.preview, w.url, where]);
      let tile = tiles.get(w.id);
      if (tile?.key !== key) { tile = { key, node: createTile(w, where) }; tiles.set(w.id, tile); }
      nodes.push(tile.node);
    }
    if (!nodes.length) nodes.push(h('p', { class: 'hint' }, app.filter === 'eigene' && !app.query
      ? 'Hier landen deine eigenen Wallpaper. Zieh ein Bild oder Video in dieses Fenster oder bau eins im Ersteller.'
      : 'Dazu passt kein Wallpaper. Ändere die Suche oder den Filter.'));
    $('shelf').replaceChildren(...nodes);
  }

  function createTile(w, where) {
    const picture = h('div', { class: 'picture' }, w.preview ? h('img', { src: w.preview, alt: '', draggable: false, loading: 'lazy' }) : null);
    const everywhere = where.length === app.state.monitors.length;
    const node = h('button', { class: 'tile', draggable: true, dataset: { tile: w.id } }, picture,
      h('div', { class: 'name' }, h('span', {}, w.title), where.length ? h('span', { class: 'where' }, everywhere ? 'läuft' : 'auf ' + where.join(' und ')) : null));
    let timer, frame;
    node.addEventListener('pointermove', e => lean(picture, e));
    const stop = () => { clearTimeout(timer); frame?.remove(); frame = null; app.updateLive(); };
    node.addEventListener('pointerenter', () => {
      timer = setTimeout(() => {
        const current = byId(w.id);
        if (!current) return;
        frame = liveFrame(current, 960, 540);
        frame.style.transform = `scale(${picture.clientWidth / 960})`;
        picture.append(frame);
        app.updateLive();
      }, 380);
    });
    node.addEventListener('pointerleave', stop);
    node.addEventListener('click', () => { app.chosen = w.id; renderSelection(); });
    node.addEventListener('dblclick', () => applyTo(w.id, app.monitor));
    node.addEventListener('dragstart', e => { stop(); app.dragged = w.id; node.classList.add('dragging'); e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', w.title); });
    node.addEventListener('dragend', () => { app.dragged = null; node.classList.remove('dragging'); });
    return node;
  }

  // Anpassen
  const sendValue = throttle((key, id, value) => run('value', { id, key, value }), 80);

  function renderSelection() {
    for (const [key, entry] of screens) {
      const on = app.monitor === null || app.monitor === key;
      entry.node.classList.toggle('chosen', on);
      entry.node.setAttribute('aria-pressed', String(on));
    }
    $('everywhere')?.setAttribute('aria-pressed', String(app.monitor === null));
    document.querySelectorAll('.tile').forEach(t => t.classList.toggle('chosen', t.dataset.tile === app.chosen));
    renderInspector();
  }

  function renderInspector() {
    const w = app.chosen && byId(app.chosen), box = $('inspector');
    if (!w) { box.replaceChildren(h('p', { class: 'about' }, 'Wähle ein Wallpaper aus, um es anzupassen.')); app.inspected = null; return; }
    const m = target(), shown = m ? m.wallpaper === w.id : app.state.monitors.every(x => x.wallpaper === w.id);
    const key = JSON.stringify([w.id, w.title, app.monitor, shown, w.changed, app.state.monitors.length, app.state.settings.transition]);
    if (key === app.inspected) return;
    app.inspected = key;

    const place = m ? `Monitor ${m.number}` : app.state.monitors.length > 1 ? 'alle Monitore' : 'den Desktop';
    const title = h('h2', {}, w.title);
    const fields = h('div', { class: 'fields' });
    const fill = () => {
      fields.replaceChildren();
      if (!w.properties.length) return;
      fields.append(h('h3', {}, 'Anpassen', w.changed ? h('button', { onclick: reset }, 'Zurücksetzen') : null));
      for (const p of w.properties) fields.append(field({
        ...p, reset: p.value, pick: async () => { const src = await run('pickValueImage', { id: w.id, key: p.key }); if (src) { w.values[p.key] = src; fill(); } }
      }, w.values[p.key], value => {
        w.values[p.key] = value;
        frames().filter(f => f.dataset.id === w.id).forEach(f => tell(f, { type: 'props', values: { [p.key]: value } }));
        sendValue(p.key, w.id, value);
        if (!w.changed) { w.changed = true; fields.querySelector('h3').append(h('button', { onclick: reset }, 'Zurücksetzen')); }
      }));
    };
    const reset = async () => {
      const values = await run('resetValues', { id: w.id });
      if (!values) return;
      w.values = values; w.changed = false; fill();
      frames().filter(f => f.dataset.id === w.id).forEach(f => tell(f, { type: 'props', values }));
    };
    fill();

    const standard = 'Wie in den Einstellungen';
    const changes = h('div', { class: 'fields' }, h('h3', {}, 'Wechsel-Animation'), [['arrive', 'Wenn es erscheint'], ['leave', 'Wenn es verschwindet']].map(([key, label]) =>
      field({ label, type: 'select', options: { '': standard, ...CHANGES } }, w[key], style => { w[key] = style; run('transitionFor', { id: w.id, leaving: key === 'leave', style }); if (style) showChange(style); })));

    const more = h('div', { class: 'menu-anchor' }, h('button', { class: 'plain', onclick: () => menu(more, [
      { label: 'Umbenennen', run: () => rename(title, w) },
      { label: 'Duplizieren', run: async () => { const id = await run('duplicate', { id: w.id }); if (id) { app.chosen = id; await refresh(); toast('Kopie angelegt'); } } },
      { label: 'Als Datei speichern', note: 'Zum Teilen mit Freunden', run: async () => { const file = await run('export', { id: w.id }); if (file) toast(`${file} gespeichert`); } },
      { label: 'Ordner öffnen', run: () => run('reveal', { id: w.id }) }
    ]) }, 'Mehr'));
    const remove = h('button', { class: 'plain danger', onclick: async () => {
      if (!remove.armed) { remove.armed = true; remove.textContent = 'Wirklich löschen?'; setTimeout(() => { remove.armed = false; remove.textContent = 'Löschen'; }, 3500); return; }
      app.chosen = null;
      await run('delete', { id: w.id });
      toast('In den Papierkorb verschoben');
    } }, 'Löschen');

    box.replaceChildren(...[
      title,
      h('p', { class: 'about' }, w.description),
      h('button', { class: 'solid apply', disabled: shown, onclick: () => applyTo(w.id, app.monitor) }, shown ? `Läuft auf ${m ? place : app.state.monitors.length > 1 ? 'allen Monitoren' : 'dem Desktop'}` : `Auf ${place} setzen`),
      h('div', { class: 'row' },
        w.scene ? h('button', { class: 'plain', onclick: () => { show('creator'); creator.open(w.id); } }, 'Bearbeiten') : null,
        shown ? h('button', { class: 'plain', onclick: () => run('clear', m ? { monitor: m.key } : {}) }, 'Ausschalten') : null,
        more, remove),
      fields, app.state.settings.transition === 'off' ? null : changes
    ].filter(Boolean));
  }

  function rename(title, w) {
    title.setAttribute('contenteditable', 'plaintext-only');
    title.focus();
    getSelection().selectAllChildren(title);
    const finish = async save => {
      if (!title.hasAttribute('contenteditable')) return;
      title.removeAttribute('contenteditable');
      const name = title.textContent.trim();
      if (!save || !name || name === w.title) { title.textContent = w.title; return; }
      if (await run('rename', { id: w.id, title: name })) refresh();
    };
    title.addEventListener('blur', () => finish(true), { once: true });
    title.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); title.blur(); }
      if (e.key === 'Escape') { title.textContent = w.title; title.blur(); }
    });
  }

  // Einstellungen
  function renderSettings() {
    const s = app.state.settings;
    const change = (key, value) => { s[key] = value; run('setting', { key, value }); renderSettings(); };
    const option = (title, text, control) => h('div', { class: 'option' }, h('strong', {}, title), h('p', {}, text), control);
    const toggle = (key, label) => h('input', { type: 'checkbox', checked: s[key], 'aria-label': label, onchange: e => change(key, e.target.checked) });
    const outputs = h('select', { 'aria-label': 'Musik kommt von', onchange: e => change('audioOutput', e.target.value) }, h('option', { value: '' }, 'Automatisch'));
    run('audioOutputs').then(list => {
      for (const o of list || []) outputs.append(h('option', { value: o.id }, o.name));
      outputs.value = s.audioOutput;
      if (outputs.selectedIndex < 0) outputs.value = '';
    });
    $('settings').replaceChildren(h('div', {},
      h('h1', {}, 'Einstellungen'),
      option('Bildrate', 'Weniger Bilder pro Sekunde schonen Prozessor, Grafikkarte und Akku.',
        h('div', { class: 'choice' }, [[30, 'Sparsam 30'], [60, 'Flüssig 60'], [0, 'Unbegrenzt']].map(([fps, label]) => h('button', { 'aria-pressed': String(s.fps === fps), onclick: () => change('fps', fps) }, label)))),
      option('Wechsel auf dem Monitor', 'So verschwindet das alte Wallpaper, wenn du ein neues setzt. Ein Klick zeigt den Effekt gleich auf deinem Desktop. Für einzelne Wallpaper kannst du ihn unter Anpassen ändern.',
        h('div', { class: 'choice many' }, [['match', 'Passend zum Wallpaper'], ['random', 'Jedes Mal anders'], ...Object.entries(CHANGES), ['off', 'Ohne']].map(([key, label]) => h('button', { 'aria-pressed': String(s.transition === key), onclick: () => { change('transition', key); if (CHANGES[key]) showChange(key); } }, label)))),
      option('Musik kommt von', 'Automatisch nimmt den Ausgang, auf dem gerade etwas läuft. Bei GoXLR oder Voicemeeter kannst du ihn fest wählen.', outputs),
      option('Pause bei Vollbild', 'Hält alle Wallpaper an, solange ein Spiel oder Video den ganzen Bildschirm füllt.', toggle('pause', 'Pause bei Vollbild')),
      option('Ton aus', 'Schaltet den Ton von Video-Wallpapern stumm.', toggle('muted', 'Ton aus')),
      option('Mit Windows starten', 'Deine Wallpaper sind direkt nach der Anmeldung da.', toggle('autostart', 'Mit Windows starten')),
      option('Mitgelieferte Wallpaper', 'Holt gelöschte TRS-Wallpaper zurück. Deine eigenen bleiben, wie sie sind.', h('button', { class: 'plain', onclick: async () => {
        const count = await run('restore');
        if (count === undefined) return;
        await refresh();
        toast(count ? `${count} wiederhergestellt` : 'Es fehlt keins');
      } }, 'Wiederherstellen')),
      option('Speicherort', 'Jedes Wallpaper ist ein eigener Ordner.', h('button', { class: 'plain', onclick: () => run('reveal') }, 'Ordner öffnen')),
      option('Alle ausschalten', 'Zeigt wieder deinen Windows-Hintergrund.', h('button', { class: 'plain', onclick: async () => { await run('clear'); toast('Wallpaper ausgeschaltet'); } }, 'Ausschalten')),
      option(`Version ${app.state.version}`, 'Ton und Liedtitel bleiben auf deinem PC. Es wird nichts aufgenommen oder gesendet.', h('span'))));
  }

  // Ansichten
  function show(view) {
    if (view === app.view) return;
    const swap = () => {
      app.view = view;
      $('add').hidden = view === 'creator';
      for (const id of ['library', 'creator', 'settings']) $(id).hidden = id !== view;
      document.querySelectorAll('nav [data-view]').forEach(b => b.dataset.view === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
      if (view === 'creator') creator.show(); else creator.hide();
      if (view === 'settings') renderSettings();
      if (view === 'library') layoutStage();
      pauseFrames();
    };
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(swap);
    else swap();
  }
  app.show = show;

  function render() {
    if (!app.state) return;
    if (app.chosen && !byId(app.chosen)) app.chosen = null;
    app.chosen ??= app.state.monitors.find(m => m.wallpaper)?.wallpaper ?? app.state.wallpapers[0]?.id ?? null;
    if (app.monitor && !target()) app.monitor = null;
    renderStage(); renderShelf(); renderSelection();
    if (app.view === 'settings') renderSettings();
    app.updateLive();
  }

  async function refresh() { const state = await run('state'); if (state) { app.state = state; render(); } }
  app.refresh = refresh;
  ui.on('state', message => { app.state = message.value; render(); });

  // Hinzufügen
  async function imported(ids) {
    if (!ids?.length) return;
    app.chosen = ids.at(-1); app.filter = 'alle'; app.query = $('search').value = '';
    await refresh();
    show('library');
    toast(ids.length === 1 ? 'Wallpaper hinzugefügt' : `${ids.length} Wallpaper hinzugefügt`);
  }
  $('add').addEventListener('click', () => menu($('add').parentElement, [
    { label: 'Dateien hinzufügen', note: 'Bilder, GIFs, Videos, HTML oder .trswall', run: async () => imported(await run('import', { kind: 'files' })) },
    { label: 'HTML-Ordner hinzufügen', note: 'Eine Seite mit allen Dateien', run: async () => imported(await run('import', { kind: 'folder' })) },
    { label: 'Selbst bauen', note: 'Öffnet den Ersteller', run: () => show('creator') }
  ]));

  const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
  addEventListener('dragover', e => { if (hasFiles(e)) { e.preventDefault(); $('drop').hidden = false; } });
  addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').hidden = true; });
  addEventListener('drop', async e => {
    $('drop').hidden = true;
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (app.view === 'creator' && creator.active) creator.dropped(e.dataTransfer.files);
    else imported(await run('importDropped', {}, e.dataTransfer.files));
  });

  document.querySelectorAll('nav [data-view]').forEach(b => b.addEventListener('click', () => show(b.dataset.view)));
  $('search').addEventListener('input', e => { app.query = e.target.value.trim().toLowerCase(); renderShelf(); renderSelection(); });
  new ResizeObserver(() => { if (app.state && app.view === 'library') layoutStage(); }).observe($('stage'));
  refresh();
})();
