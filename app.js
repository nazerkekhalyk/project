'use strict';

// KinoBilet оқу демосы: барлық бронь осы құрылғының localStorage қоймасында сақталады.
const films = [
  {id:'dune', hall:1, title:'Дюна: Екінші бөлім', genre:'Фантастика', duration:166, age:16, times:['12:30','16:10','19:30'], price:2000, description:'Арракис шөлінде Пол Атрейдес өз халқының тағдырын шешетін күреске аттанады.'},
  {id:'interstellar', hall:2, title:'Интерстеллар', genre:'Фантастика', duration:169, age:12, times:['11:00','15:20','20:15'], price:1800, description:'Адамзатқа жаңа мекен іздеген зерттеушілер ғарыш пен уақыттың шегінен өтеді.'},
  {id:'inception', hall:1, title:'Бастау', genre:'Фантастика', duration:148, age:16, times:['13:40','17:30','21:00'], price:1800, description:'Түстер әлемінде ой ұрлайтын маманға ең күрделі тапсырма жүктеледі.'},
  {id:'avatar', hall:2, title:'Аватар: Су жолы', genre:'Шытырман оқиға', duration:192, age:12, times:['10:20','14:20','18:30'], price:2100, description:'Джейк пен Нейтири отбасын қорғау үшін Пандораның жаңа әлемін зерттейді.'}
];
const $ = id => document.getElementById(id);
const storageKey = 'kinobilet.bookings.v2';
const legacyKey = 'kinobilet.bookings.v1';
const modal = $('modal');
const HOLD_MS = 10 * 60 * 1000;
function todayKey(offset=0) {
  const local = new Date(Date.now() + 5*3600000 + offset*86400000);
  return local.toISOString().slice(0,10);
}
const days = Array.from({length:5},(_,i)=>todayKey(i));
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
  const fixed={dune:['B4','B5','C4','C5','D6'],interstellar:['A2','C3','D4'],inception:['B3','D3','D4'],avatar:['A4','B6','E3']};
  const key=sessionKey(b);
  return new Set([...fixed[b.film.id],...state.tickets.filter(t=>t.session===key).flatMap(t=>t.seats),...state.holds.filter(h=>h.session===key && h.id!==b.holdId).flatMap(h=>h.seats)]);
}
function renderDates() {
  $('dates').innerHTML=days.map((day,i)=>'<button class="day" data-day="'+day+'" aria-pressed="'+(day===activeDay)+'">'+(i===0?'Бүгін':i===1?'Ертең':dateLabel(day))+'</button>').join('');
}
function renderFilms() {
  const genre=$('genre').value;
  const filtered=films.filter(f=>!genre||f.genre===genre);
  $('film-grid').innerHTML=filtered.length?filtered.map(f=>'<article class="card"><img class="poster" src="'+f.id+'.jpg" alt="" loading="lazy"><div class="card-body"><h3>'+f.title+'</h3><p class="muted">'+f.genre+' · '+f.duration+' мин · '+f.age+'+</p><p class="film-description">'+f.description+'</p><p class="hall-label">'+f.hall+'-зал · '+money(f.price)+' / орын</p><div class="times">'+f.times.map(t=>'<button class="time" data-film="'+f.id+'" data-time="'+t+'" aria-label="'+f.title+', '+t+'">'+t+'</button>').join('')+'</div></div></article>').join(''):'<p class="empty">Бұл жанрда фильм жоқ. Басқа жанрды таңдаңыз.</p>';
}
const seats=Array.from({length:48},(_,i)=>'ABCDEF'[Math.floor(i/8)]+(i%8+1));
function renderBooking() {
  const b=booking;showModal('Сеанс пен орындар');
  let state;try{state=readState();}catch{$('modal-body').textContent='Бұл браузерде жергілікті сақтау қолжетімсіз. Бронь жасау мүмкін болмады.';return;}
  const blocked=occupied(b,state);
  $('modal-body').innerHTML='<h3>'+b.film.title+'</h3><p class="muted">'+dateLabel(b.day)+' · '+b.time+' · '+b.film.hall+'-зал · '+money(b.film.price)+' / орын</p><div class="step"><p>Сеанс уақыты</p><div class="times">'+b.film.times.map(t=>'<button class="time" data-set-time="'+t+'" aria-pressed="'+(t===b.time)+'">'+t+'</button>').join('')+'</div></div><div class="screen">ЭКРАН</div><div class="seatmap" aria-label="Залдағы орындар">'+seats.map(s=>'<button class="seat" data-seat="'+s+'" aria-pressed="'+b.selected.has(s)+'" '+(blocked.has(s)?'disabled':'')+' aria-label="'+s+' орны'+(blocked.has(s)?', бос емес':'')+'">'+s+'</button>').join('')+'</div><p class="legend">Бос · Таңдалған · Бос емес</p><div class="confirm"><div id="total" aria-live="polite"></div><button class="primary" id="confirm">10 минутқа ұстау</button></div><p class="status" id="status" role="status">Төлем бұл оқу демосында алынбайды.</p>';
  updateTotal();
}
function updateTotal(){ $('total').textContent=booking.selected.size+' орын · '+money(booking.selected.size*booking.film.price);$('confirm').disabled=pending||!booking.selected.size; }
async function createHold() {
  if(pending||!booking?.selected.size)return;
  const b=booking;pending=true;updateTotal();
  const hold={id:crypto.randomUUID(),session:sessionKey(b),filmId:b.film.id,day:b.day,time:b.time,seats:[...b.selected].sort(),total:b.selected.size*b.film.price,createdAt:Date.now(),expiresAt:Date.now()+HOLD_MS};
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
  $('modal-body').innerHTML='<div class="hold-banner"><span>Орындар сіз үшін уақытша ұсталды</span><strong id="countdown"></strong></div><h3>'+booking.film.title+'</h3><p class="muted">'+dateLabel(hold.day)+' · '+hold.time+' · '+booking.film.hall+'-зал · '+hold.seats.join(', ')+'</p><div class="payment-box"><p class="label">ТӨЛЕМДІҢ СЫНАҚ РЕЖИМІ</p><h3>'+money(hold.total)+'</h3><p>Бұл тек оқу демосының көрінісі. Ақша алынбайды, банкке сұрау жіберілмейді.</p><button class="primary" id="pay-demo">Сынақ төлемін растау</button></div><button class="text-button" id="release-hold">Орындарды босату</button><p class="status" id="status" role="status"></p>';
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
    for(const t of tickets){const film=films.find(f=>f.id===t.filmId);if(!film)continue;const card=document.createElement('article');card.className='ticket';const title=document.createElement('h3');title.textContent=film.title;const details=document.createElement('p');details.textContent=dateLabel(t.day)+' · '+t.time+' · '+film.hall+'-зал · '+t.seats.join(', ');const code=document.createElement('p');code.className='ticket-code';code.textContent='Оқу бронь коды · '+t.code;const price=document.createElement('p');price.textContent=money(t.total)+' · төлем алынған жоқ';const cancel=document.createElement('button');cancel.className='outline';cancel.textContent='Броньды жою';cancel.addEventListener('click',async()=>{cancel.disabled=true;try{await changeState(s=>{s.tickets=s.tickets.filter(x=>x.code!==t.code);});showTickets();}catch{cancel.disabled=false;}});card.append(title,details,code,price,cancel);body.append(card);}
  }catch{body.textContent='Билеттерді осы браузерден оқу мүмкін болмады.';}
}
$('close').onclick=()=>{clearInterval(holdTimer);modal.close();};
$('tickets').onclick=()=>showTickets();
$('genre').onchange=renderFilms;
$('dates').addEventListener('click',e=>{const day=e.target.dataset.day;if(!day)return;activeDay=day;renderDates();$('dates').querySelector('[aria-pressed=true]').focus();});
document.addEventListener('click',e=>{
  const button=e.target.closest('button');if(!button)return;
  if(button.dataset.film){const film=films.find(f=>f.id===button.dataset.film);booking={film,day:activeDay,time:button.dataset.time||film.times[0],selected:new Set()};renderBooking();}
  if(button.dataset.setTime&&!pending){booking.time=button.dataset.setTime;booking.selected.clear();renderBooking();$('modal-body').querySelector('[data-set-time][aria-pressed=true]').focus();}
  if(button.dataset.seat&&!pending){const s=button.dataset.seat;booking.selected.has(s)?booking.selected.delete(s):booking.selected.add(s);button.setAttribute('aria-pressed',String(booking.selected.has(s)));updateTotal();}
  if(button.id==='confirm')createHold();
  if(button.id==='pay-demo')finishDemoPayment();
  if(button.id==='release-hold')releaseHold();
});
window.addEventListener('storage',e=>{if(e.key!==storageKey||!modal.open||pending)return;if(booking&&!booking.holdId){booking.selected.clear();renderBooking();}else if(!booking)showTickets();});
renderDates();renderFilms();
