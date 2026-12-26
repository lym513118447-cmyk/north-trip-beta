'use strict';
// Presentation only — data, account and sync APIs stay unchanged.
const V6_ICONS={
 home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z"/>',
 route:'<circle cx="6" cy="6" r="2"/><circle cx="18" cy="18" r="2"/><path d="M8 6h8a4 4 0 0 1 0 8H8a4 4 0 0 0 0 8h4"/>',
 ticket:'<path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM15 6v2m0 4v1m0 3v2"/>',
 wallet:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M16 10h5v5h-5a2.5 2.5 0 0 1 0-5z"/>',
 camera:'<path d="M4 7h4l2-3h4l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="4"/>',
 bed:'<path d="M3 20v-9m18 9V9a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v7h18M8 7v5m8-5v5"/>',
 map:'<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
 check:'<path d="m5 12 4 4L19 6"/>',
 food:'<path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M18 3c-3 3-3 7-3 10h4V3zM19 13v8"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.1"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
 swap:'<path d="M4 8h16l-4-4M20 16H4l4 4"/>',
 arrow:'<path d="m9 18 6-6-6-6"/>',
 bag:'<rect x="5" y="7" width="14" height="14" rx="2"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/>',
 plane:'<path d="m22 2-7 20-4-9-9-4Z M22 2 11 13"/>',
 train:'<rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 10h14m-10 8-3 3m9-3 3 3M9 14h.1m6 0h.1"/>',
 cup:'<path d="M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 9h2a2 2 0 0 1 0 4h-2M7 3v2m5-2v2"/>',
 walk:'<circle cx="13" cy="4" r="2"/><path d="m7 21 3-6 2-5 3 3 4 1m-7-4-4 3H5m5 2 5 6"/>',
 star:'<path d="m12 3 2.8 6 6.2.8-4.5 4.6 1 6.6-5.5-3.1-5.5 3.1 1-6.6L3 9.8l6.2-.8z"/>',
 settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="17" r="2" fill="currentColor"/>'
};
function v6Icon(name){return '<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+(V6_ICONS[name]||V6_ICONS.info)+'</svg>'}
const v6Nav=[['home','home','首页'],['days','route','行程'],['tickets','ticket','票券'],['money','wallet','账本'],['memories','camera','回忆']];
function v6NavHtml(){return v6Nav.map(([id,ic,label])=>'<button data-action="tab" data-tab="'+id+'" class="'+(tab===id?'on':'')+'" '+(tab===id?'aria-current="page"':'')+'>'+v6Icon(ic)+'<span>'+label+'</span></button>').join('')}
function v6Section(title,icon){return '<div class="section v6-heading"><span class="heading-icon">'+v6Icon(icon)+'</span><h2>'+esc(title)+'</h2></div>'}
function v6StepIcon(title){return /机场|航班|飞往|登机|送机|GJ\d+/.test(title)?'plane':/车站|列车|铁路|高铁|K\d+|延吉西|直通车|集合点/.test(title)?'train':/入住|酒店|寄存|休息|退房/.test(title)?'bed':/早餐|午餐|晚餐|吃|美食|早市|拌饭|烤串|菜市场/.test(title)?'food':'map'}
// Split at full sentence punctuation, never at clock times, commas, or semicolons in a clause.
function v6Sentences(text){
 const out=[];
 for(const para of String(text??'').split(/\r?\n+/).filter(x=>x.trim())){
  const parts=para.match(/[^。！？；]+[。！？；]*|[。！？；]+/g)||[para];
  let current='';
  for(const piece of parts){if(piece.trim().length===0)continue;current+=piece;if(current.length>=55||/[。！？]$/.test(current)){out.push(current.trim());current=''}}
  if(current.trim())out.push(current.trim());
 }
 return out;
}
function v6TextLine(text){
 const m=String(text).match(/^([^：:]{2,16})[：:]\s*(.+)$/s);
 if(m&&!/\d{1,2}$/.test(m[1])&&!/[；，。！？]/.test(m[1]))return '<div class="guide-line"><strong class="guide-label">'+esc(m[1])+'</strong><span>'+esc(m[2])+'</span></div>';
 return '<p class="guide-paragraph">'+esc(text)+'</p>';
}
function v6Guide(text,compact=false){
 const chunks=v6Sentences(text);
 if(!chunks.length)return '';
 // Short summary visible; expanded details preserve every sentence.
 if(compact&&chunks.length>=4&&chunks.join('').length>170){
  const lead=chunks.slice(0,2),rest=chunks.slice(2);
  return '<div class="guide-copy">'+lead.map(v6TextLine).join('')+'<details class="guide-detail"><summary>'+v6Icon('info')+'<span>完整安排 · '+rest.length+' 条补充</span></summary><div class="guide-expanded">'+rest.map(v6TextLine).join('')+'</div></details></div>';
 }
 return '<div class="guide-copy">'+chunks.map(v6TextLine).join('')+'</div>';
}
function v6Map(place,text='导航'){return place?'<a class="btn mini map-link" href="'+map(place)+'" target="_blank" rel="noopener">'+v6Icon('map')+' '+esc(text)+'</a>':''}
function v6Refs(o){return Array.isArray(o.refs)&&o.refs.some(r=>r&&safeUrl(r.url)!=='#')?'<details class="reference-fold"><summary>'+v6Icon('info')+' 信息来源 / 官方入口</summary>'+optionRefs(o)+'</details>':''}
function v6Alt(s){const a=s.alternative;if(!a||typeof a.title!=='string')return '';
 return '<details class="alternative v6-alternative"><summary><span class="altern-icon">'+v6Icon('swap')+'</span><span><small>备选方案</small><strong>'+esc(a.title)+'</strong></span></summary><div class="alt-content">'+v6Guide(a.detail,false)+(a.place?v6Map(a.place,'导航至备选地点'):'')+v6Refs(a)+'</div></details>'
}
function v6Suggestions(d,i){return (Array.isArray(d.suggestions)?d.suggestions:[]).filter(x=>x&&x.after===i).map(x=>'<details class="optional v6-optional"><summary><span class="suggest-icon">'+v6Icon('star')+'</span><span><small>'+esc(x.time)+' · 可选建议</small><strong>'+esc(x.title)+'</strong></span></summary><div class="alt-content">'+v6Guide(x.detail,false)+v6Refs(x)+'<div class="actions">'+v6Map(x.place)+button('moment','记录瞬间','btn mini ghost','data-date="'+esc(d.date)+'" data-place="'+esc(x.title)+'"')+'</div></div></details>').join('')}
function v6Food(food){return '<div class="food-list">'+food.map(t=>{let p=String(t),sep=p.indexOf('｜'),title=sep>=0?p.slice(0,sep):'用餐建议',body=sep>=0?p.slice(sep+1):p;return '<article class="card food-card"><div class="food-icon">'+v6Icon('food')+'</div><div><h3>'+esc(title)+'</h3>'+v6Guide(body,false)+'</div></article>'}).join('')+'</div>'}
function v6Days(){
 let d=data.days[selected],count=d.steps.filter((_,i)=>local.checks['step:'+d.date+':'+i]).length;
 return '<div class="day-dates dates">'+data.days.map((x,i)=>'<button data-action="select" data-i="'+i+'" class="'+(i===selected?'on':'')+'" '+(i===selected?'aria-current="date"':'')+'><small>'+esc(x.date.slice(5,7))+'月</small><strong>'+esc(x.date.slice(8))+'</strong><small>周'+['日','一','二','三','四','五','六'][new Date(x.date+'T12:00:00').getDay()]+'</small></button>').join('')+'</div>'+
 '<div class="day-hero"><div class="day-top"><span>第 '+(selected+1)+' 天 / '+data.days.length+'</span><span>'+esc(label(d.date))+'</span></div><h1>'+esc(d.title)+'</h1><p>'+esc(d.subtitle)+'</p><div class="day-progress"><span>行程完成 '+count+' / '+d.steps.length+'</span><div class="progress"><span style="width:'+(d.steps.length?Math.round(count/d.steps.length*100):0)+'%"></span></div></div></div>'+
 '<div class="day-tools">'+button('daytickets','当天票券','btn ghost','data-date="'+esc(d.date)+'"')+button('moment','记录瞬间','btn ghost','data-date="'+esc(d.date)+'"')+'</div>'+
 '<div class="card hotel v6-hotel"><span class="hotel-icon">'+v6Icon('bed')+'</span><div><small>今晚住宿</small><h3>'+esc(d.hotel)+'</h3></div>'+(d.hotel==='返家'?'':v6Map(d.hotel,'导航'))+'</div>'+
 v6Section('行程时间线','route')+'<div class="timeline v6-timeline">'+d.steps.map((s,i)=>{let id='step:'+d.date+':'+i,done=!!local.checks[id];
 return '<div class="timeline-entry"><div class="time-rail"><span class="rail-icon '+(done?'complete':'')+'">'+v6Icon(done?'check':v6StepIcon(s.title))+'</span><time>'+esc(s.time)+'</time></div><article class="card step v6-step '+(done?'is-done':'')+'"><div class="step-title"><h3>'+esc(s.title)+'</h3>'+badge(s.kind)+'</div>'+v6Guide(s.detail,true)+v6Refs(s)+'<div class="actions">'+v6Map(s.place)+button('toggle',done?'✓ 已完成':'标记完成','check','data-id="'+esc(id)+'"')+button('moment','记录瞬间','btn mini ghost','data-date="'+esc(d.date)+'" data-place="'+esc(s.title)+'"')+'</div>'+v6Alt(s)+'</article>'+v6Suggestions(d,i)+'</div>'}).join('')+'</div>'+
 v6Section('今天吃什么','food')+v6Food(d.food)+v6Section('注意事项','info')+'<div class="card warning note-card">'+d.notes.map(t=>'<div class="note-row">'+v6Icon('info')+'<div>'+v6Guide(t,false)+'</div></div>').join('')+'</div>'+
 v6Section('临时调整','swap')+'<div class="card">'+v6Guide(d.backup,false)+'</div><div class="grid2 nav-day">'+button('select','上一天','btn ghost','data-i="'+Math.max(0,selected-1)+'" '+(selected===0?'disabled':''))+button('select','下一天','btn primary','data-i="'+Math.min(data.days.length-1,selected+1)+'" '+(selected===data.days.length-1?'disabled':''))+'</div>';
}
function v6Home(){
 let d=data.days[selected],pending=data.todo.filter(t=>!local.checks['todo:'+t.id]);
 return '<section class="travel-cover"><div class="cover-content"><div class="cover-date">'+esc(label(data.days[0].date))+' — '+esc(label(data.days.at(-1).date))+' · '+data.days.length+'天</div><h1>'+esc(data.title)+'</h1><p>'+esc(data.subtitle)+'</p>'+button('day','查看行程 · '+label(d.date),'btn cover-button','data-i="'+selected+'"')+'</div><span class="cover-caption">冬日氛围示意图</span></section>'+
 '<div class="quick-grid">'+[['days','route','行程'],['tickets','ticket','票券'],['money','wallet','记账'],['memories','camera','回忆']].map(([t,i,n])=>'<button data-action="tab" data-tab="'+t+'"><span>'+v6Icon(i)+'</span><strong>'+n+'</strong></button>').join('')+'</div>'+
 v6Section('出发前待办','calendar')+'<div class="card todo-preview">'+(pending.length?pending.slice(0,4).map(t=>check('todo:'+t.id,t.date+' · '+t.title,t.detail)).join(''):'<p>全部待办已完成。</p>')+button('tab','查看全部待办','btn ghost wide','data-tab="tools"')+'</div>'+
 v6Section('旅行日历','route')+'<div class="card trip-list">'+data.days.map((x,i)=>'<button class="daylink" data-action="day" data-i="'+i+'"><span class="trip-date"><small>'+esc(x.date.slice(5,7))+'月</small><strong>'+esc(x.date.slice(8))+'</strong></span><span class="title"><strong>'+esc(x.title)+'</strong><small>'+esc(x.subtitle)+'</small></span>'+v6Icon('arrow')+'</button>').join('')+'</div>'+
 '<button class="btn ghost wide settings-link" data-action="tab" data-tab="tools">'+v6Icon('settings')+' 装备清单 / 备份 / 设置</button><p class="muted local-version">'+esc(data.version)+' · 本地保存</p>';
}
