// Siglum's BusyTeX worker and TeX Live 2026. Pin the release inventory, then
// check every asset (including cache hits) before executing or mounting it.
const service = 'https://packages.siglum.org/';
const base = service+'releases/tl2026-0cc2592f50103429/';
const digest = 'ad16c58e79097e14a148a913adadca9797f6228b7468426ad18b032193f79198';
const common = 'core fonts-misc dvips extra-maps fonts-lm-tfm fonts-cm l3 tex-generic graphics utils amsmath fonts-cmextra fonts-symbols bibtex hyperref tex-latex-misc babel extra';
export const extras = 'fonts-lm-type1 fonts-euler fonts-cyrillic cm-super tex-plain'.split(' ');
// Large font bundles stay as file markers. pdfTeX reads only the fonts a
// document uses, and those few files are fetched by byte range.
const deferred = ['cm-super','fonts-lm-type1','fonts-euler','fonts-cyrillic'];
// cm-super's T1 and TS1 maps are not in the prebuilt pdftex.map. Without them
// \usepackage[T1]{fontenc} asks for bitmap EC fonts, which cannot be made here.
const fontMaps = ['cm-super-t1.map','cm-super-ts1.map'];
// Packages that draw with PostScript \special commands, which pdfTeX ignores.
const postscript = /^(tree-dvips|pstricks|pst-[a-z0-9-]+|psfrag|pstcol|epsfig)$/;
const MB = 1024*1024;
// Font files a past build needed from a deferred bundle. Mounting them up front
// saves one pdfLaTeX rerun per font. Seeded with the T1 encodings.
const FONTS = 'fournal-tex-fonts';
function knownFonts() {
  try { return new Set(JSON.parse(localStorage.getItem(FONTS)) || []); } catch { return new Set(); }
}
function rememberFonts(names) {
  const all = knownFonts();
  for (const n of names) all.add(n);
  try { localStorage.setItem(FONTS, JSON.stringify([...all].slice(-60))); } catch {}
}

async function loader(signal) {
  const cache = await window.caches?.open('fournal-tex-v1').catch(()=>null);
  async function get(url, init, check, key=url) {
    signal.throwIfAborted();
    const hit = await cache?.match(key).catch(()=>null);
    const response = hit || await fetch(url, {signal, credentials:'omit', referrerPolicy:'no-referrer', ...init});
    if (!response.ok) throw Error('Download failed');
    const bytes = await response.arrayBuffer();
    if (!await check(bytes, response)) {
      await cache?.delete(key);
      throw Error('Integrity check failed');
    }
    if (!hit) await cache?.put(key, new Response(bytes)).catch(()=>{});
    return bytes;
  }
  async function sha(bytes) {
    const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    return Array.from(sum, b=>b.toString(16).padStart(2,'0')).join('');
  }
  const read = (path, hash)=>get(base+path, {}, async b=>await sha(b)===hash)
    .catch(e=>{ throw Error(e.message+' for '+path); });
  const {files} = JSON.parse(new TextDecoder().decode(await read('runtime.json', digest)));
  const file = path=>read(path, files[path].sha256);
  // Files inside a pinned bundle by byte range. The bundle URL is immutable and
  // the range comes from the verified file manifest; only the length is checked.
  file.range = (bundle, start, end)=>{
    const raw = files[bundle+'.raw'];
    if (!raw || !(start>=0 && end>start && end<=raw.size && end-start<=32*MB)) throw Error('Bad range for '+bundle);
    return get(base+bundle+'.raw', {headers:{Range:`bytes=${start}-${end-1}`}},
      b=>b.byteLength===end-start, base+bundle+'.raw?bytes='+start+'-'+end);
  };
  file.has = path=>Object.hasOwn(files, path);
  file.size = path=>files[path]?.size || 0;
  file.get = get;
  return file;
}

