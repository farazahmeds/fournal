const style=document.createElement('link');
style.rel='stylesheet';
style.href=new URL('todo.css',import.meta.url);
document.head.append(style);

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const id=()=>crypto.randomUUID();
const colors=['#659fce','#c981a9','#76b29b','#cc994f','#9987d4','#d37868'];
const day=d=>new Date(d+'T12:00:00');
const label=d=>d ? day(d).toLocaleDateString('en',{month:'short',day:'numeric',year:'numeric'}) : 'No date';
const tags=s=>[...new Set(s.split(',').map(v=>v.trim().replace(/^@/,'')).filter(Boolean))];
const views={today:'Today',next:'Upcoming',inbox:'Inbox',all:'All tasks',calendar:'Calendar',filters:'Filters & labels',report:'Reporting',done:'Completed',trash:'Trash',rules:'Automations',notes:'Notes',help:'Help'};
const paths={
  today:'M4 5h16v15H4z M4 9h16 M8 3v4 M16 3v4 M8 13h3v3H8z',
  next:'M4 5h16v15H4z M4 9h16 M8 3v4 M16 3v4 M10 12l3 3-3 3',
  inbox:'M3 14l3-9h12l3 9v5H3z M3 14h5l2 2h4l2-2h5',
  all:'M4 6h2m4 0h10 M4 12h2m4 0h10 M4 18h2m4 0h10',
  calendar:'M4 4h16v16H4z M4 9h16 M4 14h16 M9 9v11 M15 9v11',
  filters:'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
  report:'M4 4v16h16 M9 15v-4 M14 15V5 M19 15V9',
  done:'M21 12a9 9 0 1 1-9-9q3 0 5 2 M8 11l4 4 9-10',
  trash:'M4 6h16 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',
  menu:'M3 4h18v16H3z M10 4v16', add:'M5 12h14 M12 5v14', close:'M6 6l12 12M6 18L18 6',
  display:'M4 7h16 M4 17h16 M9 4v6 M15 14v6',
  rules:'M14 2L5 14h6l-1 8 9-13h-6z',notes:'M4 4h16v13H9l-5 4z M8 9h8 M8 12h5',
  help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M9 9a3 3 0 1 1 4 3l-1 1v1 M12 17v.1'
};
const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`;
const btn=(a,text,title='')=>`<button type="button" data-action="${esc(a)}" ${title?'aria-label="'+esc(title)+'" title="'+esc(title)+'"':''}>${text}</button>`;
const options=(items,current)=>items.map(([k,t])=>`<option value="${esc(k)}" ${k===current?'selected':''}>${esc(t)}</option>`).join('');

export function showTodo({data={tasks:[],projects:[],filters:[],rules:[]},save,signal,close,today,dayKey}){
  const root=document.createElement('dialog'), modal=document.createElement('dialog');
  root.id='todo'; modal.id='todoForm';
  root.setAttribute('aria-label','T0D0');
  root.innerHTML=`<header>${btn('menu',icon('menu'),'Toggle sidebar')}<strong>T0D0</strong><small role="status"></small>
    ${btn('export',icon('calendar')+'<span>Export calendar</span>','Export calendar')}
    ${btn('display',icon('display')+'<span>Display</span>','Display') }${btn('exit',icon('close'),'Close T0D0')}</header>
    <aside></aside><main tabindex="-1"></main>`;
  document.body.append(root,modal);
  signal.addEventListener('abort',()=>{ modal.remove(); root.remove(); },{once:true});
  root.oncancel=e=>{e.preventDefault();close();};
  const main=root.querySelector('main'), side=root.querySelector('aside'), status=root.querySelector('small');
  const mobile=matchMedia('(max-width:720px)');
  let view='today', key='', query='', visible=[], month=day(today()), revision=0;
  const project=k=>data.projects.find(p=>p.id===k);
  const projectOptions=k=>options([['','Inbox'],...data.projects.map(p=>[p.id,p.name])],k);
  const active=()=>data.tasks.filter(t=>!t.trash&&!t.done);
  const labels=()=>[...new Set(data.tasks.filter(t=>!t.trash).flatMap(t=>t.labels))].sort();
  const color=p=>colors.includes(p?.color)?p.color:colors[0];
  const hash=p=>`<i style="color:${color(p)}">#</i>`;
  const match=(t,q)=>[t.name,t.notes,project(t.project)?.name||'Inbox',...t.labels].join(' ').toLowerCase().includes(q.toLowerCase());
  function persist(){
    const seq=++revision;
    status.textContent='Saving…';
    save(data).then(ok=>{if(seq===revision) status.textContent=ok?'Saved':'Saved locally';})
      .catch(e=>{if(seq===revision) status.innerHTML=btn('retry','Save failed · retry',e.message);});
    render();
  }
  function nav(){
    const open=active();
    const row=(v,count='',p)=>`<button data-action="go:${v}${p?':'+esc(p.id):''}" ${view===v&&(!p||key===p.id)?'aria-current="page"':''}>${p?hash(p):icon(v)}<span>${esc(p?p.name:views[v])}</span><small>${count||''}</small></button>`;
    side.innerHTML=btn('add',icon('add')+'Add task')+
      row('today',open.filter(t=>t.date&&t.date<=today()).length)+row('next')+row('inbox',open.filter(t=>!t.project).length)+row('all')+
      row('calendar')+row('filters')+row('report')+
      `<h3>My projects ${btn('newProject',icon('add'),'New project')}</h3>`+
      data.projects.map(p=>row('project',open.filter(t=>t.project===p.id).length,p)).join('')+
      btn('newProject','+ New project')+`<hr>`+row('done')+row('trash')+row('rules')+row('notes')+row('help');
  }
  function tasks(){
    const f=data.filters.find(f=>f.id===key);
    return data.tasks.filter(t=>{
      if(view==='trash') return t.trash;
      if(t.trash) return false;
      if(view==='done') return t.done;
      if(t.done&&!data.showDone) return false;
      switch(view){
        case 'today':return t.date&&t.date<=today();
        case 'next':return t.date>today();
        case 'inbox':return !t.project;
        case 'project':return t.project===key;
        case 'tag':return t.labels.includes(key);
        case 'filter':return f&&match(t,f.query)&&(!f.label||t.labels.includes(f.label));
        case 'notes':return t.notes;
        default:return true;
      }
    }).filter(t=>match(t,query)).sort((a,b)=>data.sort==='name'?a.name.localeCompare(b.name):
      data.sort==='project'?(project(a.project)?.name||'').localeCompare(project(b.project)?.name||''):
      ((a.date||'z')+a.time).localeCompare((b.date||'z')+b.time));
  }
  function task(t){
    const p=project(t.project), late=t.date&&t.date<today()&&!t.done;
    return `<article class="${t.done?'finished':''}">
      ${t.trash?'':btn('check:'+t.id,t.done?'✓':'',(t.done?'Reopen ':'Complete ')+t.name)}
      ${btn((t.trash?'restore:':'edit:')+t.id,`<span>${esc(t.name)}</span>${view==='notes'?'<p>'+esc(t.notes)+'</p>':''}`)}
      <div>${t.date?`<span class="${late?'late':''}">${icon('today')} ${esc(label(t.date))} ${esc(t.time)}</span>`:''}
        ${t.labels.map(l=>btn('go:tag:'+l,'@'+esc(l))).join('')}</div>
      ${t.trash?btn('restore:'+t.id,'Restore')+btn('erase:'+t.id,icon('trash'),'Delete permanently'):
        btn(p?'go:project:'+p.id:'go:inbox',esc(p?.name||'Inbox')+(p?hash(p):icon('inbox')))}
    </article>`;
  }
  function list(){
    visible=tasks();
    const groups=new Map();
    for(const t of visible){
      const g=view==='today'&&t.done?'Completed':view==='today'?(t.date<today()?'Overdue':'Today'):view==='next'?label(t.date):'';
      if(!groups.has(g)) groups.set(g,[]);
      groups.get(g).push(t);
    }
    const batch=visible.some(t=>!t.done);
    return `<div class="summary">${icon('done')} ${visible.length} task${visible.length===1?'':'s'}
      ${batch&&view!=='today'&&view!=='trash'?btn('reschedule','Reschedule'):''}</div>`+
      [...groups].map(([g,items])=>`<details open><summary ${g?'':'hidden'}>${g}
      ${g==='Overdue'&&items.some(t=>!t.done)?btn('reschedule','Reschedule'):''}</summary>
      ${items.map(task).join('')}</details>`).join('')+
      (!visible.length?'<p>No tasks here.</p>':'')+
      (!['done','trash'].includes(view)?btn('add',icon('add')+'Add task'):'');
  }
  function calendar(){
    const start=new Date(month.getFullYear(),month.getMonth(),1,12);
    const cells=Array((start.getDay()+6)%7).fill('<div></div>');
    for(let d=start;d.getMonth()===month.getMonth();d.setDate(d.getDate()+1)){
      const date=dayKey(d);
      cells.push(`<div class="${date===today()?'now':''}">${btn('date:'+date,d.getDate(),'Add task on '+date)}
        ${active().filter(t=>t.date===date).map(t=>btn('edit:'+t.id,esc(t.name))).join('')}</div>`);
    }
    return btn('import',icon('calendar')+'Import .ics')+`<h3>${btn('prev','‹','Previous month')} ${month.toLocaleDateString('en',{month:'long',year:'numeric'})} ${btn('next','›','Next month')}</h3>
      <section class="month">${['Mo','Tu','We','Th','Fr','Sa','Su'].map(d=>'<b>'+d+'</b>').join('')}${cells.join('')}</section>`;
  }
  function page(){
    if(view==='calendar') return calendar();
    if(view==='report') return `<table><thead><tr><th>Project</th><th>Open</th><th>Completed</th></tr></thead><tbody>`+
      [{id:'',name:'Inbox'},...data.projects].map(p=>{
        const a=data.tasks.filter(t=>!t.trash&&t.project===p.id);
        return `<tr><td>${btn(p.id?'go:project:'+p.id:'go:inbox',esc(p.name))}</td><td>${a.filter(t=>!t.done).length}</td><td>${a.filter(t=>t.done).length}</td></tr>`;
      }).join('')+'</tbody></table>';
    if(view==='filters') return '<h3>Saved filters</h3>'+data.filters.map(f=>btn('go:filter:'+f.id,esc(f.name))).join('')+btn('filter','+ New filter')+
      '<h3>Labels</h3>'+(labels().map(l=>btn('go:tag:'+l,'@'+esc(l))).join('')||'<p>Add labels when editing a task.</p>');
    if(view==='rules') return '<p>File new tasks into a project by label. The first match applies to Inbox tasks.</p>'+
      data.rules.map(r=>btn('rule:'+r.id,'@'+esc(r.label)+' → '+esc(project(r.project)?.name))).join('')+btn('rule','+ New automation');
    if(view==='help') return '<p>Use T0D0 at the command line or open it from Home. Choose Add task to start. Dates are optional. Today includes unfinished tasks from earlier days.</p><p>Click a task to edit it or add private notes. Separate labels with commas. Use the circle to complete a task and Completed to reopen it.</p><p>Calendar imports individual events from .ics files with all-day, UTC or floating local times. Export calendar saves dated open tasks to a plain .ics file for import into a calendar. It excludes notes and does not sync changes.</p><p>Esc closes the current window.</p>';
    return `<input type="search" aria-label="Search tasks" placeholder="Search tasks" value="${esc(query)}"><section id="tdList">${list()}</section>`;
  }
  function render(){
    nav();
    const title=views[view]??(view==='tag'?'@'+key:view==='project'?project(key)?.name:data.filters.find(f=>f.id===key)?.name);
    main.classList.toggle('compact',!!data.compact);
    main.innerHTML=`<h2>${esc(title)}${view==='project'?btn('project:'+key,'Edit project'):view==='filter'?btn('filter:'+key,'Edit filter'):''}</h2>`+page();
  }
  function go(v,k=''){
    view=v; key=k; query=''; render(); main.scrollTop=0;
    if(mobile.matches) root.classList.remove('toggle');
    main.focus();
  }
  main.oninput=e=>{
    if(e.target.type!=='search') return;
    query=e.target.value;
    main.querySelector('#tdList').innerHTML=list();
  };
  const field=(caption,name,value='',attrs='')=>`<label>${caption}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
  const select=(caption,name,items)=>`<label>${caption}<select name="${name}">${items}</select></label>`;
  function form(title,body,submit,apply,remove){
    modal.setAttribute('aria-label',title);
    modal.innerHTML=`<form><h2>${title}</h2>${body}<footer>${remove?btn('remove',icon('trash'),'Delete'):''}
      ${btn('cancel','Cancel')}<button type="submit">${submit}</button></footer></form>`;
    const el=modal.firstElementChild;
    if(el.elements.time){
      const update=()=>{el.elements.date.required=!!el.elements.time.value;};
      el.elements.time.oninput=update;update();
    }
    el.onsubmit=e=>{
      e.preventDefault();
      const values=Object.fromEntries([...new FormData(el)].map(([k,v])=>[k,v.trim()]));
      apply(values);
      modal.close();
      persist();
    };
    el.querySelector('[data-action=cancel]').onclick=()=>modal.close();
    if(remove) el.querySelector('[data-action=remove]').onclick=()=>{
      if(!confirm(remove.question)) return;
      remove.run(); modal.close(); persist();
    };
    modal.showModal();
  }
  const required='required pattern=".*\\S.*" maxlength="180"';
  function edit(t,date){
    const p=t?.project??(view==='project'?key:'');
    const tomorrow=day(today());
    tomorrow.setDate(tomorrow.getDate()+1);
    const due=t?.date??date??(view==='today'?today():view==='next'?dayKey(tomorrow):'');
    form(t?'Edit task':'Add task',
      field('Task','name',t?.name,required)+`<label>Notes<textarea name="notes" rows="3">${esc(t?.notes)}</textarea></label>
      <section>${field('Date','date',due,'type="date"') }${field('Time','time',t?.time,'type="time"')}</section>`+
      select('Project','project',projectOptions(p))+field('Labels','labels',t?.labels.join(', ')??(view==='tag'?key:''),'placeholder="work, reading"'),
      t?'Save':'Add task',v=>{
        v.labels=tags(v.labels);
        if(t) Object.assign(t,v);
        else {
          if(!v.project) v.project=data.rules.find(r=>v.labels.includes(r.label))?.project||'';
          data.tasks.push({...v,id:id(),done:false,trash:false});
          if(view==='calendar'&&v.date) month=day(v.date);
          if(view==='calendar'&&!v.date) go('all');
          if(view!=='calendar'&&(!tasks().includes(data.tasks.at(-1))||['help','report','filters','rules'].includes(view))) go(v.project?'project':'inbox',v.project);
        }
      },t&&{question:'Move this task to Trash?',run:()=>t.trash=true});
  }
  function manage(kind,k){
    const items=data[kind+'s'], item=items.find(x=>x.id===k);
    const isProject=kind==='project', rule=kind==='rule';
    if(rule&&!data.projects.length){status.textContent='Create a project first';return manage('project');}
    const body=rule?field('When a new task has this label','label',item?.label,required)+
      select('Move to','project',options(data.projects.map(p=>[p.id,p.name]),item?.project)):
      field('Name','name',item?.name,required)+(isProject?
        select('Color','color',options(colors.map((c,i)=>[c,['Blue','Rose','Mint','Amber','Violet','Coral'][i]]),item?.color||colors[items.length%colors.length])):
        field('Search text','query',item?.query)+select('Label','label',options([['','Any label'],...labels().map(l=>[l,l])],item?.label)));
    form((item?'Edit ':'New ')+(rule?'automation':kind),body,'Save',v=>{
      if(rule) v.label=v.label.replace(/^@/,'');
      const current=item||{id:id()};
      Object.assign(current,v);
      if(!item) items.push(current);
      if(!rule) go(kind,current.id);
    },item&&{question:isProject?'Delete project and its rules? Tasks will move to Inbox.':'Delete this '+kind+'?',run:()=>{
      if(isProject){
        for(const t of data.tasks) if(t.project===k) t.project='';
        data.rules=data.rules.filter(r=>r.project!==k);
      }
      items.splice(items.indexOf(item),1);
      if(!rule) go(isProject?'inbox':'filters');
    }});
  }
  root.onclick=e=>{
    const target=e.target.closest('[data-action]');
    if(!target) return;
    const [action,k,...rest]=target.dataset.action.split(':');
    const t=data.tasks.find(t=>t.id===k);
    switch(action){
      case 'exit':return close();
      case 'menu':return root.classList.toggle('toggle');
      case 'retry':return persist();
      case 'go':return go(k,rest.join(':'));
      case 'prev':case 'next':month.setDate(1);month.setMonth(month.getMonth()+(action==='next'?1:-1));return render();
      case 'add':case 'edit':return edit(t);
      case 'date':return edit(null,k);
      case 'newProject':return manage('project');
      case 'project':case 'filter':case 'rule':return manage(action,k);
      case 'check':t.done=!t.done;return persist();
      case 'restore':t.trash=false;return persist();
      case 'erase':
        if(confirm('Permanently delete this task?')){data.tasks=data.tasks.filter(x=>x!==t);persist();}
        return;
      case 'reschedule':{
        const batch=visible.filter(t=>!t.done&&(view!=='today'||t.date<today()));
        return form('Reschedule '+batch.length+' tasks',field('New date','date',today(),'type="date" required'),'Reschedule',v=>{
          for(const t of batch) t.date=v.date;
        });
      }
      case 'display':return form('Display',select('Sort by','sort',options([['date','Date and time'],['name','Task name'],['project','Project']],data.sort))+
        `<label><input type="checkbox" name="compact" ${data.compact?'checked':''}> Compact rows</label>
        <label><input type="checkbox" name="showDone" ${data.showDone?'checked':''}> Show completed tasks</label>`,
        'Apply',v=>{data.sort=v.sort;data.compact=!!v.compact;data.showDone=!!v.showDone;});
      case 'import':{
        const file=document.createElement('input');
        file.type='file'; file.accept='.ics,text/calendar';
        file.onchange=async()=>{
          const selected=file.files[0];
          if(!selected || signal.aborted) return;
          if(selected.size>2000000){ status.textContent='Calendar exceeds 2 MB'; return; }
          try {
            const {tasks,skipped}=calendarTasks(await selected.text(),dayKey);
            if(signal.aborted) return;
            const signature=t=>JSON.stringify([t.name,t.date,t.time]);
            const known=new Set(data.tasks.map(signature));
            const fresh=tasks.filter(t=>{
              const k=signature(t);
              if(known.has(k)) return false;
              known.add(k); return true;
            });
            if(!fresh.length){status.textContent='No new supported events';return;}
            form('Import calendar',`<p>Copy ${fresh.length} events into Inbox as tasks? Only titles and start dates or times are imported.</p>
              <p>${skipped} unsupported, ${tasks.length-fresh.length} duplicates skipped. Recurring events and named time zones are unsupported.</p>`,'Import',()=>{
              data.tasks.push(...fresh); go('inbox');
            });
          } catch(e){status.textContent='Could not read calendar';}
        };
        file.click();return;
      }
      case 'export':{
        const dated=active().filter(t=>t.date);
        if(!dated.length){status.textContent='No dated tasks';return;}
        exportCalendar(dated);return;
      }
    }
  };
  modal.onkeydown=e=>e.stopPropagation();
  root.onkeydown=e=>{
    e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();close();}
  };
  mobile.addEventListener('change',()=>root.classList.remove('toggle'),{signal});
  let lastDay=today();
  const timer=setInterval(()=>{
    if(today()!==lastDay&&!modal.open){lastDay=today();render();}
  },30000);
  signal.addEventListener('abort',()=>clearInterval(timer),{once:true});
  render(); root.showModal(); main.focus();
}

// Export only titles and dates. Timed events use floating local time.
function exportCalendar(tasks){
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Fournal//T0D0//EN'];
  const stamp=new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
  for(const t of tasks){
    const date=t.date.replaceAll('-','');
    const start=t.time?'DTSTART:'+date+'T'+t.time.replace(':','')+'00':'DTSTART;VALUE=DATE:'+date;
    lines.push('BEGIN:VEVENT','UID:'+t.id+'@fournal.net','DTSTAMP:'+stamp,start,
      'SUMMARY:'+t.name.replace(/([\\;,])/g,'\\$1').replace(/[\r\n]+/g,'\\n'),'END:VEVENT');
  }
  lines.push('END:VCALENDAR','');
  const a=document.createElement('a');
  // Fold long iCalendar lines at UTF-8 character boundaries (RFC 5545).
  const encoder=new TextEncoder();
  const folded=lines.map(line=>{
    let n=0, out='';
    for(const ch of line){
      const bytes=encoder.encode(ch).length;
      if(n+bytes>75){out+='\r\n ';n=1;}
      out+=ch;n+=bytes;
    }
    return out;
  });
  a.href=URL.createObjectURL(new Blob([folded.join('\r\n')],{type:'text/calendar'}));
  a.download='T0D0.ics'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}

// Accept individual events from a local calendar file. Recurrences, named
// time zones and alarms need a calendar engine, so don't guess their dates.
function calendarTasks(source,dayKey){
  const tasks=[];
  let skipped=0;
  const text=source.replace(/\r\n?/g,'\n').replace(/\n[ \t]/g,'');
  for(const [block] of text.matchAll(/^BEGIN:VEVENT\n[\s\S]*?^END:VEVENT$/gm)){
    const name=block.match(/^SUMMARY(?:;[^:\n]*)?:(.+)$/m)?.[1].replace(/\\([,;\\nN])/g,(_,c)=>/[Nn]/.test(c)?' ':c).trim();
    const start=block.match(/^DTSTART(?:;VALUE=DATE(?:-TIME)?)?:(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z)?)?$/m);
    if(!name||!start||/^(RRULE|RDATE|RECURRENCE-ID)[:;]/m.test(block)){skipped++;continue;}
    const [,y,m,d,h,min,z]=start;
    let date=y+'-'+m+'-'+d,time=h?h+':'+min:'';
    if(dayKey(day(date))!==date||+h>23||+min>59){skipped++;continue;}
    if(z){
      const instant=new Date(date+'T'+time+':00Z');
      date=dayKey(instant); time=instant.toTimeString().slice(0,5);
    }
    tasks.push({id:id(),name,date,time,project:'',notes:'',labels:['calendar'],done:false,trash:false});
  }
  return {tasks,skipped};
}
