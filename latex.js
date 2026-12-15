// Siglum's BusyTeX worker and TeX Live 2026. Pin the release inventory, then
// check every asset (including cache hits) before executing or mounting it.
const base = 'https://packages.siglum.org/releases/tl2026-0cc2592f50103429/';
const digest = 'ad16c58e79097e14a148a913adadca9797f6228b7468426ad18b032193f79198';
const common = 'core fonts-misc dvips extra-maps fonts-lm-tfm fonts-cm l3 tex-generic graphics utils amsmath fonts-cmextra fonts-symbols bibtex hyperref tex-latex-misc babel extra';
export const extras = 'fonts-lm-type1 fonts-euler fonts-cyrillic cm-super tex-plain'.split(' ');

async function loader(signal) {
  const cache = await window.caches?.open('fournal-tex-v1').catch(()=>null);
  async function read(path, hash) {
    const url = base + path;
    signal.throwIfAborted();
    const hit = await cache?.match(url).catch(()=>null);
    const response = hit || await fetch(url, {signal, credentials:'omit', referrerPolicy:'no-referrer'});
    if (!response.ok) throw Error('Download failed for '+path);
    const bytes = await response.arrayBuffer();
    const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    if (Array.from(sum, b=>b.toString(16).padStart(2,'0')).join('') !== hash) {
      await cache?.delete(url);
      throw Error('Integrity check failed for '+path);
    }
    if (!hit) await cache?.put(url, new Response(bytes)).catch(()=>{});
    return bytes;
  }
  const {files} = JSON.parse(new TextDecoder().decode(await read('runtime.json', digest)));
  return path=>read(path, files[path].sha256);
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
  const [script, js, wasm, inventory, bundles] = await Promise.all([
    read('worker.js'), read('wasm/busytex.js'), read('wasm/busytex.wasm'),
    read('file-manifest.json'), Promise.all([...names].map(async name=>{
      const bytes = await read(name+'.data.gz');
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return [name, await new Response(stream).arrayBuffer()];
    }))
  ]);
  const wasmModule = await WebAssembly.compile(wasm);
  signal.throwIfAborted();
  const url = bytes=>URL.createObjectURL(new Blob([bytes], {type:'text/javascript'}));
  const workerURL = url(script), busytexJsUrl = url(js);
  let worker;
  try {
    worker = new Worker(workerURL);
    return await new Promise((resolve,reject)=>{
      signal.addEventListener('abort', ()=>reject(signal.reason), {once:true});
      worker.onerror = e=>reject(Error(e.message || 'TeX worker failed'));
      worker.onmessage = ({data:m})=>{
        if (m.type==='ready') {
          const ctanFiles = new Map();
          for (const [name,body] of files) if (name!==main)
            ctanFiles.set('/project/'+name, new TextEncoder().encode(body));
          worker.postMessage({type:'compile', id:1, mainFile:'project/'+main, engine,
            source:files.get(main), ctanFiles, bundleData:new Map(bundles),
            options:{enableLazyFS:true, enableCtan:false, maxRetries:1}}, bundles.map(([,bytes])=>bytes));
        } else if (m.type==='progress') log(m.detail);
        else if (m.type?.endsWith('-request')) {
          // Never resolve source-derived filenames over the network.
          worker.postMessage({type:m.type.replace('-request','-response'), requestId:m.requestId, success:false, error:'Package unavailable'});
        } else if (m.type==='compile-response') {
          if (m.success && m.pdfData) resolve(m);
          else reject(Error([m.error, m.log?.slice(-3000)].filter(Boolean).join('\n')));
        }
      };
      worker.postMessage({type:'init', wasmModule, busytexJsUrl,
        manifest:JSON.parse(new TextDecoder().decode(inventory))});
    });
  } finally {
    worker?.terminate();
    URL.revokeObjectURL(workerURL);
    URL.revokeObjectURL(busytexJsUrl);
  }
}
