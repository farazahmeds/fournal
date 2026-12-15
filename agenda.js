// Only the selected month travels to Google. Keep provider credentials and
// returned events out of task data, local storage, exports and the journal.
const scope='https://www.googleapis.com/auth/calendar.events.readonly';
async function googleMonth(token,start,end,signal,dayKey){
  const query=new URLSearchParams({timeMin:start.toISOString(),timeMax:end.toISOString(),
    singleEvents:'true',orderBy:'startTime',maxResults:'2500',fields:'nextPageToken,items(summary,start,end,status)'});
  const events=[];
  do {
    const response=await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?'+query,{
      headers:{Authorization:'Bearer '+token},signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'
    });
    if(!response.ok) throw Error(response.status===403?'Google Calendar access denied. Check Calendar API and read permission.':'Google Calendar unavailable. Reconnect to retry.');
    const result=await response.json();
    for(const item of result.items||[]){
      if(item.status==='cancelled'||!item.start) continue;
      const first=item.start.date||dayKey(new Date(item.start.dateTime));
      const until=item.end?.date||new Date(item.end?.dateTime).getTime();
      for(let d=new Date(start);d<end;d.setDate(d.getDate()+1)){
        const date=dayKey(d);
        if(date<first||(date!==first&&(item.end?.date?date>=until:d.getTime()>=until))) continue;
        events.push({source:'Google',date,name:item.summary||'Busy',
          time:date===first&&item.start.dateTime?new Date(item.start.dateTime).toTimeString().slice(0,5):''});
      }
    }
    if(!result.nextPageToken) break;
    query.set('pageToken',result.nextPageToken);
  } while(true);
  return events;
}

