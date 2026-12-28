'use strict';
// V1.2 ledger view only. Preserve the canonical expense wire format, IDs and storage keys.
// Actual prepaid totals come exclusively from data.costs. Tickets/hotels are allocation evidence,
// never additional charges. Ambiguous entries remain visible under "待分配", not guessed into totals.
let ledgerDate='all',ledgerType='all';
const amountCents=v=>Number.isFinite(Number(v))?Math.round(Number(v)*100):0;
const sumCents=rows=>rows.reduce((n,r)=>n+r.cents,0);
function splitCents(cents,days){const each=Math.floor(cents/days.length),rem=cents-each*days.length;return days.map((date,i)=>({date,cents:each+(i<rem?1:0)}))}
function ticketCategory(title){return /门票|庄园|冰雪大世界|观光车/.test(title)?'门票':/车|机票|航班|高铁|铁路|K\d+|GJ\d+/.test(title)?'交通':'其他'}
function hotelNights(h,days){
 const m=String(h.date).match(/(?:\d{4}-)?(\d{1,2})[月\/\-](\d{1,2})日?\s*[–—~至-]+\s*(?:\d{4}-)?(\d{1,2})[月\/\-](\d{1,2})日?/);
 if(!m)return [];
 const key=(month,day)=>String(Number(month)).padStart(2,'0')+'-'+String(Number(day)).padStart(2,'0');
 const a=key(m[1],m[2]),b=key(m[3],m[4]);
 return days.filter(d=>d.slice(5)>=a&&d.slice(5)<b);
}
function prepaidRows(trip){
 if(!trip)return [];
 const days=trip.days.map(d=>d.date),tickets=trip.tickets||[],hotels=trip.hotels||[],out=[],used=new Set();
 const tr=(test)=>tickets.filter(t=>test(t)&&!used.has(t.id)&&days.includes(t.date)&&!/^待购|^待约|取消|已退款/.test(t.status||''));
 function add(cost,idx,parts,category='其他'){
  let cents=amountCents(cost.amount);
  if(parts.length&&sumCents(parts)===cents&&parts.every(r=>days.includes(r.date))){out.push(...parts.map((r,i)=>({id:'prepaid-'+idx+'-'+i,title:cost.title,category,...r})));return true}
  out.push({id:'prepaid-'+idx,date:'unassigned',title:cost.title,cents,category,note:'尚无可核对的使用日期或分配明细'});return false;
 }
 function fromTickets(cost,idx,rows,category){
  const cents=amountCents(cost.amount);
  if(!rows.length)return false;
  if(rows.every(t=>t.price!=null&&Number.isFinite(Number(t.price)))&&rows.reduce((n,t)=>n+amountCents(t.price),0)===cents){
   const ok=add(cost,idx,rows.map(t=>({date:t.date,cents:amountCents(t.price),title:t.title,note:/待核/.test(t.status||'')?'已订，使用日期待核对':''})),category);
   if(ok)rows.forEach(t=>used.add(t.id));return true;
  }
  return false;
 }
 trip.costs.forEach((c,i)=>{
  const title=String(c.title||''),cents=amountCents(c.amount);
  if(/住宿/.test(title)&&hotels.length&&hotels.every(h=>Number.isFinite(Number(h.price))&&hotelNights(h,days).length)&&hotels.reduce((n,h)=>n+amountCents(h.price),0)===cents){
   add(c,i,hotels.flatMap(h=>{const ds=hotelNights(h,days);return splitCents(amountCents(h.price),ds).map(x=>({...x,title:h.title,note:ds.length>1?'同一订单按入住晚数均摊':''}))}),'住宿');return;
  }
  if(/往返.*机票|机票.*往返/.test(title)){
   const ts=tr(t=>/GJ\d+|航班|飞机|机票/.test(t.title));
   if(fromTickets(c,i,ts,'交通'))return;
   // The round-trip order has no separate fare per flight in the current itinerary.
   // Assign equal shares to use dates (explicitly an allocation, not the actual segment fare).
   if(ts.length===2&&ts.every(t=>t.price==null)&&new Set(ts.map(t=>t.date)).size===2){
    add(c,i,splitCents(cents,ts.map(t=>t.date)).map((x,j)=>({...x,title:ts[j].title,note:'往返合并订单均摊；非单程实际票价'})),'交通');ts.forEach(t=>used.add(t.id));return;
   }
  }
  let matches=tr(t=>t.title===title||t.title.replace(/\s/g,'')===title.replace(/\s/g,''));
  if(!matches.length){
   if(/哈尔滨.*雪乡/.test(title)&&!/门票/.test(title))matches=tr(t=>/哈尔滨.*雪乡.*直通车/.test(t.title));
   else if(/雪乡.*延吉/.test(title))matches=tr(t=>/雪乡.*延吉.*直通车/.test(t.title));
   else if(/雪乡.*门票/.test(title))matches=tr(t=>/雪乡.*门票/.test(t.title));
   else if(/图们.*往返/.test(title))matches=tr(t=>/图们.*K\d+|K\d+.*图们/.test(t.title));
   else if(/伏尔加庄园/.test(title))matches=tr(t=>/伏尔加庄园/.test(t.title));
   else if(/冰雪大世界/.test(title))matches=tr(t=>/冰雪大世界/.test(t.title));
   else if(/K\d+/.test(title)){const code=title.match(/K\d+/)[0];matches=tr(t=>t.title.includes(code))}
  }
  if(fromTickets(c,i,matches,ticketCategory(title)))return;
  // Updated itinerary can supply an explicit use date. Otherwise keep original total unassigned.
  if(days.includes(c.date)){add(c,i,[{date:c.date,cents,title,note:'按订单使用日期'}],ticketCategory(title));return;}
  add(c,i,[],ticketCategory(title));
 });
 return out;
}
function dayCostHTML(date,inner=false){
 const prepaid=prepaidRows(data).filter(r=>r.date===date),spent=activeExpenses().filter(r=>r.date===date);
 const body='<div class="cost-cell"><span>预订费用</span><strong>'+fmt(sumCents(prepaid)/100)+'</strong></div><div class="cost-cell"><span>途中费用</span><strong>'+fmt(sumCents(spent)/100)+'</strong></div>'+
 (prepaid.some(x=>x.note)?'<p class="cost-hint">含按使用日期分配的订单，明细见账本。</p>':'')+
 (inner?'<button type="button" class="cost-link" data-ledger-day="'+esc(date)+'">查看当天账本 →</button>':'<button type="button" class="cost-link" data-action="dayledger" data-date="'+esc(date)+'">查看当天账本 →</button>');
 return inner?body:'<div class="card cost-card">'+body+'</div>';
}
function refreshV12DayCosts(){
 if(tab!=='days'||!data)return;
 const node=document.querySelector('#v11-guide')?.shadowRoot?.getElementById('daySpend');
 if(node&&!node.hidden)node.innerHTML=dayCostHTML(data.days[selected].date,true);
}
function ledgerEntry(r,prepaid=false){
 return '<div class="listline ledger-entry"><div><strong>'+esc(r.title)+'</strong><div class="ledger-meta">'+esc(r.date==='unassigned'?'待分配':label(r.date))+' · '+esc(r.category)+(prepaid||r.payer==='未标注'?'':' · '+esc(r.payer))+'</div>'+(r.note?'<div class="ledger-meta">'+esc(r.note)+'</div>':'')+'</div><span class="money">'+fmt(r.cents/100)+'</span>'+
 (prepaid?'':'<div class="ledger-actions">'+button('moment','记回忆','btn mini ghost','data-date="'+esc(r.date)+'" data-place="'+esc(r.title)+'" data-expense="'+esc(r.id)+'"')+button('editexpense','修改','btn mini ghost','data-id="'+esc(r.id)+'"')+button('deleteexpense','删除','btn mini ghost','data-id="'+esc(r.id)+'"')+'</div>')+'</div>';
}
function moneyV12(){
 const allPre=prepaidRows(data),allSpent=activeExpenses();
 const days=[...new Set([...data.days.map(d=>d.date),...allSpent.map(r=>r.date),...allPre.map(r=>r.date).filter(d=>d!=='unassigned')])].sort();
 const unassigned=allPre.filter(r=>r.date==='unassigned');
 if(ledgerDate!=='all'&&ledgerDate!=='unassigned'&&!days.includes(ledgerDate))ledgerDate='all';
 const pre=allPre.filter(r=>ledgerDate==='all'||r.date===ledgerDate),spent=allSpent.filter(r=>ledgerDate==='all'||r.date===ledgerDate);
 const sectionDate=ledgerDate==='all'?'全程':ledgerDate==='unassigned'?'待分配':label(ledgerDate);
 const options=a=>a.map(x=>'<option>'+esc(x)+'</option>').join('');
 const entryDate=days.includes(ledgerDate)?ledgerDate:today();
 const dateButtons=[['all','全部'],...days.map(d=>[d,label(d)]),...(unassigned.length?[['unassigned','待分配']]:[])].map(([d,txt])=>button('ledgerdate',txt,ledgerDate===d?'on':'','data-date="'+esc(d)+'" aria-pressed="'+(ledgerDate===d)+'"')).join('');
 const typeButtons=[['all','全部费用'],['prepaid','预订费用'],['spent','途中费用']].map(([t,txt])=>button('ledgertype',txt,ledgerType===t?'on':'','data-type="'+t+'" aria-pressed="'+(ledgerType===t)+'"')).join('');
 const base=sumCents(allPre)/100,low=data.budget.reduce((n,x)=>n+Number(x.low||0),0),high=data.budget.reduce((n,x)=>n+Number(x.high||0),0);
 return '<div class="hero ledger-hero"><div class="eyebrow">'+esc(sectionDate)+' · 两人旅行费用</div><h1>'+fmt((sumCents(pre)+sumCents(spent))/100)+'</h1><div class="ledger-split"><div><span>预订费用</span><strong>'+fmt(sumCents(pre)/100)+'</strong></div><div><span>途中费用</span><strong>'+fmt(sumCents(spent)/100)+'</strong></div></div></div>'+
 '<div class="card ledger-filter"><h3>按日期查看</h3><div class="dates" id="ledgerDates">'+dateButtons+'</div><div class="ledger-pills">'+typeButtons+'</div></div>'+
 section('途中记账')+'<div class="card ledger-form"><form id="expense"><label>用途<input class="field" name="title" required maxlength="70" placeholder="例如：雪乡晚餐"></label><div class="grid2"><label>付款人（可选）<select class="field" name="payer">'+options(['未标注','旅伴A','旅伴B'])+'</select></label><label>分类<select class="field" name="category">'+options(CATEGORIES)+'</select></label></div><div class="grid2 date-amount-grid"><label>日期<input class="field" name="date" type="date" value="'+esc(entryDate)+'" required></label><label>金额（元）<input class="field" name="amount" type="number" inputmode="decimal" min="0.01" max="100000" step="0.01" required placeholder="0.00"></label></div><button class="btn primary wide" type="submit">记一笔</button></form>'+button('moment','拍照、随笔并记账','btn ghost wide','data-date="'+esc(entryDate)+'"')+'</div>'+
 (ledgerType!=='spent'?section('预订费用 · '+fmt(sumCents(pre)/100))+'<div class="card">'+(pre.length?pre.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(r=>ledgerEntry(r,true)).join(''):'<p class="muted">没有已录入的预订费用。</p>')+'<p class="muted">来自私人行程的已知订单，住宿按入住晚数分配；合并票价无法拆出实际单程价时均摊并标注。请勿将这些订单再次记入途中费用。</p></div>':'')+
 (ledgerType!=='prepaid'?section('途中费用 · '+fmt(sumCents(spent)/100))+'<div class="card">'+(spent.length?spent.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id)).map(r=>ledgerEntry(r)).join(''):'<p class="muted">还没有符合日期的记录。</p>')+'</div>':'')+
 '<details class="card"><summary>每日费用汇总</summary>'+days.map(d=>{const p=sumCents(allPre.filter(r=>r.date===d)),s=sumCents(allSpent.filter(r=>r.date===d));return '<div class="listline ledger-entry"><div><strong>'+esc(label(d))+'</strong><div class="ledger-meta">预订 '+fmt(p/100)+' · 途中 '+fmt(s/100)+'</div></div><span class="money">'+fmt((p+s)/100)+'</span></div>'}).join('')+(unassigned.length?'<p class="muted">另有 '+fmt(sumCents(unassigned)/100)+' 预订费用待分配日期。</p>':'')+'</details>'+
 '<details class="card"><summary>分类统计（途中费用）</summary>'+CATEGORIES.map(c=>{const total=sumCents(spent.filter(r=>r.category===c));return total?'<div class="listline row"><span>'+esc(c)+'</span><span class="money">'+fmt(total/100)+'</span></div>':''}).join('')+'</details>'+
 syncUi()+'<details class="card"><summary>出发前预算基准</summary>'+data.budget.map(x=>'<div class="listline row"><span>'+esc(x.title)+'</span><span class="money">'+fmt(x.low)+'–'+fmt(x.high)+'</span></div>').join('')+'<p class="muted">基准总预算约 '+fmt(base+low)+'–'+fmt(base+high)+'，另加未知票价、装备及未退款款项。不是实时剩余额度。</p></details>';
}