async function gunzip(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

// TeX Live package archives are .tar.xz. xzwasm runs in its own short-lived worker.
function xz(read) {
  let worker, url, lib, chain = Promise.resolve();
  async function run(bytes) {
    if (!worker) {
      lib = URL.createObjectURL(new Blob([await read('xzwasm.js')], {type:'text/javascript'}));
      url = URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(lib)});
        onmessage=async e=>{ try { postMessage(await new Response(new xzwasm.XzReadableStream(new Blob([e.data]).stream())).arrayBuffer()); }
          catch(err) { postMessage({error:String(err&&err.message||err)}); } };`], {type:'text/javascript'}));
      worker = new Worker(url);
    }
    return new Promise((resolve,reject)=>{
      worker.onmessage = ({data})=>data instanceof ArrayBuffer ? resolve(data) : reject(Error(data.error||'XZ failed'));
      worker.onerror = e=>reject(Error(e.message||'XZ failed'));
      worker.postMessage(bytes, [bytes]);
    });
  }
  return {
    // One archive at a time: the worker answers in order.
    run(bytes) { const p = chain.then(()=>run(bytes)); chain = p.catch(()=>{}); return p; },
    close() { worker?.terminate(); for (const u of [url, lib]) if (u) URL.revokeObjectURL(u); }
  };
}

function untar(bytes) {
  const data = new Uint8Array(bytes), text = new TextDecoder(), out = new Map();
  const str = (at,len)=>{ const s=data.subarray(at,at+len), z=s.indexOf(0); return text.decode(z<0?s:s.subarray(0,z)); };
  let at = 0, longName = null;
  while (at+512 <= data.length) {
    if (data.subarray(at,at+512).every(b=>b===0)) break;
    const size = parseInt(str(at+124,12).trim()||'0', 8) || 0, type = data[at+156];
    const prefix = str(at+345,155), name = longName || (prefix ? prefix+'/' : '')+str(at,100);
    longName = null;
    const body = data.subarray(at+512, at+512+size);
    if (type===76) longName = text.decode(body).replace(/\0.*$/s,'');    // GNU long name
    else if (type===0 || type===48) out.set(name, body.slice());
    at += 512 + Math.ceil(size/512)*512;
  }
  return out;
}

// Place a TeX Live package's runtime files in the texmf tree (no docs or sources).
function texmfFiles(tar, pkg) {
  const files = {};
  for (const [name, body] of tar) {
    const path = name.replace(/^\.?\/+/, '');
    if (path.split('/').some(p=>p==='..' || p==='') || /(^|\/)(doc|source)\//.test(path)) continue;
    if (path.startsWith('tlpkg/')) continue;
    let target;
    const i = path.indexOf('texmf-dist/');
    if (i>=0) target = '/texlive/'+path.slice(i);
    else if (/^(tex|fonts|bibtex|metapost|dvips|scripts)\//.test(path)) target = '/texlive/texmf-dist/'+path;
    else target = '/texlive/texmf-dist/tex/latex/'+pkg+'/'+path.split('/').pop();
    files[target] = body;
  }
  return files;
}

// Package (.sty) and class (.cls) files that TeX sources load.
function usedPackages(texts) {
  const names = new Set();
  for (const body of texts) {
    const text = body.replace(/(^|[^\\])%.*$/gm, '$1');
    for (const m of text.matchAll(/\\(usepackage|RequirePackage|RequirePackageWithOptions|documentclass|LoadClass|LoadClassWithOptions)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g))
      for (const n of m[2].split(',').map(n=>n.trim()))
        if (/^[A-Za-z0-9-]+$/.test(n)) names.add(n+(/class$/i.test(m[1]) || m[1]==='documentclass' ? '.cls' : '.sty'));
  }
  return names;
}

// Turn the end of a TeX log into one plain sentence, when we can.
function explain(log, missing) {
  const file = log.match(/! LaTeX Error: File [`'‘]([^'’]+)['’] not found/)?.[1];
  if (file) {
    const why = missing.get(file);
    if (why==='offline') return `Could not download ${file}. Check your connection and build again.`;
    if (why==='broken') return `Downloaded the package for ${file} but could not unpack it. Build again, or add ${file} to this folder as a page.`;
    if (why==='unknown') return `${file} is not part of TeX Live, so it cannot be downloaded. Add it to this folder as a page named ${file}, or remove it from the document.`;
    return `${file} was not found. Add it to this folder as a page named ${file}, or remove it from the document.`;
  }
  const font = log.match(/Font ([a-z0-9-]+) at \d+ not found/i)?.[1];
  if (font) return `The font ${font} is not available in this TeX Live, so pdfLaTeX could not finish. Try adding \\usepackage{lmodern}.`;
  return null;
}

export async function install(name) {
  if (!extras.includes(name)) throw Error('Unknown TeX bundle.');
  const read = await loader(AbortSignal.timeout(120000));
  await read(name+'.data.gz');
}

