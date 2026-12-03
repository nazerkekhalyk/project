'use strict';

// KinoBilet оқу демосы: барлық бронь осы құрылғының localStorage қоймасында сақталады.
const films = [
  {id:'bauyr',hall:1,title:'Бауыр',genre:'Комедия',duration:105,age:12,times:['19:00'],prices:[1800],description:'Қазақстандық комедия. Қызылордадағы бүгінгі прокат афишасына енгізілді.'},
  {id:'operation-ui',hall:2,title:'Операция «Үй»',genre:'Комедия · Драма',duration:110,age:14,times:['10:30','14:15','17:20','22:10'],prices:[1000,1000,1500,1800],description:'Қазақстандық комедия-драма. Қызылордадағы бүгінгі прокат афишасына енгізілді.'},
  {id:'psychologist',hall:1,title:'Психолог',genre:'Комедия',duration:100,age:16,times:['17:30','20:50'],prices:[1500,1800],description:'Қазақстандық комедия. Қызылордадағы бүгінгі прокат афишасына енгізілді.'},
  {id:'remember',hall:2,title:'Ұмытпа',genre:'Драма',duration:100,age:12,times:['12:40'],prices:[1000],description:'Қазақстандық драма. Қызылордадағы бүгінгі прокат афишасына енгізілді.'},
  {id:'witch-forest',hall:1,title:'Ведьмин лес',genre:'Шытырман оқиға · Анимация',duration:95,age:6,times:['10:20'],prices:[1000],description:'Шетелдік шытырман оқиғалы анимация. Қызылордадағы бүгінгі прокат афишасына енгізілді.'},
  {id:'fockers',hall:2,title:'Знакомство с Факерами: Новая глава',genre:'Комедия',duration:105,age:16,times:['12:10','00:00'],prices:[1000,1800],description:'Шетелдік комедия. Қызылордадағы бүгінгі прокат афишасына енгізілді.'},
  {id:'harvest',hall:1,title:'Голодные игры: Рассвет Жатвы',genre:'Фантастика · Шытырман оқиға',duration:150,age:16,times:['23:50'],prices:[1800],description:'«Голодные игры» әлеміндегі жаңа бөлім. Қызылордадағы бүгінгі прокат афишасына енгізілді.'}
];
const ticketTypes={adult:{label:'Ересектерге',factor:1},student:{label:'Студенттік',factor:.8},child:{label:'Балаларға',factor:.7}};
const $ = id => document.getElementById(id);
const storageKey = 'kinobilet.bookings.v3';
const legacyKey = 'kinobilet.bookings.v1';
const modal = $('modal');
const HOLD_MS = 10 * 60 * 1000;
function todayKey(offset=0) {
  const local = new Date(Date.now() + 5*3600000 + offset*86400000);
  return local.toISOString().slice(0,10);
}
const days = ['2026-12-03'];
const dateLabel = key => new Intl.DateTimeFormat('kk-KZ',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(key));
const money = value => new Intl.NumberFormat('kk-KZ').format(value)+' ₸';
let activeDay=days[0], booking=null, pending=false, holdTimer=null;