export function createAgenda({api,signal,dayKey,today,esc,btn,data,save,render,edit}){
  const {auth}=api;
  const sources=['T0D0','Boards','Journal','Scratch','Google'];
  const hidden=new Set();
  let selected=api.date, pages=[], cards=[], external=[], rows=[], warning='', loading=true;
  let request, googleStatus='';
  const current=()=>new Date(selected+'T12:00:00');
  const refresh=()=>{if(!signal.aborted) render();};
  Promise.allSettled([api.pages(signal),api.cards(signal)]).then(([p,c])=>{
    if(signal.aborted) return;
    pages=p.value||[]; cards=c.value||[]; loading=false;
    if(!p.value||!c.value) warning='Some local sources are unavailable.';
    refresh();
  });
  signal.addEventListener('abort',()=>request?.abort(),{once:true});

  async function sync(){
    request?.abort();
    external=[];googleStatus='';
    if(auth.token&&Date.now()>=auth.expires) delete auth.token;
    if(!auth.token){ refresh();return; }
    const {signal:cancel}=request=new AbortController();
    const d=current(), start=new Date(d.getFullYear(),d.getMonth(),1), end=new Date(d.getFullYear(),d.getMonth()+1,1);
    googleStatus='Reading Google Calendar…';refresh();
    try {
      const entries=await googleMonth(auth.token,start,end,cancel,dayKey);
      if(cancel.aborted) return;
      external=entries; googleStatus='';
    } catch(e){
      if(cancel.aborted) return;
      delete auth.token;
      googleStatus=e.message;
    }
    refresh();
  }
  if(auth.token) queueMicrotask(()=>{ if(!signal.aborted) sync(); });
  async function connect(){
    if(!confirm('Show your primary Google Calendar here? Fournal will request read-only event access. Your Fournal items stay private. The connection lasts until lock, sign-out or token expiry.')) return;
    try {
      if(!api.clientId) throw Error('Google Calendar needs a Google client ID.');
      await api.loadGis();
      if(signal.aborted) return;
      const fail=()=>{googleStatus='Calendar was not connected. Check Google access and allow pop-ups.';refresh();};
      window.google.accounts.oauth2.initTokenClient({
        client_id:api.clientId,scope,include_granted_scopes:false,error_callback:fail,
        callback:r=>{
          if(signal.aborted) return;
          if(!r.access_token||!r.scope?.split(' ').includes(scope)) return fail();
          auth.token=r.access_token;auth.expires=Date.now()+Number(r.expires_in||3600)*1000-30000;
          hidden.delete('Google');sync();
        }
      }).requestAccessToken({prompt:'consent'});
    } catch(e){googleStatus=e.message;refresh();}
  }
  const expiry=setInterval(()=>{
    if(auth.token && Date.now()>=auth.expires) sync();
  },30000);
  signal.addEventListener('abort',()=>clearInterval(expiry),{once:true});
  const badge=s=>`<i class="dot s${sources.indexOf(s)}"></i>`;
  function html(){
    const d=current(), start=new Date(d.getFullYear(),d.getMonth(),1,12);
    const stamp=d.toLocaleDateString('en',{month:'long',year:'numeric'});
    const scratch=pages.filter(p=>p.source==='Scratch');
    const byKey=new Map(scratch.map(p=>[p.key,p]));
    const links=(data.links||[]).map(l=>{
      const p=byKey.get(l.key);
      return p&&{...p,date:l.date,linked:true};
    }).filter(Boolean);
    const linked=new Set(links.filter(l=>l.date===byKey.get(l.key).date).map(l=>l.key));
    const local=pages.filter(p=>!linked.has(p.key));
    const tasks=data.tasks.filter(t=>t.date&&!t.done&&!t.trash).map(t=>({...t,source:'T0D0'}));
    const byDate=new Map();
    for(const item of [...tasks,...cards,...local,...links,...external]){
      if(hidden.has(item.source)) continue;
      if(!byDate.has(item.date)) byDate.set(item.date,[]);
      byDate.get(item.date).push(item);
    }
    const cells=Array((start.getDay()+6)%7).fill('<div></div>');
    for(let date=start; date.getMonth()===d.getMonth();date.setDate(date.getDate()+1)){
      const k=dayKey(date), set=new Set((byDate.get(k)||[]).map(e=>e.source));
      cells.push(`<button data-action="cal:pick:${k}" aria-label="${k}" aria-pressed="${k===selected}" class="${k===today()?'now':''}">${date.getDate()}<span>${sources.filter(s=>set.has(s)).map(badge).join('')}</span></button>`);
    }
    rows=(byDate.get(selected)||[]).sort((a,b)=>(a.time||'').localeCompare(b.time||''));
    const entries=rows.map((r,i)=>{
      const text=`<small>${badge(r.source)} ${r.source} ${esc(r.time)}</small>${esc(r.name)}`;
      return `<div>${r.source==='Google'?'<p>'+text+'</p>':btn('cal:open:'+i,text)}${r.linked?btn('cal:unlink:'+i,'Unlink'):''}</div>`;
    }).join('');
    return `<div class="calBar">${btn('cal:prev','‹','Previous month')}<b>${stamp}</b>${btn('cal:next','›','Next month')}${btn('cal:now','Today')}
      ${btn('cal:google',auth.token?'Disconnect Google':'Connect Google Calendar')}${btn('import','Import .ics')}</div>
      <div role="status">${esc(googleStatus||warning||(loading?'Loading pages and cards…':''))}</div>
      <div class="agenda"><section><div class="month">${['Mo','Tu','We','Th','Fr','Sa','Su'].map(s=>'<b>'+s+'</b>').join('')}${cells.join('')}</div>
      <div class="sources">${sources.map(s=>`<button data-action="cal:source:${s}" aria-pressed="${!hidden.has(s)}">${badge(s)}${s}</button>`).join('')}</div></section>
      <section class="dayList"><h3>${d.toLocaleDateString('en',{weekday:'long',month:'short',day:'numeric'})}</h3>
      ${btn('cal:add','+ Task')}${btn('cal:journal','Open journal') }
      ${scratch.length?`<select aria-label="Link Scratch page"><option value="">+ Link Scratch page</option>${scratch.map(p=>`<option value="${esc(p.key)}" ${api.focus===p.key?'selected':''}>${esc(p.name)}</option>`).join('')}</select>${btn('cal:link','Link')}`:''}
      ${entries||'<p>No entries for this day.</p>'}</section></div>`;
  }
  function act([action,k],root){
    const row=rows[Number(k)];
    switch(action){
      case 'google':
        if(!auth.token) return connect();
        delete auth.token;return sync();
      case 'source':hidden.has(k)?hidden.delete(k):hidden.add(k);break;
      case 'open':return row.source==='T0D0'?edit(data.tasks.find(t=>t.id===row.id)):api.jump(row);
      case 'journal':return api.jump({key:selected});
      case 'link':{
        const key=root.querySelector('.dayList select').value;
        if(!key) return;
        data.links??=[];
        hidden.delete('Scratch');
        if(!data.links.some(l=>l.key===key&&l.date===selected)) data.links.push({key,date:selected});
        return save();
      }
      case 'unlink':data.links=data.links.filter(l=>l.key!==row.key||l.date!==selected);return save();
      case 'add':hidden.delete('T0D0');return edit(null,selected);
      case 'pick':selected=k;break;
      case 'now':selected=today();return sync();
      case 'prev':case 'next':{
        const d=current();d.setMonth(d.getMonth()+(action==='next'?1:-1),1);selected=dayKey(d);return sync();
      }
    }
    refresh();
  }
  return {html,act,select(date){selected=date;sync();}};
}
