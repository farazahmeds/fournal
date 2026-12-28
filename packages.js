/* Package files are data. Only this host implements actions. */
const Packages = (() => {
  const get = id => document.getElementById('pkg' + id);
  const dialog = document.getElementById('packages');
  const search = get('Search'), filter = get('Filter'), code = get('Code');
  const list = get('List'), status = message => get(runner.open ? 'Feedback' : 'Status').textContent = message;
  let key, catalog = [], preview, generation = 0, audio;
  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  // Each action owns its schema and UI. Manifests never supply executable code.
  const textOK = (s, max) => typeof s === 'string' && s.trim() && s.length <= max &&
    !/[\p{Cc}\p{Cf}]/u.test(s);
  const actions = new Map([
    ['alarm', {
      name:'Alarm', fields:['message','time'],
      valid:p => textOK(p.message,120) && textOK(p.time,5) && timePattern.test(p.time),
      summary:p => p.time + ' · ' + p.message,
      mount:alarmControls
    }],
    ['prompt', {
      name:'Prompt', fields:['choices'],
      valid:p => Array.isArray(p.choices) && p.choices.length > 0 && p.choices.length <= 100 &&
        p.choices.every(s => textOK(s,400)),
      summary:p => p.choices.length + ' prompts · ' + p.choices[0],
      mount(card, controls, {p}) {
        let index = Math.floor(Math.random() * p.choices.length);
        const output = copyBox(card, controls, p.choices[index]);
        if (p.choices.length > 1) button(controls, 'Another prompt', () => {
          index = (index + 1 + Math.floor(Math.random() * (p.choices.length - 1))) % p.choices.length;
          output.value = p.choices[index];
        });
      }
    }],
    ['template', {
      name:'Template', fields:['text'],
      valid:p => typeof p.text === 'string' && textOK(p.text.replace(/\n/g,' '),4000),
      summary:p => p.text.split('\n')[0],
      mount(card, controls, {p}) {
        copyBox(card, controls, p.text.replaceAll('{{date}}', new Date().toLocaleDateString()));
      }
    }]
  ]);
  for (const [id, action] of actions) get('Type').add(new Option(action.name, id));
  function copyBox(card, controls, value) {
    const output = node(card, 'textarea');
    output.setAttribute('aria-label','Package output');
    output.readOnly = true;
    output.value = value;
    button(controls, 'Copy', async () => {
      try {
        await navigator.clipboard.writeText(output.value);
        status('Copied. Paste into your journal when ready.');
      } catch {
        output.select();
        status('Use your device’s Copy command.');
      }
    }, true);
    return output;
  }
  function validate(p) {
    const type = actions.get(p?.action);
    const fields = ['api','id','name','description','version','action'];
    if (!type || p.api !== 1 || !textOK(p.name,60) || !textOK(p.description,240) ||
        !textOK(p.id,48) || !/^[a-z][a-z0-9-]*$/.test(p.id) ||
        !textOK(p.version,24) || !/^\d+\.\d+\.\d+$/.test(p.version) ||
        Object.keys(p).some(k => !fields.includes(k) && !type.fields.includes(k)) ||
        !type.valid(p) || new Blob([JSON.stringify(p)]).size > 8192)
      throw Error('Invalid package. Check the fields against an example of the same type.');
    return p;
  }
  // Avoid parsing every installed manifest on each timer tick and menu redraw.
  let nextAlarm = 0;
  function schedule(items) {
    nextAlarm = items.reduce((next,x) => x.at ? Math.min(next,x.at) : next, Infinity);
  }
  window.addEventListener('storage',event => {
    if (key && (event.key === key || event.key === null)) nextAlarm = 0;
  });
  function read() {
    return JSON.parse(localStorage.getItem(key) || '[]');
  }
  function save(items) {
    localStorage.setItem(key, JSON.stringify(items));
    schedule(items);
    if (dialog.open) render();
    if (runner.open) launch(running);
  }
  function run(fn) {
    try { fn(); } catch (error) { status(error.message); }
  }
  function node(parent, tag, text, className) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    parent.append(el);
    return el;
  }
  function button(parent, label, fn, primary) {
    const b = node(parent, 'button', label, primary ? 'primary' : '');
    b.onclick = () => run(fn);
  }
  function edit(p) {
    code.value = JSON.stringify(p, null, 2);
    get('Build').open = true;
    code.focus();
  }
  function arm(id, time) {
    if (!timePattern.test(time)) throw Error('Choose a valid time.');
    const next = new Date();
    const [hour, minute] = time.split(':').map(Number);
    next.setHours(hour, minute, 0, 0);
    if (next <= Date.now()) next.setDate(next.getDate() + 1);
    try {
      audio ||= new AudioContext();
      audio.resume().catch(() => {});
    } catch {}
    save(read().map(x => x.p.id === id ? {...x, at:+next} : x));
    status('Alarm set for ' + next.toLocaleString());
  }
  function alarmControls(card, actions, active) {
    const p = active.p;
    const input = node(actions, 'input');
    input.type = 'time';
    input.setAttribute('aria-label', 'Alarm time');
    input.value = active.at ? new Date(active.at).toTimeString().slice(0,5) : p.time;
    button(actions, 'Set alarm', () => arm(p.id, input.value), true);
    if (active.at) button(actions, 'Cancel alarm', () => {
      save(read().map(x => x.p.id === p.id ? {...x, at:null} : x));
      status('Alarm cancelled.');
    });
    if (active.at) node(card, 'small', 'Next alarm · ' + new Date(active.at).toLocaleString());
    node(card, 'small', 'Keep Fournal open and unlocked. Sleeping tabs can delay alarms. Sound depends on browser settings.');
  }
  const runner = get('Runner'), body = get('Body');
  let running = '', selection;
  function launch(id = '') {
    if (!key) return;
    const editor = document.getElementById('ta');
    if (!runner.open && !dialog.open && document.activeElement === editor)
      selection = [editor.selectionStart, editor.selectionEnd, editor.selectionDirection];
    running = id;
    body.replaceChildren();
    get('Feedback').textContent = '';
    get('Back').hidden = !id;
    const items = read();
    const item = items.find(x => x.p.id === id);
    get('Heading').textContent = item ? item.p.name : 'Installed Plugins';
    if (item) {
      const {p} = item;
      node(body,'p',p.action === 'alarm' ? 'Alarm message · ' + p.message : p.description);
      actions.get(p.action).mount(body,node(body,'div','','row'),item);
    } else {
      if (id) node(body,'p','This plugin is no longer installed.');
      if (!items.length) node(body,'p','Install your first plugin in Package Manager.');
      for (const {p} of items) {
        button(body,p.name,() => launch(p.id));
        node(body,'small',p.id + ' · ' + p.description);
      }
      button(body,'Package Manager',() => {
        runner.close();
        if (!dialog.open) open();
      },true);
    }
    if (!runner.open) runner.showModal();
    runner.scrollTop = 0;
    (body.querySelector('input,button') || get('Done')).focus({preventScroll:true});
  }
  get('Launcher').onmousedown = e => e.preventDefault();
  get('Launcher').onclick = get('Back').onclick = get('Installed').onclick = () => launch();
  get('Done').onclick = () => runner.close();
  runner.onclose = () => {
    if (runner.open) return;
    const editor = document.getElementById('ta');
    if (selection && document.activeElement === editor) editor.setSelectionRange(...selection);
    selection = null;
    running = '';
    body.replaceChildren();
    get('Feedback').textContent = '';
    get('Heading').textContent = '';
  };
  let page = 0;
  function resetFilters() {
    page = 0;
    search.value = get('Type').value = '';
    filter.value = 'All';
  }
  function render() {
    const collections = sites();
    showSites(collections);
    const installed = new Map(read().map(item => [item.p.id,item]));
    const options = [...catalog];
    const reserved = new Set(catalog.map(row => row.p.id));
    for (const {origin, packages} of collections) {
      for (const p of packages) options.push({p,origin,source:'Personal',publisher:'GitHub · ' + origin});
    }
    if (preview) options.unshift(preview);
    const matched = new Set();
    const rows = options.map(option => {
      const item = installed.get(option.p.id);
      if (!item) return option.origin !== 'bundled' && reserved.has(option.p.id)
        ? {...option,conflict:true} : option;
      // The catalog's publisher handle may change, so a bundled install is known by its origin.
      // Migrate old bundled installs (no origin) only when they carry a handle and the snapshot matches.
      const bundled = option.origin === 'bundled';
      const legacy = !item.origin && bundled &&
        /^@/.test(item.publisher || '') && JSON.stringify(item.p) === JSON.stringify(option.p);
      if (!legacy && (!item.origin || item.origin !== option.origin || (!bundled && item.publisher !== option.publisher)))
        return {...option, conflict:true};
      matched.add(item.p.id);
      const update = newer(option.p.version,item.p.version) && option.p.action === item.p.action;
      return {...option,p:item.p,active:item,update:update ? option.p : null};
    });
    for (const active of installed.values()) {
      if (!matched.has(active.p.id)) rows.push({...active,active,source:'Personal'});
    }
    const query = search.value.trim().toLowerCase();
    const results = rows.filter(({p,source,publisher,active,update}) => {
      if (filter.value === 'Installed' ? !active : filter.value === 'Updates' ? !update :
          !['All',source].includes(filter.value)) return false;
      if (get('Type').value && get('Type').value !== p.action) return false;
      return [p.name,p.id,p.description,publisher,source,p.action].join(' ').toLowerCase().includes(query);
    });
    const pages = get('Pages'), size = 12;
    pages.replaceChildren();
    list.replaceChildren();
    page = Math.min(page,Math.max(0,Math.ceil(results.length / size)-1));
    for (const row of results.slice(page * size,(page+1)*size)) cardFor(row);
    if (results.length > size) {
      const move = delta => { page += delta; render(); dialog.scrollTop = 0; };
      if (page) button(pages,'Previous',() => move(-1));
      node(pages,'small','Page ' + (page+1) + ' of ' + Math.ceil(results.length / size));
      if ((page+1)*size < results.length) button(pages,'Next',() => move(1));
    }
    if (!results.length) node(list,'p',query ? 'No matching packages.' :
      filter.value === 'Community' ? 'No community packages yet.' :
      filter.value === 'Updates' ? 'No updates in the current catalogs.' : 'No packages here yet.');
  }
  function cardFor(row) {
    const {p, source, publisher, active, update, origin} = row;
    const type = actions.get(p.action);
    const card = node(list, 'article');
    const head = node(card, 'div', '', 'row');
    node(head, 'strong', p.name, 'grow');
    node(head, 'b', source);
    node(card, 'small', [publisher, p.id, 'v' + p.version, active && 'Installed'].filter(Boolean).join(' · '));
    node(card, 'p', p.description);
    node(card, 'small', type.name + ' · ' + type.summary(p));
    if (update) {
      const panel = node(card,'details');
      node(panel,'summary','Review update · v' + p.version + ' → v' + update.version);
      node(panel,'pre',JSON.stringify(update,null,2));
      button(panel,'Apply update',() => {
        const items = read();
        const current = items.find(x => x.p.id === p.id);
        if (!current || current.origin !== origin || current.p.version !== p.version)
          throw Error('Installation changed. Reopen Package Manager.');
        current.p = update;
        save(items);
        status(update.name + ' updated to v' + update.version);
      },true);
    }
    const controls = node(card,'div','','row');
    if (active) {
      button(controls,'Open',() => launch(p.id),true);
      button(controls,'Remove',() => {
        save(read().filter(x => x.p.id !== p.id));
        status(p.name + ' removed.' + (active.at ? ' Alarm cancelled.' : ''));
      });
    } else if (row.conflict) {
      node(card,'small','ID reserved by another source. Edit a copy with a different ID.');
    } else {
      button(controls,'Install',() => {
        const items = read();
        if (items.some(x => x.p.id === p.id)) throw Error('Already installed.');
        save([...items,{p,publisher,origin}]);
        if (row === preview) { preview = null; render(); }
        status(p.name + ' installed on this device.');
      },true);
      if (row === preview) button(controls,'Discard',() => { preview = null; render(); status(''); });
    }
    button(controls,'Edit a copy',() => edit({...p,id:p.id.slice(0,43) + '-copy'}));
  }
  function review(data, publisher) {
    const p = validate(data);
    if ([...catalog, ...read()].some(x => x.p.id === p.id))
      throw Error('That ID is already in use. Edit a copy with a unique ID.');
    preview = {p, source:'Personal', publisher};
    resetFilters();
    get('Build').open = get('Import').open = false;
    render();
    status('Review this personal package before installing.');
  }
  // Site identity is the full GitHub location, including ref and folder.
  function github(url) {
    const match = /^https:\/\/github\.com\/([\w-]+)\/([\w.-]+?)(?:\.git)?(?:\/tree\/([\w.-]+)\/([\w./-]+?))?\/?$/.exec(url.trim());
    if (!match) throw Error('Enter a public HTTPS GitHub repository or folder URL.');
    const [,owner,repo,ref='HEAD',folder] = match;
    const path = [owner,repo,ref,...(folder ? folder.split('/') : [])];
    if (path.some(part => !part || /^\.+$/.test(part))) throw Error('Invalid GitHub path.');
    return path.join('/');
  }
  async function download(url, file, limit) {
    const response = await fetch('https://raw.githubusercontent.com/' + github(url) + '/' + file, {
      credentials:'omit', referrerPolicy:'no-referrer', redirect:'error', signal:AbortSignal.timeout(12000)
    });
    if (!response.ok) throw Error('Cannot read ' + file + '. Check the public URL.');
    const reader = response.body.getReader(), decoder = new TextDecoder();
    let size = 0, text = '';
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        throw Error(file + ' is too large.');
      }
      text += decoder.decode(value, {stream:true});
    }
    return JSON.parse(text + decoder.decode());
  }
  function parseSite(site) {
    if (site?.format !== 1 || !Array.isArray(site.packages) || !site.packages.length ||
        site.packages.length > 500) throw Error('Expected a format 1 site with 1–500 packages.');
    const packages = site.packages.map(validate);
    if (new Set(packages.map(p => p.id)).size !== packages.length)
      throw Error('Duplicate package IDs in site.');
    return packages;
  }
  const sites = () => JSON.parse(localStorage.getItem(key + ':sites') || '[]');
  function saveSites(value) {
    localStorage.setItem(key + ':sites',JSON.stringify(value));
    resetFilters();
    render();
  }
  async function loadRemote(url, collection) {
    const request = ++generation;
    status('Reading from GitHub…');
    try {
      const origin = github(url);
      const data = await (collection ? download(url,'fournal-site.json',512*1024) :
        download(url,'fournal.json',8192));
      if (request !== generation || !dialog.open) return;
      if (!collection) return review(data, 'GitHub · ' + origin);
      const packages = parseSite(data);
      const previous = sites().filter(site => site.origin !== origin);
      saveSites([...previous,{origin,url,packages}]);
      get('SiteUrl').value = '';
      status('Site refreshed · ' + packages.length + ' packages. Use Updates to review newer versions.');
    } catch (error) {
      if (request === generation) status('Import failed. ' + error.message);
    }
  }
  function showSites(collections) {
    const box = get('Sources');
    box.replaceChildren();
    for (const site of collections) {
      const row = node(box,'div','','row');
      node(row,'small',site.origin + ' · ' + site.packages.length,'grow');
      button(row,'Check for updates',() => loadRemote(site.url,true));
      button(row,'Unfollow',() => {
        generation++;
        saveSites(sites().filter(s => s.origin !== site.origin));
        status('Unfollowed. Installed copies are still available.');
      });
    }
  }
  get('Follow').onclick = () => loadRemote(get('SiteUrl').value.trim(),true);
  get('Fetch').onclick = () => loadRemote(get('Url').value.trim(),false);
  function newer(a,b) {
    const parts = b.split('.');
    for (const [i,n] of a.split('.').entries()) {
      if (BigInt(n) !== BigInt(parts[i])) return BigInt(n) > BigInt(parts[i]);
    }
    return false;
  }
  get('Review').onclick = () => run(() => review(JSON.parse(code.value), 'Local draft'));
  get('Export').onclick = () => run(() => {
    const data = JSON.stringify(validate(JSON.parse(code.value)), null, 2);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([data], {type:'application/json'}));
    link.download = 'fournal.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
  search.oninput = filter.onchange = get('Type').onchange = () => { page = 0; run(render); };
  get('Close').onclick = () => dialog.close();
  dialog.onclose = () => { if (!dialog.open) generation++; };
  const tabs = [get('BrowseTab'), get('DocsTab')];
  const guide = get('Guide'), browse = get('Browse');
  const scroll = [0, 0];
  function switchTab(index, focus = true) {
    scroll[guide.hidden ? 0 : 1] = dialog.scrollTop;
    tabs.forEach((tab,i) => {
      tab.tabIndex = i === index ? 0 : -1;
      tab.setAttribute('aria-selected',String(i === index));
    });
    guide.hidden = index !== 1;
    browse.hidden = index !== 0;
    if (focus) tabs[index].focus({preventScroll:true});
    dialog.scrollTop = scroll[index];
  }
  tabs.forEach((tab,i) => tab.onclick = () => switchTab(i));
  get('Help').onclick = () => switchTab(1);
  get('ToEditor').onclick = () => {
    switchTab(0);
    get('Build').open = true;
    code.focus();
    code.scrollIntoView({block:'center'});
  };
  for (const example of guide.querySelectorAll('pre[data-example]')) {
    const copy = document.createElement('button');
    copy.textContent = 'Copy example';
    example.after(copy);
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(example.textContent);
        copy.textContent = 'Copied';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(example);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        copy.textContent = 'Selected · use Copy';
      }
      setTimeout(() => { copy.textContent = 'Copy example'; }, 2500);
    };
  }
  // Keep Fournal's global command shortcuts out of native dialog controls.
  for (const event of ['keydown','keypress','keyup']) window.addEventListener(event, e => {
    if (event === 'keydown' && tabs.includes(e.target) &&
        ['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) {
      e.preventDefault();
      switchTab(e.key === 'Home' ? 0 : e.key === 'End' ? 1 : 1-tabs.indexOf(e.target));
    }
    if (runner.open || dialog.open || document.querySelector('.pkgRing')) e.stopImmediatePropagation();
  }, true);

  async function open(id) {
    if (!key || dialog.open) return;
    resetFilters();
    if (id) return launch(id);
    get('Sites').open = get('Build').open = get('Import').open = false;
    list.replaceChildren();
    get('Sources').replaceChildren();
    switchTab(0,false);
    scroll.fill(0);
    dialog.showModal();
    dialog.scrollTop = 0;
    search.focus();
    const request = ++generation;
    get('Follow').disabled = get('Fetch').disabled = get('Review').disabled = true;
    status('Loading packages…');
    try {
      const load = async file => {
        const response = await fetch('packages/' + file);
        if (!response.ok) throw Error();
        return response.json();
      };
      const [entries,site] = await Promise.all([load('catalog.json'),load('fournal-site.json')]);
      const manifests = new Map(parseSite(site).map(p => [p.id,p]));
      const rows = entries.map(entry => {
        const p = manifests.get(entry.id);
        if (!p || !['Official','Community'].includes(entry.source) || !entry.publisher) throw Error();
        return {...entry,p,origin:'bundled',publisher:'@' + entry.publisher};
      });
      if (request !== generation) return;
      catalog = rows;
      if (!code.value && rows.length) code.value = JSON.stringify({...rows[0].p, id:'my-alarm'}, null, 2);
      status('');
    } catch {
      if (request !== generation) return;
      status('Catalog unavailable. Installed packages are still available.');
    }
    get('Follow').disabled = get('Fetch').disabled = get('Review').disabled = false;
    run(render);
  }
  function tick() {
    if (!key || nextAlarm > Date.now()) return;
    const items = read();
    const due = items.filter(x => x.at && x.at <= Date.now());
    if (!due.length) return schedule(items);
    for (const item of due) item.at = null;
    localStorage.setItem(key, JSON.stringify(items));
    schedule(items);
    if (runner.open && due.some(x => x.p.id === running)) launch(running);
    const message = due.map(x => x.p.name + ' · ' + x.p.message).join('\n');
    const ring = document.createElement('dialog');
    ring.className = 'pkgRing';
    node(ring, 'p', message);
    button(ring, 'Dismiss', () => ring.close(), true);
    ring.onclose = () => ring.remove();
    document.body.append(ring);
    ring.showModal();
    if (audio) for (const delay of [0, .35, .7]) {
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.connect(gain).connect(audio.destination);
      osc.frequency.value = 880;
      gain.gain.value = .08;
      osc.start(audio.currentTime + delay);
      osc.stop(audio.currentTime + delay + .2);
    }
  }
  setInterval(() => run(tick), 1000);
  function stop() {
    runner.close();
    dialog.close();
    document.querySelectorAll('.pkgRing').forEach(r => r.remove());
    key = preview = null;
    if (audio) audio.close().catch(() => {});
    audio = null;
    generation++;
    list.replaceChildren();
    get('Sources').replaceChildren();
    get('Sites').open = get('Build').open = get('Import').open = false;
    filter.value = 'All';
    code.value = get('SiteUrl').value = get('Url').value = search.value = '';
    status('');
  }
  function installed() {
    try { return key ? read().map(item => item.p) : []; }
    catch { return []; }
  }
  return {open, stop, installed, start(id) { nextAlarm = 0; key = 'fournal:packages:' + id; }};
})();