function readState() {
  let state;
  try { state=JSON.parse(localStorage.getItem(storageKey)||'null'); }
  catch { throw new Error('storage'); }
  if (!state || !Array.isArray(state.tickets) || !Array.isArray(state.holds)) {
    let old=[];
    try { old=JSON.parse(localStorage.getItem(legacyKey)||'[]'); } catch { old=[]; }
    state={tickets:Array.isArray(old)?old:[],holds:[]};
  }
  const before=state.holds.length;
  state.holds=state.holds.filter(h=>h.expiresAt>Date.now());
  if (state.holds.length!==before) localStorage.setItem(storageKey,JSON.stringify(state));
  return state;
}
function writeState(state) { localStorage.setItem(storageKey,JSON.stringify(state)); }
async function changeState(change) {
  const write=()=>{const state=readState();change(state);writeState(state);};
  if (navigator.locks) return navigator.locks.request(storageKey,write);
  write();
}
function showModal(title) { $('modal-title').textContent=title; if(!modal.open) modal.showModal(); }
function sessionKey(b) { return [b.film.id,b.day,b.time].join('/'); }
function pruneHolds() { try { readState(); } catch {} }
function occupied(b,state) {
  const fixed={};
  const key=sessionKey(b);
  return new Set([...(fixed[b.film.id]||[]),...state.tickets.filter(t=>t.session===key).flatMap(t=>t.seats),...state.holds.filter(h=>h.session===key && h.id!==b.holdId).flatMap(h=>h.seats)]);
}
function renderDates() {
  $('dates').innerHTML='<span class="day date-verified">3 желтоқсан · тексерілген күн</span>';
}
function renderFilms() {
  const genre=$('genre').value;
  const filtered=films.filter(f=>!genre||f.genre.includes(genre));
  $('film-grid').innerHTML=filtered.length?filtered.map(f=>'<article class="card"><div class="poster poster--'+f.id+'"><span>'+f.age+'+</span><strong>'+f.title+'</strong><small>ҚЫЗЫЛОРДА · 03.12.2026</small></div><div class="card-body"><h3>'+f.title+'</h3><p class="muted">'+f.genre+' · '+f.duration+' мин · '+f.age+'+</p><p class="film-description">'+f.description+'</p><p class="hall-label">Left Cinema · бағасы '+money(Math.min(...f.prices))+' бастап</p><div class="times">'+f.times.map((t,i)=>'<button class="time" data-film="'+f.id+'" data-time="'+t+'" data-price="'+f.prices[i]+'" aria-label="'+f.title+', '+t+'">'+t+'</button>').join('')+'</div></div></article>').join(''):'<p class="empty">Бұл жанрда фильм жоқ. Басқа жанрды таңдаңыз.</p>';
}
const seats=Array.from({length:48},(_,i)=>'ABCDEF'[Math.floor(i/8)]+(i%8+1));
function renderBooking() {
  const b=booking;showModal('Сеанс пен орындар');
  let state;try{state=readState();}catch{$('modal-body').textContent='Бұл браузерде жергілікті сақтау қолжетімсіз. Бронь жасау мүмкін болмады.';return;}
  const blocked=occupied(b,state);
  $('modal-body').innerHTML='<h3>'+b.film.title+'</h3><p class="muted">3 желтоқсан 2026 · '+b.time+' · '+b.venue+' · '+money(b.basePrice)+' бастап</p><p class="ticket-type-title">Билет түрін таңдап, орындарды белгілеңіз</p><div class="ticket-types" role="group" aria-label="Билет түрі">'+Object.entries(ticketTypes).map(([key,type])=>'<button class="type-button" data-type="'+key+'" aria-pressed="'+(b.activeType===key)+'"><strong>'+type.label+'</strong><small>'+money(Math.round(b.basePrice*type.factor))+' / орын</small></button>').join('')+'</div><div class="screen">ЭКРАН</div><div class="seatmap" aria-label="Залдағы орындар">'+seats.map(s=>'<button class="seat" data-seat="'+s+'" aria-pressed="'+b.selected.has(s)+'" '+(blocked.has(s)?'disabled':'')+' aria-label="'+s+' орны'+(b.selected.has(s)?', '+ticketTypes[b.selected.get(s)].label:'')+(blocked.has(s)?', бос емес':'')+'">'+s+'</button>').join('')+'</div><p class="legend">Бос · Таңдалған · Бос емес</p><div class="confirm"><div id="total" aria-live="polite"></div><button class="primary" id="confirm">10 минутқа ұстау</button></div><p class="status" id="status" role="status">Студенттікке куәлік қажет. Студентке 20%, балаға 30% жеңілдік — тек оқу демосының шарты; нақты тариф кассада анықталады.</p>';
  updateTotal();
}
function updateTotal(){const counts={adult:0,student:0,child:0};for(const type of booking.selected.values())counts[type]++;const sum=[...booking.selected.values()].reduce((n,type)=>n+Math.round(booking.basePrice*ticketTypes[type].factor),0);$('total').textContent=counts.adult+' ересек · '+counts.student+' студент · '+counts.child+' бала · '+money(sum);$('confirm').disabled=pending||!booking.selected.size;}
async function createHold() {
  if(pending||!booking?.selected.size)return;
  const b=booking;pending=true;updateTotal();
  const seatTypes=Object.fromEntries(b.selected);
  const total=[...b.selected.values()].reduce((n,type)=>n+Math.round(b.basePrice*ticketTypes[type].factor),0);
  const hold={id:crypto.randomUUID(),session:sessionKey(b),filmId:b.film.id,day:b.day,time:b.time,venue:b.venue,seats:[...b.selected.keys()].sort(),seatTypes,total,createdAt:Date.now(),expiresAt:Date.now()+HOLD_MS};
  try {
    await changeState(state=>{const taken=occupied(b,state);if(hold.seats.some(s=>taken.has(s)))throw new Error('taken');state.holds.push(hold);});
    if(modal.open&&booking===b){b.holdId=hold.id;renderPayment(hold);}
  } catch(e) {
    if(modal.open&&booking===b){if(e.message==='taken'){b.selected.clear();renderBooking();$('status').textContent='Орын жаңадан бос емес болды. Басқа орындарды таңдаңыз.';}else $('status').textContent='Бронь жасалмады. Қайта көріңіз.';}
  } finally{pending=false;}
}
function renderPayment(hold) {
  const left=Math.max(0,hold.expiresAt-Date.now());
  $('modal-title').textContent='Броньды аяқтау';
  $('modal-body').innerHTML='<div class="hold-banner"><span>Орындар сіз үшін уақытша ұсталды</span><strong id="countdown"></strong></div><h3>'+booking.film.title+'</h3><p class="muted">3 желтоқсан 2026 · '+hold.time+' · '+hold.venue+' · '+hold.seats.join(', ')+'</p><p class="muted">'+hold.seats.map(s=>s+' — '+ticketTypes[hold.seatTypes[s]].label).join(' · ')+'</p><div class="payment-box"><p class="label">ТӨЛЕМДІҢ СЫНАҚ РЕЖИМІ</p><h3>'+money(hold.total)+'</h3><p>Бұл тек оқу демосының көрінісі. Ақша алынбайды, банкке сұрау жіберілмейді.</p><button class="primary" id="pay-demo">Сынақ төлемін растау</button></div><button class="text-button" id="release-hold">Орындарды босату</button><p class="status" id="status" role="status"></p>';
  updateCountdown(hold);
  clearInterval(holdTimer);holdTimer=setInterval(()=>updateCountdown(hold),1000);
}
function updateCountdown(hold) {
  const el=$('countdown');if(!el)return;
  const ms=hold.expiresAt-Date.now();
  if(ms<=0){clearInterval(holdTimer);el.textContent='Уақыт аяқталды';if($('pay-demo'))$('pay-demo').disabled=true;return;}
  const m=Math.floor(ms/60000),s=Math.floor(ms%60000/1000);el.textContent=String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
}
async function finishDemoPayment() {
  if(pending||!booking?.holdId)return;
  const b=booking;pending=true;const button=$('pay-demo');if(button)button.disabled=true;
  try {
    let issued;
    await changeState(state=>{
      const hold=state.holds.find(h=>h.id===b.holdId);
      if(!hold||hold.expiresAt<=Date.now())throw new Error('expired');
      if(occupied(b,state).size && hold.seats.some(s=>occupied(b,state).has(s)))throw new Error('taken');
      issued={code:crypto.randomUUID().slice(0,8).toUpperCase(),...hold,status:'Сынақ режимінде расталды'};
      state.holds=state.holds.filter(h=>h.id!==hold.id);state.tickets.push(issued);
    });
    clearInterval(holdTimer);booking=null;showTickets(issued.code);
  } catch(e) {
    if($('status'))$('status').textContent=e.message==='expired'?'Уақыт аяқталды. Орындар босатылды.':'Бронь аяқталмады. Орындар тізімін тексеріңіз.';
    if(button)button.disabled=e.message==='expired';
  } finally{pending=false;}
}
async function releaseHold() { const id=booking?.holdId;if(!id)return;try{await changeState(s=>{s.holds=s.holds.filter(h=>h.id!==id);});clearInterval(holdTimer);booking.holdId=null;booking.selected.clear();renderBooking();}catch{} }
function showTickets(newCode) {
  booking=null;clearInterval(holdTimer);showModal('Менің билеттерім');const body=$('modal-body');body.replaceChildren();
  try {
    const tickets=readState().tickets.slice().reverse();
    if(newCode){const p=document.createElement('p');p.className='status';p.textContent='Оқу демосында бронь расталды · '+newCode+' · төлем алынған жоқ';body.append(p);}
    if(!tickets.length){body.innerHTML+='<p class="empty">Әзірге билет жоқ. Афишадан фильм таңдап, орындарды брондаңыз.</p>';return;}
    for(const t of tickets){const film=films.find(f=>f.id===t.filmId);if(!film)continue;const card=document.createElement('article');card.className='ticket';const title=document.createElement('h3');title.textContent=film.title;const types=document.createElement('p');types.textContent=t.seatTypes? t.seats.map(s=>s+' — '+(ticketTypes[t.seatTypes[s]]?.label||'Билет')).join(' · '):t.seats.join(', ');const details=document.createElement('p');details.textContent=dateLabel(t.day)+' · '+t.time+' · '+(t.venue||'Left Cinema');const code=document.createElement('p');code.className='ticket-code';code.textContent='Оқу бронь коды · '+t.code;const price=document.createElement('p');price.textContent=money(t.total)+' · төлем алынған жоқ';const cancel=document.createElement('button');cancel.className='outline';cancel.textContent='Броньды жою';cancel.addEventListener('click',async()=>{cancel.disabled=true;try{await changeState(s=>{s.tickets=s.tickets.filter(x=>x.code!==t.code);});showTickets();}catch{cancel.disabled=false;}});card.append(title,details,types,code,price,cancel);body.append(card);}
  }catch{body.textContent='Билеттерді осы браузерден оқу мүмкін болмады.';}
}
$('close').onclick=()=>{clearInterval(holdTimer);modal.close();};
$('tickets').onclick=()=>showTickets();
$('genre').onchange=renderFilms;
$('dates').addEventListener('click',e=>{const day=e.target.dataset.day;if(!day)return;activeDay=day;renderDates();$('dates').querySelector('[aria-pressed=true]').focus();});
document.addEventListener('click',e=>{
  const button=e.target.closest('button');if(!button)return;
  if(button.dataset.film){const film=films.find(f=>f.id===button.dataset.film);booking={film,day:activeDay,time:button.dataset.time,basePrice:Number(button.dataset.price),venue:'Left Cinema · Сол жағалау',activeType:'adult',selected:new Map()};renderBooking();}
  if(button.dataset.type&&!pending){booking.activeType=button.dataset.type;renderBooking();$('modal-body').querySelector('[data-type="'+booking.activeType+'"]').focus();}
  if(button.dataset.seat&&!pending){const s=button.dataset.seat;if(booking.selected.has(s))booking.selected.delete(s);else booking.selected.set(s,booking.activeType);renderBooking();$('modal-body').querySelector('[data-seat="'+s+'"]').focus();}
  if(button.id==='confirm')createHold();
  if(button.id==='pay-demo')finishDemoPayment();
  if(button.id==='release-hold')releaseHold();
});
window.addEventListener('storage',e=>{if(e.key!==storageKey||!modal.open||pending)return;if(booking&&!booking.holdId){booking.selected.clear();renderBooking();}else if(!booking)showTickets();});
renderDates();renderFilms();
