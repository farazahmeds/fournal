/* ---------- THE DEMO ----------
   What /?demo shows: a journal full of made-up things, to show Fournal to someone without opening one's own.
   Only that page loads this file. Nothing here reaches the internet or a journal kept in this browser: the page
   has a storage of its own, in memory (the first script in index.html), and Demo.server stands in for the cloud.

   A NEW FEATURE BELONGS IN HERE TOO, with something to see:
     1. add its sample content in fill(), in the part it belongs to (dates by ago() and ahead(), never fixed ones; tables at most 32 characters wide, for phones);
     2. a new table or function in the database: teach it to server();
     3. set UPTO to the feature's number in NEWS (index.html). tests/demo.py fails until that is done.
   Everything is invented. Nothing from a real journal, no real person, no real address. */
const Demo = (() => {
  const UPTO = 168;
  const ID = '00000000-0000-4000-8000-0000000000de';
  const DAY = 864e5, NOW = Date.now();
  const failed = [];

  /* who keeps this journal, and friends. (Not "Demo": that is a command, and Fournal takes no command as a name) */
  const MIA = {id:'00000000-0000-4000-8000-0000000000a1', n:'Mia', c:'#9c6ad0'}, TOM = {id:'00000000-0000-4000-8000-0000000000a2', n:'Tom', c:'#2e7a75'},
    ANA = {id:'00000000-0000-4000-8000-0000000000a3', n:'Ana', c:'#d9803a'}, ME = {id:ID, n:'Robin', c:'#4a89cf'};

  /* ---- small helpers ---- */
  const when = (n, h=12, m=0) => { const d = new Date(NOW); d.setDate(d.getDate() + n); d.setHours(h, m, 0, 0); return +d; };
  const ago = (n, h, m) => Math.min(when(-n, h, m), NOW - 6e4);
  const ahead = (n, h, m) => h == null ? when(n, 23, 59) : when(n, h, m); /* no hour: all day */
  /* the same on every visit, so a walk through it can be practised */
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  /* takes from a list without repeating before all were used */
  const deck = a => { let left = []; return () => { if (!left.length) left = [...a]; return left.splice(Math.floor(rnd() * left.length), 1)[0]; }; };
  const iso = t => new Date(t).toISOString();
  const count = t => (t.match(/[\p{L}\p{N}']+/gu) || []).length;

  /* rows of cells -> a table as Fournal draws it */
  function table(rows) {
    const w = rows[0].map((_, i) => Math.max(...rows.map(r => r[i].length)));
    const rule = (a, b, c) => a + w.map(n => '─'.repeat(n + 2)).join(b) + c;
    return [rule('┌','┬','┐'), rows.map(r => '│' + r.map((c, i) => ' ' + c.padEnd(w[i]) + ' ').join('│') + '│').join('\n' + rule('├','┼','┤') + '\n'), rule('└','┴','┘')].join('\n');
  }

  /* small pictures, drawn here so there are no files (and no photos of anybody) */
  function picture(kind, W, H) {
    const cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = W; cv.height = H; x.scale(W / 320, H / 200);
    const sky = (...c) => { const g = x.createLinearGradient(0, 0, 0, 200); c.forEach((k, i) => g.addColorStop(i / (c.length - 1), k)); x.fillStyle = g; x.fillRect(0, 0, 320, 200); };
    const disc = (a, b, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); };
    const box = (a, b, w, h, c) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
    const hill = (y, h, c, k) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, 200); for (let i = 0; i <= 320; i += 8) x.lineTo(i, y - Math.sin(i / 320 * Math.PI * k) * h); x.lineTo(320, 200); x.fill(); };
    if (kind === 'sea') { sky('#34507c', '#e79a6c', '#f6cf8e'); disc(210, 112, 22, '#fff0c4'); box(0, 120, 320, 80, '#3d6488'); for (let i = 0; i < 6; i++) box(196 - i * 5, 126 + i * 11, 28 + i * 10, 3, '#f6cf8e'); box(0, 184, 320, 16, '#c9a77a'); }
    if (kind === 'hills') { sky('#9cc4e0', '#e8f0ea'); disc(70, 48, 17, '#fff4cf'); hill(130, 45, '#8fb0a2', 2.4); hill(158, 32, '#5f8f6d', 1.5); hill(188, 26, '#3f6f4e', 3); }
    if (kind === 'cafe') { sky('#f0dcc0', '#e3c49d'); box(40, 40, 240, 160, '#2e6b68'); box(58, 86, 120, 78, '#fbeec9'); box(116, 86, 4, 78, '#2e6b68'); box(202, 86, 54, 114, '#8a4b2f'); disc(246, 146, 3, '#f3d27a');
      for (let i = 0; i < 8; i++) box(40 + i * 30, 56, 30, 22, i % 2 ? '#fff7e8' : '#d2694a'); box(0, 192, 320, 8, '#9c8a78'); }
    if (kind === 'cup') { sky('#d9c2a4', '#b98f66'); disc(160, 116, 74, '#f8f3ea'); disc(160, 116, 54, '#efe6d6'); disc(160, 116, 46, '#7a4a2b'); disc(160, 116, 34, '#d9a873'); disc(150, 108, 11, '#f7e6cd'); disc(170, 108, 11, '#f7e6cd'); x.fillStyle = '#f7e6cd'; x.beginPath(); x.moveTo(140, 113); x.lineTo(180, 113); x.lineTo(160, 138); x.fill(); }
    for (const [type, q] of [['image/webp', .6], ['image/webp', .35], ['image/jpeg', .5], ['image/jpeg', .25]]) { const d = cv.toDataURL(type, q); if (d.startsWith('data:' + type) && (W > 320 || d.length < 7800)) return d; }
    return cv.toDataURL('image/jpeg', .1);
  }

  /* ---- an ordinary year of days ---- */
  const START = ['Rain on the window when I woke up', 'Up before the alarm for once', 'Slow start today', 'Bright and cold this morning', 'Slept badly', 'Fog over the harbour until ten', 'Walked the long way round', 'Woke up to birds arguing on the roof', 'A quiet kind of morning', 'Late breakfast', 'First warm day in a while', 'Wind strong enough to steal a hat'];
  const THEN = ['so I made porridge and read for half an hour.', 'and answered everything I had been putting off.', 'but the coffee was good.', 'and the bakery still had the seeded rolls.', 'so I stayed in and tidied one shelf.', 'and nobody needed anything from me until noon.', 'and I forgot my umbrella on the tram.', 'then a long call with Ana.', 'and got the washing in just in time.', 'so I worked from the library.', 'and I finally fixed the squeaky door.'];
  const MORE = ['Tested the oat biscuits again. Less sugar, more salt. #baking', 'Ran five kilometres without stopping once. #running', 'Tom came by with a box of old café chairs, most of them usable. #cafe', 'Mia thinks the sign should be hand painted, and she is right. #cafe', 'Learned the bridge of the song, badly but completely. #guitar', 'Read forty pages before I noticed the time. #books',
    'Went through the numbers twice. They still work. #cafe #money', 'Planted the first tomatoes on the balcony. #garden', 'Long lunch with Ana, who is thinking about moving back. #friends', 'The basil did not survive the weekend. #garden', 'Practised the F chord until my fingers complained. #guitar', 'Hill repeats. I did not enjoy them, but I did them. #running',
    'Made the lemon tart from memory and it was better than the recipe. #baking', 'Wrote three postcards and posted two. #friends', 'Finished the book on the train and missed my stop. #books', 'Looked at two more places for the café. The second one has light all afternoon. #cafe', 'Swam before work. The water was eleven degrees. #running', 'Cooked for six, washed up for twelve. #friends',
    'Put a little aside again this month. #money', 'Sharpened every knife in the kitchen. A strange kind of joy. #baking', 'The neighbour lent me a drill and a story about every hole he ever made.', 'Took the camera out and used it for once.', 'Said no to something, and felt lighter all day.', 'Turned the phone off at eight. Recommended.', 'Bought flowers for no reason.', 'Two hours of paperwork, one hour of recovering from paperwork. #money', 'The market had figs. I now have too many figs. #baking', 'Wrote down what I want this year to be about. It fits on one line.'];
  const END = ['Early night.', 'Good day.', 'Tomorrow: less list, more doing.', 'Note to self: buy more notebooks.', 'I want to remember the light at six o\'clock.', 'That is enough for today.', 'Small steps, but steps.', 'Still smiling about it.', 'Tired in the good way.'];
  const TITLES = ['Sunday soup', 'The blue door', 'A small win', 'Eleven degrees', 'Figs', 'Letters', 'Half a plan', 'The long way home', 'New strings', 'Window light', 'Nothing much', 'Market day', 'Paperwork', 'Chairs', 'Thunder'];
  const MOODS = ['calm', 'happy', 'focused', 'tired', 'content', 'hopeful', 'curious', 'proud', 'anxious', 'grateful', 'restless', 'calm, grateful', 'tired, content', 'excited', 'stressed', 'creative', 'relaxed', 'nostalgic'];

  /* ---------- everything in the demo. A: what index.html hands over ---------- */
  /* a small PDF, for the reader. Plain letters only */
  const MANUAL = [['Oven manual', 'Deck oven no. 2, for small bakeries', '', '1. Before the first loaf', 'Let the oven warm up for forty minutes.', 'The green lamp means it is ready. The smell means it is too late.', '', '2. Baking bread', 'Start at 240 degrees, with steam for the first ten minutes.', 'Then 210 degrees until the crust sounds hollow.', 'Do not open the door to look. Everybody opens the door to look.'],
    ['3. Cleaning', 'Wait until the stone is cold. Brush it, and never use soap.', '', '4. When something is wrong', 'No heat: check the plug, then the other plug.', 'Uneven heat: turn the tray halfway.', 'Smoke: open the window, then this manual.', '', 'Example Ovens, made up for this demo.'],
    ['Steam times', 'This page came from another PDF, with Edit > Add page at the top.', '', 'Sourdough: twelve minutes', 'Rye: fifteen minutes', 'Rolls: eight minutes', 'Lemon tart: no steam. Never again.'],
    /* lies on its side in the PDF, and is turned in Fournal (Rotate) */
    ['Cleaning rota', 'This page was scanned sideways. One click on the round arrow, and it stands up.', '', 'Monday: Robin, the oven floor', 'Wednesday: Mia, the trays', 'Friday: Tom, everything Tom spilled', 'Sunday: nobody. The oven rests too.']];
  function manual() {
    const out = ['%PDF-1.4\n'], at = []; let n = 0; const obj = t => { at.push(out.join('').length); out.push(++n + ' 0 obj\n' + t + '\nendobj\n'); }, esc = t => t.replace(/[\\()]/g, '\\$&');
    obj('<</Type/Catalog/Pages 2 0 R>>'); obj('<</Type/Pages/Count ' + MANUAL.length + '/Kids[' + MANUAL.map((_, i) => 5 + i * 2 + ' 0 R').join(' ') + ']>>');
    obj('<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'); obj('<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold>>');
    const t0 = i => MANUAL[i][0] === 'Cleaning rota';
    MANUAL.forEach((L, i) => { let y = 760, s = i ? '' : '0.85 0.51 0.23 rg 0 812 595 30 re f\n'; for (const t of L) { const big = t === 'Oven manual', b = big || /^(\d\. |Steam times|Cleaning rota)/.test(t); s += '0.15 0.15 0.15 rg BT /' + (b ? 'B' : 'F') + ' ' + (big ? 26 : b ? 15 : 12) + ' Tf 64 ' + y + ' Td (' + esc(t) + ') Tj ET\n'; y -= big ? 30 : b ? 24 : 20; }
      if (t0(i)) s = 'q 0 1 -1 0 595 0 cm 1 0 0 1 0 -247 cm\n' + s + 'Q\n';
      obj('<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F 3 0 R/B 4 0 R>>>>/Contents ' + (6 + i * 2) + ' 0 R>>'); obj('<</Length ' + s.length + '>>\nstream\n' + s + 'endstream'); });
    const x = out.join('').length; return out.join('') + 'xref\n0 ' + (n + 1) + '\n0000000000 65535 f \n' + at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<</Size ' + (n + 1) + '/Root 1 0 R>>\nstartxref\n' + x + '\n%%EOF\n';
  }

  async function fill(A) {
    api.news = A.news;
    const T = {entries:[], shorts:[], settings:[], boards:[], board_members:[], board_items:[], board_events:[], shares:[], share_people:[], share_log:[], mcp_grants:[]};
    const part = async (name, f) => { try { await f(); } catch (e) { failed.push(name); console.error('demo: ' + name, e); } }; /* one part that fails must not take the rest with it */
    const mine = (k, v) => A.gset(ID + ':' + k, v), id22 = () => A.b64u(A.rand(16)), id8 = () => A.b64u(A.rand(6)), author = p => 'u' + A.hash36(p.id);
    /* sealed with a key of its own, as a board's rows ('b1') and a shared page ('p1') are */
    const te = new TextEncoder(), newKey = async () => { const raw = A.b64u(A.rand(32)), bin = atob(raw.replace(/-/g, '+').replace(/_/g, '/')); return {raw, key:await crypto.subtle.importKey('raw', Uint8Array.from(bin, c => c.charCodeAt(0)), 'AES-GCM', false, ['encrypt', 'decrypt'])}; };
    const sealRaw = async (key, aad, u8) => { const iv = A.rand(12), c = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM', iv, additionalData:te.encode(aad)}, key, u8)), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return A.b64(o); };
    const seal = async (key, aad, o, tag) => tag + 'n:' + await sealRaw(key, aad, te.encode(JSON.stringify(o)));
    /* writing: colour, highlight, font, link, heading */
    const sty = (k, v, t) => A.Sty.open(k, v) + t + A.Sty.close(k), col = (c, t) => sty('c', c, t), mark = (c, t) => sty('g', c, t), font = (f, t) => sty('f', f, t), link = (key, t) => sty('l', encodeURIComponent(key), t), bold = t => sty('b', '', t), ital = t => sty('i', '', t), under = t => sty('u', '', t), strike = t => sty('s', '', t), head = (n, t) => A.Sty.open('h', String(n)) + t;

    const row = async (id, body, t, words=0) => T.shorts.push({user_id:ID, id, body, words, created_at:iso(t), updated_at:iso(t)});
    const meta = async (id, o) => row(id, await A.enc(JSON.stringify(o)), NOW - 6e4);
    const day = async (n, text, h=21, m=10) => { const t = ago(n, h, m); T.entries.push({user_id:ID, day:A.dayKey(new Date(when(-n))), body:await A.enc(text), words:count(text), updated_at:iso(t)}); };
    const versions = async (key, list) => row('v' + key, await A.sealVersions(list.map(([t, text, x]) => ({t, text, by:ME.n, bid:author(ME), ...x})).sort((a, b) => b.t - a.t)), NOW - 6e4);
    const image = async kind => { const d = picture(kind, 320, 200), h = await A.sha12(d); if (!T.shorts.some(r => r.id === 'i' + h)) await row('i' + h, await A.enc(d), ago(3)); return h; };

    /* folders, and where every scratch page is. Pages are named here, so they can link to each other */
    const F = {f:{S:[], X:[]}, in:{}, names:{}, fmt:{}, pin:{}, star:{}, lock:{}, src:{}};
    const folder = (id, name, more) => { F.f.X.push({id, name, ...more}); return id; };
    const key = (name, t, fo) => { const k = 'x' + Math.floor(t).toString(36) + '-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'); F.names[k] = name; if (fo) F.in[k] = fo; return k; };
    const page = async (k, text, t) => row(k, await A.enc(text), t, count(text));
    /* some with a colour of their own (c), one with its name coloured too (cn) */
    folder('cafe', 'Low Tide Café', {c:'#3aa9a3', cn:1}); folder('menu', 'Menu', {p:'cafe'}); folder('lease', 'Lease', {p:'cafe'}); folder('trips', 'Trips', {c:'#d9803a'}); folder('code', 'Code'); folder('read', 'Reading', {c:'#9c6ad0'}); folder('opened', 'Opened');
    const K = {ls1:key('Lease, first draft', ago(16, 10), 'lease'), ls2:key('Lease, second draft', ago(13, 10), 'lease'), ls3:key('Lease, as signed', ago(11, 10), 'lease'),
      week:key('Opening week', ago(9, 10), 'cafe'), sign:key('Letter to the harbour office', ago(5, 11), 'cafe'), logo:key('Logo sketches', ago(6, 16), 'cafe'), menu:key('Menu ideas', ago(12, 9), 'menu'), tart:key('Lemon tart', ago(40, 18), 'menu'),
      pack:key('Packing list', ago(5, 20), 'trips'), pack2:key('Packing list copy', ago(3, 20), 'trips'), lisbon:key('Lisbon, day by day', ago(4, 19), 'trips'), price:key('prices.py', ago(15, 11), 'code'), sql:key('best-sellers.sql', ago(14, 15), 'code'), invoice:key('invoice.tex', ago(20, 15), 'code'),
      heat:key('Why bread browns', ago(22, 21), 'read'), books:key('Books this year', ago(60, 21), 'read'), hand:key('Handbook', ago(6, 15), 'cafe'), walk:key('A walk for guests', ago(6, 11), 'cafe'), talk:key('Talk at the harbour hall', ago(3, 19), 'cafe'), party:key('Opening party', ago(2, 17)), cakes:key('Cakes from Mia', ago(1, 13), 'menu'), ideas:key('Loose ideas', ago(1, 22)), promise:key('Rules for myself', ago(90, 8)),
      lease:key('Lease notes', ago(3, 11), 'opened'), oven:key('Oven manual', ago(3, 12), 'opened'), shop:key('Shop list', ago(2, 15), 'opened'), rota:key('rota.py', ago(2, 16), 'opened'), front:key('Shop front', ago(2, 17), 'opened'),
      tunes:key('Café playlist', ago(1, 9), 'opened'), hours:key('opening-hours.sql', ago(1, 12), 'opened'), guests:key('Guest list', ago(1, 15), 'opened')};

    const TRASH = {}; /* written once the boards are made */
    await part('journal', async () => {
      const start = deck(START), then = deck(THEN), more = deck(MORE), end = deck(END), title = deck(TITLES), mood = deck(MOODS);
      for (let n = 11; n < 430; n++) {
        if (rnd() > (n < 60 ? .7 : .42)) continue;
        const L = [start() + ', ' + then()]; for (let i = Math.floor(rnd() * rnd() * 9) + 1; i > 0; i--) L.push(more()); if (rnd() < .6) L.push(end());
        let s = rnd() < .28 ? '# ' + title() + '\n\n' : ''; L.forEach((x, i) => { s += x + (i % 2 && i < L.length - 1 ? '\n\n' : ' '); });
        await day(n, s.trim() + (rnd() < .75 ? '\n\n[mood] ' + mood() : ''), 18 + Math.floor(rnd() * 5), Math.floor(rnd() * 60));
      }
      /* on this day (THEN): the same date in other years */
      const back = y => { const d = new Date(NOW); d.setFullYear(d.getFullYear() - y); return Math.round((when(0) - new Date(d).setHours(12, 0, 0, 0)) / DAY); };
      T.entries = T.entries.filter(e => ![1, 2].some(y => e.day === A.dayKey(new Date(when(-back(y))))));
      await day(back(1), '# The idea\n\nSaid it out loud for the first time: I want to open a café. Small, by the water, good bread, no music louder than the kettle. Mia did not laugh. Tom asked when. #cafe\n\n[mood] excited, hopeful');
      await day(back(2), '# Another desk\n\nNew office, new chair, same view of a car park. Ate lunch by the harbour instead and stayed an hour too long. #work\n\n[mood] restless');

      const sea = await image('sea'), cafe = await image('cafe');
      await day(10, '# Keys\n\nWe have the keys! The place smells of paint and dust and it is perfect. #cafe\n\n' + A.picText(cafe, 'center') + '\n\nTom measured everything twice. Mia measured it a third time.\n\n[mood] excited, proud');
      await day(8, 'Bank in the morning. The loan is ' + bold('approved') + ', with a rate I can live with. #money #cafe\n\nWhat it comes to each month, for a loan $P$ at rate $r$ over $n$ months:\n\n$$M = P\\,\\frac{r(1+r)^n}{(1+r)^n - 1}$$\n\nSlept like a stone.\n\n[mood] calm, grateful');
      await day(7, 'Ten kilometres, a first. #running\n\n' + table([['km', 'time', 'felt like'], ['1 to 3', '17:40', 'easy'], ['4 to 7', '24:05', 'a lot'], ['8 to 10', '18:20', 'flying']]) + '\n\nLegs like wet rope. Worth it.\n\n[mood] proud, tired');
      await day(5, '# Paint\n\nChose the colour in the end: ' + mark('blue', ' harbour blue ') + ' for the door, ' + mark('yellow', ' butter ') + ' for the walls. #cafe\n\n' + strike('Green') + ' was a mistake we only made on ' + ital('one') + ' wall. ' + bold('Two coats') + ', and ' + under('no rollers near the windows') + '.\n\n[mood] creative, happy');
      await day(4, 'Stayed out until the sun went down.\n\n' + A.picText(sea) + '\n\nAna is moving back in spring. I have not stopped smiling. #friends\n\n[mood] happy');
      await day(3, '── 07:50 ──\nCould not sleep, so I baked. Three trays of the oat biscuits, and the third is the one. #baking\n\n── 13:15 ──\nTom ate the evidence.\n\n── 21:30 ──\nPhone off. Guitar for an hour. The song is a song now. #guitar\n\n[mood] tired, content');
      await day(2, '# Tasting\n\nEight friends, eleven cakes, one winner: the ' + link(K.tart, 'lemon tart') + '. #baking #cafe\n\n1. Lemon tart\n2. Oat biscuits\n3. Fig and walnut bread\n\nMia wrote the scores on a napkin. I am keeping the napkin.\n\n[mood] happy, grateful');
      await day(1, 'Paperwork morning, sea afternoon. The permit should arrive this week. #cafe #money\n\n' + font('hand', 'Do the hard thing first, then go outside.') + '\n\nCalled Ana about Lisbon. We leave in under a month!\n\n[mood] hopeful');
      await day(0, '# A good start\n\nCoffee on the step before anyone was up. The street smells of bread, and soon some of it will be ours. #cafe\n\nToday:\n• finish the ' + link(K.week, 'opening week') + ' plan\n• ring the sign painter\n• run, ' + col('green', 'slowly') + '\n\n[mood] calm, excited', 8, 5);
      /* earlier versions of a day, for its History */
      const t = ago(2, 21, 10), txt = '# Tasting\n\nEight friends, eleven cakes.';
      await versions(A.dayKey(new Date(when(-2))), [[t - 4e6, txt], [t - 2e6, txt + ' #baking\n\n1. Oat biscuits\n2. Lemon tart', {lb:[{id:'dv1', n:'before the vote', t:t - 2e6, bid:author(ME), by:ME.n}]}]]);
    });

    await part('scratch', async () => {
      const cup = await image('cup'), hills = await image('hills');
      await page(K.week, head(1, 'Opening week') + '\n\n' + font('serif', 'The doors open on Saturday at nine. Everything here is about making that morning calm.') + '\n\n' + head(2, 'Who does what') + '\n\n'
        + table([['', 'Mia', 'Tom', 'Me'], ['Thu', 'menus', 'shelf', 'dough'], ['Fri', 'sign', 'tables', 'cakes'], ['Sat', 'door', 'coffee', 'bread']]) + '\n\n' + head(2, 'Still open') + '\n\n• Is the ' + link(K.menu, 'menu') + ' short enough?\n• ' + col('red', 'Change for the till') + '\n• ' + mark('yellow', 'Ask the neighbours if music until ten is fine') + '\n\n#cafe', ago(0, 9, 5));
      /* three drafts to compare: pick them on home with Ctrl or Cmd, right-click > Compare */
      const lease = (term, rows, L) => head(1, 'Lease for the net shed') + '\n\nBetween the harbour office and Low Tide Café, for the old net shed on the east quay.\n\n' + head(2, 'Time') + '\n\n' + term + '\n\n' + head(2, 'What it costs') + '\n\n' + table([['What', 'A month'], ...rows]) + '\n\n' + L.join('\n\n');
      const roof = 'The harbour office looks after the roof and the outer walls.', keys = 'There are three keys. Two are ours, one stays at the harbour office.', quiet = 'No music outside after ten in the evening.';
      await page(K.ls1, lease('The lease runs for five years, from the first of March.', [['Rent', '840'], ['Water', '35']], [head(2, 'The building'), roof, 'The café paints the inside, in a colour the harbour office agrees to.', keys, head(2, 'The quay'), quiet, 'No tables outside.']), ago(16, 10));
      await page(K.ls2, lease('The lease runs for three years, from the first of March.', [['Rent', '800'], ['Water', '35'], ['Harbour fee', '20']], [head(2, 'The building'), roof, 'The café paints the inside, in any colour it likes.', keys, head(2, 'The quay'), quiet, 'Two tables may stand outside from May to September.']), ago(13, 10));
      await page(K.ls3, lease('The lease runs for three years, from the first of March. The first month is free.', [['Rent', '780'], ['Water', '35'], ['Harbour fee', '20']], [head(2, 'The building'), keys, roof, 'The café paints the inside, in any colour it likes.', head(2, 'The quay'), 'Four tables may stand outside from May to September.', 'They come in every evening.']), ago(11, 10));
      /* on small sheets, so there are a few to look through (zoom out: All pages) */
      F.fmt[K.walk] = 'A5-L'; /* a booklet to leaf through: zoom button > Sideways */
      await page(K.walk, head(1, 'A walk for guests') + '\n\n' + [
        'Two hours, four stops, one coffee at the end. Tom walked it with a stopwatch and a dog.',
        head(2, 'The lighthouse'), 'Out of our door and left, along the water. The lighthouse is small and a little crooked, and the keeper’s garden is open until six. Mind the third step.',
        'From the top you see both harbours, the old one and the one with the ferries. On a clear morning the islands look close enough to swim to. They are not.',
        head(2, 'The net sheds'), 'Back down and past the boats. The black sheds are where the nets were dried. Ana’s uncle still mends his there on Tuesdays and likes to be asked about it.',
        'The bench on the south side is out of the wind. Most people miss it.',
        head(2, 'The steps'), 'One hundred and twelve, we counted twice. Rest at the blue door, everybody does. The cat on the wall is called Admiral and does not want to be picked up.',
        'At the top, turn round. That is the picture on our cups.',
        head(2, 'The market square'), 'Fish until ten, flowers until noon, a brass band on the first Sunday. The well in the middle is older than the town hall and works better.',
        'Then down the lane with the lamps, and you are back with us. Show this page and the coffee is on the house.'].join('\n\n'), ago(6, 11));
      /* a talk, one slide a page: File > Export > PowerPoint. 26 rows are a landscape A5 page */
      F.fmt[K.talk] = 'A5-L';
      const slide = t => t + '\n'.repeat(26 - t.split('\n').length);
      await page(K.talk, [
        head(1, 'A café on the old quay') + '\n\n' + font('serif', 'Five minutes for the harbour evening. Robin, with Mia and Tom in the front row.') + '\n\nWe open on Saturday at nine.',
        head(1, 'Why here') + '\n\n• The net shed stood empty for six years\n• Two hundred people walk past on a Sunday, and ' + mark('yellow', 'nowhere to sit') + '\n• Nobody bakes bread on this side of the water',
        head(1, 'What it costs') + '\n\n' + table([['What', 'A month'], ['Rent', '840'], ['Flour and coffee', '610'], ['Water', '35']]) + '\n\nThat is forty cups a day. We counted twice.',
        head(1, 'What we ask of you') + '\n\n1. Come on Saturday\n2. Tell us what is missing\n3. ' + col('red', 'Bring a chair') + ' if you have one to spare'].map(slide).join('\n').trimEnd(), ago(3, 19));
      F.fmt[K.hand] = 'A5';
      await page(K.hand, head(1, 'Handbook') + '\n\n' + font('serif', 'How we do things at Low Tide. Mia, Tom and I each wrote a part, and we argued about all of it.')
        + '\n\n' + head(2, 'Opening') + '\n\nThe first one in puts the lights on, then the oven, then the kettle. In that order. The oven needs forty minutes and does not care how late you are.\n\n• unlock the back door and prop it open\n• take the bread delivery in before it rains on it\n• chairs down, tables wiped, candles out of the reach of small hands\n• write the soup on the board, spelled right'
        + '\n\n' + head(2, 'The coffee') + '\n\nGrind for each cup. Taste the first one yourself, every morning, and change the grind until you like it. Milk is hot when the jug is almost too warm to hold, and not one degree more.\n\nIf somebody asks for it extra hot, smile and do it. It is their coffee.'
        + '\n\n' + head(2, 'The counter') + '\n\nLook up when the door opens. That is the whole rule, and it is harder than it sounds at nine on a Saturday.\n\nCakes face the customer. The oldest slice is sold first, and anything we would not eat ourselves is not sold at all.'
        + '\n\n' + head(2, 'The kitchen') + '\n\nHands, apron, hair. Then the list on the fridge, from the top down.\n\n• dough comes out at seven, whatever it looks like\n• the lemon tart needs four hours to set, so it is made the day before\n• soup starts with onions and patience\n• knives are washed by hand, by the person who used them\n\nWrite down what runs out the moment it runs out. Tom reads the list at four, and what is not on it does not exist.'
        + '\n\n' + head(2, 'Allergies') + '\n\nNuts, milk, eggs, wheat, sesame. Every cake has a card that says what is in it. If you do not know, say so and go and look. Never guess.'
        + '\n\n' + head(2, 'Money') + '\n\nThe till starts with one hundred in coins and small notes. Count it in the morning and again at night, and write both numbers in the blue book.\n\nTips go in the jar and are shared on Sunday, the same for everyone, whoever was the charming one that week.'
        + '\n\n' + head(2, 'The quiet hours') + '\n\nBetween two and four there is time. It is for the things that never shout:\n\n• descale the machine, first Monday of the month\n• water the plants, not too much, they have been through a lot\n• call the people who wrote to us\n• sit down for ten minutes with something to eat'
        + '\n\n' + head(2, 'Music') + '\n\nNothing louder than the kettle. Ana makes the list, and the list is not up for a vote. Rain has its own list.'
        + '\n\n' + head(2, 'Dogs, children and laptops') + '\n\nAll welcome. Water for the dogs by the door, paper and pencils in the second drawer, and the table by the wall has the socket. On Saturdays laptops go home at eleven.'
        + '\n\n' + head(2, 'When something goes wrong') + '\n\nSay sorry first, find out why later. A cup that breaks is a cup. A customer who leaves sad is a story they will tell.\n\n• the power: the box is behind the coats, the top switch\n• the water: the tap under the sink, a quarter turn to the right\n• the oven: switch it off, wait five minutes, switch it on, say something kind to it\n• people: call me, at any hour'
        + '\n\n' + head(2, 'Closing') + '\n\nStart at five, finish at half past. If it takes longer, we are doing something twice.\n\n• oven off, then look again that it is off\n• bread that is left goes to the neighbours upstairs\n• milk back in the fridge, sell by dates to the front\n• floor last, walking backwards to the door\n• lights, alarm, key'
        + '\n\n' + head(2, 'The point of it all') + '\n\nSomebody will come in on the worst day of their week, and we will not know it. So everyone gets the good chair, the warm cup and a minute of our time.\n\nThat is the job. The rest is washing up.' + '\n\n#cafe', ago(6, 15));
      await page(K.menu, '# Menu ideas\n\n' + table([['', 'price', 'cost'], ['Flat white', '3.40', '0.62'], ['Lemon tart', '4.20', '1.10'], ['Fig bread', '3.80', '1.35'], ['Oat biscuit', '1.90', '0.31'], ['Soup', '5.50', '1.80']]) + '\n\nFive things, done well. The recipe for the tart is ' + link(K.tart, 'here') + '. #cafe', ago(1, 16));
      await page(K.tart, '# Lemon tart\n\n' + A.picText(cup) + '\n\nServes eight, or Tom.\n\n• pastry: 200 g flour, 100 g butter, 50 g sugar, one egg, salt\n• filling: 4 lemons, 5 eggs, 180 g sugar, 150 ml cream' + '\n\n1. Rub the butter into the flour, bind with the egg, chill for an hour.\n2. Bake the case blind at 180 °C for 20 minutes.\n3. Whisk the filling, pour it in warm, bake at 140 °C for 25 minutes.\n4. Wait. This is the hard part.\n\n#baking', ago(2, 22));
      /* a page with a history worth opening: File > This scratch > Version history, and Details under it */
      const wk = '# Opening week\n\nThe doors open on Saturday at nine.';
      await versions(K.week, [[ago(9, 10), wk], [ago(6, 17), wk + '\n\nThu: dough\nFri: cakes\nSat: bread'], [ago(4, 20), wk + '\n\nThu: menus, shelf, dough\nFri: sign, tables, cakes\nSat: door, coffee, bread', {lb:[{id:'dv3', n:'everyone agreed', t:ago(4, 20), bid:author(ME), by:ME.n}]}],
        [ago(1, 19), wk + ' Everything here is about making that morning calm.\n\nThu: menus, shelf, dough\nFri: sign, tables, cakes\nSat: door, coffee, bread\n\nStill open:\n• Is the menu short enough?\n• Change for the till']]);
      await versions(K.tart, [[ago(40, 18), '# Lemon tart\n\n200 g flour, 100 g butter, 4 lemons.'], [ago(20, 18), '# Lemon tart\n\n200 g flour, 100 g butter, 4 lemons, 5 eggs.\n\nBake at 160 °C.'], [ago(2, 20), '# Lemon tart\n\n200 g flour, 100 g butter, 4 lemons, 5 eggs, cream.\n\nBake at 140 °C.', {lb:[{id:'dv2', n:'the winner', t:ago(2, 20), bid:author(ME), by:ME.n}]}]]);
      /* a drawing under a few words */
      const ring = (x, y, rx, ry) => { let d = ''; for (let i = 0; i <= 28; i++) d += (i ? ' L' : 'M') + (x + Math.cos(i / 14 * Math.PI) * rx + Math.sin(i * 3)).toFixed(1) + ' ' + (y + Math.sin(i / 14 * Math.PI) * ry + Math.cos(i * 2)).toFixed(1); return d; };
      const wave = (x, y, n) => 'M' + x + ' ' + y + Array.from({length:n}, () => 'q11 -13 22 0 q11 13 22 0').join(''), steam = x => 'M' + x + ' 190 q-11 -14 0 -27 q11 -14 0 -27';
      await page(K.logo, 'Two ideas for the sign. The cup is the one, I think. #cafe' + A.PageInk.pack([
        ['fg', 4, ring(130, 214, 62, 11)], ['fg', 4, 'M68 216 q4 76 38 84 l48 0 q34 -8 38 -84'], ['fg', 4, 'M190 232 q38 -4 32 24 q-6 24 -42 22'], ['orange', 3, steam(110)], ['orange', 3, steam(131)], ['orange', 3, steam(152)], ['blue', 4, wave(82, 262, 2)], ['blue', 3, wave(58, 326, 3)],
        ['green', 3, 'M66 366 q66 22 134 -2']]), ago(1, 11));
      /* a letter with a signature on it, and the signature kept for the next one */
      const mine = {c:'blue', p:3.4, w:372, h:142, d:'M36 122Q44 74 62 22Q92 2 104 22Q108 50 58 66Q92 92 122 116M140 92Q126 92 128 108Q142 122 154 104Q156 90 140 92Q158 100 172 94M182 32Q176 78 174 114Q194 84 206 98Q206 118 178 112M222 90Q220 118 230 110Q238 98 242 90M232 66L234 68M250 114Q254 92 262 90Q274 88 270 112Q284 84 296 92Q300 108 306 106Q330 100 362 78M20 134Q150 124 330 128'};
      const letter = head(1, 'Letter to the harbour office') + '\n\nDear Ms Holm,\n\nthank you for the visit on Tuesday. We would like to put four tables outside, on the water side, from May to September. They come in every evening.\n\nThe drawing you asked for is on its way.\n\nKind regards,\n';
      await page(K.sign, letter + '\n\n\n\n\nRobin, Low Tide Café' + A.PageInk.pack([[mine.c, mine.p, mine.d, {w:mine.w, h:mine.h, i:letter.length, x:0, y:.4, z:10}]]), ago(5, 11));
      await meta('zsigns', {v:1, L:{s1:{id:'s1', at:ago(5, 11), s:mine}}});
      await page(K.pack, 'Lisbon, six days, one small bag.\n\n• good shoes\n• raincoat, sadly\n• notebook, two pens\n• charger\n• the book Ana lent me\n• ' + strike('the big camera') + ' the small one', ago(3, 20));
      /* made from it with File > This scratch > Duplicate, then changed */
      await page(K.pack2, 'The coast, two days, an even smaller bag.\n\n• good shoes\n• swimsuit\n• notebook, one pen\n• charger\n• ' + strike('the book Ana lent me') + ' still not finished, stays home', ago(3, 20));
      await page(K.lisbon, head(1, 'Lisbon') + '\n\n' + A.picText(hills) + '\n\n' + head(3, 'Friday') + '\nLand at eleven. Soup. Walk uphill until there is a view.\n\n' + head(3, 'Saturday') + '\nMarket early, tiles after, music in the evening.\n\n' + head(3, 'Sunday') + '\nTrain to the sea. __Nothing planned__, on purpose.\n\nPack with the ' + link(K.pack, 'packing list') + '. The ' + link('https://www.openstreetmap.org/#map=14/38.7139/-9.1394', 'map of the hills') + ' and the ' + link('https://en.wikipedia.org/wiki/Trams_in_Lisbon', 'old trams') + ' are worth a look before we go.', ago(3, 19));
      await page(K.price, 'from dataclasses import dataclass\n\n\n@dataclass\nclass Item:\n    name: str\n    cost: float\n    price: float\n\n    @property\n    def margin(self) -> float:\n        """What is left of the price, as a share."""\n        return (self.price - self.cost) / self.price\n\n\nMENU = [\n    Item("Flat white", 0.62, 3.40),\n    Item("Lemon tart", 1.10, 4.20),\n    Item("Oat biscuit", 0.31, 1.90),\n]\n\nfor item in sorted(MENU, key=lambda i: i.margin, reverse=True):\n    print(f"{item.name:<14}{item.margin:6.0%}")', ago(11, 11));
      await page(K.sql, '-- what sells best on a rainy day\nSELECT item, SUM(qty) AS sold\nFROM sales\nJOIN weather USING (day)\nWHERE weather.rain_mm > 2\nGROUP BY item\nORDER BY sold DESC\nLIMIT 5;', ago(13, 15));
      await page(K.invoice, '\\documentclass{article}\n\\begin{document}\n\\section*{Invoice 001}\nLow Tide Café\n\n\\begin{tabular}{lr}\nTwelve lemon tarts & 50.40 \\\\\nDelivery & 6.00 \\\\\n\\hline\nTotal & 56.40\n\\end{tabular}\n\nThank you!\n\\end{document}', ago(19, 15));
      await page(K.heat, '# Why bread browns\n\nTwo things happen above 140 °C: sugars meet amino acids, and sugars alone start to break down. The rate climbs with heat roughly as $k = A e^{-E/RT}$, so ten degrees matter more than ten minutes.\n\nA quick look at what that means for the oven:\n\n```python\nimport math\nrate = lambda c: math.exp(-12000 / (c + 273))\nprint(rate(220) / rate(200))  # nearly three times as fast\n```\n\nTo read:\n[ref] McGee (2004) On Food and Cooking.\n\n#baking #books', ago(18, 21));
      await page(K.books, '# Books this year\n\n' + table([['Title', 'Again?'], ['The keeper', 'yes'], ['Salt and smoke', 'maybe'], ['A walk north', 'yes'], ['Easy ledgers', 'no']]) + '\n\n#books', ago(8, 22));
      /* came in with File > Open */
      await page(K.cakes, '# Cakes from Mia\n\nMia wrote this in her own Fournal and sent it to me as a .fpage file. File > Open put it here, table and all.\n\n' + table([['Day', 'Cake'], ['Mon', 'Carrot'], ['Wed', 'Plum'], ['Fri', 'Almond'], ['Sat', 'Lemon tart']]) + '\n\nNo cake on Tuesdays. Nobody knows why, but the numbers are clear. #cafe', ago(1, 13));
      /* a Word file, a PDF and a text file, opened the same way: they are in the folder Opened */
      F.src[K.lease] = {t:'word', n:'Lease notes.docx', h:'demoLeaseDoc', s:18432};
      await page(K.lease, head(1, 'Lease notes') + '\n\nMia typed this up in ' + sty('c', 'blue', 'Word') + ' after we met the landlord. It opened here as a page I can change.\n\n' + head(2, 'What we agreed') + '\n\n1. Three years, from the first of March\n2. We paint, they fix the roof\n3. ' + mark('yellow', 'No rent') + ' for the first month\n\n' + table([['What', 'A month'], ['Rent', '780'], ['Water', '35'], ['Harbour fee', '20']]) + '\n\n' + head(2, 'Still to ask') + '\n\n• May we put tables outside?\n• Who holds the **second key**?', ago(2, 9));
      F.src[K.shop] = {t:'text', n:'Shop list.txt', h:'demoShopText', s:164};
      await page(K.shop, 'SHOP LIST\n\nflour      25 kg\nbutter     6 kg\nlemons     40\noat milk   12\n\nTom typed this in Notepad. It opened as it was.', ago(2, 15));
      /* a code file, in its colours, and a picture on a page of its own */
      F.src[K.rota] = {t:'code', n:'rota.py', h:'demoRotaCode', s:412};
      await page(K.rota, '# Tom wrote this so nobody has to open twice in a row\nfrom itertools import cycle\n\nDAYS = ["Mon", "Wed", "Thu", "Fri", "Sat"]\npeople = cycle(["Mia", "Tom", "Robin"])\n\n\ndef rota(weeks: int) -> None:\n    for week in range(1, weeks + 1):\n        print(f"Week {week}")\n        for day in DAYS:\n            print(f"  {day}  {next(people)}")\n\n\nrota(4)', ago(2, 16));
      F.src[K.tunes] = {t:'text', n:'Café playlist.txt', h:'demoTuneText', s:121};
      await page(K.tunes, 'SLOW MORNINGS\n\nsomething with a piano\nsomething with rain in it\nnothing anyone has to talk over\n\nAna is in charge of the rest.', ago(1, 9));
      F.src[K.hours] = {t:'code', n:'opening-hours.sql', h:'demoHourCode', s:150};
      await page(K.hours, "SELECT day, opens, closes\nFROM hours\nWHERE place = 'Low Tide'\nORDER BY day;", ago(1, 12));
      F.src[K.guests] = {t:'word', n:'Guest list.docx', h:'demoGuestDoc', s:9216};
      await page(K.guests, head(1, 'Guest list') + '\n\nFor the opening party.\n\n- Mia and her sister\n- Tom\n- Ana, if the train is on time\n- The painter', ago(1, 15));
      F.src[K.front] = {t:'pic', n:'Shop front.jpg', h:'demoShopFoto', s:48210};
      await page(K.front, '\n' + A.picText(await image('cafe'), 'center') + '\n\nThe painter sent this. The door is the right blue.', ago(2, 17));
      const book = manual(), mark12 = await A.sha12(book);
      const shot = picture('cup', 480, 300), bytes = Uint8Array.from(atob(shot.split(',')[1]), z => z.charCodeAt(0)), kept = await A.file(bytes), OVEN = {w:480, h:300, f:kept.h};
      await row('iF' + kept.h + '-0', kept.body, ago(3, 12));
      F.src[K.oven] = {t:'pdf', n:'Oven manual.pdf', h:mark12, s:book.length, c:1, im:[{h:kept.h, c:1}]};
      await row('iF' + mark12 + '-0', (await A.enc(book)).slice(5), ago(3, 12));
      await page(K.oven, 'Oven manual.pdf\n\n' + MANUAL.map(p => p.join('\n')).join('\n\n') + A.PageInk.pack([
        ['blue', 1, '', {p:1, x:330, y:228, t:'Lamp is broken. Use the smell.', s:13}], ['blue', 1, '', {p:2, x:64, y:330, t:'Read by everyone who bakes here:', s:12}],
        ['fg', 1, '', {k:'ro', p:4, x:0, y:0, a:1}], ['blue', 1, '', {p:4, x:64, y:240, t:'Ana takes June.', s:13}],
        /* Annotate: a highlight, a comment, a note, an image and two links */
        ['yellow', 1, '', {k:'hl', p:1, x:63, y:138, w:157, h:20, r:[[0, 0, 157, 20]]}], ['pink', 1, '', {k:'hl', p:1, x:63, y:249, w:304, h:16, r:[[0, 0, 304, 16]]}],
        ['fg', 1, '', {k:'cm', p:1, x:374, y:247, t:'Tom opened the door to look. Twice.'}], ['green', 1, '', {k:'nt', p:1, x:372, y:60, w:150, s:11, t:'Serviced in October.\nNext time: spring, before the street fair.'}],
        ['fg', 1, '', {k:'im', p:1, x:190, y:330, z:210, w:OVEN.w, h:OVEN.h, f:OVEN.f, c:1}], ['blue', 1, '', {p:1, x:232, y:470, t:'How ovens work', s:11, u:'https://en.wikipedia.org/wiki/Oven'}],
        ['blue', 1, '', {k:'ln', p:3, x:64, y:128, w:150, h:14, r:[[0, 0, 150, 14]], u:'https://en.wikipedia.org/wiki/Sourdough'}], [mine.c, mine.p, mine.d, {p:2, x:64, y:352, w:mine.w, h:mine.h, z:140}]]), ago(3, 12));
      await page(K.party, 'Opening party, Saturday at six.\n\nMia: I can do lights and the playlist.\nTom: I bring the long table and the good glasses.\n\nWho else should come? Add names here:\n• Ana\n• the neighbours\n• the man with the drill', ago(0, 10, 20));
      await page(K.ideas, '• a loyalty card that is a drawing you finish, one line a coffee\n• bread for the harbour kiosk?\n• soup on Thursdays\n• a shelf where people leave books #cafe\n\n' + font('type', 'Name for the sourdough starter: Doughlores.'), ago(0, 7, 40));
      await page(K.promise, '# Rules for myself\n\n1. Outside every day.\n2. Finish before starting.\n3. Ask for help early.\n4. No work on Sundays.\n\nThis page is locked, so I cannot quietly change them.', ago(88, 8));
      Object.assign(F.pin, {[K.week]:ago(3)}); Object.assign(F.star, {[K.tart]:ago(2), [K.week]:ago(1), [A.dayKey(new Date(when(-10)))]:ago(9)}); F.lock[K.promise] = ago(88);
      /* what was deleted, in Trash: two pages, a picture, a PDF, and a folder with its pages. A board joins them below */
      const gone = key('Old opening hours', ago(30, 10)), gone2 = key('Names we did not pick', ago(35, 10)), fair = key('Winter stall', ago(50, 10)), soup = key('Soup for forty', ago(49, 10)), wrong = key('Sign, wrong green', ago(8, 10)), copy = key('Oven manual, second copy', ago(7, 10)); delete F.names[gone2];
      F.src[wrong] = {t:'pic', n:'Sign, wrong green.jpg', h:'demoWrongSgn', s:30110}; F.src[copy] = {t:'pdf', n:'Oven manual.pdf', h:mark12, s:book.length, c:1};
      Object.assign(TRASH, {[gone]:{at:ago(1, 15), text:'Monday to Friday, seven to three. Nobody should work these hours.\n\n' + table([['Day', 'Open'], ['Monday', '7 to 3'], ['Friday', '7 to 3'], ['Sunday', 'shut']]), f:'cafe'},
        [copy]:{at:ago(1, 12), text:'Oven manual.pdf\n\n' + MANUAL.map(p => p.join('\n')).join('\n\n'), f:'opened'},
        [gone2]:{at:ago(4, 15), text:'# Names we did not pick\n\nThe Soggy Biscuit\nCrumbs\nTea and Sympathy'}, [wrong]:{at:ago(4, 11), text:'\n' + A.picText(hills, 'center') + '\n\nToo green. Mia agrees.', f:'opened'},
        'zf:winter':{at:ago(12, 16), fo:{F:[{id:'winter', name:'Winter market'}], B:[], T:[], P:[fair, soup]}},
        [fair]:{at:ago(12, 16), f:'winter', text:head(1, 'Winter stall') + '\n\nOne table, two thermos flasks, no electricity.\n\n• ' + bold('gloves without fingers') + '\n• a lamp\n• ' + strike('the big oven') + '\n\nThey gave our place to the candle people. Next year.'},
        [soup]:{at:ago(12, 16), f:'winter', text:head(1, 'Soup for forty') + '\n\n' + table([['What', 'How much'], ['Onions', '4 kg'], ['Lentils', '3 kg'], ['Stock', '12 l']]) + '\n\nStart the evening before.'}});
    });

    /* ---- boards. make(name, o): lists = names (* = finished), cards = [title, list number, more] ---- */
    const L0 = [], who = p => p.id, LCOL = ['#d0504a', '#4a89cf', '#5aa469', '#c9a227'];
    const label = (key, id, p) => seal(key, id + '/who', {n:p.n, b:author(p), c:p.c}, 'b1');
    let evN = 0;
    async function make(name, o) {
      const id = id22(), {raw, key:bk} = await newKey(), people = [ME, ...(o.people || [])], C = {}, rows = new Map(), at = NOW - 3e5;
      const put = async (iid, v) => { rows.set(iid, v); T.board_items.push({board_id:id, id:iid, body:await seal(bk, id + '/' + iid, v, 'b1'), deleted:false, updated_at:iso(at)}); };
      const labels = (o.labels || ['Urgent', 'Idea', 'Money', 'Waiting']).map((n, i) => ({id:'g' + i, n, c:LCOL[i % 4]}));
      await put('meta', {name, color:o.color, sym:o.sym, fo:o.fo || '', ...(o.atlas ? {k:'atlas'} : {}), labels, made:ago(30), by:ID, ...(o.meta || {})});
      const lists = (o.lists || ['To do', 'Doing', 'Done*']).map((n, i) => ({id:'l' + id8(), v:{name:n.replace('*', ''), pos:(i + 1) * 1024, done:n.endsWith('*') || undefined, sort:(o.sort || {})[i]}}));
      for (const l of lists) await put(l.id, l.v);
      let n = 0;
      for (const [title, li, x={}] of o.cards || []) {
        const cid = 'c' + id8(), made = ago(25 - n % 20, 9 + n % 8), done = !!lists[li].v.done || undefined, {mem, checks, talk, code, img, lb, ...more} = x; C[title] = cid; n++;
        const c = {title, list:lists[li].id, pos:n * 1024, made, inl:done ? ago(n % 9 + 1, 15) : made, by:ID, done, ...more};
        if (mem) c.mem = mem.map(who); if (lb) c.labels = lb.map(i => 'g' + i);
        if (checks) c.checks = [{id:'k' + id8(), name:'Steps', items:checks.map(s => ({id:'i' + id8(), t:s.replace(/^\+/, ''), ...(s[0] === '+' ? {d:1} : {})}))}];
        if (img) { const aid = id8(), big = picture(img, 960, 600), th = picture(img, 480, 300), type = /^data:([^;]+)/.exec(big)[1], u8 = Uint8Array.from(atob(big.split(',')[1]), z => z.charCodeAt(0)), P = 200000, parts = Math.ceil(u8.length / P);
          for (let i = 0; i < parts; i++) { const fid = 'f' + aid + '-' + i; T.board_items.push({board_id:id, id:fid, body:'b1r:' + await sealRaw(bk, id + '/' + fid, u8.subarray(i * P, (i + 1) * P)), deleted:false, updated_at:iso(at)}); }
          await put('a' + aid, {k:'img', n:img + (type === 'image/webp' ? '.webp' : '.jpg'), mt:type, sz:u8.length, ss:u8.length, parts, w:960, h:600, th, by:ID, at:made + 36e5, c:cid}); c.cimg = 'a' + aid; }
        if (code) await put('a' + id8(), {k:'code', n:code[0], code:code[1], lang:code[2], sz:code[1].length, ss:0, parts:0, by:ID, at:made + 72e5, c:cid});
        await put(cid, c); await put('n' + n, {c:cid});
        let j = 0; for (const [p, text] of talk || []) await put('m' + id8(), {c:cid, text, by:p.id, at:Math.min(NOW - 6e4 * (talk.length - j), made + 36e5 * (4 + 5 * j++))});
      }
      for (const [k, v] of o.rows ? o.rows(C) : []) await put(k, v);
      /* what happened: [who, kind, card, days ago, for me, more] */
      for (const [p, kind, card, d, forMe, x] of o.events || []) T.board_events.push({n:++evN, board_id:id, at:iso(ago(d, 10 + evN % 8, 5 * evN % 60)), actor:p.id, kind, card:C[card] || '', target:forMe ? [ID] : null, title_plain:'', body:await seal(bk, id + '/ev', {k:kind, c:C[card] || '', t:card, by:p.n, b:author(p), x:x || null, at:ago(d)}, 'b1')});
      T.boards.push({id, owner:ID, invite:'edit', mail_names:false, created_at:iso(ago(30)), updated_at:iso(at)});
      for (const p of people) T.board_members.push({board_id:id, uid:p.id, role:p === ME ? 'owner' : 'edit', state:'in', label:await label(bk, id, p), seal:p === ME ? await A.enc(raw) : '', mail_due:true, mail_done:'mine', mail_assign:true, joined_at:iso(ago(28))});
      /* this device has them already, as if they had been open before: the calendar and home read them from here */
      await A.kv('put', 'b:' + ID + ':' + id, {items:Object.fromEntries(T.board_items.filter(r => r.board_id === id).map(r => [r.id, {b:r.body, d:0, t:at}])), since:iso(at), ev:[]});
      const info = {id, raw, name, color:o.color, sym:o.sym, role:'owner', own:true, cloud:1, invite:'edit', mailNames:false, mail:{due:true, done:'mine', assign:true}, n:people.length, fo:o.fo || '', ...(o.atlas ? {k:'atlas', ch:[...rows.keys()].filter(k => k[0] === 'q').map(k => k.slice(1)), hm:[...rows].filter(([k, v]) => k[0] === 'q' && v.hm).map(([k]) => k.slice(1))} : {})};
      L0.push(info); return {id, rows, cards:C};
    }

    await part('boards', async () => {
      await make('Street fair', {color:'#944d60', sym:'🎪', people:[MIA, TOM, ANA], lists:['Ideas', 'To do', 'Doing', 'Done*'], sort:{1:'due'}, meta:{pon:true, pdef:'1'}, cards:[
        ['A lantern walk at dusk', 0, {lb:[1], by:MIA.id, talk:[[MIA, 'Paper lanterns are cheap and children love them.'], [TOM, 'I am a child in this respect.']]}],
        ['Swap table for books', 0, {lb:[1]}],
        ['Ask the council for the street permit', 1, {prio:4, due:ahead(1, 12), rem:180, mem:[ME], lb:[0], pts:'3', desc:'They need [a map](https://www.openstreetmap.org/) with the stalls on it, and a phone number for the day.', checks:['+find the form', '+draw the map', 'get two signatures', 'send it'], talk:[[MIA, '@Robin they close at noon on Fridays!']]}],
        ['Borrow twelve tables', 1, {due:ahead(6), mem:[TOM], pts:'2', prio:2}],
        ['Book the brass band', 1, {due:ahead(9, 18), mem:[ANA], prio:3, lb:[2]}],
        ['Poster', 2, {mem:[MIA, ME], start:ago(4), due:ahead(3), pts:'5', img:'hills', prio:3, desc:'Big type, one picture, the date twice.', checks:['+sketch', '+colours', 'print fifty'], talk:[[MIA, 'Second version is up. The sun is bigger. Colours are from [this wheel](https://en.wikipedia.org/wiki/Color_wheel).'], [ME, 'The sun is perfect. Print it.']]}],
        ['Stall list', 2, {mem:[ANA], pts:'2', code:['stalls.csv', 'stall,who,table\nbread,Robin,1\nlemonade,Ana,2\nbooks,Tom,3', 'csv']}],
        ['Pick a date', 3, {mem:[ME], pts:'1'}], ['Tell the neighbours', 3, {mem:[TOM], pts:'2'}], ['Find a rain plan', 3, {mem:[MIA], pts:'3'}]],
        events:[[MIA, 'add', 'Poster', 6, false, {l:'To do'}], [TOM, 'move', 'Tell the neighbours', 2, false, {from:'Doing', to:'Done'}], [TOM, 'done', 'Tell the neighbours', 2, true], [MIA, 'assign', 'Poster', 1, true, {n:'Robin'}], [MIA, 'mention', 'Ask the council for the street permit', 0, true, {n:'Robin', text:'@Robin they close at noon on Fridays!'}]]});
      const old = await make('Food truck', {color:'#3aa9a3', sym:'🚚', lists:['Dreams', 'To do', 'Done*'], cards:[['Paint it harbour blue', 0], ['A name for the truck', 0], ['Ask what a permit costs', 1], ['Find out if any of us can park it', 1], ['Look at one, in the rain', 2]]});
      { const i = L0.findIndex(b => b.id === old.id); TRASH['zb:' + old.id] = {at:ago(2, 18), fo:{F:[], B:L0.splice(i, 1), T:[], P:[]}}; }
      await make('Flat repairs', {color:'#76763a', sym:'tool', lists:['Someday', 'This week', 'Done*'], cards:[['Paint the hallway', 0, {cover:'#94762e'}], ['New lamp for the desk', 0], ['Fix the dripping tap', 1, {due:ahead(2), prio:2}], ['Return the drill', 1, {due:ahead(0, 19), lb:[3]}], ['Squeaky door', 2], ['Curtains', 2]]});
      const trip = await make('Lisbon', {fo:'trips', color:'#c9a227', sym:'~sun', lists:['To book', 'Booked*'], cards:[['Tram day pass', 0], ['Table for Saturday', 0, {due:ahead(12)}], ['Flights', 1], ['Room with a view', 1, {img:'sea'}]]});
      Object.assign(F.f.X.find(f => f.id === 'trips'), {b:trip.id, td:1});
    });
    await part('trash', () => meta('ztrash', {d:TRASH}));

    await part('atlas', async () => {
      const cards = (done, open, d) => [...open.map((t, i) => [t, i ? 0 : 1, {mem:[ME], ...(d && !i ? {due:ahead(d)} : {})}]), ...done.map(t => [t, 2])], Q = {};
      const sq = async (k, name, color, done, open, d) => { const b = await make(name, {color, cards:cards(done, open, d)}), n = {d:done.length, t:done.length + open.length}; if (d) n.u = [ahead(d)]; Q[k] = {id:b.id, n}; };
      await sq('place', 'The place', '#3d6c99', ['Find it', 'Sign the lease', 'Get the keys', 'Clean everything'], ['Paint the walls', 'Hang the sign'], 5);
      await sq('kitchen', 'Kitchen', '#94583a', ['Oven', 'Sink', 'Shelves', 'Fridge'], []);
      await sq('seats', 'Tables and chairs', '#2e7a75', ['Collect the chairs', 'Sand the tables'], ['Oil the tables', 'Fix chair number seven', 'Cushions']);
      await sq('paper', 'Paperwork', '#56687a', [], []);
      await sq('permits', 'Permits', '#4d5894', ['Food licence', 'Fire safety'], ['Tables on the pavement'], 4);
      await sq('money', 'Money', '#4a7c50', ['Loan', 'Bank account', 'Till'], ['Insurance', 'Change for the first day'], 8);
      await sq('menu', 'Menu', '#c86a9f', ['Tasting', 'Choose five things', 'Coffee beans'], ['Print the menu'], 6);
      await sq('brand', 'Name and sign', '#704e8a', ['Name', 'Logo'], ['Paint the sign', 'Website'], 7);
      await sq('stall', 'Market stall', '#94762e', [], ['Weekend market stall idea', 'Ask for a spot']);
      await sq('van', 'Borrow a van', '#d9803a', ['Ask Tom'], ['Insurance for one day']);
      const q = (k, p, x, y, more) => ['q' + Q[k].id, {p:p ? Q[p].id : '', x, y, at:ago(20), ...more}], pic = picture('cup', 160, 100);
      const run = [['place', 'builder', 'pine'], ['paper', 'wizard', 'maple'], ['menu', 'cook', 'apple'], ['brand', 'artist', 'cherry']];
      await make('Open the café', {atlas:true, color:'#6897bb', lists:['To do', 'Doing', 'Done*'], cards:[['Set the opening date', 2], ['Tell everyone', 0]], rows:() => [
        ['g', {x:-92, y:0, ic:'☕', n:'Open the café', wv:1}],
        q('place', '', -560, 300, {ic:'🔑'}), q('paper', '', -190, 300, {ic:'🗂️', h:1, sh:'cloud'}), q('menu', '', 40, 300, {im:'f', ps:[Q.stall.id]}), q('brand', '', 240, 300, {ic:'🎨', wv:1, ps:[Q.stall.id]}),
        q('kitchen', 'place', -650, 574, {ic:'🍳', hm:1}), q('seats', 'place', -468, 574, {ic:'🪑'}), q('permits', 'paper', -282, 574, {ic:'📜'}), q('money', 'paper', -100, 574, {ic:'💶'}),
        ['q' + Q.stall.id, {m:1, x:480, y:0, ic:'🎪', at:ago(9)}], q('van', 'stall', 560, 300, {ic:'🚚'}),
        ...Object.values(Q).map(v => ['k' + v.id, v.n]), ['i' + Q.menu.id, {d:pic}],
        ['s' + id8(), {t:'Doors open Saturday at nine.\nBe there at six.', c:'#e3cf86', x:-420, y:20}], ['s' + id8(), {t:'The stall uses the same menu and the same sign', c:'#a9c3dc', x:700, y:30}],
        ['w', {who:run.map(([k, av, tr]) => ({id:Q[k].id, av, tr})), main:{av:'queen', tr:'oak'}, v:'rg'}]]});
    });
    await part('boards on this device', async () => { mine('boards', await A.enc(JSON.stringify(L0))); });

    await part('to-dos', async () => {
      const I = {}; let n = 0;
      const add = (s, t, more={}) => { const id = 'd' + ++n, {in:d, ...x} = more; I[id] = {id, t, s, made:ago(12 - n % 10, 9, n), day:d == null ? '' : A.dayKey(new Date(when(d))), ...x}; };
      add('cafe', 'Ring the sign painter', {in:0, time:'16:00', rem:true, urg:true}); add('cafe', 'Order flour, 25 kg', {in:1, time:'09:00', rem:true, lead:60}); add('cafe', 'Collect the menus from the printer', {in:3}); add('cafe', 'Choose the playlist', {in:5});
      add('home', 'Water the balcony', {in:0}); add('home', 'Birthday present for Tom', {in:4, rem:true, lead:1440}); add('home', 'Return the library books', {in:-1}); add('home', 'Defrost the freezer');
      add('run', 'Easy run, 6 km', {in:1}); add('run', 'Sign up for the harbour race', {in:9, urg:true}); add('run', 'New laces');
      add('home', 'Travel insurance', {in:6, f:'trips'}); add('home', 'Learn ten words of Portuguese', {in:14, f:'trips'}); add('home', 'Print the tickets', {in:20, f:'trips'});
      add('cafe', 'Yesterday\'s bank run', {in:-1, time:'10:00', rem:true, done:ago(1, 10, 30)});
      ['Pick up the keys', 'Buy light bulbs', 'Send the invoice', 'Call the insurance back', 'Bake for the tasting', 'Stretch, for once'].forEach((t, i) => add(['cafe', 'home', 'cafe', 'home', 'cafe', 'run'][i], t, {in:-i - 1, done:ago(i + 1, 17)}));
      await meta('ztodo', {v:1, made:ago(200), S:[{id:'home', n:'Home', c:'#7fa66f', i:'home'}, {id:'cafe', n:'Café', c:'#6897bb', i:'cup'}, {id:'run', n:'Running', c:'#c9a95c', i:'🏃'}], T:I, kb:41});
    });

    await part('goals', async () => {
      const Y = {}, now = new Date(NOW).getFullYear(); let n = 0;
      /* a goal: its words, or {t, e emoji, c comment, p percent, S:[subgoals, the first k of them done]} */
      const end = y => Math.min(+new Date(y, 11, 20, 10), NOW - 36e5), year = (y, done, open, T) => { const G = {}, t0 = Math.min(+new Date(y, 0, 1, 10), NOW - 864e5), step = Math.max(6e4, (end(y) - t0) / (done.length + 1)); let i = 0;
        for (const [x, d] of [...done.map(x => [x, 1]), ...open.map(x => [x, 0])]) { const id = 'g' + ++n, {S, k, ...g} = typeof x === 'string' ? {t:x} : x, at = t0 + n * 6e4; G[id] = {id, at, done:d ? Math.round(t0 + ++i * step) : 0, ...g}; if (S) G[id].S = Object.fromEntries(S.map((t, j) => ['s' + j, {id:'s' + j, t, at:at + j, done:d || j < k ? Math.round(Math.max(at, end(y) - (S.length - j) * 5 * 864e5)) : 0}])); } Y[y] = {G, T}; };
      year(now - 1, ['Run five kilometres #health', 'Bake bread every Sunday #kitchen', 'Tell Mia about the café idea #café'], ['Learn the whole song #fun'], {s:'-8.61,41.15', R:'-21.94,64.14*;-74.00,40.72*;-43.24,-22.90*', who:'fox'});
      year(now, [{t:'Find a place by the water #café', e:'🌊', c:'The old net shed. Tom knew the owner, and the light in the morning did the rest.'}, {t:'Run ten kilometres #health', e:'🏃'}, {t:'A lemon tart that does not crack #kitchen', e:'🍋'}, 'Swim in the sea in spring #health'],
        [{t:'Open the café #café', e:'☕', S:['Sign the lease', 'Paint the front door', 'A menu that fits on one page', 'Invite the whole street'], k:2}, {t:'Six days in Lisbon with no laptop #travel', e:'🧳'}, {t:'Read twenty books #reading', e:'📚', p:60, c:'Twelve so far. Ana says cookbooks count.'}, 'Learn one song on the piano, start to end #fun', 'Write to grandma each month'], {s:'-8.61,41.15', who:'cart'});
      year(now + 1, [], ['A second lemon tart, better than the first #kitchen', 'The harbour race with Ana #health'], {s:'-8.61,41.15', who:'duck'});
      await meta('zgoals', {v:1, Y, C:{health:{e:'💪'}, 'café':{e:'☕'}, kitchen:{e:'🥧'}, travel:{e:'✈️'}, reading:{e:'📖'}, fun:{e:'🎹'}}, L:{bg:'legal', f:'hand'}});
    });

    await part('letters', async () => {
      const cup = await image('sea');
      await meta('zinbox', {v:1, since:A.news - 2, made:ago(200), S:{fw:{r:ago(199)}}, L:{
        l1:{id:'l1', s:'Did you do it?', b:'Dear me,\n\nwhen you read this, the café is either open or it is a good story. Both are fine. I hope there is flour on your sleeves.\n\nBe kind to Tom about the chairs.', img:[], made:ago(180), at:ago(0, 7), see:true},
        l2:{id:'l2', s:'One year of Low Tide', b:'Did the lemon tart stay on the menu?', img:[cup], made:ago(3), at:when(365, 9), see:true},
        l3:{id:'l3', s:'', b:'Remember how nervous you were before the first race.', img:[], made:ago(20), at:when(45, 8), see:false}}});
    });

    await part('sharing', async () => {
      const share = async (owner, mode, text, m, k, more={}) => { const id = id22(), {raw, key:sk} = await newKey(), auth = Array(text.length).fill(author(owner));
        for (const [p, words] of more.by || []) { const i = text.indexOf(words); if (i >= 0) auth.fill(author(p), i, i + words.length); }
        T.shares.push({id, owner:owner.id, mode, ver:3, burn:false, expires_at:mode === 'public' ? iso(when(7)) : null, created_at:iso(ago(2)), updated_at:iso(ago(0, 10, 20)), okey:k ? await A.enc(JSON.stringify({k, raw})) : '',
          body:await seal(sk, id, {f:1, text, meta:m, auth:A.rle(auth), names:Object.fromEntries([ME, MIA, TOM].map(p => [author(p), p.n])), last:{b:author(more.last || owner), t:ago(0, 10, 20)}, xo:1}, 'p1')});
        for (const p of more.people || []) T.share_people.push({share_id:id, uid:p.id, state:'in', joined_at:iso(ago(2)), seen_at:iso(ago(0, 10)), label:await seal(sk, id, {n:p.n, b:author(p)}, 'p1')});
        return {id, raw}; };
      const text = async k => decodePage[k], decodePage = {[K.party]:'Opening party, Saturday at six.\n\nMia: I can do lights and the playlist.\nTom: I bring the long table and the good glasses.\n\nWho else should come? Add names here:\n• Ana\n• the neighbours\n• the man with the drill', [K.pack]:'Lisbon, six days, one small bag.\n\n• good shoes\n• raincoat, sadly\n• notebook, two pens\n• charger\n• the book Ana lent me\n• ' + strike('the big camera') + ' the small one'};
      await share(ME, 'colab', await text(K.party), {kind:'scratch', day:'', time:'', title:'Opening party'}, K.party, {people:[MIA, TOM], last:MIA, by:[[MIA, 'Mia: I can do lights and the playlist.'], [TOM, 'Tom: I bring the long table and the good glasses.'], [MIA, '• the man with the drill']]});
      await share(ME, 'public', await text(K.pack), {kind:'scratch', day:'', time:'', title:'Packing list'}, K.pack);
      /* and one that somebody shared with me */
      const m = {kind:'scratch', day:'', time:'', title:'Recipe swap'}, got = await share(MIA, 'colab', '# Recipe swap\n\nOne recipe each, no secrets.\n\nMia: grandmother\'s plum cake\nTom: toast, but good toast\nRobin: lemon tart', m, null, {people:[ME, TOM]});
      await meta('zshared', {list:[{...got, title:'Recipe swap', mode:'colab', meta:m, at:ago(3)}]});
    });

    await part('connected apps', async () => T.mcp_grants.push({id:'demo-app', kind:'oauth', client_name:'An AI app', client_host:'example.com', can_write:true, created_at:iso(ago(12)), last_used_at:iso(ago(1, 14)), token_expires:iso(when(5)), refresh_expires:iso(when(50))}));
    await part('packages', async () => A.gset('packages:' + ID, await Promise.all(['weekly-review', 'writing-prompts', 'alarm-clock'].map(async p => ({p:await (await fetch('/packages/' + p + '/fournal.json')).json(), origin:'bundled', publisher:'@fournal'})))));
    await part('folders', async () => meta('zfolders', F));
    /* this device knows every page already, as one does after a day of use: home is there at once */
    await part('pages on this device', async () => { for (const r of [...T.entries, ...T.shorts]) { const k = r.day || r.id, t = Date.parse(r.updated_at); if (r.day || /^[xz]/.test(k)) mine('e:' + k, {c:r.body, t, s:t}); } });
    await part('settings', async () => {
      mine('name', ME.n); mine('nameasked', true); mine('homeparts', 'DAILY SCRATCH/T0D0 BOARDS/CAPSULE'); mine('bme', await A.enc(JSON.stringify({c:ME.c, i:'', p:'', set:1})));
      A.gset('welcomed:' + ID, true); A.gset('encrypted:' + ID, true); A.gset('migrated:' + ID, true); A.gset('news', A.news); A.gset('lockasked', true);
      for (let i = 0; i < 7; i++) A.gset('time:' + A.dayKey(new Date(when(-i))), {w:900 + i * 311 % 1700, s:3000 + i * 733 % 2600}); /* /timeme */
    });
    return T;
  }

  /* ---------- the cloud, as far as this page needs one: a few tables in memory that answer like Supabase ---------- */
  function server(T, me) {
    const KEY = {entries:['day'], shorts:['id'], settings:['user_id'], boards:['id'], board_members:['board_id', 'uid'], board_items:['board_id', 'id'], board_events:['n'], shares:['id'], share_people:['share_id', 'uid'], share_log:['n'], mcp_grants:['id']};
    const user = {id:ID, aud:'authenticated', role:'authenticated', email:me.email, email_confirmed_at:iso(ago(200)), app_metadata:{provider:'email'}, user_metadata:{...me.meta}, created_at:iso(ago(200))};
    const now = () => iso(Date.now()), copy = o => JSON.parse(JSON.stringify(o)); let n = 1e6;
    const like = p => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[*%]/g, '.*') + '$');
    const num = (a, b) => /^\d{4}-\d\d-\d\dT/.test(b) ? Date.parse(a) - Date.parse(b) : isNaN(+b) || isNaN(+a) ? (a < b ? -1 : a > b ? 1 : 0) : a - b;
    const OPS = {eq:(a, v) => String(a) === v, gt:(a, v) => num(a, v) > 0, gte:(a, v) => num(a, v) >= 0, lt:(a, v) => num(a, v) < 0, lte:(a, v) => num(a, v) <= 0, like:(a, v) => like(v).test(a), is:(a, v) => String(a ?? null) === v,
      in:(a, v) => v.slice(1, -1).split(',').map(x => x.replace(/^"|"$/g, '')).includes(String(a))};
    const test = (a, x) => { let m = /^(not\.)?([a-z]+)\.([^]*)$/.exec(x), op = m && (m[2] === 'neq' ? OPS.eq : OPS[m[2]]); return !op || op(a, m[3]) !== (!!m[1] !== (m[2] === 'neq')); };
    const size = (t, f) => T[t].filter(f || (() => true)).reduce((s, r) => s + JSON.stringify(r).length, 0);
    const member = (b, u) => T.board_members.find(m => m.board_id === b && m.uid === u), mine = s => T.shares.find(x => x.id === s && x.owner === ID);
    const RPC = {
      board_mine:() => T.board_members.filter(m => m.uid === ID && m.state === 'in').map(m => { const b = T.boards.find(x => x.id === m.board_id) || {}; return {id:m.board_id, role:m.role, seal:m.seal, invite:b.invite, mail_names:b.mail_names, mail_due:m.mail_due, mail_done:m.mail_done, mail_assign:m.mail_assign, n:T.board_members.filter(x => x.board_id === m.board_id && x.state === 'in').length}; }),
      board_create:a => { if (T.boards.some(b => b.id === a.p_id)) return true; T.boards.push({id:a.p_id, owner:ID, invite:'edit', mail_names:false, created_at:now(), updated_at:now()}); T.board_members.push({board_id:a.p_id, uid:ID, role:'owner', state:'in', label:a.p_label, seal:a.p_seal, mail_due:true, mail_done:'mine', mail_assign:true, joined_at:now()}); return true; },
      board_people:a => T.board_members.filter(m => m.board_id === a.p_id).map(m => ({uid:m.uid, role:m.role, state:m.state, label:m.label, joined:m.joined_at})),
      board_me:a => { const m = member(a.p_id, ID); if (!m) return false; if (a.p_label != null) m.label = a.p_label; if (a.p_due != null) m.mail_due = a.p_due; if (a.p_done != null) m.mail_done = a.p_done; if (a.p_assign != null) m.mail_assign = a.p_assign; return true; },
      board_set_member:a => { const m = member(a.p_id, a.p_uid); if (m) { if (a.p_role) m.role = a.p_role; if (a.p_state) m.state = a.p_state; } return !!m; },
      board_leave:a => { T.board_members = T.board_members.filter(m => m.board_id !== a.p_id || m.uid !== ID); return true; },
      board_due_set:() => true, storage_fits:() => true,
      storage_mine:() => ({limit:26214400, pages:size('entries') + size('shorts', r => r.id[0] === 'x'), history:size('shorts', r => r.id[0] === 'v'), pictures:size('shorts', r => r.id[0] === 'i'), boards:size('board_items') + size('board_events'), shared:size('shares'), other:size('shorts', r => r.id[0] === 'z')}),
      share_open:a => { const s = T.shares.find(x => x.id === a.p_id); return s ? {mode:s.mode, body:s.body, ver:s.ver, mine:s.owner === ID, at:s.updated_at, expires:s.expires_at} : null; },
      share_save:a => { const s = T.shares.find(x => x.id === a.p_id); if (!s) return {ok:false, err:'gone'}; if (s.ver !== a.p_ver) return {ok:false, ver:s.ver, body:s.body, mode:s.mode}; Object.assign(s, {body:a.p_body, ver:s.ver + 1, updated_at:now()}); return {ok:true, ver:s.ver, mode:s.mode}; },
      share_people_mine:() => T.share_people.filter(p => mine(p.share_id)).map(p => ({id:p.share_id, uid:p.uid, label:p.label, state:p.state, joined:p.joined_at, seen:p.seen_at})),
      share_check:a => Object.fromEntries((a.p_ids || []).map(i => [i, (T.shares.find(s => s.id === i) || {mode:'gone'}).mode])),
      share_label:a => { const p = T.share_people.find(x => x.share_id === a.p_id && x.uid === ID); if (p) p.label = a.p_label; return !!p; },
      share_leave:a => { T.share_people = T.share_people.filter(x => x.share_id !== a.p_id || x.uid !== ID); return true; },
      share_set_person:a => { const p = T.share_people.find(x => x.share_id === a.p_id && x.uid === a.p_uid); if (p) p.state = a.p_out ? 'out' : 'in'; return !!p; },
      share_log_add:a => { T.share_log.push({n:++n, share_id:a.p_id, blob:a.p_blob}); return true; },
      share_log_get:a => T.share_log.filter(l => l.share_id === a.p_id && l.n > (a.p_after || 0)).map(l => ({n:l.n, blob:l.blob})),
    };
    const session = () => { const p = o => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''), exp = Math.floor(Date.now() / 1000) + 30 * 86400; return {access_token:p({alg:'HS256', typ:'JWT'}) + '.' + p({sub:ID, exp}) + '.demo', token_type:'bearer', expires_in:30 * 86400, expires_at:exp, refresh_token:'demo', user}; };
    function rest(name, method, q, body, prefer, one) {
      let t = T[name]; const keys = KEY[name]; if (!t) return [404, {code:'PGRST205', message:'Could not find the table in the schema cache'}];
      let rows, status = 200;
      const cut = (q.get('select') || '*').split(',');
      const special = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']), hits = () => t.filter(r => [...q].every(([k, v]) => special.has(k) || test(r[k], v)));
      if (method === 'POST') {
        status = 201; rows = [];
        for (const x of [].concat(body)) {
          const r = {...(name === 'share_log' || name === 'board_events' ? {n:++n} : {}), ...(name === 'board_events' ? {at:now(), actor:ID} : {}), ...(name === 'shares' ? {owner:ID, ver:1, created_at:now(), updated_at:now(), burn:false, expires_at:null} : {}), ...x}; if (name === 'board_items') r.updated_at = now();
          const old = t.find(o => keys.every(k => o[k] === r[k]));
          if (old) { if (/ignore-duplicates/.test(prefer)) continue; if (!/merge-duplicates/.test(prefer)) return [409, {code:'23505', message:'duplicate key'}]; Object.assign(old, x, name === 'board_items' ? {updated_at:r.updated_at} : {}); rows.push(old); } else { t.push(r); rows.push(r); }
          if (name === 'shares' && !old) me.say('In the demo a link works only for looking at how sharing is done: nobody else can open it.');
        }
      } else if (method === 'PATCH') { rows = hits(); for (const r of rows) Object.assign(r, body); }
      else if (method === 'DELETE') { rows = hits(); const S = new Set(rows); T[name] = t.filter(r => !S.has(r));
        if (name === 'boards') for (const k of ['board_items', 'board_members', 'board_events']) T[k] = T[k].filter(x => !rows.some(b => b.id === x.board_id)); if (name === 'shares') T.share_people = T.share_people.filter(x => !rows.some(s => s.id === x.share_id)); }
      else {
        rows = hits(); const [by, dir] = (q.get('order') || '').split('.'); if (by) rows.sort((a, b) => num(a[by], String(b[by])) * (dir === 'desc' ? -1 : 1));
        const from = +q.get('offset') || 0; rows = rows.slice(from, from + Math.min(+q.get('limit') || 1000, 1000));
      }
      if (method !== 'GET' && !/return=representation/.test(prefer)) return [method === 'POST' ? 201 : 204, null];
      if (cut[0] !== '*') rows = rows.map(r => Object.fromEntries(cut.map(c => [c, r[c]])));
      return one ? rows.length ? [status, copy(rows[0])] : [406, {code:'PGRST116', message:'no rows'}] : [status, copy(rows)];
    }
    async function answer(input, o={}) {
      const rq = new Request(input, o), u = new URL(rq.url), p = u.pathname, raw = rq.method === 'GET' || rq.method === 'HEAD' ? '' : await rq.text(), body = raw ? JSON.parse(raw) : {};
      if (p.startsWith('/rest/v1/rpc/')) { const f = RPC[p.slice(13)]; return f ? [200, f(body) ?? null] : [404, {code:'PGRST202', message:'Could not find the function'}]; }
      if (p.startsWith('/rest/v1/')) return rest(p.slice(9), rq.method, u.searchParams, body, rq.headers.get('prefer') || '', (rq.headers.get('accept') || '').includes('pgrst.object'));
      if (p === '/auth/v1/token') return body.refresh_token || (body.email === me.email && body.password === me.password) ? [200, session()] : [400, {code:'invalid_credentials', error_code:'invalid_credentials', msg:'Invalid login credentials'}];
      if (p === '/auth/v1/user') { if (rq.method === 'PUT') Object.assign(user.user_metadata, body.data || {}); return [200, copy(user)]; }
      if (p === '/auth/v1/logout') return [204, null];
      return [404, {message:'not in the demo'}];
    }
    /* the live line between devices: there is nobody at the other end */
    class Line { constructor(url) { this.url = url; this.readyState = 0; } send() {} close() { this.readyState = 3; } addEventListener() {} removeEventListener() {} }
    Object.assign(Line, {CONNECTING:0, OPEN:1, CLOSING:2, CLOSED:3});
    return {realtime:{transport:Line}, global:{fetch:async (i, o) => { const [status, data] = await answer(i, o); return new Response(status === 204 ? null : data === null && status === 201 ? '' : JSON.stringify(data), {status, headers:{'content-type':'application/json'}}); }}};
  }
  const api = {ID, UPTO, fill, server, failed, news:0}; /* news: the newest feature in this version, for the test */
  return api;
})();
