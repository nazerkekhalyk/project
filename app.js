'use strict';
const films = [
  {id:'dune', hall:1, title:'Дюна: Екінші бөлім', genre:'Фантастика', duration:166, age:16, times:['12:30','16:10','19:30'], price:2000},
  {id:'interstellar', hall:2, title:'Интерстеллар', genre:'Фантастика', duration:169, age:12, times:['11:00','15:20','20:15'], price:1800},
  {id:'inception', hall:3, title:'Бастау', genre:'Фантастика', duration:148, age:16, times:['13:40','17:30','21:00'], price:1800},
  {id:'avatar', hall:4, title:'Аватар: Су жолы', genre:'Шытырман оқиға', duration:192, age:12, times:['10:20','14:20','18:30'], price:2100}
];
const $ = id => document.getElementById(id);
const storageKey = 'kinobilet.bookings.v1';
const modal = $('modal');
function todayKey(offset = 0) {
  const day = new Date(Date.now() + 5 * 3600000 + offset * 86400000);
  return day.toISOString().slice(0,10);
}
const days = Array.from({length:5}, (_,i) => todayKey(i));
const dateLabel = key => new Intl.DateTimeFormat('kk-KZ',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(key));
const money = value => new Intl.NumberFormat('kk-KZ').format(value) + ' ₸';
let activeDay = days[0];
let booking = null;
let pending = false;

