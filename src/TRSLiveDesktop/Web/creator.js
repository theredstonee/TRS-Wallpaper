const creator = (() => {
  const { h, run, toast, field } = ui;
  const root = document.getElementById('creator');
  const W = TrsScene.WIDTH, H = TrsScene.HEIGHT;
  const newId = () => 'l' + Math.random().toString(36).slice(2, 9);
  const copy = value => JSON.parse(JSON.stringify(value));
  const range = (key, label, min, max, reset, unit, step) => ({ key, label, type: 'range', min, max, reset, unit, step });
  const color = (key, label) => ({ key, label, type: 'color' });
  const select = (key, label, options) => ({ key, label, type: 'select', options });

  // Ebenen
  const FONTS = Object.fromEntries(['Bahnschrift', 'Segoe UI', 'Impact', 'Georgia', 'Consolas', 'Comic Sans MS', 'Trebuchet MS', 'Palatino Linotype', 'Segoe Script', 'Ink Free', 'Arial Black', 'Courier New'].map(f => [f, f]));
  const WEIGHTS = { 300: 'Dünn', 400: 'Normal', 600: 'Kräftig', 800: 'Fett' };
  const MUSIC_COLOR = { key: 'tint', label: 'Farbe aus dem Cover', type: 'toggle' };
  const LETTERS = [select('font', 'Schrift', FONTS), range('size', 'Größe', 12, 500, 120, 'px'), select('weight', 'Stärke', WEIGHTS), color('color', 'Farbe'), range('spacing', 'Abstand', -10, 60, 0, 'px'), select('align', 'Ausrichtung', { left: 'Links', center: 'Mitte', right: 'Rechts' }), range('glow', 'Leuchten', 0, 120, 0, 'px'), color('glowColor', 'Farbe des Leuchtens'), range('thick', '3D-Dicke', 0, 40, 0, 'px')];
  const LETTER_MOVES = [select('letters', 'Buchstaben', { none: 'Stehen still', wave: 'Welle', jump: 'Hüpfen', spin: 'Drehen sich in 3D', jelly: 'Wackeln', type: 'Werden getippt', glow: 'Leuchten nacheinander', rainbow: 'Regenbogen', music: 'Tanzen zur Musik' }), range('lettersSpeed', 'Tempo der Buchstaben', 10, 300, 100, '%')];
  const PICTURE = [select('fit', 'Anpassung', { cover: 'Ausfüllen', contain: 'Ganz zeigen', fill: 'Strecken' }), select('mask', 'Form', { none: 'Rechteck', circle: 'Kreis', crystal: 'Kristall', hexagon: 'Sechseck', triangle: 'Dreieck', star: 'Stern' }), range('radius', 'Runde Ecken', 0, 300, 0, 'px'), range('brightness', 'Helligkeit', 0, 200, 100, '%'), range('saturate', 'Sättigung', 0, 200, 100, '%'), range('blur', 'Weichzeichnen', 0, 60, 0, 'px'), range('shadow', 'Schatten', 0, 120, 0, 'px')];
  const KINDS = {
    image: { label: 'Bild', icon: '\uEB9F', fields: [{ key: 'solid', label: 'Als 3D-Würfel', type: 'toggle', again: true }, range('turnSpeed', 'Tempo des Würfels', 0, 400, 100, '%'), ...PICTURE], base: { w: 800, h: 450, fit: 'cover', mask: 'none' } },
    video: { label: 'Video', icon: '\uE714', fields: PICTURE, base: { w: 960, h: 540, fit: 'cover', mask: 'none' } },
    text: { label: 'Text', icon: '\uE8D2', fields: [{ key: 'text', label: 'Text', type: 'area' }, MUSIC_COLOR, ...LETTERS, ...LETTER_MOVES], base: { w: 1100, h: 190, text: 'Dein Text', font: 'Bahnschrift', size: 130, weight: 600, color: '#f4ece8', align: 'center' } },
    clock: { label: 'Uhr', icon: '\uE823', fields: [select('format', 'Zeigt', { time: 'Uhrzeit', 'time-seconds': 'Uhrzeit mit Sekunden', 'time-12': 'Uhrzeit 12 Stunden', date: 'Datum ausgeschrieben', 'date-short': 'Datum kurz', weekday: 'Wochentag' }), MUSIC_COLOR, ...LETTERS, ...LETTER_MOVES], base: { w: 1000, h: 280, format: 'time', font: 'Bahnschrift', size: 260, weight: 600, color: '#f4ece8', align: 'center' } },
    shape: { label: 'Form', icon: '\u2B21', fields: [select('kind', 'Form', { crystal: 'Kristall', rect: 'Rechteck', circle: 'Kreis', hexagon: 'Sechseck', triangle: 'Dreieck', star: 'Stern' }), MUSIC_COLOR, color('color', 'Farbe'), { key: 'gradient', label: 'Farbverlauf', type: 'toggle' }, color('color2', 'Zweite Farbe'), range('angle', 'Winkel', 0, 360, 160, '°'), range('radius', 'Runde Ecken', 0, 300, 0, 'px'), range('blur', 'Weichzeichnen', 0, 150, 0, 'px'), range('glow', 'Leuchten', 0, 150, 0, 'px')], base: { w: 220, h: 440, kind: 'crystal', color: '#ff8a7a', color2: '#9c1717', gradient: true, angle: 115, glow: 60 } },
    particles: { label: 'Partikel', icon: '\uE945', fields: [select('kind', 'Art', { embers: 'Funken', snow: 'Schnee', rain: 'Regen', stars: 'Sterne', dust: 'Staub', bubbles: 'Blasen', notes: 'Musiknoten', hearts: 'Herzen', confetti: 'Konfetti', fireflies: 'Glühwürmchen' }), MUSIC_COLOR, color('color', 'Farbe'), range('count', 'Anzahl', 5, 600, 120), range('size', 'Größe', 20, 400, 100, '%'), range('flow', 'Tempo', 0, 400, 100, '%')], base: { w: W, h: H, x: W / 2, y: H / 2, kind: 'embers', color: '#ff7a4a', count: 140, size: 100, flow: 100 } },
    waves: { label: 'Wellen', icon: '\u2248', fields: [MUSIC_COLOR, color('color', 'Helle Farbe'), color('color2', 'Dunkle Farbe'), range('count', 'Anzahl', 1, 8, 4), range('size', 'Höhe', 10, 250, 100, '%')], base: { w: W, h: 520, x: W / 2, y: H - 250, color: '#ef4444', color2: '#5b1220', count: 4, size: 100 } },
    bars: { label: 'Musikbalken', icon: '\uE8D6', fields: [select('style', 'Stil', { bars: 'Balken', mirror: 'Balken aus der Mitte', ring: 'Ring', arc: 'Halbkreis', dots: 'Punkte', line: 'Linie', area: 'Fläche' }), MUSIC_COLOR, color('color', 'Farbe'), color('color2', 'Zweite Farbe'), range('count', 'Anzahl', 8, 64, 48)], base: { w: 1300, h: 320, style: 'bars', color: '#ef4444', color2: '#7f1d1d', count: 48 } },
    gauge: { label: 'Anzeige', icon: '\uE9D9', fields: [select('metric', 'Zeigt', { cpu: 'Prozessor', ram: 'Arbeitsspeicher', disk: 'Festplatte', net: 'Netzwerk' }), select('style', 'Stil', { ring: 'Ring', bar: 'Balken' }), MUSIC_COLOR, color('color', 'Farbe'), color('color2', 'Schriftfarbe')], base: { w: 320, h: 320, metric: 'cpu', style: 'ring', color: '#ef4444', color2: '#f4ece8' } },
    solid: { label: '3D-Körper', icon: '\uF158', fields: [select('kind', 'Körper', { cube: 'Würfel', crystal: 'Kristall', diamond: 'Diamant', pyramid: 'Pyramide', prism: 'Sechseck', star: 'Stern', sphere: 'Kugel', torus: 'Ring' }), select('look', 'Oberfläche', { full: 'Fest', glass: 'Glas', wire: 'Nur Linien' }), MUSIC_COLOR, color('color', 'Farbe'), color('color2', 'Schattenfarbe'), range('turn', 'Drehtempo', -240, 240, 60), range('lean', 'Kippen', -90, 90, 18, '°'), range('roll', 'Schräglage', -90, 90, 0, '°')], base: { w: 520, h: 520, kind: 'crystal', look: 'full', color: '#ff5c4d', color2: '#3d0a12', turn: 60, lean: 18 } },
    cover: { label: 'Cover', icon: '\uE93C', fields: [select('style', 'Aussehen', { plain: 'Cover', vinyl: 'Schallplatte', disc: 'CD', cube: '3D-Würfel' }), select('mask', 'Form', { none: 'Rechteck', circle: 'Kreis', crystal: 'Kristall', hexagon: 'Sechseck', triangle: 'Dreieck', star: 'Stern' }), range('radius', 'Runde Ecken', 0, 300, 0, 'px'), select('turning', 'Dreht sich', { playing: 'Solange Musik läuft', always: 'Immer', never: 'Nie' }), range('turnSpeed', 'Drehtempo', 10, 400, 100, '%'), select('change', 'Neues Lied', { flip: 'Cover dreht sich um', fade: 'Überblenden', slide: 'Hereinschieben', zoom: 'Aufploppen', none: 'Ohne Effekt' }), range('shadow', 'Schatten', 0, 120, 40, 'px'), { ...MUSIC_COLOR, label: 'Schatten in Coverfarbe' }], base: { w: 560, h: 560, style: 'plain', mask: 'none', turning: 'playing', change: 'flip', shadow: 50, tint: true } },
    song: { label: 'Liedtext', icon: '\uE90B', fields: [select('show', 'Zeigt', { title: 'Titel', artist: 'Künstler', album: 'Album', both: 'Titel und Künstler', time: 'Gespielte Zeit', left: 'Restzeit', length: 'Länge' }), select('long', 'Lange Titel', { shrink: 'Kleiner schreiben', scroll: 'Durchlaufen', wrap: 'Umbrechen' }), MUSIC_COLOR, ...LETTERS, ...LETTER_MOVES], base: { w: 1000, h: 150, show: 'title', long: 'shrink', font: 'Bahnschrift', size: 110, weight: 600, color: '#f4ece8', align: 'left', when: 'playing' } },
    progress: { label: 'Fortschritt', icon: '\uE916', fields: [select('style', 'Stil', { knob: 'Linie mit Punkt', plain: 'Linie', wave: 'Welle', ring: 'Ring' }), MUSIC_COLOR, color('color', 'Farbe'), color('color2', 'Farbe der Spur')], base: { w: 900, h: 44, style: 'knob', color: '#ef4444', color2: '#ffffff', tint: true, when: 'playing' } }
  };
  const MOTION = [select('motion', 'Art', { none: 'Keine', float: 'Schweben', sway: 'Pendeln', drift: 'Treiben', pulse: 'Pulsieren', spin: 'Drehen', zoom: 'Langsam zoomen', orbit: 'Kreisen', eight: 'Liegende Acht', wander: 'Quer durchs Bild', bounce: 'Hüpfen', shake: 'Zittern', heart: 'Herzschlag', turn: 'Drehen in 3D', rock: 'Wippen in 3D', door: 'Schwenken in 3D', salto: 'Salto in 3D', helix: 'Kreiseln in 3D', flicker: 'Flackern', glitch: 'Bildstörung' }), range('motionAmount', 'Stärke', 1, 200, 40), range('motionSpeed', 'Tempo', 5, 400, 100, '%'), range('depth', 'Folgt der Maus', 0, 200, 0), range('faceMouse', 'Neigt sich zur Maus', 0, 120, 0, '°')];
  const ENTER = [select('enter', 'Erscheint', { none: 'Ist sofort da', fade: 'Einblenden', up: 'Von unten', down: 'Von oben', left: 'Von links', right: 'Von rechts', zoom: 'Wächst heran', far: 'Kommt nach hinten', drop: 'Fällt herein', spin: 'Wirbelt herein', flip: 'Klappt auf in 3D', door: 'Schwingt auf in 3D', roll: 'Rollt herein in 3D' }), range('enterTime', 'Dauer', .2, 4, 1, 's', .1), range('enterDelay', 'Wartezeit', 0, 5, 0, 's', .1), { key: 'enterSong', label: 'Auch bei jedem neuen Lied', type: 'toggle' }];
  const SOUND = [range('audio', 'Reagiert auf Musik', 0, 100, 0, '%'), select('audioMode', 'Wie', { size: 'Wird größer', hop: 'Hüpft', turn: 'Dreht sich', tilt: 'Kippt in 3D', shake: 'Bebt', flash: 'Leuchtet auf' }), select('audioOn', 'Worauf', { bass: 'Bass', middle: 'Stimme und Mitten', high: 'Höhen' }), select('when', 'Sichtbar', { always: 'Immer', playing: 'Nur wenn Musik läuft', quiet: 'Nur ohne Musik' })];
  const LOOK = [range('opacity', 'Deckkraft', 0, 100, 100, '%'), range('rotation', 'Drehung', -180, 180, 0, '°'), range('tiltX', 'Neigen in 3D', -80, 80, 0, '°'), range('tiltY', 'Drehen in 3D', -80, 80, 0, '°'), select('blend', 'Mischen', { normal: 'Normal', screen: 'Aufhellen', multiply: 'Abdunkeln', overlay: 'Überlagern', 'color-dodge': 'Ausbrennen', difference: 'Umkehren' })];
  const DEFAULTS = { opacity: 100, rotation: 0, blend: 'normal', motion: 'none', motionAmount: 40, motionSpeed: 100, audio: 0, audioMode: 'size', audioOn: 'bass', when: 'always', enter: 'none', enterTime: 1, enterDelay: 0, letters: 'none', lettersSpeed: 100, look: 'full', long: 'shrink', turning: 'playing', turnSpeed: 100, change: 'flip', color2: '#4a1218', glowColor: '#ffffff', depth: 0, faceMouse: 0, tiltX: 0, tiltY: 0, thick: 0, brightness: 100, saturate: 100, mask: 'none', angle: 160, weight: 600, align: 'center' };

  const bar = () => Math.max(0, ...(app.state?.monitors || []).map(m => m.safe?.bottom || 0)) * H;
  const ground = () => H - bar();
  const make = (type, values = {}) => ({ id: newId(), type, name: KINDS[type].label, x: W / 2, y: H / 2, ...copy(KINDS[type].base), ...values });

  // Vorlagen
  const TEMPLATES = [
    { title: 'Leere Fläche', note: 'Fang bei null an', scene: () => ({ background: { type: 'radial', color: '#120c0d', color2: '#3a1a1c' }, layers: [] }) },
    { title: 'Foto mit Uhr', note: 'Dein Bild, darauf Uhr und Datum', photo: true, scene: () => ({ background: { type: 'gradient', color: '#4a2530', color2: '#d9735a', angle: 170, brightness: 75 }, layers: [
      make('particles', { kind: 'dust', color: '#ffe9d6', count: 70 }), make('clock', { y: 480, size: 280, glow: 40, glowColor: '#000000' }), make('clock', { name: 'Datum', format: 'date', y: 660, h: 90, size: 54, weight: 400 })] }) },
    { title: 'Kristallglut', note: 'Schwebender Kristall im Funkenflug', scene: () => ({ background: { type: 'radial', color: '#0f0809', color2: '#5a1512' }, layers: [
      make('particles', { name: 'Funken hinten', count: 120, size: 70, depth: 20 }), make('shape', { name: 'Kristall', y: 470, motion: 'float', motionAmount: 40, audio: 30, depth: 50 }), make('particles', { name: 'Funken vorne', count: 30, size: 230, flow: 160, depth: 120 }), make('text', { text: 'Redstone', y: 890, size: 110 })] }) },
    { title: 'Musikbühne', note: 'Ring und Balken folgen der Musik', scene: () => ({ background: { type: 'gradient', color: '#1a0e1e', color2: '#57162b', angle: 155 }, layers: [
      make('bars', { name: 'Balken', w: W, h: 420, y: ground() - 210, count: 64, color: '#a3233f', color2: '#3b1030', opacity: 55 }), make('bars', { name: 'Ring', style: 'ring', w: 820, h: 820, y: 500, color: '#ff8a66', color2: '#e0322d', count: 64 }), make('clock', { y: 500, w: 420, h: 140, size: 120, audio: 25 })] }) },
    { title: '3D-Schriftzug', note: 'Dicke Buchstaben, die im Raum wippen', scene: () => ({ background: { type: 'radial', color: '#130a10', color2: '#6b1d2c' }, layers: [
      make('particles', { name: 'Staub hinten', kind: 'dust', color: '#ffb59e', count: 90, size: 70, depth: 30 }), make('shape', { name: 'Platte', kind: 'rect', w: 1250, h: 430, radius: 26, color: '#e0433a', color2: '#5b1020', angle: 130, glow: 50, motion: 'rock', motionAmount: 34, faceMouse: 40 }), make('text', { text: 'DEIN NAME', size: 210, weight: 800, h: 300, w: 1500, color: '#fff0ea', thick: 22, motion: 'rock', motionAmount: 34, faceMouse: 40, depth: 24 }), make('particles', { name: 'Staub vorne', kind: 'dust', color: '#ffe3d8', count: 24, size: 260, depth: 130 })] }) },
    { title: 'Foto im Raum', note: 'Dein Bild hängt schräg und folgt der Maus', photo: 'layer', scene: () => ({ background: { type: 'gradient', color: '#14101c', color2: '#40283f', angle: 150 }, layers: [
      make('particles', { kind: 'stars', color: '#ffffff', count: 130, depth: 16 }), make('shape', { name: 'Rahmen', kind: 'rect', x: 740, w: 900, h: 560, radius: 14, color: '#f6e7df', color2: '#b98f86', angle: 140, tiltY: 24, faceMouse: 36, glow: 30 }), make('shape', { name: 'Bild', kind: 'rect', x: 740, w: 856, h: 516, color: '#c2564c', color2: '#3a1638', angle: 150, tiltY: 24, faceMouse: 36 }), make('clock', { x: 1500, y: 470, w: 640, h: 230, size: 200, tiltY: -24, faceMouse: 36, thick: 10 }), make('clock', { name: 'Datum', format: 'date', x: 1500, y: 620, w: 700, h: 80, size: 44, weight: 400, tiltY: -24, faceMouse: 36 })] }) },
    { title: 'Winternacht', note: 'Schnee, Sterne und Wellen aus Eis', scene: () => ({ background: { type: 'gradient', color: '#0b1226', color2: '#3d5a86', angle: 180 }, layers: [
      make('particles', { name: 'Sterne', kind: 'stars', color: '#ffffff', count: 180, h: 700, y: 350 }), make('shape', { name: 'Mond', kind: 'circle', w: 170, h: 170, x: 1440, y: 240, color: '#f5f0e2', gradient: false, glow: 90 }), make('waves', { name: 'Schneehügel', color: '#dbe8f5', color2: '#5b7ba6', count: 4, size: 60, motionSpeed: 50 }), make('particles', { name: 'Schnee', kind: 'snow', color: '#ffffff', count: 190 })] }) },
    { title: 'Kontrollraum', note: 'Uhr und Systemwerte im Blick', scene: () => ({ background: { type: 'radial', color: '#14100f', color2: '#33201c' }, layers: [
      make('clock', { y: 320, size: 240, format: 'time-seconds', w: 1300 }), ...['cpu', 'ram', 'disk', 'net'].map((metric, i) => make('gauge', { name: ['Prozessor', 'Arbeitsspeicher', 'Festplatte', 'Netzwerk'][i], metric, x: 420 + i * 360, y: 730 }))] }) },
    { title: 'Kristallraum', note: 'Echte 3D-Körper, die zur Musik pulsieren', scene: () => ({ background: { type: 'radial', color: '#0c0a18', color2: '#3b2a6b' }, layers: [
      make('particles', { kind: 'stars', color: '#ffffff', count: 150, depth: 20 }), make('solid', { name: 'Ring', kind: 'torus', look: 'wire', color: '#8d7bff', color2: '#1c1440', w: 1000, h: 1000, turn: -24, lean: 62, depth: 30 }), make('solid', { name: 'Diamant', kind: 'diamond', look: 'glass', color: '#7fe7ff', color2: '#23306e', w: 620, h: 620, audio: 50, motion: 'float', depth: 70, enter: 'spin' }),
      ...[['cube', 330, 300, 190, '#ff6fb5'], ['star', 1600, 330, 220, '#ffc34d'], ['pyramid', 380, 820, 200, '#4fd1a5'], ['sphere', 1560, 810, 190, '#ff7a5c']].map(([kind, x, y, w, tone], i) => make('solid', { name: ['Würfel', 'Stern', 'Pyramide', 'Kugel'][i], kind, x, y, w, h: w, color: tone, color2: '#1a1236', motion: 'float', motionSpeed: 70 + i * 15, depth: 110, audio: 30, enter: 'zoom', enterDelay: .3 + i * .15 }))] }) }
  ];

  TEMPLATES.splice(1, 0,
    { title: 'Jetzt läuft', note: 'Cover, Titel und Fortschritt aus Spotify', scene: () => ({ background: { type: 'cover', color: '#1a0e12', color2: '#5b1f2a', blur: 46, brightness: 55 }, layers: [
      make('bars', { name: 'Musikbalken', style: 'area', w: W, h: 300, y: ground() - 150, opacity: 35, tint: true }), make('cover', { x: 560, y: 520, w: 600, h: 600, radius: 18, tiltY: 18, faceMouse: 30 }),
      make('song', { name: 'Titel', x: 1400, y: 440, w: 800, h: 150, size: 110, enter: 'left', enterSong: true }), make('song', { name: 'Künstler', show: 'artist', x: 1400, y: 560, w: 800, h: 80, size: 54, weight: 400, tint: true, enter: 'left', enterDelay: .15, enterSong: true }),
      make('progress', { x: 1400, y: 670, w: 800, h: 40 }), make('song', { name: 'Zeit', show: 'time', x: 1100, y: 730, w: 200, h: 50, size: 32, weight: 400 }), make('song', { name: 'Länge', show: 'length', x: 1700, y: 730, w: 200, h: 50, size: 32, weight: 400, align: 'right' })] }) },
    { title: 'Plattenspieler', note: 'Das Cover dreht sich auf einer Schallplatte', scene: () => ({ background: { type: 'radial', color: '#100b0c', color2: '#452026', tint: true }, layers: [
      make('bars', { name: 'Ring', style: 'ring', w: 1360, h: 1360, tint: true, count: 64 }), make('cover', { name: 'Platte', style: 'vinyl', w: 760, h: 760, audio: 20, shadow: 80 }), make('particles', { kind: 'notes', count: 22, tint: true, color: '#ffb59e', when: 'playing', audio: 50, opacity: 70 }),
      make('song', { name: 'Titel und Künstler', show: 'both', y: 985, w: 1500, h: 70, size: 46, align: 'center' })] }) },
    { title: 'Konzert', note: 'Der Titel tanzt Buchstabe für Buchstabe', scene: () => ({ background: { type: 'gradient', color: '#12091d', color2: '#5a1745', angle: 170, tint: true }, layers: [
      make('bars', { name: 'Lichter', style: 'dots', w: W, h: 620, y: ground() - 310, opacity: 50, tint: true, count: 64 }), make('cover', { name: 'Coverwürfel', style: 'cube', y: 330, w: 460, h: 460, audio: 50, motion: 'float', shadow: 60 }),
      make('song', { name: 'Titel', y: 760, w: 1700, h: 220, size: 170, weight: 800, align: 'center', thick: 14, letters: 'music' }), make('song', { name: 'Künstler', show: 'artist', y: 910, w: 1400, h: 80, size: 54, weight: 400, align: 'center' }), make('particles', { kind: 'confetti', count: 70, when: 'playing', audio: 60 })] }) });

  const sampleCover = (() => {
    const canvas = h('canvas', { width: 320, height: 320 }), g = canvas.getContext('2d'), sky = g.createLinearGradient(0, 0, 60, 320);
    sky.addColorStop(0, '#2b1a5e'); sky.addColorStop(.55, '#d6486b'); sky.addColorStop(1, '#ffb35c');
    g.fillStyle = sky; g.fillRect(0, 0, 320, 320);
    g.fillStyle = '#fff0c9'; g.beginPath(); g.arc(160, 168, 62, 0, 7); g.fill();
    ['#7a2456', '#4a1747', '#220c2e'].forEach((tone, i) => { g.fillStyle = tone; g.beginPath(); g.moveTo(0, 320); for (let x = 0; x <= 320; x += 8) g.lineTo(x, 205 + i * 34 + Math.sin(x / (34 - i * 6) + i * 2) * (20 - i * 3)); g.lineTo(320, 320); g.fill(); });
    return canvas.toDataURL('image/jpeg', .85);
  })();

  const SAMPLE = {
    media: { title: 'Abendrot', artist: 'Dein Künstler', album: 'Sommer', playing: true, position: 74, duration: 201, cover: sampleCover, tone: '#ff6d7f' },
    audio: { bands: Array.from({ length: 64 }, (_, i) => (.3 + .55 * Math.abs(Math.sin(i * .55) * Math.cos(i * .13))) * (1 - i / 110)), bass: .4, level: .4 },
    stats: { cpu: 34, ram: 58, disk: 47, net: 62, ramUsedGb: 18.6, netDownMbps: 84 }
  };

  const edit = { id: null, folder: '', title: '', scene: null, chosen: null, past: [], future: [], player: null, dirty: false };
  let previews = [], saveTimer, clip = null;

  // Start
  function renderStart() {
    previews.forEach(p => p.destroy()); previews = [];
    const own = app.state.wallpapers.filter(w => w.scene);
    const grid = h('div', { class: 'templates' }, TEMPLATES.map(t => {
      const picture = h('div', { class: 'picture' });
      const scene = t.scene();
      const player = new TrsScene(picture, scene, { sample: SAMPLE });
      player.time = 3;
      previews.push(player);
      let frames = 0;
      const warm = setInterval(() => { player.frame(.06); if (++frames > 20) clearInterval(warm); }, 30);
      const button = h('button', { onclick: () => begin(t) }, picture, h('strong', {}, t.title), h('small', {}, t.note));
      button.addEventListener('pointerenter', () => { player.start(); });
      button.addEventListener('pointerleave', () => { player.stop?.(); });
      return button;
    }));
    root.replaceChildren(h('div', { class: 'start' },
      h('h1', {}, 'Bau dein eigenes Wallpaper'),
      h('p', {}, 'Leg Bilder, Videos, Text und Effekte übereinander. Alles bewegt sich schon beim Bauen, so wie später auf dem Desktop.'),
      h('h2', {}, 'Womit willst du anfangen?'), grid,
      own.length ? [h('h2', {}, 'Weiterbauen'), h('div', { class: 'templates' }, own.map(w => h('button', { onclick: () => open(w.id) },
        h('div', { class: 'picture' }, w.preview ? h('img', { src: w.preview, alt: '' }) : null), h('strong', {}, w.title))))] : null));
  }

  async function begin(template) {
    const scene = { version: 1, ...template.scene() };
    scene.needs = TrsScene.needs(scene);
    const title = template.title === 'Leere Fläche' ? 'Mein Wallpaper' : template.title;
    const id = await run('sceneSave', { title, scene });
    if (!id) return;
    await app.refresh();
    await open(id);
    if (template.photo === 'layer') placePhoto();
    else if (template.photo) chooseBackground();
  }

  async function placePhoto() {
    const added = await run('sceneAsset', { id: edit.id, kind: 'image' });
    const at = edit.scene?.layers.findIndex(l => l.name === 'Bild') ?? -1;
    if (!added?.length || at < 0) return;
    const { id, x, y, w, h: height, tiltY, faceMouse } = edit.scene.layers[at];
    edit.scene.layers[at] = make('image', { id, name: 'Bild', x, y, w, h: height, tiltY, faceMouse, src: added[0].src });
    changed(true);
  }

  async function open(id) {
    const loaded = await run('sceneLoad', { id });
    if (!loaded) return;
    Object.assign(edit, { id, folder: app.state.wallpapers.find(w => w.id === id)?.folder ?? '', title: loaded.title, scene: loaded.scene, chosen: null, past: [], future: [], dirty: false, stale: !app.state.wallpapers.find(w => w.id === id)?.preview });
    app.chosen = id;
    renderEditor();
  }

  async function close() {
    await save(true);
    stopEditor();
    renderStart();
    app.updateLive();
  }

  function stopEditor() {
    edit.player?.destroy();
    edit.player = null;
    edit.id = null;
  }

  // Speichern
  function changed(structural = false) {
    edit.scene.needs = TrsScene.needs(edit.scene);
    edit.player.update(edit.scene);
    edit.dirty = true;
    placeFrame();
    if (structural) { renderLayers(); renderDetails(); }
    mark('Wird gespeichert');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => save(false), 1200);
    app.updateLive();
  }

  const mark = text => { const note = root.querySelector('.saved'); if (note) note.textContent = text; };

  async function save(withPreview) {
    clearTimeout(saveTimer);
    if (!edit.id) return;
    const id = edit.id;
    if (edit.dirty) {
      edit.dirty = false;
      if (await run('sceneSave', { id, title: edit.title, scene: edit.scene }) === undefined) { edit.dirty = true; mark('Nicht gespeichert'); return; }
      edit.stale = true;
      mark('Gespeichert');
    }
    if (withPreview && edit.stale) { edit.stale = false; run('scenePreview', { id }).then(() => app.refresh()); }
  }

  let lastRemember = { key: '', time: 0 };
  function remember(key = '') {
    const now = Date.now();
    if (key && key === lastRemember.key && now - lastRemember.time < 700) { lastRemember.time = now; return; }
    lastRemember = { key, time: now };
    edit.past.push(JSON.stringify(edit.scene));
    if (edit.past.length > 100) edit.past.shift();
    edit.future = [];
    historyButtons();
  }

  function travel(from, to) {
    if (!from.length) return;
    to.push(JSON.stringify(edit.scene));
    edit.scene = JSON.parse(from.pop());
    lastRemember.key = '';
    if (!current()) edit.chosen = null;
    changed(true);
    historyButtons();
  }

  const undo = () => travel(edit.past, edit.future), redo = () => travel(edit.future, edit.past);
  function historyButtons() {
    const [a, b] = root.querySelectorAll('.history');
    if (a) { a.disabled = !edit.past.length; b.disabled = !edit.future.length; }
  }

  // Editor
  const current = () => edit.scene.layers.find(l => l.id === edit.chosen) || null;
  let paper, overlay, frameBox, area;

  function renderEditor() {
    previews.forEach(p => p.destroy()); previews = [];
    edit.player?.destroy();
    paper = h('div', { class: 'paper' });
    overlay = h('div', { class: 'overlay' });
    const strip = bar() ? h('div', { class: 'taskbar' }, 'Taskleiste') : null;
    if (strip) strip.style.height = bar() / H * 100 + '%';
    area = h('div', { class: 'canvas-area' }, paper, h('div', { class: 'overlay bars' }, strip), overlay);
    const adder = h('div', { class: 'adder' },
      h('button', { onclick: addMedia }, h('i', {}, KINDS.image.icon), 'Bild / Video'),
      ['text', 'clock', 'shape', 'solid', 'particles', 'waves', 'gauge', 'bars', 'cover', 'song', 'progress'].map(type => h('button', { onclick: () => add(make(type)) }, h('i', {}, KINDS[type].icon), KINDS[type].label)));
    root.replaceChildren(h('div', { class: 'editor' },
      h('div', { class: 'bar' },
        h('button', { class: 'plain', onclick: close }, 'Zurück'),
        h('input', { type: 'text', value: edit.title, maxLength: 80, 'aria-label': 'Name', oninput: e => { edit.title = e.target.value; edit.dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(() => save(false), 1200); } }),
        h('button', { class: 'glyph history', title: 'Rückgängig (Strg+Z)', onclick: undo }, '\uE7A7'),
        h('button', { class: 'glyph history', title: 'Wiederholen (Strg+Y)', onclick: redo }, '\uE7A6'),
        h('button', { class: 'plain', title: 'Spielt alle Auftritte noch einmal ab', onclick: () => edit.player.replayAll() }, 'Auftritt abspielen'),
        h('span', { class: 'saved' }), h('span', { class: 'grow' }),
        h('button', { class: 'solid', onclick: useNow }, 'Auf den Desktop setzen')),
      h('div', { class: 'layers' }), area, adder, h('div', { class: 'details' })));
    edit.player = new TrsScene(paper, edit.scene, { base: edit.folder, editing: true }).start();
    new ResizeObserver(fitPaper).observe(area);
    area.addEventListener('pointerdown', startMove);
    area.addEventListener('contextmenu', e => { e.preventDefault(); const layer = hit(e); choose(layer?.id ?? null); contextMenu(e); });
    area.addEventListener('pointermove', e => {
      const box = paper.getBoundingClientRect(), m = edit.player?.mouse;
      if (m) { m.tx = Math.max(-.5, Math.min(.5, (e.clientX - box.left) / box.width - .5)); m.ty = Math.max(-.5, Math.min(.5, (e.clientY - box.top) / box.height - .5)); }
    });
    fitPaper(); renderLayers(); renderDetails(); historyButtons(); app.updateLive();
  }

  async function useNow() {
    await save(true);
    const id = edit.id;
    if (await run('apply', app.monitor ? { id, monitor: app.monitor } : { id }) !== undefined) {
      const m = app.state.monitors.find(x => x.key === app.monitor);
      toast(m ? `Läuft auf Monitor ${m.number}` : 'Läuft auf deinem Desktop');
    }
  }

  function fitPaper() {
    if (!area?.isConnected) return;
    const scale = Math.min((area.clientWidth - 48) / W, (area.clientHeight - 48) / H);
    if (scale <= 0) return;
    for (const node of area.children) { node.style.width = W * scale + 'px'; node.style.height = H * scale + 'px'; }
    edit.view = scale;
    placeFrame();
  }

  // Auswahlrahmen
  function placeFrame() {
    const layer = current();
    if (!layer || layer.hidden) { overlay.replaceChildren(); frameBox = null; return; }
    if (!frameBox?.isConnected) {
      const handles = [[0, 0, 'nwse'], [.5, 0, 'ns'], [1, 0, 'nesw'], [1, .5, 'ew'], [1, 1, 'nwse'], [.5, 1, 'ns'], [0, 1, 'nesw'], [0, .5, 'ew']].map(([x, y, cursor]) => {
        const handle = h('div', { class: 'handle', onpointerdown: e => startResize(e, x, y) });
        Object.assign(handle.style, { left: x * 100 + '%', top: y * 100 + '%', cursor: cursor + '-resize' });
        return handle;
      });
      const turn = h('div', { class: 'handle turn', title: 'Drehen', onpointerdown: startTurn });
      Object.assign(turn.style, { left: '50%', top: '-28px' });
      frameBox = h('div', { class: 'frame' }, handles, turn);
      overlay.replaceChildren(frameBox);
    }
    const s = edit.view;
    frameBox.querySelectorAll('.handle').forEach(x => { x.style.display = layer.locked ? 'none' : ''; });
    Object.assign(frameBox.style, { width: layer.w * s + 'px', height: layer.h * s + 'px', transform: `translate(${(layer.x - layer.w / 2) * s}px,${(layer.y - layer.h / 2) * s}px) rotate(${layer.rotation || 0}deg)` });
  }

  function track(event, move) {
    event.preventDefault(); event.stopPropagation();
    let remembered = false;
    const onMove = e => { if (!remembered) { remember(); remembered = true; } move(e, (e.clientX - event.clientX) / edit.view, (e.clientY - event.clientY) / edit.view); changed(); };
    const end = () => { removeEventListener('pointermove', onMove); removeEventListener('pointerup', end); overlay.querySelectorAll('.guide').forEach(g => g.remove()); if (remembered) renderDetails(); };
    addEventListener('pointermove', onMove); addEventListener('pointerup', end);
  }

  function hit(event) {
    const box = paper.getBoundingClientRect(), px = (event.clientX - box.left) / edit.view, py = (event.clientY - box.top) / edit.view;
    const inside = l => {
      const a = -(l.rotation || 0) * Math.PI / 180, dx = px - l.x, dy = py - l.y;
      return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= l.w / 2 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= l.h / 2;
    };
    const open = edit.scene.layers.filter(l => !l.hidden && !l.locked && inside(l)).reverse();
    return open.find(l => l.w < W * .98 || l.h < H * .98) || open.find(l => l.id === edit.chosen) || null;
  }

  function startMove(event) {
    if (event.button !== 0) return;
    document.activeElement?.blur();
    const layer = hit(event);
    choose(layer?.id ?? null);
    if (!layer) return;
    const from = { x: layer.x, y: layer.y };
    track(event, (e, dx, dy) => {
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      layer.x = Math.round(from.x + dx); layer.y = Math.round(from.y + dy);
      overlay.querySelectorAll('.guide').forEach(g => g.remove());
      if (!e.altKey) snap(layer);
    });
  }

  function snap(layer) {
    const near = 10 / edit.view, others = edit.scene.layers.filter(l => l !== layer && !l.hidden);
    for (const [axis, size, full] of [['x', 'w', W], ['y', 'h', H]]) {
      const lines = [0, full / 2, full, ...(axis === 'y' && bar() ? [ground()] : []), ...others.map(l => l[axis])];
      let best = null;
      for (const line of lines) for (const offset of [0, -layer[size] / 2, layer[size] / 2]) {
        const gap = line - (layer[axis] + offset);
        if (Math.abs(gap) < near && (!best || Math.abs(gap) < Math.abs(best.gap))) best = { gap, line };
      }
      if (!best) continue;
      layer[axis] = Math.round(layer[axis] + best.gap);
      const guide = h('div', { class: 'guide' });
      Object.assign(guide.style, axis === 'x' ? { left: best.line * edit.view + 'px', top: 0, width: '1px', height: '100%' } : { top: best.line * edit.view + 'px', left: 0, height: '1px', width: '100%' });
      overlay.append(guide);
    }
  }

  function startResize(event, hx, hy) {
    const layer = current(), from = copy(layer), angle = (layer.rotation || 0) * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
    const corner = hx !== .5 && hy !== .5;
    track(event, (e, dx, dy) => {
      const lx = dx * cos + dy * sin, ly = -dx * sin + dy * cos;
      let w = Math.max(20, from.w + lx * (hx * 2 - 1)), t = Math.max(20, from.h + ly * (hy * 2 - 1));
      if (corner && !e.shiftKey) { const k = Math.max(w / from.w, t / from.h); w = from.w * k; t = from.h * k; }
      const ox = (w - from.w) / 2 * (hx * 2 - 1), oy = (t - from.h) / 2 * (hy * 2 - 1);
      layer.w = Math.round(w); layer.h = Math.round(t);
      layer.x = Math.round(from.x + ox * cos - oy * sin); layer.y = Math.round(from.y + ox * sin + oy * cos);
      if (from.size && corner && (layer.type === 'text' || layer.type === 'clock')) layer.size = Math.round(Math.max(8, from.size * w / from.w));
    });
  }

  function startTurn(event) {
    const layer = current(), box = paper.getBoundingClientRect();
    track(event, e => {
      let angle = Math.atan2(e.clientY - box.top - layer.y * edit.view, e.clientX - box.left - layer.x * edit.view) * 180 / Math.PI + 90;
      if (angle > 180) angle -= 360;
      layer.rotation = e.shiftKey ? Math.round(angle / 15) * 15 : Math.abs(angle % 90) < 3 ? Math.round(angle / 90) * 90 : Math.round(angle);
    });
  }

  // Ebenenliste
  function choose(id) {
    if (edit.chosen === id) return;
    edit.chosen = id;
    frameBox?.remove();
    placeFrame(); renderLayers(); renderDetails();
  }

  function renderLayers() {
    const list = h('ul'), layers = edit.scene.layers;
    [...layers].reverse().forEach(layer => {
      const flag = (key, on, off, title) => h('button', { class: 'glyph' + (layer[key] ? ' on' : ''), title, onclick: e => { e.stopPropagation(); remember(); layer[key] = !layer[key]; changed(true); } }, layer[key] ? on : off);
      const item = h('li', { class: (layer.id === edit.chosen ? 'chosen' : '') + (layer.hidden ? ' off' : ''), draggable: true, onclick: () => choose(layer.id) },
        h('i', {}, KINDS[layer.type].icon), h('span', {}, layer.name), flag('hidden', '\uED1A', '\uE7B3', 'Ein- und ausblenden'), flag('locked', '\uE72E', '\uE785', 'Sperren'));
      item.addEventListener('contextmenu', e => { e.preventDefault(); choose(layer.id); contextMenu(e); });
      item.addEventListener('dragstart', e => { edit.dragged = layer.id; e.dataTransfer.setData('text/plain', layer.name); });
      item.addEventListener('dragover', e => { if (edit.dragged) { e.preventDefault(); item.classList.add('over'); } });
      item.addEventListener('dragleave', () => item.classList.remove('over'));
      item.addEventListener('dragend', () => { edit.dragged = null; });
      item.addEventListener('drop', e => {
        if (!edit.dragged || edit.dragged === layer.id) return;
        e.preventDefault(); remember();
        const moved = layers.splice(layers.findIndex(l => l.id === edit.dragged), 1)[0];
        layers.splice(layers.findIndex(l => l.id === layer.id) + 1, 0, moved);
        edit.dragged = null; changed(true);
      });
      list.append(item);
    });
    list.append(h('li', { class: edit.chosen ? '' : 'chosen', onclick: () => choose(null) }, h('span', {}, 'Hintergrund')));
    root.querySelector('.layers').replaceChildren(list);
  }

  // Eigenschaften
  const fieldsFor = (specs, object, key) => specs.map(spec => { const node = field(spec, object[spec.key] ?? (spec.key === 'glowColor' ? object.color : undefined) ?? DEFAULTS[spec.key] ?? spec.reset ?? (spec.type === 'color' ? '#ffffff' : ''), value => { remember(key + spec.key); object[spec.key] = value; changed(); if (spec.key.startsWith('enter')) edit.player.replay(object.id); showUseful(object); }); node.dataset.key = spec.key; return node; });
  const showUseful = layer => root.querySelectorAll('.details [data-key]').forEach(node => { const wanted = HIDDEN[node.dataset.key]; node.hidden = !!wanted && !wanted(layer); });

  function renderDetails() {
    const layer = current(), box = root.querySelector('.details');
    if (!box) return;
    const scroll = box.dataset.for === String(edit.chosen) ? box.scrollTop : 0;
    box.dataset.for = String(edit.chosen);
    box.replaceChildren(h('div', { class: 'fields' }, layer ? layerDetails(layer) : backgroundDetails()));
    if (layer) showUseful(layer);
    box.scrollTop = scroll;
  }

  // Abschnitte
  const opened = new Set(['Bewegung']);
  function section(title, ...content) {
    const box = h('details', { open: opened.has(title), ontoggle: () => { if (box.open) opened.add(title); else opened.delete(title); } }, h('summary', {}, title), h('div', { class: 'fields' }, ...content));
    return box;
  }

  const HIDDEN = {
    audioMode: l => l.audio > 0, audioOn: l => l.audio > 0, enterTime: l => l.enter && l.enter !== 'none', enterDelay: l => l.enter && l.enter !== 'none', enterSong: l => l.enter && l.enter !== 'none',
    lettersSpeed: l => l.letters && l.letters !== 'none', glowColor: l => l.glow > 0, motionAmount: l => l.motion && l.motion !== 'none', motionSpeed: l => l.motion && l.motion !== 'none',
    turnSpeed: l => l.type === 'image' ? l.solid : l.style !== 'plain' && l.turning !== 'never', turning: l => l.style !== 'plain', mask: l => l.type === 'cover' ? l.style === 'plain' : !l.solid, radius: l => l.type === 'cover' ? l.style === 'plain' : !l.solid,
    fit: l => !l.solid, brightness: l => !l.solid, saturate: l => !l.solid, blur: l => !l.solid, shadow: l => !l.solid, color: l => !l.tint, color2: l => l.type === 'shape' ? l.gradient && !l.tint : !l.tint || l.type === 'gauge' || l.type === 'progress'
  };

  const ALIGN = [
    ['to-left', 'Links anlegen', l => ({ x: l.w / 2 })], ['to-center', 'Waagerecht mitten', () => ({ x: W / 2 })], ['to-right', 'Rechts anlegen', l => ({ x: W - l.w / 2 })],
    ['to-top', 'Oben anlegen', l => ({ y: l.h / 2 })], ['to-middle', 'Senkrecht mitten', () => ({ y: H / 2 })], ['to-bottom', 'Unten anlegen, über der Taskleiste', l => ({ y: ground() - l.h / 2 })]
  ];

  // Rechtsklick
  const STYLE_KEYS = [...MOTION, ...ENTER, ...SOUND, ...LOOK, ...LETTERS, ...LETTER_MOVES, MUSIC_COLOR].map(s => s.key).filter(k => k !== 'rotation');
  let styleClip = null;

  function contextMenu(event) {
    const layer = current(), spot = h('div', { class: 'menu-anchor spot' });
    spot.style.left = Math.min(event.clientX, innerWidth - 260) + 'px';
    spot.style.top = Math.min(event.clientY, innerHeight - (layer ? 350 : 70)) + 'px';
    document.querySelectorAll('.spot').forEach(s => s.remove());
    const items = layer ? [
      { label: 'Duplizieren', run: duplicate }, { label: 'Kopieren', run: () => { clip = copy(layer); } },
      { label: 'Aussehen kopieren', run: () => { styleClip = Object.fromEntries(STYLE_KEYS.filter(k => layer[k] !== undefined).map(k => [k, layer[k]])); } },
      styleClip && { label: 'Aussehen einfügen', run: () => { remember(); Object.assign(layer, copy(styleClip)); changed(true); edit.player.replay(layer.id); } },
      { label: 'Ganz nach vorne', run: () => reorder(edit.scene.layers.length - 1 - edit.scene.layers.indexOf(layer)) }, { label: 'Ganz nach hinten', run: () => reorder(-edit.scene.layers.indexOf(layer)) },
      { label: layer.locked ? 'Entsperren' : 'Sperren', run: () => { remember(); layer.locked = !layer.locked; changed(true); } }, { label: 'Löschen', run: remove }
    ] : [clip && { label: 'Einfügen', run: paste }];
    if (!items.some(Boolean)) return;
    document.body.append(spot);
    ui.menu(spot, items.filter(Boolean));
  }

  const paste = () => { if (clip) add({ ...copy(clip), id: newId(), x: clip.x + 40, y: clip.y + 40 }); };

  function layerDetails(layer) {
    const number = (key, label) => h('label', {}, label, h('input', { type: 'number', value: Math.round(layer[key]), onchange: e => { const v = Number(e.target.value); if (Number.isFinite(v)) { remember(); layer[key] = key === 'w' || key === 'h' ? Math.max(20, v) : v; changed(); } } }));
    const media = layer.type === 'image' || layer.type === 'video';
    return [
      h('h2', {}, KINDS[layer.type].label),
      field({ label: 'Name', type: 'text' }, layer.name, v => { remember('name'); layer.name = v || KINDS[layer.type].label; changed(); renderLayers(); }),
      media ? h('button', { class: 'plain', onclick: () => replaceMedia(layer) }, 'Datei tauschen') : null,
      ...fieldsFor(KINDS[layer.type].fields, layer, layer.id),
      section('Bewegung', fieldsFor(MOTION, layer, layer.id)),
      section('Auftritt', fieldsFor(ENTER, layer, layer.id)),
      section('Musik', fieldsFor(SOUND, layer, layer.id)),
      section('Aussehen und 3D', fieldsFor(LOOK, layer, layer.id)),
      section('Position und Größe', h('div', { class: 'aligns' }, ALIGN.map(([icon, title, move]) => h('button', { class: 'plain', title, 'aria-label': title, onclick: () => { remember(); Object.assign(layer, move(layer)); changed(true); } }, h('i', { class: icon })))), h('div', { class: 'quad' }, number('x', 'X'), number('y', 'Y'), number('w', 'B'), number('h', 'H'))),
      h('div', { class: 'quad' },
        h('button', { class: 'plain', onclick: () => { remember(); Object.assign(layer, { x: W / 2, y: H / 2 }); changed(true); } }, 'Zentrieren'),
        h('button', { class: 'plain', onclick: () => { remember(); Object.assign(layer, { x: W / 2, y: H / 2, w: W, h: H, rotation: 0 }); changed(true); } }, 'Füllen'),
        h('button', { class: 'plain', onclick: duplicate }, 'Duplizieren'),
        h('button', { class: 'plain danger', onclick: remove }, 'Löschen'))
    ];
  }

  function backgroundDetails() {
    const bg = edit.scene.background;
    const put = (key, value) => { remember('bg' + key); bg[key] = value; changed(); };
    return [
      h('h2', {}, 'Hintergrund'),
      h('div', { class: 'quad' }, h('button', { class: 'plain', onclick: chooseBackground }, bg.src ? 'Bild tauschen' : 'Bild oder Video'),
        bg.src ? h('button', { class: 'plain', onclick: () => { remember(); delete bg.src; changed(true); } }, 'Entfernen') : null),
      field(select('type', 'Füllung', { color: 'Eine Farbe', gradient: 'Farbverlauf', radial: 'Lichtschein', cover: 'Cover vom Lied' }), bg.type, v => { remember(); bg.type = v; changed(true); }),
      bg.type !== 'cover' ? field(MUSIC_COLOR, bg.tint, v => { put('tint', v); renderDetails(); }) : null,
      bg.type === 'cover' ? [range('brightness', 'Helligkeit', 0, 200, 60, '%'), range('blur', 'Weichzeichnen', 0, 120, 40, 'px')].map(s => field(s, bg[s.key] ?? s.reset, v => put(s.key, v))) : null,
      field(color('color', bg.type === 'cover' ? 'Farbe ohne Musik' : 'Farbe'), bg.color, v => put('color', v)),
      bg.type !== 'color' ? field(color('color2', 'Zweite Farbe'), bg.color2, v => put('color2', v)) : null,
      bg.type === 'gradient' ? field(range('angle', 'Winkel', 0, 360, 160, '°'), bg.angle ?? 160, v => put('angle', v)) : null,
      ...(bg.src && bg.type !== 'cover' ? [range('brightness', 'Helligkeit', 0, 200, 100, '%'), range('saturate', 'Sättigung', 0, 200, 100, '%'), range('blur', 'Weichzeichnen', 0, 60, 0, 'px'), range('focusX', 'Ausschnitt waagerecht', 0, 100, 50, '%'), range('focusY', 'Ausschnitt senkrecht', 0, 100, 50, '%')].map(s => field(s, bg[s.key] ?? s.reset, v => put(s.key, v))) : [])
    ];
  }

  // Bearbeiten
  function add(layer) {
    remember();
    const same = edit.scene.layers.filter(l => l.type === layer.type).length;
    if (same) layer.name += ' ' + (same + 1);
    edit.scene.layers.push(layer);
    edit.chosen = layer.id;
    frameBox?.remove();
    changed(true);
  }

  const measure = (src, video) => new Promise(resolve => {
    const node = document.createElement(video ? 'video' : 'img');
    const done = () => resolve({ w: node.naturalWidth || node.videoWidth || 800, h: node.naturalHeight || node.videoHeight || 450 });
    node.addEventListener(video ? 'loadedmetadata' : 'load', done);
    node.addEventListener('error', done);
    node.src = edit.folder + src.split('/').map(encodeURIComponent).join('/');
  });

  async function place(assets) {
    for (const asset of assets || []) {
      const size = await measure(asset.src, asset.kind === 'video'), k = Math.min(1, W * .6 / size.w, H * .6 / size.h);
      add(make(asset.kind, { src: asset.src, name: asset.name || KINDS[asset.kind].label, w: Math.round(size.w * k), h: Math.round(size.h * k) }));
    }
  }

  async function addMedia() { place(await run('sceneAsset', { id: edit.id, kind: 'media' })); }
  async function dropped(files) { place(await run('sceneDropped', { id: edit.id }, files)); }

  async function replaceMedia(layer) {
    const [asset] = await run('sceneAsset', { id: edit.id, kind: 'media' }) || [];
    if (!asset) return;
    remember(); layer.src = asset.src; layer.type = asset.kind; changed(true);
  }

  async function chooseBackground() {
    const [asset] = await run('sceneAsset', { id: edit.id, kind: 'media' }) || [];
    if (!asset) return;
    remember(); Object.assign(edit.scene.background, { src: asset.src, video: asset.kind === 'video' }); changed(true);
  }

  function duplicate() {
    const layer = current();
    if (!layer) return;
    remember();
    const twin = { ...copy(layer), id: newId(), name: layer.name + ' Kopie', x: layer.x + 40, y: layer.y + 40 };
    edit.scene.layers.splice(edit.scene.layers.indexOf(layer) + 1, 0, twin);
    edit.chosen = twin.id; changed(true);
  }

  function remove() {
    const layer = current();
    if (!layer) return;
    remember();
    edit.scene.layers.splice(edit.scene.layers.indexOf(layer), 1);
    edit.chosen = null; changed(true);
  }

  function reorder(step) {
    const layers = edit.scene.layers, from = layers.findIndex(l => l.id === edit.chosen), to = from + step;
    if (from < 0 || to < 0 || to >= layers.length) return;
    remember(); layers.splice(to, 0, layers.splice(from, 1)[0]); changed(true);
  }

  // Tastatur
  addEventListener('keydown', e => {
    if (!edit.id || root.hidden || e.target.closest('input:not([type="range"],[type="checkbox"],[type="color"]),textarea,select')) return;
    const key = e.key.toLowerCase(), layer = current(), step = e.shiftKey ? 10 : 1;
    const moves = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] };
    if (e.ctrlKey) {
      const actions = { z: e.shiftKey ? redo : undo, y: redo, d: duplicate, s: () => save(true), c: () => { clip = layer && copy(layer); }, v: paste };
      if (!actions[key]) return;
      e.preventDefault(); actions[key]();
    } else if (key === 'delete' || key === 'backspace') { e.preventDefault(); remove(); }
    else if (key === 'escape') choose(null);
    else if (key === '+' || key === 'pageup') reorder(1);
    else if (key === '-' || key === 'pagedown') reorder(-1);
    else if (moves[key] && layer && !layer.locked && e.target.type !== 'range') { e.preventDefault(); remember('move'); layer.x += moves[key][0]; layer.y += moves[key][1]; changed(); }
  });

  return {
    open, dropped,
    flush() { if (edit.id) save(true); },
    get active() { return !!edit.id; },
    show() { if (!edit.id) renderStart(); },
    hide() {
      if (edit.id) save(true).then(() => { if (root.hidden) { stopEditor(); root.replaceChildren(); } });
      previews.forEach(p => p.destroy()); previews = [];
    },
    needs: () => edit.scene && edit.id ? TrsScene.needs(edit.scene) : { audio: false, stats: false, media: false }
  };
})();
