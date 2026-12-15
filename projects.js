// Project metadata lives on the existing encrypted Scratch folder.
const runners = new Map([['latex', {label:'LaTeX (pdfLaTeX)', load:()=>import('./latex.js')}]]);
const css = document.createElement('link');
css.rel='stylesheet';
css.href=new URL('./projects.css', import.meta.url);
document.head.append(css);

function filename(name) {
  const file=name.trim().replace(/ +/g,'-');
  return file.includes('.') ? file : file+'.tex';
}

export function createProjects(app) {
  let dialog, panel, job;
  const urls=[];
  function clearFiles() {
    for (const url of urls.splice(0)) URL.revokeObjectURL(url);
  }
  function close() {
    dialog?.close();
    job?.abort();
    job=null;
    clearFiles();
    if (!panel) return;
    removeEventListener('resize',app.fit);
    panel.parentElement.classList.remove('building');
    panel.remove();
    panel=null;
    app.repaint();
  }

  function settings(id) {
    const folder=app.folder(id);
    if (!folder) return;
    dialog?.close();
    const d=dialog=document.createElement('dialog');
    d.id='projectSettings';
    d.innerHTML=`<form method="dialog">
      <strong>PROJECT SETTINGS</strong><div></div>
      <label>Project type <select name="kind"><option value="">Scratch</option></select></label>
      <label>Main file <select name="entry"><option value="">Auto (main.tex or current page)</option></select></label>
      <p>Rename pages to filenames like main.tex and notes.tex. Spaces become hyphens. Use \\input{notes} to include notes.tex.</p>
      <p>Open Tools → Compiler → LaTeX preview or type LATEX. Build downloads TeX on first use (~45 MB). Packages and fonts that a document needs download from TeX Live as needed; only package names leave your browser, never your files.</p>
      <footer><button value="cancel">Cancel</button> <button value="save">Save</button></footer>
    </form>`;
    d.querySelector('div').textContent=folder.name;
    const form=d.firstElementChild, {kind,entry}=form.elements;
    for (const [key,r] of runners) kind.add(new Option(r.label,key));
    for (const p of app.pages(id)) {
      const name=filename(p.name);
      if (/\.tex$/i.test(name)) entry.add(new Option(name,p.key));
    }
    kind.value=folder.project?.type || '';
    entry.value=folder.project?.main || '';
    kind.onchange=()=>{ entry.disabled=!kind.value; };
    kind.onchange();
    d.onkeydown=e=>e.stopPropagation();
    form.onsubmit=e=>{
      if (e.submitter?.value!=='save') return;
      const f=app.folder(id);
      if (!f) return;
      if (kind.value) f.project={type:kind.value,main:entry.value,packages:f.project?.packages || []};
      else delete f.project;
      app.save().catch(()=>app.toast('Could not save project settings.',5));
      close();
    };
    d.onclose=()=>{ d.remove(); if (dialog===d) dialog=null; };
    document.body.append(d);
    d.showModal();
  }

  function open(id) {
    const folder=app.folder(id), runner=runners.get(folder?.project?.type);
    if (!runner) return settings(id);
    close();
    const el=panel=document.createElement('aside');
    el.id='projectPreview';
    el.innerHTML=`<header><b></b><button>Build</button><button>Settings</button><button aria-label="Close preview">[x]</button></header>
      <div class="proof"></div>
      <footer><a hidden>PDF</a> <a hidden>SyncTeX</a></footer>
      <pre role="log"></pre><label>&gt; <input aria-label="Compiler command" autocomplete="off" spellcheck="false" placeholder="help"></label>`;
    el.querySelector('b').textContent=folder.name;
    const [build,configure,exit]=el.querySelectorAll('button');
    const [pdf,sync]=el.querySelectorAll('a');
    const proof=el.querySelector('.proof'), output=el.querySelector('pre'), cmd=el.querySelector('input');

    const log=text=>{
      output.textContent=(output.textContent+text+'\n').slice(-8000);
      output.scrollTop=output.scrollHeight;
    };
    const link=(a,data,type,name)=>{
      a.href=URL.createObjectURL(new Blob([data],{type}));
      urls.push(a.href);
      a.download=name;
      a.hidden=false;
    };
    configure.onclick=()=>app.settings(id);
    exit.onclick=close;
    build.onclick=async()=>{
      if (job) return job.abort();
      const controller=job=new AbortController(), signal=job.signal;
      const timeout=setTimeout(()=>controller.abort(Error('Build timed out.')),120000);
      build.textContent='Stop';
      proof.replaceChildren();
      pdf.hidden=sync.hidden=true;
      clearFiles();
      output.textContent='';
      try {
        const pages=app.pages(id);
        const config=app.folder(id)?.project;
        if (runners.get(config?.type)!==runner || !pages.some(p=>p.key===app.current())) throw Error('Reopen the project.');
        const files=new Map(), selected=app.current();
        let main, current, size=0;
        for (const {key,name} of pages) {
          const path=filename(name);
          if (!/^[a-z0-9_-][a-z0-9._-]*\.(tex|bib|sty|cls|bst|bbl|txt|csv|dat|def|cfg|fd|clo)$/i.test(path)) {
            log('Skipped '+name+' (unsupported filename)');
            continue;
          }
          if (files.has(path)) throw Error('Duplicate filename: '+path);
          const body=await app.read(key);
          signal.throwIfAborted();
          if (body==null) throw Error('Cannot read '+path);
          size+=body.length;
          if (size>2000000) throw Error('Project exceeds 2 million characters.');
          files.set(path,body);
          if (key===config.main) main=path;
          if (key===selected) current=path;
        }
        if (!config.main) main=files.has('main.tex') ? 'main.tex' : current;
        if (!main || !/\.tex$/i.test(main)) throw Error('Choose a .tex page in Settings.');
        log(main+' · '+files.size+' files');
        const runtime=await runner.load();
        const result=await runtime.compile({files,main,signal,packages:config.packages || [],log});
        signal.throwIfAborted();
        const base=main.slice(0,-4);
        link(pdf,result.pdfData,'application/pdf',base+'.pdf');
        if (result.syncTexData) link(sync,result.syncTexData,'text/plain',base+'.synctex');
        const frame=document.createElement('iframe');
        frame.title='Compiled PDF';
        frame.src=pdf.href+'#toolbar=0&view=FitH';
        proof.append(frame);
        log('PDF ready. Build again after editing.');
      } catch(e) {
        if (signal.aborted) log(signal.reason.name==='AbortError'?'Stopped.':signal.reason.message);
        else {
          log(e.message);
          const diagnostic=e.message.split('\n').find(line=>/^.*\.tex:\d+: |^! /.test(line));
          if (diagnostic) log(diagnostic);
        }
      } finally {
        clearTimeout(timeout);
        if (job===controller) job=null;
        build.textContent='Build';
      }
    };
    async function command(e) {
      e.stopPropagation();
      if (e.key!=='Enter') return;
      const [op,name]=cmd.value.trim().toLowerCase().split(/\s+/);
      cmd.value='';
      if (op==='clear') output.textContent='';
      else if ((op==='build' && !job) || (op==='stop' && job)) build.click();
      else if (op==='packages' || op==='install') {
        const {extras,install}=await runner.load();
        if (panel!==el) return;
        if (op==='install' && extras.includes(name)) {
          log('Downloading '+name+'...');
          await install(name);
          const config=app.folder(id)?.project;
          if (panel!==el || !config) return;
          config.packages=[...new Set([...(config.packages || []),name])];
          await app.save();
          log(name+' ready for the next build.');
        } else log('install <bundle> · '+extras.join(', '));
      } else log('build · stop · clear · packages · install <bundle>');
    };
    cmd.onkeydown=e=>command(e).catch(err=>log(err.message));
    const page=document.querySelector('#ed .page');
    app.fit();
    addEventListener('resize',app.fit);
    page.classList.add('building');
    page.append(el);
    app.repaint();
    log('pdfLaTeX · Build to compile locally (~45 MB first use). Type help for commands.');
  }
  return {open,settings,close};
}