function readTickets(){
  const value = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (!Array.isArray(value)) throw new Error('Invalid storage');
  return value;
}
async function updateTickets(change) {
  const write = () => {
    const result = change(readTickets());
    localStorage.setItem(storageKey, JSON.stringify(result));
  };
  if (navigator.locks) return navigator.locks.request(storageKey, write);
  write();
}
function showModal(title) {
  $('modal-title').textContent = title;
  if (!modal.open) modal.showModal();
}
function renderDates(){
  $('dates').innerHTML = days.map((day,i) => '<button class="day" data-day="'+day+'" aria-pressed="'+(day===activeDay)+'">'+(i===0?'Бүгін':i===1?'Ертең':dateLabel(day))+'</button>').join('');
}
function renderFilms(){
  const genre = $('genre').value;
  $('film-grid').innerHTML = films.filter(f => !genre || f.genre===genre).map(f =>
    '<article class="card"><img class="poster" src="'+f.id+'.jpg" alt="" loading="lazy"><div class="card-body"><h3>'+f.title+'</h3><p class="muted">'+f.genre+' · '+f.duration+' мин · '+f.age+'+</p><div class="times">'+f.times.map(t => '<button class="time" data-film="'+f.id+'" data-time="'+t+'" aria-label="'+f.title+', '+t+'">'+t+'</button>').join('')+'</div></div></article>').join('');
}
const seats = Array.from({length:48},(_,i)=> 'ABCDEF'[Math.floor(i/8)] + (i%8+1));
const sessionKey = b => [b.film.id,b.day,b.time].join('/');
function unavailable(b,tickets) {
  const fixed = {dune:['B4','B5','C4','C5','D6'],interstellar:['A2','C3','D4'],inception:['B3','D3','D4'],avatar:['A4','B6','E3']};
  return new Set([...fixed[b.film.id], ...tickets.filter(t => t.session===sessionKey(b)).flatMap(t => t.seats)]);
}
function renderBooking(){
  const b = booking;
  showModal('Билет брондау');
  let blocked;
  try { blocked=unavailable(b,readTickets()); }
  catch { $('modal-body').textContent='Браузердің сақтау орны қолжетімсіз. Брондау үшін браузерде жергілікті сақтауға рұқсат беріңіз.'; return; }
  $('modal-body').innerHTML = '<h3>'+b.film.title+'</h3><p class="muted">'+dateLabel(b.day)+' · '+b.film.hall+'-зал · '+money(b.film.price)+' / орын</p><div class="step"><p>Сеанс уақыты</p><div class="times">'+b.film.times.map(t => '<button class="time" data-set-time="'+t+'" aria-pressed="'+(t===b.time)+'">'+t+'</button>').join('')+'</div></div><div class="screen">ЭКРАН</div><div class="seatmap" aria-label="Залдағы орындар">'+seats.map(seat => '<button class="seat" data-seat="'+seat+'" aria-pressed="'+b.selected.has(seat)+'" '+(blocked.has(seat)?'disabled':'')+' aria-label="Орын '+seat+(blocked.has(seat)?', бос емес':'')+'">'+seat+'</button>').join('')+'</div><p class="legend">Сұр · бос &nbsp; Қызғылт сары · таңдалған &nbsp; Күңгірт · бос емес</p><div class="confirm"><div id="total" aria-live="polite"></div><button class="primary" id="confirm">Броньды растау</button></div><p class="status" id="status" role="status"></p>';
  updateTotal();
}
function updateTotal(){
  $('total').textContent=booking.selected.size+' орын · '+money(booking.selected.size * booking.film.price);
  $('confirm').disabled=pending || !booking.selected.size;
}
async function confirmBooking(){
  if (pending || !booking?.selected.size) return;
  const b=booking;
  const ticket={code:crypto.randomUUID().slice(0,8).toUpperCase(),filmId:b.film.id,session:sessionKey(b),day:b.day,time:b.time,seats:[...b.selected].sort(),total:b.selected.size*b.film.price};
  pending=true;
  updateTotal();
  try {
    await updateTickets(current => {
      const blocked=unavailable(b,current);
      if (ticket.seats.some(seat=>blocked.has(seat))) throw new Error('occupied');
      return [...current,ticket];
    });
    if (modal.open && booking===b) showTickets(ticket.code);
  } catch(error) {
    if (modal.open && booking===b) {
      if (error.message==='occupied') {b.selected.clear();renderBooking();}
      $('status').textContent=error.message==='occupied'?'Орынның бірін басқа бетте брондап қойды. Бос орындарды қайта таңдаңыз.':'Бронь сақталмады. Қайта көріңіз.';
    }
  } finally {
    pending=false;
    if (modal.open && booking===b && $('confirm')) updateTotal();
  }
}
function showTickets(newCode){
  booking=null;
  showModal('Менің билеттерім');
  const body=$('modal-body');
  body.replaceChildren();
  try {
    const tickets=readTickets().reverse();
    if (newCode) {
      const message=document.createElement('p');
      message.className='status';
      message.textContent='Бронь расталды · '+newCode;
      body.append(message);
    }
    if (!tickets.length) body.textContent='Әзірге брондалған билет жоқ.';
    for (const ticket of tickets) {
      const film=films.find(f=>f.id===ticket.filmId);
      if (!film) continue;
      const card=document.createElement('article');
      card.className='ticket';
      const title=document.createElement('h3');
      title.textContent=film.title;
      const details=document.createElement('p');
      details.textContent=dateLabel(ticket.day)+' · '+ticket.time+' · '+film.hall+'-зал · '+ticket.seats.join(', ');
      const code=document.createElement('p');
      code.textContent='Бронь коды '+ticket.code+' · '+money(ticket.total);
      const cancel=document.createElement('button');
      cancel.className='outline';
      cancel.textContent='Броньды жою';
      cancel.addEventListener('click',async ()=>{
        cancel.disabled=true;
        try {await updateTickets(current=>current.filter(t=>t.code!==ticket.code));if (modal.open && !booking) showTickets();}
        catch {cancel.disabled=false;code.textContent='Бронь жойылмады. Қайта көріңіз.';}
      });
      card.append(title,details,code,cancel);
      body.append(card);
    }
  } catch {body.textContent='Билеттерді оқу мүмкін болмады.';}
}
$('close').onclick=()=>modal.close();
$('tickets').onclick=()=>showTickets();
$('genre').onchange=renderFilms;
$('dates').addEventListener('click',event=>{
  const day=event.target.dataset.day;
  if (!day) return;
  activeDay=day;
  renderDates();
  $('dates').querySelector('[aria-pressed=true]').focus();
});
document.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if (!button) return;
  if (button.dataset.film) {
    const film=films.find(f=>f.id===button.dataset.film);
    booking={film,day:activeDay,time:button.dataset.time || film.times[0],selected:new Set()};
    renderBooking();
  }
  if (button.dataset.setTime && !pending) {
    booking.time=button.dataset.setTime;
    booking.selected.clear();
    renderBooking();
    $('modal-body').querySelector('[data-set-time][aria-pressed=true]').focus();
  }
  if (button.dataset.seat && !pending) {
    const seat=button.dataset.seat;
    if (booking.selected.has(seat)) booking.selected.delete(seat);
    else booking.selected.add(seat);
    button.setAttribute('aria-pressed',String(booking.selected.has(seat)));
    updateTotal();
  }
  if (button.id==='confirm') confirmBooking();
});
window.addEventListener('storage',event=>{
  if(event.key!==storageKey || !modal.open || pending) return;
  if (booking) {
    booking.selected.clear();
    renderBooking();
  } else showTickets();
});
renderDates();
renderFilms();
