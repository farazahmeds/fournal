/* ---------- THE WORLD TOUR ON A YEAR'S GOALS ----------
   Loaded only when a page of yearly goals opens (Goals in index.html), after data.js. The route is a
   line round the world, from city to city, and home again. Its true length is cut in as many equal
   steps as there are goals, and every step ends in the real city that is nearest: with ten goals a
   step is a country or two, with a hundred a large country gets many cities. Half a goal is a part of
   the next step. Pull the line or a flag to another city and all of it is worked out again.
     World.view(box, api) -> {draw, stop, esc, stopOf}    api: see Goals
     World.flag(code) -> a small flag as html
   What is kept, inside the year in zgoals: T = {s:"lon,lat" the start, w:'w' westward, who: the
   traveller, R:"lon,lat;lon,lat*;…" a route changed by hand, in the order it is travelled (* = a city
   picked by hand, always a stop), W:{k:{p,at,w,d}} places already reached (they stay when goals are
   added; w = the way there, d = how far along the route), off: put away}. T.O and T.V are from the
   first version and not used. Natural Earth (public domain) and flag-icons (MIT), see LICENSE.txt. */
const World = (() => {
  const W = 1440, H = 678, DX = .25, DY = 5 / 24, TOP = 84, LAT = H * DY, ASP = H / W;
  const CODES = WORLD_DATA.CODES.split(' '), NAMES = WORLD_DATA.NAMES.split('|'), RLE = WORLD_DATA.LAND;
  /* a word of welcome */
  const HELLO = 'GB:Hello NL:Hallo BE:Bonjour DE:Guten_Tag DK:Hej NO:Hei SE:Hej FI:Moi EE:Tere LV:Sveiki LT:Labas PL:Cześć CZ:Ahoj AT:Servus CH:Grüezi FR:Bonjour ES:Hola PT:Olá MA:Salam DZ:Salam TN:Aslema IT:Ciao HR:Bok HU:Szia RO:Bună BG:Zdravei GR:Yassas TR:Merhaba EG:Ahlan SD:Salam ET:Selam KE:Jambo TZ:Mambo MZ:Olá ZA:Sawubona MG:Salama SA:Marhaba AE:Marhaba IR:Salam TM:Salam UZ:Salom KZ:Salem KG:Salam PK:Salam IN:Namaste LK:Ayubowan NP:Namaste BT:Kuzu_zangpo MM:Mingalaba TH:Sawasdee KH:Suosdei VN:Xin_chào MY:Selamat_datang ID:Halo AU:G’day NZ:Kia_ora FJ:Bula PG:Gude PH:Kumusta CN:Nǐ_hǎo MN:Sain_uu RU:Privet KR:Annyeong JP:Konnichiwa CA:Hello US:Howdy MX:Hola GT:Hola CU:Hola JM:Wah_gwaan CR:Pura_vida PA:Hola CO:Hola EC:Hola PE:Hola BO:Hola CL:Hola AR:Hola UY:Hola PY:Mbaʼéichapa BR:Oi GH:Akwaaba ML:I_ni_ce SN:Nanga_def IE:Dia_duit IS:Halló'.split(' ').map(x => x.split(':'));
  const HI = Object.fromEntries(HELLO.map(([c, h]) => [c, h.replace(/_/g, ' ')])); Object.assign(HI, {GL:'Aluu', UA:'Pryvit', RS:'Zdravo', SK:'Ahoj', SI:'Živjo', VE:'Hola', DO:'Hola', HN:'Hola', NI:'Hola', SV:'Hola', AL:'Tungjatjeta', AM:'Barev', GE:'Gamarjoba', AZ:'Salam', IL:'Shalom', BD:'Assalamu alaikum', LA:'Sabaidee', TW:'Nǐ hǎo', RW:'Muraho', UG:'Oli otya', ZW:'Mhoro', BW:'Dumela', WS:'Talofa', TO:'Malo e lelei', PF:'Ia ora na', MT:'Bongu', LU:'Moien'});
  const mod = (a, n) => (a % n + n) % n, esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'})[c]);

  /* ---- the grid ---- */
  const B = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_', G = new Uint8Array(W * H);
  { const v = i => B.indexOf(RLE[i]); let at = 0; for (let i = 0; i < RLE.length;) { const t = v(i) * 64 + v(i + 1); let n; if (t & 1) { n = v(i + 2) * 64 + v(i + 3); i += 4; } else { n = v(i + 2); i += 3; } G.fill(t >> 1, at, at += n); } }
  const IX = new Map(CODES.map((c, i) => [c, i])), name = c => NAMES[IX.get(c)] || '';
  const land = (lon, lat) => { const r = Math.floor((TOP - lat) / DY); return r >= 0 && r < H && !!G[r * W + mod(Math.floor((lon + 180) / DX), W)]; };
  /* ---- the cities ---- */
  const RAD = Math.PI / 180, ER = 6371, vec = p => { const a = p.lat * RAD, b = p.lon * RAD, c = Math.cos(a); return [c * Math.cos(b), c * Math.sin(b), Math.sin(a)]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const ang = (a, b) => { const c = cross(a, b); return Math.atan2(Math.hypot(...c), dot(a, b)); }, km = (a, b) => ER * ang(a.v, b.v);
  const CITY = WORLD_DATA.CITIES.split('|').flatMap(g => { const i = g.indexOf(':'), c = g.slice(0, i); return g.slice(i + 1).split(';').map(x => { const [n, lon, lat, z] = x.split(','), p = {n, c, lon:lon / 100, lat:lat / 100, z:parseInt(z, 10), cap:z.endsWith('*')}; p.v = vec(p); return p; }); });
  const label = p => p.n === name(p.c) ? p.n : p.n + ', ' + name(p.c), put = p => p.lon.toFixed(2) + ',' + p.lat.toFixed(2);
  const closest = (v, L = CITY) => { let b = null, m = -2; for (const p of L) { const d = dot(p.v, v); if (d > m) { m = d; b = p; } } return b; };
  const BY = new Map(CITY.map(p => [put(p), p])), take = s => { if (!s) return null; const [lon, lat] = String(s).split(',').map(Number); if (!isFinite(lon) || !isFinite(lat)) return null; return BY.get(put({lon, lat})) || closest(vec({lon, lat})); };
  /* the city meant by a place on the map: the largest one right under the finger (r km), else the nearest up to max km */
  function near(lon, lat, r, max) { const v = vec({lon, lat}); let big = null, one = null, m = Math.cos(max / ER), cr = Math.cos(r / ER); for (const p of CITY) { const d = dot(p.v, v); if (d > cr && (!big || p.z > big.z)) big = p; if (d > m) { m = d; one = p; } } return big || one; }
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f’'-]/g, '').toLowerCase();
  let words = null; const find = q => { q = plain(q.trim()); if (!q) return []; words = words || CITY.map(p => [plain(p.n), plain(name(p.c)), p]); const [a, b = ''] = q.split(/\s*,\s*/); return words.filter(([n, c]) => b ? n.startsWith(a) && c.startsWith(b) : n.startsWith(a) || c.startsWith(a) || n.includes(' ' + a)).sort((x, y) => (y[0].startsWith(a) - x[0].startsWith(a)) * 100 + y[2].z - x[2].z).slice(0, 8).map(x => x[2]); };

  /* ---- the ready-made line, eastward: every part of the world once, with short ways over sea ---- */
  const LOOP = 'GB:London NL:Amsterdam DK:København NO:Oslo SE:Stockholm FI:Helsinki RU:St. Petersburg PL:Warsaw DE:Berlin CZ:Prague FR:Paris ES:Madrid DZ:Algiers TN:Tunis IT:Rome AT:Vienna RO:Bucharest GR:Athens TR:Istanbul EG:Cairo SD:Khartoum ET:Addis Ababa KE:Nairobi TZ:Dar es Salaam ZM:Lusaka NA:Windhoek ZA:Cape Town ZA:Johannesburg MG:Antananarivo SO:Mogadishu YE:Sanaa SA:Riyadh IR:Tehran UZ:Tashkent KZ:Almaty PK:Lahore IN:Delhi IN:Mumbai LK:Colombo IN:Kolkata MM:Rangoon TH:Bangkok SG:Singapore ID:Jakarta ID:Denpasar AU:Darwin AU:Perth AU:Adelaide AU:Melbourne AU:Sydney NZ:Auckland FJ:Suva PG:Port Moresby PH:Manila VN:Hanoi CN:Chengdu CN:Shanghai CN:Beijing MN:Ulaanbaatar RU:Yakutsk RU:Vladivostok KR:Seoul JP:Tokyo JP:Sapporo RU:Petropavlovsk-Kamchatsky US:Anchorage CA:Vancouver CA:Winnipeg CA:Toronto CA:Montréal US:New York US:Chicago US:Denver US:San Francisco US:Los Angeles MX:Mexico City GT:Guatemala PA:Panama City CO:Bogota PE:Lima BO:La Paz CL:Santiago AR:Ushuaia AR:Buenos Aires PY:Asunción BR:Brasilia BR:Rio de Janeiro BR:Fortaleza SN:Dakar GH:Accra NG:Lagos NE:Agadez MA:Marrakesh PT:Lisbon IE:Dublin IS:Reykjavík GB:Edinburgh'.split(/ (?=[A-Z]{2}:)/).map(x => { const [c, n] = x.split(':'), k = plain(n); return CITY.find(p => p.c === c && plain(p.n) === k) || CITY.find(p => p.c === c && plain(p.n).startsWith(k.slice(0, 5))); }).filter(Boolean);
  /* the loop, opened where it passes closest by home */
  function open(L, home) { L = L.filter(x => km(x.p, home) > 90); if (!L.length) return L; let b = 0, m = 1 / 0; for (let i = 0; i < L.length; i++) { const a = L[i].p, z = L[(i + 1) % L.length].p, d = km(a, home) + km(home, z) - km(a, z); if (d < m) { m = d; b = i; } } return [...L.slice(b + 1), ...L.slice(0, b + 1)]; }
  const written = L => L.map(x => put(x.p) + (x.own ? '*' : '')).join(';'), readR = s => String(s).split(';').map(x => ({p:take(x.replace('*', '')), own:x.endsWith('*')})).filter(x => x.p);
  function line(T, home) { if (T.R) return readR(T.R); const L = open(LOOP.map(p => ({p})), home); return T.w === 'w' ? L.reverse() : L; }
  /* straight over the globe from a to b (a great circle), t of the way */
  function along(a, b, t) { const w = ang(a.v, b.v); if (w < 1e-6) return {lon:a.lon, lat:a.lat}; const s = Math.sin(w), x = Math.sin((1 - t) * w) / s, y = Math.sin(t * w) / s, v = [0, 1, 2].map(i => a.v[i] * x + b.v[i] * y); return {lon:Math.atan2(v[1], v[0]) / RAD, lat:Math.atan2(v[2], Math.hypot(v[0], v[1])) / RAD}; }

  /* ---- the sums: n goals, prog of them done (3.5 = three and a half) ---- */
  const memo = new Map();
  function plan(T, n, prog) {
    const r = Math.min(Math.max(1, n), Math.floor(prog + 1e-6)), key = JSON.stringify([T.s, T.w, T.R, T.W, n, r]); let R = memo.get(key);
    if (!R) { R = make(T, n, r); if (memo.size > 30) memo.clear(); memo.set(key, R); } return R && {...R, prog:Math.min(R.n, prog)};
  }
  function make(T, n, r) {
    const home = take(T.s); if (!home) return null; n = Math.max(1, n);
    const L = line(T, home), S = [], w = [{p:home, d:0}]; let D = 0, a = home;
    for (const x of [...L, {p:home}]) { const l = km(a, x.p); if (l > 1) { const c = cross(a.v, x.p.v), z = Math.hypot(...c) || 1; S.push({a, b:x.p, d:D, l, n:c.map(i => i / z)}); } D += l; w.push({p:x.p, d:D, own:x.own}); a = x.p; }
    if (D < 1) return null; const WW = T.W || {}, stops = [home], at = [0], way = [[]];
    /* places reached before stay */
    for (let k = 1; k <= r && k < n && WW[k] && take(WW[k].p); k++) { const v = WW[k]; stops.push({...take(v.p), at:v.at}); at.push(Math.max(at[k - 1], Math.min(D, v.d || 0))); way.push(String(v.w || '').split(';').map(take).filter(Boolean)); }
    const m = stops.length - 1, from = at[m], left = n - m, step = (D - from) / left, need = left - 1;
    if (need > 0) {
      /* the cities along the rest of the line: how far on, how far beside it. Steps are equal, so the best city is the one nearest to the end of its step; a known one is better than a hamlet */
      let C = [], wide = Math.max(70, Math.min(420, step * .4)); const used = new Set([...stops, ...w.filter(x => x.own).map(x => x.p)].map(put));
      for (let tries = 0; tries < 4; tries++, wide *= 2) {
        C = []; const lim = Math.sin(Math.min(1.5, wide / ER));
        for (const p of CITY) { if (used.has(put(p))) continue; for (const s of S) { if (s.d + s.l < from) continue; const o = dot(p.v, s.n); if (o > lim || o < -lim) continue; const x = s.l < 1 ? 0 : Math.atan2(dot(cross(s.n, s.a.v), p.v), dot(s.a.v, p.v)) * ER; if (x < 0 || x > s.l) continue; const d = s.d + x; if (d <= from + step * .15 || d >= D - step * .15) continue; C.push({p, d, c:(Math.asin(Math.min(1, Math.abs(o))) * ER / Math.max(250, step)) ** 2 * 1.5 + Math.max(0, (step > 2500 ? 66 : step > 1000 ? 61 : 57) - p.z) * .012}); } }
        for (const x of w) if (x.own && x.d > from + 1) C.push({p:x.p, d:x.d, c:-1e6, own:1});
        if (new Set(C.map(x => x.p)).size >= need) break;
      }
      C.sort((x, y) => x.d - y.d); const N = C.length, INF = 1e15;
      let pick = [];
      if (N >= need) {
        let prev = new Float64Array(N + 1); const back = [];
        for (let j = 1; j <= need; j++) { const t = from + step * j, cur = new Float64Array(N + 1).fill(INF), bk = new Int32Array(N + 1); for (let i = 1; i <= N; i++) { const x = C[i - 1], q = prev[i - 1] + x.c + ((x.d - t) / step) ** 2 * 4; if (q < cur[i - 1]) { cur[i] = q; bk[i] = i; } else { cur[i] = cur[i - 1]; bk[i] = bk[i - 1]; } } back.push(bk); prev = cur; }
        let i = N; for (let j = need - 1; j >= 0; j--) { i = back[j][i]; pick[j] = C[i - 1]; i--; }
      }
      const seen = new Set(stops.map(put));
      for (let j = 1; j <= need; j++) { let x = pick[j - 1]; const t = from + step * j; if (!x || !x.p || (seen.has(put(x.p)) && !x.own)) { const lo = j > 1 ? at[m + j - 1] : from; x = C.filter(y => !seen.has(put(y.p)) && y.d > lo).sort((y, z) => Math.abs(y.d - t) - Math.abs(z.d - t))[0]; if (!x) { const s = S.find(s => s.d + s.l >= t) || S[S.length - 1]; const g = along(s.a, s.b, (t - s.d) / s.l); x = {p:closest(vec(g)), d:t}; } } seen.add(put(x.p)); stops.push(x.own ? {...x.p, own:1} : x.p); at.push(Math.max(at[m + j - 1], x.d)); }
    }
    if (m < n) { stops.push(home); at.push(D); }
    /* the corners of the line between two stops are kept, so a long step still goes round the world */
    for (let k = m + 1; k <= n; k++) { const g = Math.min(260, step * .25); way.push(w.filter(x => x.d > at[k - 1] + g && x.d < at[k] - g && x.d > 0 && x.d < D).map(x => x.p)); }
    const legs = [null]; let total = 0; for (let k = 1; k <= n; k++) { const pts = [stops[k - 1], ...way[k], stops[k]], d = pts.slice(1).map((p, x) => km(pts[x], p)), s = d.reduce((a, b) => a + b, 0); legs.push({pts, d, km:s}); total += s; }
    return {home, stops, at, way, legs, n, r, total, L, ws:w, D, step:total / n};
  }
  function at(R, g) {
    if (g >= R.n) return {...R.home, back:0}; const k = Math.floor(g + 1e-9), L = R.legs[k + 1]; let d = (g - k) * L.km, i = 0; while (i < L.d.length - 1 && d > L.d[i]) d -= L.d[i++];
    const a = L.pts[i], b = L.pts[i + 1], t = L.d[i] ? Math.max(0, Math.min(1, d / L.d[i])) : 0; return {...along(a, b, t), back:mod(b.lon - a.lon + 180, 360) < 180 ? 1 : 0};
  }
  const kmTo = (R, g) => { let s = 0; for (let k = 1; k <= R.n; k++) s += R.legs[k].km * Math.max(0, Math.min(1, g - k + 1)); return s; };
  /* the line with one city more: between the two corners it is pulled from, i = before which of them */
  const pulled = (R, i, p, drop) => { const L = R.L.slice(); L.splice(i, drop ? 1 : 0, {p, own:true}); return L; };

  /* ---- the travellers ---- */
  /* the one with two sticks and a loaded cart: too wide for the grid of Pix (20 by 20), so drawn here on 40 by 24, looking right, three frames as there */
  const CW = 40, CH = 24, INK = '#17181c'; let cart = '', hull = '';
  function sheet(w, h, n, draw) {
    const cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = w * n; cv.height = h;
    for (let f = 0; f < n; f++) { const g = new Array(w * h).fill(''), at = (i, j) => i >= 0 && j >= 0 && i < w && j < h && g[j * w + i]; draw((a, b, c, d, col) => { for (let j = Math.max(0, b); j < Math.min(h, b + d); j++) for (let i = Math.max(0, a); i < Math.min(w, a + c); i++) g[j * w + i] = col; }, f);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = at(i, j) || ((at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1)) && INK); if (c) { x.fillStyle = c; x.fillRect(f * w + i, j, 1, 1); } } }
    return cv.toDataURL();
  }
  const wander = () => cart || (cart = sheet(CW, CH, 3, (R, f) => {
    const y = f === 2 ? -1 : 0;
    /* the cart: one big wheel, an orange tray up to the hips, the load strapped on it */
    R(4, 14, 5, 1, '#33363c'); R(3, 15, 7, 6, '#33363c'); R(4, 21, 5, 1, '#33363c'); R(4, 16, 5, 4, '#7d848c'); R(6, 17, 1, 2, '#33363c'); if (f) { R(f === 1 ? 4 : 6, f === 1 ? 17 : 16, f === 1 ? 5 : 1, f === 1 ? 1 : 4, '#c3c9cf'); } else { R(5, 17, 1, 1, '#c3c9cf'); R(7, 18, 1, 1, '#c3c9cf'); }
    for (let i = 0; i < 17; i++) R(4 + i, 14 - Math.round(i * .2), 1, 2, i < 13 ? '#e8702a' : '#4a4e55');
    R(3, 10, 5, 4, '#8a6a42'); R(3, 12, 5, 1, '#4b3a26');
    R(8, 7, 5, 3, '#f3f3ef'); R(8, 10, 5, 3, '#cf3a30'); R(10, 8, 2, 1, '#e4584c'); R(13, 9, 3, 3, '#d23b32'); R(14, 8, 1, 1, '#f2c53a'); R(16, 8, 3, 2, '#f0803a'); R(16, 10, 3, 1, '#efefe9');
    for (let i = 0; i < 6; i++) R(1 + i, 5 + (i >> 1), 1, 1, '#f2cb3c'); R(1, 5, 1, 1, '#2b2d33'); for (let i = 0; i < 6; i++) R(i, 8 + (i >> 1), 1, 1, '#9b6f40');
    /* jeans and boots */
    if (f === 1) { R(21, 16, 3, 5, '#2f5d96'); R(19, 19, 3, 2, '#2f5d96'); R(18, 21, 4, 2, '#7a4a2a'); R(25, 16, 3, 3, '#4a7fc0'); R(26, 18, 3, 3, '#4a7fc0'); R(26, 21, 4, 2, '#8b5632'); }
    else { R(22, 16, 3, 5, '#2f5d96'); R(25, 16, 3, 5, '#4a7fc0'); R(22, 21, 3, 2, '#7a4a2a'); R(25, 21, 4, 2, '#8b5632'); }
    /* pack on a frame, vest, tan sleeve */
    R(18, 8 + y, 4, 7, '#2a2c32'); R(19, 9 + y, 2, 1, '#aab0b7'); R(22, 8 + y, 6, 8 - y, '#3a3d45'); R(24, 9 + y, 3, 4, '#d9b27c'); R(26, 12 + y, 4, 2, '#d9b27c'); R(30, 12 + y, 2, 2, '#c49a6c');
    /* head and hat */
    R(22, 4 + y, 6, 4, '#eeb98c'); R(22, 4 + y, 2, 3, '#6b4428'); R(26, 5 + y, 1, 2, INK); R(20, 3 + y, 11, 1, '#24262c'); R(22, 1 + y, 6, 2, '#24262c'); R(23, 0 + y + (y ? 1 : 0), 4, 1, '#24262c'); R(22, 2 + y, 6, 1, '#4a4e57');
    /* two sticks */
    const s = f === 1 ? [30, 34] : f === 2 ? [31, 32] : [30, 33]; for (let j = 0; j < 10; j++) { R(Math.round(31 + (s[0] - 31) * j / 9), 13 + j, 1, 1, '#4d525a'); R(Math.round(31 + (s[1] - 31) * j / 9), 13 + j, 1, 1, '#747b85'); }
  }));
  const boat = () => hull || (hull = sheet(30, 9, 1, R => { R(2, 2, 26, 2, '#c98a4b'); R(3, 4, 24, 2, '#a2683a'); R(5, 6, 20, 1, '#7c4c2a'); R(1, 7, 4, 1, '#d7ecf5'); R(9, 7, 5, 1, '#d7ecf5'); R(18, 7, 4, 1, '#d7ecf5'); R(25, 7, 4, 1, '#d7ecf5'); }));
  const COL = '#c9553b';
  function trav(who, own) { return who === 'own' && own ? {u:own, w:20, h:20, own:1, n:'You'} : who && who !== 'cart' && Pix.has(who) ? {u:Pix.src(who, COL), w:20, h:20, n:Pix.name(who)} : {u:wander(), w:CW, h:CH, n:'Wanderer'}; }
  const pic = (t, c = '') => '<span class="wtr' + (t.own ? ' own' : '') + (c ? ' ' + c : '') + '" style="--w:' + t.w + ';--h:' + t.h + ';--u:url(' + t.u + ')"><i></i></span>';
  const flag = (c, x = '') => { const i = IX.get(c); return i == null ? '' : '<span class="wfl ' + x + '" style="--x:' + i % 16 + ';--y:' + (i >> 4) + '" role="img" aria-label="' + esc(NAMES[i]) + '"></span>'; };

  /* ---- colours of the map ---- */
  const SAND = new Set('EG LY DZ MR ML NE TD SD SA YE OM AE QA KW IQ IR TM UZ NA EH DJ JO SO AF AU'.split(' ')), WOOD = new Set('BR CD CG GA CM GQ CF ID MY PG CO VE GY SR GF PE EC LA KH VN TH MM PH PA CR NI LR CI SL'.split(' '));
  const SKIN = {
    dark:{sea:['#1d3044','#1b2d40'], land:['#4f7550','#587f57','#48694a'], sand:['#a08a5b','#aa9364','#947f53'], wood:['#3f6b45','#47764c','#38603f'], ice:['#a9b8c0','#b6c3ca','#9aabb4'], been:['#d99a3c','#e5a748','#cb8d32'], dots:'#f4efe0', done:'#ffce6a', rim:'#14212f'},
    light:{sea:['#b9d5df','#b3d0db'], land:['#93b77c','#9cbf85','#88ac72'], sand:['#dfc78d','#e6cf98','#d6bd82'], wood:['#72a368','#7bab70','#69985f'], ice:['#f3f6f6','#ffffff','#e6ecee'], been:['#e79b3a','#efa748','#db8e2e'], dots:'#3b3024', done:'#b2451f', rim:'#8fb3c0'}};
  const SET = CODES.map(c => SAND.has(c) ? 'sand' : WOOD.has(c) ? 'wood' : c === 'GL' ? 'ice' : 'land');

  /* ================= the panel over the goals ================= */
  const S1 = d => '<svg viewBox="0 0 24 24"><path d="' + d + '"/></svg>', MAXZ = 24;
  function view(box, api) {
    box.innerHTML = '<div class="whd"><button class="wfo" data-w="fold" aria-label="Fold the world tour">' + S1('M7 10l5 5 5-5') + '</button><b data-w="fold">World tour</b><span class="wst"></span></div><div class="wbar"><i></i></div>'
      + '<div class="win"><div class="wask" hidden></div><div class="wsc"><canvas></canvas><div class="wov"></div><div class="wtip" hidden></div><div class="wzm"><button data-w="in" title="Zoom in" aria-label="Zoom in">' + S1('M12 6v12M6 12h12') + '</button><button data-w="out" title="Zoom out" aria-label="Zoom out">' + S1('M6 12h12') + '</button><button data-w="all" title="The whole world" aria-label="The whole world">' + S1('M5 9V5h4M15 5h4v4M19 15v4h-4M9 19H5v-4') + '</button></div></div><div class="wft"></div></div>';
    const q = s => box.querySelector(s), map = q('.wsc'), cv = q('canvas'), ov = q('.wov'), tip = q('.wtip'), ask = q('.wask'), still = matchMedia('(prefers-reduced-motion:reduce)');
    let R = null, S = null, shown = null, raf = 0, pick = null, bubT = 0, dead = false, ate = 0, drag = null; const past = [];
    const T = () => S.T, N = n => Math.round(n).toLocaleString('en-US'), stop = () => { dead = true; cancelAnimationFrame(raf); cancelAnimationFrame(frame); clearTimeout(bubT); clearTimeout(pipT); ro.disconnect(); api.seat() && api.seat().removeEventListener('scroll', scrolled); };

    /* ---- what part of the world is in sight: z = how close, x and y = the middle, 0 to 1 ---- */
    const V = {z:1, x:.52, y:.45}, dim = {w:map.clientWidth, h:map.clientHeight};
    /* z = 1 fills the box; in a box a little too high for the world you can go out until all of it shows, with sea above and below */
    const minZ = () => { const z = dim.w ? dim.w / Math.max(dim.w, dim.h / ASP) : 1; return z > .62 ? z : 1; };
    const wide = () => Math.max(dim.w, dim.h / ASP) * V.z, X = lon => (lon + 180) / 360, Y = lat => (TOP - lat) / LAT, left = () => V.x * wide() - dim.w / 2, top = () => V.y * wide() * ASP - dim.h / 2;
    const tame = () => { const w = wide(), a = dim.w / 2 / w, b = dim.h / 2 / (w * ASP); V.x = a >= .5 ? .5 : Math.max(a, Math.min(1 - a, V.x)); V.y = b >= .5 ? .5 : Math.max(b, Math.min(1 - b, V.y)); };
    const where = e => { const b = map.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, w = wide(); return {x, y, lon:(x + left()) / w * 360 - 180, lat:TOP - (y + top()) / (w * ASP) * LAT}; };
    const kmPx = lat => 40030 * Math.cos(lat * RAD) / wide(), cityAt = (w, px = 9, max = 60) => { const k = Math.max(.02, kmPx(w.lat)); return near(w.lon, w.lat, px * k, Math.min(max * k, 700)); };
    function zoomTo(z, x = dim.w / 2, y = dim.h / 2) { z = Math.max(minZ(), Math.min(MAXZ, z)); const w = wide(), u = (x + left()) / w, v = (y + top()) / (w * ASP); V.z = z; const n = wide(); V.x = (u * n - x + dim.w / 2) / n; V.y = (v * n * ASP - y + dim.h / 2) / (n * ASP); tame(); look(true); }
    V.z = minZ();
    let met = false, easeT = 0; function glide(z, x, y) { const a = V.z, t0 = performance.now(); z = Math.max(minZ(), Math.min(MAXZ, z)); if (still.matches) return zoomTo(z, x, y); cancelAnimationFrame(easeT); const f = t => { const u = Math.min(1, (t - t0) / 200); zoomTo(a * (z / a) ** u, x, y); if (u < 1 && !dead) easeT = requestAnimationFrame(f); }; easeT = requestAnimationFrame(f); }
    let frame = 0, sized = false; function look(size) { sized = sized || size; if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (dead) return; if (sized) { sized = false; lay(); } paint(); }); }
    const middle = p => { V.x = X(p.lon); V.y = Y(p.lat); tame(); };

    function draw() {
      if (dead) return; if (drag && drag.kind !== 'pan') return; S = api.state(); R = plan(T(), S.n, S.prog); if (!R && !pick) startPick(); if (R && pick && pick.first) endPick();
      box.classList.toggle('shut', !!S.shut); box.classList.toggle('noway', !R); q('.wfo').setAttribute('aria-expanded', !S.shut);
      /* places reached are written down, so they stay when goals are added later or the route is changed */
      if (R && S.n) { const W = {}; for (let k = 1; k <= Math.min(R.r, R.n - 1); k++) if (!((T().W || {})[k] || {}).p) W[k] = {p:put(R.stops[k]), at:Date.now(), w:R.way[k].map(put).join(';'), d:Math.round(R.at[k])}; if (Object.keys(W).length) api.keep({W}); }
      if (shown == null && R) { const x = api.last(); shown = x == null || !(x <= S.n) ? S.prog : x; } if (R && S.n) api.seen(S.prog);
      head(); foot(); if (S.shut) { shown = S.prog; return; }
      marks(); if (R && !met && dim.w) { met = true; if (wide() > dim.w * 1.1) middle(at(R, shown)); } look(true); if (R) { place(shown); if (Math.abs(shown - R.prog) > 1e-4) walk(); }
    }
    const whole = () => S.n && R && R.prog >= S.n - 1e-6;
    function head() {
      const d = R && S.n ? kmTo(R, S.prog) : 0, rest = R ? R.total - d : 0;
      q('.wst').innerHTML = !S.n ? 'Add a goal and it becomes a stop on the way' : '<span><b>' + S.done + '</b> of ' + S.n + ' goals</span>' + (R ? '<span><b>' + N(d) + '</b> km done</span>' + (whole() ? '' : '<span>' + N(rest) + ' km and ' + (S.n - S.done) + (S.n - S.done === 1 ? ' goal' : ' goals') + ' to go</span>') : '');
      q('.wbar i').style.width = (S.n ? (R ? d / R.total : S.prog / S.n) * 100 : 0) + '%';
    }
    function foot() {
      const f = q('.wft'); if (!R) { f.innerHTML = ''; return; }
      const k = Math.min(R.r + 1, R.n), s = R.stops[k], part = S.prog - R.r, all = R.stops.slice(1, R.r + 1), lands = new Set(all.map(p => p.c)).size;
      f.innerHTML = '<span class="wnx">' + (!S.n ? flag(R.home.c) + ' Ready to leave from ' + esc(label(R.home)) : whole() ? flag(R.home.c) + ' <b>World tour complete.</b> ' + N(R.total) + ' km, ' + R.n + (R.n === 1 ? ' city' : ' cities') + ' in ' + lands + (lands === 1 ? ' country' : ' countries') + ', and home again in ' + esc(R.home.n) + '.' : 'Next goal: ' + flag(s.c) + ' <b>' + (k >= R.n ? 'home, ' : '') + esc(label(s)) + '</b> <span class="wdm">' + N(R.legs[k].km * (1 - part)) + ' km away</span>') + '</span>'
        + (S.n > 1 ? '<span class="wmth">' + N(R.total) + ' km round the world in ' + S.n + (S.n === 1 ? ' step' : ' steps') + ': each goal is about <b>' + N(R.step) + ' km</b></span>' : '')
        + '<span class="wbs"><button data-w="who">Traveller</button><button data-w="route">Route</button>' + (R.r ? '<button data-w="pass">Passport <b>' + Math.min(R.r, R.n) + '</b></button>' : '') + '</span>';
    }
    /* ---- flags, one for each goal; the last one is home ---- */
    let M = [];
    function marks() {
      let h = ''; if (R) {
        for (let k = 1; S.n && k < R.n; k++) { const p = R.stops[k]; h += '<button class="wmk' + (k <= R.r ? ' been' : k === R.r + 1 ? ' next' : '') + (p.own ? ' own' : '') + '" data-k="' + k + '" tabindex="' + (k === R.r + 1 ? 0 : -1) + '" aria-label="Goal ' + k + ': ' + esc(label(p)) + '">' + flag(p.c) + '</button>'; }
        h += '<button class="wmk home' + (whole() ? ' been' : '') + '" data-k="0" aria-label="Start and finish: ' + esc(label(R.home)) + '">' + flag(R.home.c) + '</button>';
        const t = trav(S.who, S.own); h += '<div class="wme' + (t.own ? ' mine' : '') + '" aria-hidden="true">' + pic(t) + '<img class="wbt" src="' + boat() + '" alt=""><div class="wbb" hidden></div></div>'; }
      const old = q('.wbb'), say = old && !old.hidden && old.innerHTML; ov.innerHTML = h; if (say && q('.wbb')) { q('.wbb').innerHTML = say; q('.wbb').hidden = false; }
      M = [...ov.querySelectorAll('.wmk')].map(e => ({e, k:+e.dataset.k, p:+e.dataset.k ? R.stops[+e.dataset.k] : R.home}));
      /* who gets the room when flags are close together: home, the next one, the last ones reached, those picked by hand */
      const w = m => !m.k ? 0 : m.k === R.r + 1 ? 1 : m.p.own ? 2 : m.k <= R.r ? 3 + (R.r - m.k) / 1000 : 4 + m.k / 1000; M.sort((a, b) => w(a) - w(b)); lines = null;
    }
    /* flags stand where their cities are; where two would lie on each other the lesser one is a dot until you zoom in */
    function lay() {
      const w = wide(), h = w * ASP, on = []; for (const m of M) { const x = X(m.p.lon) * w, y = Y(m.p.lat) * h; m.e.style.left = x + 'px'; m.e.style.top = y + 'px'; m.e.style.zIndex = Math.round(90 - m.p.lat); const hit = on.some(o => Math.abs(o[0] - x) < 17 && Math.abs(o[1] - y) < 15); m.e.classList.toggle('dot', hit); if (!hit) on.push([x, y]); }
      const me = q('.wme'); if (me && shown != null) place(shown, me.dataset.st === '' || me.dataset.st == null ? null : +me.dataset.st);
    }
    function place(g, step) {
      const me = q('.wme'); if (!me || !R) return; const w = wide(), p = at(R, S.n ? g : 0), x = X(p.lon) * w, y = Y(p.lat) * w * ASP; me.style.left = x + 'px'; me.style.top = y + 'px'; me.dataset.st = step == null ? '' : step;
      me.classList.toggle('left', !!p.back && g < R.n); me.classList.toggle('sea', !land(p.lon, p.lat) && !land(p.lon + .6, p.lat) && !land(p.lon - .6, p.lat) && !land(p.lon, p.lat + .5) && !land(p.lon, p.lat - .5)); me.dataset.f = step == null ? 0 : 1 + step % 2;
      const sx = x - left(), sy = y - top(); me.classList.toggle('lo', sy < 85); me.dataset.s = sx < 120 ? 'l' : sx > dim.w - 120 ? 'r' : ''; return {...p, sx, sy};
    }
    /* ---- the walk to where the goals have brought him ---- */
    function walk() {
      cancelAnimationFrame(raf); const a = shown, b = R.prog, on = b > a; if (still.matches || document.hidden) { shown = b; place(b); look(); arrived(a, b); return; }
      if (on) peep(true); const ms = Math.min(9000, 1100 + Math.abs(b - a) * (on ? 1900 : 700)); let t0 = 0, said = Math.floor(a + 1e-6);
      const tick = t => { if (dead || !R) return; t0 = t0 || t; const u = Math.min(1, (t - t0) / ms), e = u < .5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2; shown = a + (b - a) * e; const p = place(shown, Math.floor((t - t0) / 170));
        if (p && !drag && V.z > 1.05 && (p.sx < dim.w * .25 || p.sx > dim.w * .75 || p.sy < dim.h * .3 || p.sy > dim.h * .75)) { V.x += (X(p.lon) - V.x) * .12; V.y += (Y(p.lat) - V.y) * .12; tame(); } look();
        const k = Math.floor(shown + 1e-6); if (on && k > said) { said = k; if (u < 1) hello(k); }
        if (u < 1) raf = requestAnimationFrame(tick); else { shown = b; place(b); arrived(a, b); } };
      raf = requestAnimationFrame(tick);
    }
    /* the map is scrolled out of sight: a small window in the corner shows the walk */
    let pipT = 0, kept = null, scrollAt = 0;
    function peep(show) {
      clearTimeout(pipT); const w = q('.win'); if (!show) { if (!box.classList.contains('pip')) return; box.classList.remove('pip'); w.style.minHeight = ''; if (kept) Object.assign(V, kept); kept = null; measure(); return; }
      if (!box.classList.contains('pip')) { const r = map.getBoundingClientRect(), v = api.seat().getBoundingClientRect(), see = Math.min(r.bottom, v.bottom) - Math.max(r.top, v.top); if (see > r.height * .45) return; w.style.minHeight = w.offsetHeight + 'px'; kept = {...V}; box.classList.add('pip'); measure(); V.z = Math.max(V.z, 1100 / Math.max(dim.w, dim.h / ASP)); middle(at(R, shown)); look(true); }
    }
    function scrolled() { scrollAt = Date.now(); if (!box.classList.contains('pip')) return; const r = q('.win').getBoundingClientRect(), v = api.seat().getBoundingClientRect(); if (Math.min(r.bottom, v.bottom) - Math.max(r.top, v.top) > Math.min(r.height, v.height) * .5) peep(false); }
    api.seat().addEventListener('scroll', scrolled, {passive:true});
    function arrived(a, b) { if (box.classList.contains('pip')) { clearTimeout(pipT); pipT = setTimeout(() => peep(false), 4200); } const k = Math.floor(b + 1e-6); if (b > a && k > Math.floor(a + 1e-6)) { hello(k); if (S.n && k >= S.n) party(); } }
    function hello(k) {
      const e = q('.wbb'), p = R.stops[Math.min(k, R.n)]; if (!e || !p) return; e.innerHTML = k >= R.n ? '<b>Home!</b> Round the whole world.' : '<b>' + esc(HI[p.c] || 'Hello') + '!</b> ' + flag(p.c) + ' ' + esc(label(p)); e.hidden = false;
      const m = q('.wmk[data-k="' + (k >= R.n ? 0 : k) + '"]'); if (m) { m.classList.remove('hop'); void m.offsetWidth; m.classList.add('hop'); }
      clearTimeout(bubT); bubT = setTimeout(() => { const x = q('.wbb'); if (x) x.hidden = true; }, k >= R.n ? 9000 : 5200);
    }
    function party() { if (still.matches) return; const c = document.createElement('div'); c.className = 'wcf'; c.innerHTML = Array.from({length:90}, (_, i) => '<i style="--l:' + (i * 37 % 100) + '%;--d:' + (i * 53 % 160) / 100 + 's;--t:' + (2.2 + i * 29 % 20 / 10) + 's;--k:var(--k' + i % 5 + ')"></i>').join(''); map.append(c); setTimeout(() => c.remove(), 6500); }

    /* ---- the picture: the land once, square by square, then only moved and made larger ---- */
    let pict = null, edges = null, pictKey = '', lines = null;
    function ground() {
      const lit = api.light(), been = new Set(); if (R && S.n) for (let k = 0; k <= R.r; k++) been.add(R.stops[k].c); const key = lit + [...been].join(); if (pict && key === pictKey) return; pictKey = key;
      const C = SKIN[lit ? 'light' : 'dark'], rgb = {}; for (const k in C) rgb[k] = [].concat(C[k]).map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))); const im = new ImageData(W, H), a = im.data, by = CODES.map((c, i) => been.has(c) ? rgb.been : rgb[SET[i]]);
      for (let r = 0, j = 0; r < H; r++) { const ice = latOf(r) > 74; for (let i = 0; i < W; i++, j++) { const g = G[j], bi = i >> 1, br = r >> 1, z = (bi * 7919 + br * 104729 + bi * br * 31) % 11; let c;
        if (g) { const P = ice && by[g - 1] !== rgb.been ? rgb.ice : by[g - 1]; c = P[z < 6 ? 0 : z < 9 ? 1 : 2]; } else { const n = G[j + 1] || G[j - 1] || G[j - W] || G[j + W]; c = n ? rgb.rim[0].map((v, k) => Math.round(v * .6 + rgb.sea[0][k] * .4)) : rgb.sea[z === 3 ? 1 : 0]; }
        const o = j * 4; a[o] = c[0]; a[o + 1] = c[1]; a[o + 2] = c[2]; a[o + 3] = 255; } }
      const mk = d => { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(d, 0, 0); return c; }; pict = mk(im);
      if (!edges) { const e = new ImageData(W, H); for (let j = 0; j < G.length - W; j++) if (G[j] && ((G[j + 1] && G[j + 1] !== G[j]) || (G[j + W] && G[j + W] !== G[j]))) e.data[j * 4 + 3] = 70; edges = mk(e); }
    }
    const latOf = r => TOP - (r + .5) * DY;
    /* the line as points, 0 to 1, with the leg and how far along it (km) */
    function trail() { if (lines) return lines; lines = []; if (!R) return lines; for (let k = 1; k <= R.n; k++) { const L = R.legs[k], P = []; let s = 0; for (let i = 0; i < L.d.length; i++) { const n = Math.max(1, Math.ceil(L.d[i] / 130)); for (let j = i ? 1 : 0; j <= n; j++) { const p = along(L.pts[i], L.pts[i + 1], j / n); P.push([X(p.lon), Y(p.lat), s + L.d[i] * j / n]); } s += L.d[i]; } lines.push(P); } return lines; }
    function measure() { const all = !dim.w || Math.abs(V.z - minZ()) < .001; dim.w = map.clientWidth; dim.h = map.clientHeight; if (all) V.z = minZ(); if (dim.w) { tame(); look(true); } }
    const ro = new ResizeObserver(() => { if (map.clientWidth !== dim.w || map.clientHeight !== dim.h) measure(); }); ro.observe(map);
    function paint() {
      if (!S || S.shut || !dim.w) return; const dpr = Math.min(3, devicePixelRatio || 1), cw = Math.round(dim.w * dpr), ch = Math.round(dim.h * dpr), w = wide(), h = w * ASP, L = left(), O = top(); if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
      map.classList.toggle('near', V.z > minZ() + .02 && V.z > 1.02); ov.style.transform = 'translate(' + -L + 'px,' + -O + 'px)'; ground(); const x = cv.getContext('2d'), lit = api.light(), C = SKIN[lit ? 'light' : 'dark'], cell = w / W; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = C.sea[0]; x.fillRect(0, 0, cw, ch); x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.imageSmoothingEnabled = cell * dpr < 2.5; x.imageSmoothingQuality = 'high'; x.drawImage(pict, -L, -O, w, h); if (cell > .95) x.drawImage(edges, -L, -O, w, h);
      if (cell >= 6) { x.globalAlpha = Math.min(1, (cell - 5) / 6); x.fillStyle = lit ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.13)'; const ch2 = h / H; for (let i = Math.floor(L / cell); i * cell < L + dim.w; i++) x.fillRect(i * cell - L, 0, 1, dim.h); for (let i = Math.floor(O / ch2); i * ch2 < O + dim.h; i++) x.fillRect(0, i * ch2 - O, dim.w, 1); x.globalAlpha = 1; }
      if (R) { const g = S.n ? (shown == null ? R.prog : Math.min(shown, R.n)) : 0, big = Math.max(2, Math.min(5, 1.4 + cell * .7)), gap = big * 2.6 + 2.5;
        trail().forEach((P, k) => { const cut = Math.max(0, Math.min(1, g - k)) * R.legs[k + 1].km; let ph = 0; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; if (Math.abs(a[0] - b[0]) > .5) { ph = 0; continue; } const ax = a[0] * w - L, ay = a[1] * h - O, bx = b[0] * w - L, by = b[1] * h - O, len = Math.hypot(bx - ax, by - ay), did = b[2] <= cut || a[2] < cut; if (Math.max(ax, bx) < -9 || Math.min(ax, bx) > dim.w + 9 || Math.max(ay, by) < -9 || Math.min(ay, by) > dim.h + 9) { ph = Math.max(0, ph - len); if (len > 500) ph = 0; continue; }
          let s = ph; for (; s < len; ) { const t = s / len, on = a[2] + (b[2] - a[2]) * t < cut, z = on ? big * 1.1 : big; x.fillStyle = on ? C.done : C.dots; x.globalAlpha = on ? 1 : .85; x.fillRect(ax + (bx - ax) * t - z / 2, ay + (by - ay) * t - z / 2, z, z); s += on ? z * 1.3 : gap; } ph = s - len; } }); x.globalAlpha = 1; }
      names(x, w, h, L, O, lit);
      if (hotL && !drag) { x.fillStyle = C.done; x.strokeStyle = lit ? '#fff' : '#17181c'; x.lineWidth = 2; x.beginPath(); x.arc(hotL.x, hotL.y, 6, 0, 7); x.fill(); x.stroke(); }
    }
    /* names of cities: those of the stops first, then the large ones, more of them the closer you are */
    function names(x, w, h, L, O, lit) {
      const box = [], font = getComputedStyle(map).fontFamily, ink = lit ? '#2b2620' : '#f4efe0', rim = lit ? 'rgba(255,255,255,.85)' : 'rgba(16,24,34,.85)', free = (a, b, c, d) => !box.some(o => a < o[2] && c > o[0] && b < o[3] && d > o[1]);
      const say = (p, bold, dx, dy, must) => { const px = X(p.lon) * w - L, py = Y(p.lat) * h - O; if (px < -4 || py < 4 || px > dim.w || py > dim.h) return false; x.font = (bold ? '600 12px ' : '11px ') + font; const m = x.measureText(p.n).width, a = px + dx + m > dim.w - 4 ? px - m - 6 : px + dx, y = py + dy; if (!must && !free(a - 2, y - 8, a + m + 2, y + 6)) return false; box.push([a - 2, y - 8, a + m + 2, y + 6]); x.lineWidth = 3; x.lineJoin = 'round'; x.strokeStyle = rim; x.strokeText(p.n, a, y + 3.5); x.fillStyle = ink; x.fillText(p.n, a, y + 3.5); return true; };
      if (dim.w > 440) box.push([dim.w - 40, 0, dim.w, 110]);
      for (const m of M) if (!m.e.classList.contains('dot')) { const px = X(m.p.lon) * w - L, py = Y(m.p.lat) * h - O; if (px > -20 && px < dim.w && py > 0 && py < dim.h + 24) box.push([px - 2, py - 23, px + 18, py - 8]); }
      if (R && S.n) for (const m of M) { const near1 = m.k === R.r + 1; if (V.z >= 1.7 || (near1 && !whole())) say(m.p, near1 || !m.k, 4, 8); }
      if (V.z < 2) return; const min = V.z < 3 ? 68 : V.z < 4.5 ? 64 : V.z < 7 ? 60 : V.z < 10 ? 55 : V.z < 14 ? 51 : 0; let n = 0;
      for (const p of BIG) { if (p.z < min || n > 130) break; const px = X(p.lon) * w - L, py = Y(p.lat) * h - O; if (px < 0 || py < 0 || px > dim.w || py > dim.h) continue; n++; const s = say(p, false, 6, 0); x.globalAlpha = s ? 1 : .55; x.fillStyle = rim; x.fillRect(px - 2.5, py - 2.5, 5, 5); x.fillStyle = ink; x.fillRect(px - 1.5, py - 1.5, 3, 3); x.globalAlpha = 1; }
    }

    /* ---- picking a city ---- */
    function startPick(k) { /* no k: the start; a number: that stop; 'via': any city on the way */
      pick = {k, first:k == null && !(S && T().s)}; ask.innerHTML = '<span>' + (k == null ? pick.first ? '<b>Where does your trip begin?</b> Tap the map, or' : '<b>Move the start.</b> Tap the map, or' : k === 'via' ? '<b>Go through a city.</b> Tap the map, or' : '<b>Stop ' + k + '.</b> Tap a city on the map, or') + '</span><span class="wfd"><input placeholder="type a city or country" autocomplete="off" spellcheck="false" aria-label="A city"><span class="wfl0" hidden></span></span>' + (pick.first ? '' : '<button data-w="cancel">Cancel</button>'); ask.hidden = false; box.classList.add('picking');
    }
    function endPick() { pick = null; ask.hidden = true; ask.innerHTML = ''; box.classList.remove('picking'); tip.hidden = true; }
    function chose(p) {
      if (!p) return api.toast('That is open sea. Tap nearer to a city.'); const k = pick.k; endPick();
      if (k == null) { if (T().s && put(take(T().s)) === put(p)) return; if (T().s) keep(); shown = null; api.fresh(); api.set(moved(p)); api.toast('Starting point: ' + label(p) + '.' + (S.n ? '' : ' Every goal you add is a stop on the way.')); return; }
      if (k === 'via') { const L = R.ws, from = R.at[R.r]; let b = -1, m = 1 / 0; for (let i = 1; i < L.length; i++) { if (L[i].d <= from) continue; const d = km(L[i - 1].p, p) + km(p, L[i].p) - km(L[i - 1].p, L[i].p); if (d < m) { m = d; b = i; } } change(b < 0 ? null : {R:written(pulled(R, b - 1, p))}, p); }
      else change(rerouted(k, p), p);
    }
    const moved = p => { const W = {}; for (const i in T().W || {}) W[i] = 0; return {s:put(p), R:T().R ? written(open(readR(T().R), p)) : '', W}; };
    /* stop k goes to p: the corner of the line that is there goes with it */
    function rerouted(k, p) { const d = R.at[k], L = R.ws; let i = L.findIndex((x, j) => j && x.d >= d - 1); if (i < 1) i = L.length - 1; const g = Math.min(300, R.step * .5); const c = [i, i - 1].filter(j => j > 0 && j < L.length - 1 && Math.abs(L[j].d - d) < g && L[j].d > R.at[R.r]).sort((a, b) => Math.abs(L[a].d - d) - Math.abs(L[b].d - d))[0]; return {R:written(pulled(R, c ? c - 1 : i - 1, p, !!c))}; }
    const snap = () => JSON.stringify({s:T().s, w:T().w || '', R:T().R || '', W:T().W || {}}), keep = () => { past.push(snap()); if (past.length > 30) past.shift(); };
    function change(o, p) { if (!o) return; const was = R.total; keep(); api.set(o).then(() => { if (dead || !R) return; const d = R.total - was; api.toast((p ? 'Now by way of ' + label(p) + '. ' : '') + (Math.abs(d) < 1 ? '' : (d > 0 ? N(d) + ' km longer' : N(-d) + ' km shorter') + ', ') + 'each goal is about ' + N(R.step) + ' km.', 5); }); }
    function undo() { const o = JSON.parse(past.pop()); for (const k in T().W || {}) if (!o.W[k]) o.W[k] = 0; api.set(o); }
    let found = [], pickI = 0; const list = () => { const l = ask.querySelector('.wfl0'); l.hidden = !found.length; l.innerHTML = found.map((p, i) => '<button data-c="' + i + '" class="' + (i === pickI ? 'on' : '') + '">' + flag(p.c) + ' ' + esc(label(p)) + '</button>').join(''); };
    ask.addEventListener('input', e => { found = find(e.target.value); pickI = 0; list(); });
    ask.addEventListener('keydown', e => { if (e.isComposing) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (found.length) { pickI = mod(pickI + (e.key === 'ArrowDown' ? 1 : -1), found.length); list(); } } else if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.stopPropagation(); if (found[pickI]) chose(found[pickI]); } });

    /* ---- the pointer: over a city, on the line, on a flag, or moving the map ---- */
    let hotL = null; const P = new Map();
    function onLine(w, d) { if (!R || !S.n || pick) return null; const W0 = wide(), H0 = W0 * ASP, L = left(), O = top(), g = shown == null ? R.prog : Math.max(shown, R.prog); let b = null, m = d; trail().forEach((Q, k) => { if (k + 1 <= g) return; const cut = Math.max(0, g - k) * R.legs[k + 1].km; for (let i = 1; i < Q.length; i++) { const a = Q[i - 1], z = Q[i]; if (z[2] <= cut || Math.abs(a[0] - z[0]) > .5) continue; const ax = a[0] * W0 - L, ay = a[1] * H0 - O, bx = z[0] * W0 - L, by = z[1] * H0 - O, l = (bx - ax) ** 2 + (by - ay) ** 2 || 1, t = Math.max(0, Math.min(1, ((w.x - ax) * (bx - ax) + (w.y - ay) * (by - ay)) / l)), x = ax + (bx - ax) * t, y = ay + (by - ay) * t, e = Math.hypot(w.x - x, w.y - y); if (e < m) { m = e; const s = (a[2] + (z[2] - a[2]) * t) / (R.legs[k + 1].km || 1); b = {x, y, k:k + 1, d:R.at[k] + (R.at[k + 1] - R.at[k]) * s}; } } }); return b; }
    /* what the route would be with p pulled in at a place of the line; a city picked by hand close by gives way */
    function linePull(hit, p) { const L = R0().ws, d = hit.d; let i = L.findIndex((x, j) => j && x.d > d); if (i < 1) i = L.length - 1; const g = Math.min(250, R0().step * .3), c = [i, i - 1].find(j => j > 0 && j < L.length - 1 && L[j].own && Math.abs(L[j].d - d) < g && L[j].d > R0().at[R0().r]); return {R:written(pulled(R0(), c ? c - 1 : i - 1, p, !!c))}; }
    const R0 = () => drag && drag.R || R;
    function show(x, y, h, far) { tip.innerHTML = h; tip.classList.toggle('by', !far); tip.hidden = false; tip.style.left = x + 'px'; tip.style.top = y + 'px'; tip.dataset.s = x < 130 ? 'l' : x > dim.w - 130 ? 'r' : ''; tip.classList.toggle('lo', y < 78); }
    const cityTip = p => flag(p.c) + ' ' + esc(label(p));
    function hover(e) {
      const w = where(e), m = e.target.closest('.wmk'); let hot = null; map.classList.remove('grab');
      if (m && !pick) { const k = +m.dataset.k, s = k ? R.stops[k] : R.home; show(X(s.lon) * wide() - left(), Y(s.lat) * wide() * ASP - top(), cityTip(s) + '<small>' + (!k ? 'start and finish' : k <= R.r ? 'goal ' + k + ', reached' : 'goal ' + k + ', ' + N(R.legs[k].km) + ' km from ' + esc(R.stops[k - 1].n)) + '</small>', true); }
      else { const c = cityAt(w, 5, 26); hot = e.pointerType === 'mouse' && onLine(w, 8); if (hot) map.classList.add('grab'); if (c) show(X(c.lon) * wide() - left(), Y(c.lat) * wide() * ASP - top(), cityTip(c) + (hot ? '<small>drag the line to change the route</small>' : '')); else if (hot) show(hot.x, hot.y, 'Drag the line to change the route'); else tip.hidden = true; }
      if (!!hot !== !!hotL || (hot && (hot.x !== hotL.x || hot.y !== hotL.y))) { hotL = hot || null; look(); }
    }
    map.addEventListener('pointerleave', () => { if (!drag) { tip.hidden = true; if (hotL) { hotL = null; look(); } } });
    /* with a finger the line and the flags move only after a short hold, so that swiping over the map never changes the route */
    const pulling = () => drag && drag.kind !== 'pan'; let holdT = 0;
    /* on the thing touched itself: the flags are drawn anew while they are pulled, and one that is gone from the page passes nothing on */
    const held = e => { if (pulling() && e.cancelable) e.preventDefault(); };
    map.addEventListener('touchstart', e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); if (!e.target.wtm) { e.target.wtm = 1; e.target.addEventListener('touchmove', held, {passive:false}); } }, {passive:false}); 
    map.addEventListener('pointerdown', e => {
      if (e.button || e.target.closest('.wzm')) return; P.set(e.pointerId, where(e)); if (P.size === 2) { const [a, b] = [...P.values()]; if (drag && drag.kind !== 'pan') cancel(); drag = {kind:'pinch', d:Math.hypot(a.x - b.x, a.y - b.y), z:V.z, on:true}; ate = 1; return; } if (P.size > 2) return;
      const w = where(e), m = !pick && e.target.closest('.wmk'), k = m && +m.dataset.k, hit = !m && onLine(w, e.pointerType === 'mouse' ? 8 : 15); ate = 0;
      drag = m && (k === 0 || k > R.r) ? {kind:'flag', k} : hit ? {kind:'line', hit} : {kind:'pan', x:V.x, y:V.y}; Object.assign(drag, {sx:w.x, sy:w.y, R, on:false, touch:e.pointerType !== 'mouse'});
      if (drag.touch && drag.kind !== 'pan') { const real = drag, id = e.pointerId; drag = {kind:'pan', x:V.x, y:V.y, sx:w.x, sy:w.y, R, on:false, touch:true}; const it = drag; clearTimeout(holdT); holdT = setTimeout(() => { if (drag !== it || it.on || dead || !P.has(id)) return; drag = real; if (navigator.vibrate) navigator.vibrate(12); if (hit) { hotL = hit; look(); show(hit.x, hit.y, 'Now move it to another city', true); } else { const s = k ? R.stops[k] : R.home; show(X(s.lon) * wide() - left(), Y(s.lat) * wide() * ASP - top(), cityTip(s) + '<small>now move it to another city</small>', true); } }, 320); }
    });
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); 
    function move(e) {
      if (dead) { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); return; }
      if (!drag) { if (e.pointerType === 'mouse' && map.contains(e.target) && !e.target.closest('.wzm')) hover(e); return; } if (!P.has(e.pointerId)) return; const w = where(e); P.set(e.pointerId, w);
      if (drag.kind === 'pinch') { if (P.size < 2) return; const [a, b] = [...P.values()]; tip.hidden = true; return zoomTo(drag.z * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(20, drag.d), (a.x + b.x) / 2, (a.y + b.y) / 2); }
      if (!drag.on) { if (Math.hypot(w.x - drag.sx, w.y - drag.sy) < 5) return; drag.on = true; ate = 1; cancelAnimationFrame(easeT); map.classList.add('pull'); hotL = null; }
      if (drag.kind === 'pan') { V.x = drag.x - (w.x - drag.sx) / wide(); V.y = drag.y - (w.y - drag.sy) / (wide() * ASP); tame(); tip.hidden = true; return look(); }
      /* pulling the route: the line, the flags and the sums follow while you pull */
      const p = w.x < 0 || w.y < 0 || w.x > dim.w || w.y > dim.h ? null : cityAt(w, drag.touch ? 9 : 5, 90); if (p === drag.p) { if (p) return; return tip.hidden = true; } drag.p = p; if (drag.wait) return; drag.wait = requestAnimationFrame(() => { if (!drag || dead) return; drag.wait = 0; const p = drag.p; drag.o = p && (R = drag.R, drag.kind === 'line' ? linePull(drag.hit, p) : drag.k ? rerouted(drag.k, p) : moved(p)); const t = drag.o ? {...T(), ...drag.o} : T(); if (drag.o && drag.o.W) t.W = {}; R = plan(t, S.n, S.prog) || drag.R; marks(); lay(); head(); foot(); look(); const d = R.total - drag.R.total;
        if (p) show(X(p.lon) * wide() - left(), Y(p.lat) * wide() * ASP - top(), cityTip(p) + '<small>' + (S.n ? (Math.abs(d) < 1 ? '' : (d > 0 ? '+' : '−') + N(Math.abs(d)) + ' km, ') + 'each goal ' + N(R.step) + ' km' : 'start and finish') + '</small>'); else tip.hidden = true; });
    }
    function cancel() { const was = drag; drag = null; map.classList.remove('pull'); tip.hidden = true; if (was && was.R && was.kind !== 'pan') { cancelAnimationFrame(was.wait); R = was.R; draw(); } }
    function up(e) {
      if (dead || !P.delete(e.pointerId) || !drag) return; if (drag.kind === 'pinch') { if (!P.size) drag = null; return; } const d = drag; map.classList.remove('pull'); if (!d.on) { drag = null; if (hotL && d.touch) { hotL = null; look(); } if (d.kind !== 'pan') tip.hidden = true; if (e.pointerType !== 'mouse' && e.type === 'pointerup' && !pick && d.kind === 'pan') tap(e); return; } if (d.kind === 'pan') { drag = null; return; }
      const p = e.type === 'pointerup' && d.p; cancel(); if (!p) return; if (d.kind === 'flag' && !d.k) { pick = {}; return chose(p); } change(d.kind === 'line' ? linePull(d.hit, p) : rerouted(d.k, p), p);
    }
    function tap(e) { if (e.target.closest && e.target.closest('.wmk')) return; const c = cityAt(where(e), 14, 40); if (c) { show(X(c.lon) * wide() - left(), Y(c.lat) * wide() * ASP - top(), cityTip(c) + (onLine(where(e), 14) ? '<small>hold the line, then move it to change the route</small>' : '')); clearTimeout(tapT); tapT = setTimeout(() => { if (!drag) tip.hidden = true; }, 2600); } } let tapT = 0;
    /* the wheel zooms, but a page that is being scrolled past goes on scrolling, and zooming out ends in scrolling */
    map.addEventListener('wheel', e => { const pinch = e.ctrlKey; if (!pinch && (Date.now() - scrollAt < 350 || (V.z <= minZ() + .001 && e.deltaY > 0))) return; e.preventDefault(); const w = where(e); tip.hidden = true; zoomTo(V.z * Math.exp(-Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) * (pinch ? .012 : .0022)), w.x, w.y); }, {passive:false});

    /* ---- buttons ---- */
    function route() {
      return [{t:'Go through a city…', dis:!S.n || R.r >= R.n, act:() => startPick('via')}, {t:'Move the start…', act:() => startPick()}, {t:'Eastward', on:() => T().w !== 'w', act:() => turn('')}, {t:'Westward', on:() => T().w === 'w', act:() => turn('w')}, '-',
        {t:'Undo the last change', dis:!past.length, act:undo}, {t:'Back to the ready-made route', dis:!T().R, act:() => change({R:''})}, '-', {t:'Send me past again', act:() => { shown = 0; walk(); }}, {t:'Take the world tour away', act:() => api.away()}];
    }
    function turn(w) { if ((T().w || '') === w) return; keep(); const W = {}; for (const k in T().W || {}) W[k] = 0; api.set({w, W, R:T().R ? written(readR(T().R).reverse()) : ''}); }
    function stopMenu(k) {
      const s = k ? R.stops[k] : R.home, out = [{t:(k ? 'Goal ' + k + ': ' : 'Start and finish: ') + label(s), dis:1}, ...(k ? [{t:N(R.legs[k].km) + ' km from ' + R.stops[k - 1].n, dis:1}] : []), '-'];
      if (!k) out.push({t:'Move the start…', act:() => startPick()}); else if (k > R.r) { out.push({t:'Go somewhere else…', act:() => startPick(k)}); if (s.own) out.push({t:'Not by way of ' + s.n, act:() => { const i = R.L.findIndex(x => x.own && put(x.p) === put(s)); if (i >= 0) { const L = R.L.slice(); L.splice(i, 1); change({R:written(L)}); } }}); } else { const g = api.goal(k); out.push({t:g ? 'Reached with “' + g.slice(0, 40) + '”' : 'Reached', dis:1}); }
      return out;
    }
    function who() {
      const it = [['cart', 'Wanderer'], ...Pix.all.map(k => [k, Pix.name(k)])], now = S.who || 'cart';
      api.panel('Your traveller', '<div class="wpk">' + (S.own ? '<button data-who="own" class="' + (now === 'own' ? 'on' : '') + '" title="Your picture">' + pic(trav('own', S.own), 'big') + '<small>Your own</small></button>' : '') + it.map(([k, t]) => '<button data-who="' + k + '" class="' + (now === k ? 'on' : '') + '" title="' + esc(t) + '">' + pic(trav(k), 'big') + '<small>' + esc(t) + '</small></button>').join('') + '</div><button class="gbt" data-who="+">' + (S.own ? 'Another picture…' : 'Use your own picture…') + '</button>', (e, p) => { const b = e.target.closest('[data-who]'); if (!b) return; if (b.dataset.who === '+') return file.click(); api.setWho(b.dataset.who); for (const x of p.querySelectorAll('[data-who]')) x.classList.toggle('on', x === b); });
    }
    const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/*';
    /* a picture becomes small and square, see-through parts stay */
    file.addEventListener('change', async () => { const f = file.files[0]; file.value = ''; if (!f) return; const u = URL.createObjectURL(f), im = new Image(); try { im.src = u; await im.decode(); const c = document.createElement('canvas'), x = c.getContext('2d'), s = Math.min(im.naturalWidth || 64, im.naturalHeight || 64); let d = ''; for (const z of [64, 48, 32]) { c.width = c.height = z; x.imageSmoothingQuality = 'high'; x.drawImage(im, ((im.naturalWidth || 64) - s) / 2, ((im.naturalHeight || 64) - s) / 2, s, s, 0, 0, z, z); d = c.toDataURL('image/webp', .8); if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/png'); if (d.length < 9000) break; } api.setWho('own', d); who(); } catch (e) { api.toast('That file is not a picture Fournal can read.', 6); } finally { URL.revokeObjectURL(u); } });
    function passport() {
      let h = ''; for (let k = Math.min(R.r, R.n); k >= 1; k--) { const s = R.stops[k], g = api.goal(k); h += '<div class="wsp" style="--r:' + ((k * 37 % 7) - 3) * .6 + 'deg">' + flag(s.c, 'x2') + '<b>' + esc((k === R.n ? 'Home, ' : '') + s.n) + '</b><small>' + esc(name(s.c)) + '</small><small>' + (s.at ? esc(new Date(s.at).toLocaleDateString(undefined, {day:'numeric', month:'short', year:'numeric'})) : 'goal ' + k) + '</small>' + (g ? '<span>' + esc(g) + '</span>' : '') + '</div>'; }
      api.panel('Passport', '<div class="wdm">' + esc(R.home.n) + ' and onward: ' + Math.min(R.r, R.n) + ' of ' + R.n + ' stops, ' + N(kmTo(R, S.prog)) + ' km.</div><div class="wps">' + h + '</div>');
    }
    box.addEventListener('click', e => {
      if (ate && e.target.closest('.wsc') && !e.target.closest('.wzm')) { ate = 0; return; } const b = e.target.closest('[data-w]'), m = e.target.closest('.wmk'), a = b && b.dataset.w, z = b && b.getBoundingClientRect(), c = e.target.closest('[data-c]');
      if (c) return chose(found[+c.dataset.c]); if (a === 'fold') return api.fold(!S.shut); if (a === 'cancel') return endPick(); if (a === 'who') return who(); if (a === 'pass') return passport(); if (a === 'in') return glide(V.z * 1.8); if (a === 'out') return glide(V.z / 1.8); if (a === 'all') return glide(minZ()); if (a === 'route') return api.menu(route(), z.left, z.bottom + 4, !e.detail);
      if (pick && e.target.closest('.wsc')) return chose(cityAt(where(e), e.pointerType === 'mouse' ? 5 : 10, 70));
      if (m) { const y = m.getBoundingClientRect(); tip.hidden = true; return api.menu(stopMenu(+m.dataset.k), y.left, y.bottom + 4, !e.detail); }
    });
    map.addEventListener('dblclick', e => { if (!e.target.closest('button') && !pick) { const w = where(e); glide(V.z * 2, w.x, w.y); } });
    map.addEventListener('contextmenu', e => { const m = e.target.closest('.wmk'); if (pulling() || (drag && drag.touch)) { e.preventDefault(); e.stopPropagation(); return; } if (!m) return; e.preventDefault(); e.stopPropagation(); api.menu(stopMenu(+m.dataset.k), e.clientX, e.clientY); });
    return {draw, stop, esc:() => { if (drag && drag.kind !== 'pan') { cancel(); return true; } if (pick && !pick.first) { endPick(); return true; } return false; },
      /* the city the k-th finished goal brought him to */
      stopOf:k => R && S.n && k >= 1 && k <= R.r ? {c:R.stops[k].c, n:(k === R.n ? 'home, ' : '') + label(R.stops[k]), city:R.stops[k].n} : null};
  }
  const BIG = CITY.slice().sort((a, b) => b.z - a.z);
  return {view, flag, name, plan, put, take, find, cities:CITY, loop:LOOP};
})();