export async function compile({files, main, packages, signal, log}) {
  log('Loading TeX Live (first run about 45 MB)...');
  const read = await loader(signal);
  const engine = 'pdflatex';
  const names = new Set([...common.split(' '), 'fmt-pdflatex', ...packages.filter(n=>extras.includes(n))]);
  const lazy = deferred.filter(n=>!names.has(n));
  const used = usedPackages(files.values());
  for (const file of used) if (postscript.test(file.slice(0,-4)))
    log(`Note: ${file.slice(0,-4)} draws with PostScript, which pdfLaTeX ignores. The PDF will build without those drawings. For trees, tikz-qtree or forest work with pdfLaTeX.`);
  const manifestBytes = await read('file-manifest.json');
  const manifest = JSON.parse(new TextDecoder().decode(manifestBytes));
  // Deferred font files by name and by byte range.
  const fontPaths = new Map(), fontRanges = new Map();
  for (const [path, e] of Object.entries(manifest)) if (lazy.includes(e.bundle) && /\.(pfb|enc)$/.test(path)) {
    const name = path.slice(path.lastIndexOf('/')+1);
    if (!fontPaths.has(name)) fontPaths.set(name, e);
    fontRanges.set(e.bundle+':'+e.start+':'+e.end, name);
  }
  const preload = [...new Set(['cm-super-t1.enc','cm-super-ts1.enc', ...knownFonts()])].filter(n=>fontPaths.has(n));
  const [script, js, wasm, bundles, maps, fonts] = await Promise.all([
    read('worker.js'), read('wasm/busytex.js'), read('wasm/busytex.wasm'),
    Promise.all([...names].map(async name=>[name, await gunzip(await read(name+'.data.gz'))])),
    names.has('cm-super') ? [] : Promise.all(fontMaps.map(async name=>{
      const entry = manifest['/texlive/texmf-dist/fonts/map/dvips/cm-super/'+name];
      return entry ? [name, new Uint8Array(await read.range(entry.bundle, entry.start, entry.end))] : null;
    })),
    Promise.all(preload.map(name=>{
      const e = fontPaths.get(name);
      return read.range(e.bundle, e.start, e.end).then(b=>[name, new Uint8Array(b)], ()=>null);
    })),
  ]);
  const fontsUsed = new Set();
  const wasmModule = await WebAssembly.compile(wasm);
  signal.throwIfAborted();
  const url = bytes=>URL.createObjectURL(new Blob([bytes], {type:'text/javascript'}));
  const workerURL = url(script), busytexJsUrl = url(js);
  const unxz = xz(read), missing = new Map();
  let index, worker, rangeNote = false;
  const lookup = async file=>{
    index ||= JSON.parse(new TextDecoder().decode(await read('file-to-package.json')));
    return Object.hasOwn(index, file) ? index[file] : null;
  };
  // A missing .sty or .cls becomes a TeX Live package name through the pinned
  // index. Only names from that index are ever sent to the package service.
  const pkgs = new Map();
  function download(pkg, file) {
    if (!pkgs.has(pkg)) pkgs.set(pkg, (async()=>{
      log(`Downloading ${pkg} from TeX Live (for ${file})...`);
      let bytes;
      try {
        bytes = await read.get(service+'api/texlive/'+encodeURIComponent(pkg), {},
          b=>b.byteLength>6 && b.byteLength<40*MB && new Uint8Array(b, 0, 6).join()==='253,55,122,88,90,0');
      } catch(e) { e.why = signal.aborted ? null : 'offline'; throw e; }
      try {
        const out = texmfFiles(untar(await unxz.run(bytes)), pkg);
        if (Object.keys(out).length) return out;
      } catch {}
      throw Object.assign(Error('Could not unpack '+pkg), {why:'broken'});
    })());
    return pkgs.get(pkg);
  }
  const named = async file=>{
    const pkg = await lookup(file);
    return pkg && /^[a-z0-9][a-z0-9._-]*$/i.test(pkg) ? pkg : null;
  };
  async function texlive({packageName, fileName, tlYear}) {
    const file = /^[A-Za-z0-9._-]+$/.test(fileName||'') ? fileName : packageName+'.sty';
    if (tlYear) throw Error('Older TeX Live versions are not used.');
    const pkg = await named(file);
    if (!pkg) { missing.set(file,'unknown'); throw Error('Not in TeX Live'); }
    const before = pkgs.has(pkg);
    try {
      const out = await download(pkg, file);
      if (before) { missing.set(file,'unknown'); throw Error('Already mounted'); }
      return out;
    } catch(e) { if (e.why) missing.set(file, e.why); throw e; }
  }
  // Before the first run, fetch what the sources ask for and what those
  // packages ask for in turn, in parallel. Each pdfLaTeX rerun costs a second.
  const bundled = new Set(Object.keys(manifest).map(p=>p.slice(p.lastIndexOf('/')+1)));
  // Follow only the files that are actually loaded, not everything in a package.
  const prefetched = {}, seen = new Set(), texts = new Map();
  async function prefetch(want, depth) {
    const todo = [...want].filter(f=>!bundled.has(f) && !seen.has(f) && !files.has(f));
    todo.forEach(f=>seen.add(f));
    const next = await Promise.all(todo.map(async file=>{
      if (!texts.has(file)) {
        const pkg = await named(file);
        const out = pkg && await download(pkg, file).catch(()=>null);
        if (!out) return [];
        for (const [path, body] of Object.entries(out)) {
          prefetched[path] = body;
          const name = path.slice(path.lastIndexOf('/')+1);
          if (!texts.has(name)) texts.set(name, body);
        }
      }
      const body = texts.get(file);
      return body ? [...usedPackages([new TextDecoder().decode(body)])] : [];
    }));
    if (depth < 8 && seen.size < 150) await prefetch(next.flat(), depth+1);
  }
  await prefetch(used, 0);
  signal.throwIfAborted();
  async function bundle(name) {
    const path = name+'.data.gz';
    if (lazy.includes(name)) throw Error('Fetched per file');
    if (!/^[a-z0-9-]+$/.test(name) || name.startsWith('fmt-') || !read.has(path) || read.size(path)>16*MB)
      throw Error('Bundle unavailable');
    log('Loading TeX bundle '+name+'...');
    return gunzip(await read(path));
  }
  try {
    worker = new Worker(workerURL);
    return await new Promise((resolve,reject)=>{
      signal.addEventListener('abort', ()=>reject(signal.reason), {once:true});
      worker.onerror = e=>reject(Error(e.message || 'TeX worker failed'));
      const reply = (m, work, pack)=>work.then(
        value=>{ const [msg, transfer] = pack(value); worker.postMessage({type:m.type.replace('-request','-response'), requestId:m.requestId, success:true, ...msg}, transfer); },
        error=>worker.postMessage({type:m.type.replace('-request','-response'), requestId:m.requestId, success:false, error:error.message}));
      worker.onmessage = ({data:m})=>{
        if (m.type==='ready') {
          const ctanFiles = new Map();
          for (const [name,body] of files) if (name!==main)
            ctanFiles.set('/project/'+name, new TextEncoder().encode(body));
          // The map rewrite looks in .../fournal/ first, next to these maps.
          for (const [path, body] of Object.entries(prefetched)) ctanFiles.set(path, body);
          for (const map of maps) if (map) ctanFiles.set('/texlive/texmf-dist/fonts/map/dvips/fournal/'+map[0], map[1]);
          for (const font of fonts) if (font) ctanFiles.set('/texlive/texmf-dist/fonts/'+(font[0].endsWith('.enc')?'enc/dvips':'type1/public')+'/fournal/'+font[0], font[1]);
          worker.postMessage({type:'compile', id:1, mainFile:'project/'+main, engine,
            source:files.get(main), ctanFiles, bundleData:new Map(bundles), deferredBundleNames:lazy,
            options:{enableLazyFS:true, enableCtan:true, maxRetries:20}}, bundles.map(([,bytes])=>bytes));
        } else if (m.type==='progress') log(m.detail);
        else if (m.type==='file-range-fetch-request') {
          if (!rangeNote) { rangeNote = true; log('Downloading fonts...'); }
          const name = fontRanges.get(m.bundleName+':'+m.start+':'+m.end);
          if (name) fontsUsed.add(name);
          reply(m, read.range(m.bundleName, m.start, m.end), data=>[{bundleName:m.bundleName, start:m.start, end:m.end, data:new Uint8Array(data)}, [data]]);
        } else if (m.type==='bundle-fetch-request')
          reply(m, bundle(m.bundleName), data=>[{bundleName:m.bundleName, bundleData:data}, [data]]);
        else if (m.type==='ctan-fetch-request')
          reply(m, texlive(m), out=>[{packageName:m.packageName, files:out, dependencies:[]}, []]);
        else if (m.type==='compile-response') {
          if (m.success && m.pdfData) { rememberFonts(fontsUsed); resolve(m); }
          else {
            const text = m.log || '';
            reject(Error([explain(text, missing), m.error, text.slice(-3000)].filter(Boolean).join('\n')));
          }
        }
      };
      worker.postMessage({type:'init', wasmModule, busytexJsUrl, manifest,
        bundleRegistryData:[...manifestBundles(read)]});
    });
  } finally {
    worker?.terminate();
    unxz.close();
    URL.revokeObjectURL(workerURL);
    URL.revokeObjectURL(busytexJsUrl);
  }
}

function manifestBundles(read) {
  const all = 'amsmath babel bibtex cm-super core dvips extra-maps extra fonts-cm fonts-cmextra fonts-cyrillic fonts-euler fonts-lm-tfm fonts-lm-type1 fonts-misc fonts-source fonts-symbols graphics hyperref l3 tex-generic tex-latex-dev tex-latex-misc tex-plain utils';
  return all.split(' ').filter(n=>read.has(n+'.data.gz'));
}
