import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Pool } from 'pg';
import { z } from 'zod';
import { validatePassword } from './account-core.mjs';
import { canAddSeats, MAX_SEATS_PER_SHOWTIME } from './booking-core.mjs';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const required = ['DATABASE_URL', 'JWT_SECRET', 'FRONTEND_ORIGIN'];
for (const key of required) if (!process.env[key]) throw new Error(`Missing ${key}; configure backend environment variables.`);
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : undefined });
const app = express();
app.set('trust proxy', process.env.NODE_ENV === 'production' ? 1 : 0);
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_ORIGIN, credentials: true, methods: ['GET','POST','DELETE'] }));
app.use(express.json({ limit: '32kb' }));
app.use(cookieParser());
const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: true, legacyHeaders: false });
const SESSION_MS=7*24*60*60*1000;
const cookieOpts = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: SESSION_MS };
const tokenFor = (user,jti) => jwt.sign({ sub: user.id, email: user.email, jti }, process.env.JWT_SECRET, { expiresIn: '7d', issuer: 'kinobilet' });
async function issueSession(user,res){const sid=randomUUID();const expiresAt=new Date(Date.now()+SESSION_MS);await pool.query('INSERT INTO sessions(sid,user_id,expires_at) VALUES($1,$2,$3)',[sid,user.id,expiresAt]);res.cookie('kb_session',tokenFor(user,sid),cookieOpts);}
function passwordIsAllowed(password){return validatePassword(password).valid;}
const auth = async (req, res, next) => {
  try {
    const token=req.cookies.kb_session;if(!token)return res.status(401).json({error:'Кіру қажет.'});
    const payload=jwt.verify(token,process.env.JWT_SECRET,{issuer:'kinobilet'});
    const result=await pool.query('SELECT u.id,u.email,u.username,u.name FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.sid=$1 AND s.user_id=$2 AND s.expires_at>now()',[payload.jti,payload.sub]);
    if(!result.rowCount)return res.status(401).json({error:'Сеанс аяқталды.'});req.user=result.rows[0];next();
  }catch{res.status(401).json({error:'Сеанс жарамсыз немесе аяқталған.'});}
};
const emailSchema=z.string().trim().email().max(254).transform(v=>v.toLowerCase());
const usernameSchema=z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,24}$/).refine(value=>!['admin','support','kinobilet','root'].includes(value));
const passwordSchema=z.string().min(12).max(128).refine(value=>Buffer.byteLength(value,'utf8')<=72,'Құпиясөз тым ұзын. UTF-8 өлшемі 72 байттан аспауы керек.').refine(passwordIsAllowed,'Жиі қолданылатын құпиясөзді таңдамаңыз.');
const authSchema=z.object({username:usernameSchema,email:emailSchema,password:passwordSchema,name:z.string().trim().min(2).max(80)});
app.get('/api/health',async(_req,res)=>{try{await pool.query('SELECT 1');res.json({ok:true,service:'KinoBilet API'});}catch{res.status(503).json({ok:false});}});
app.post('/api/auth/register',authLimit,async(req,res)=>{
  const parsed=authSchema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:'Логин, email, аты немесе құпиясөз шарттарын тексеріңіз.'});
  const {username,email,password,name}=parsed.data;
  try{const hash=await bcrypt.hash(password,12);const {rows}=await pool.query('INSERT INTO users(username,email,name,password_hash) VALUES($1,$2,$3,$4) RETURNING id,username,email,name',[username,email,name,hash]);await issueSession(rows[0],res);res.status(201).json({user:rows[0]});}
  catch(e){if(e.code==='23505')return res.status(409).json({error:'Бұл логин немесе email тіркеліп қойған.'});res.status(500).json({error:'Тіркелу аяқталмады.'});}
});
app.post('/api/auth/login',authLimit,async(req,res)=>{
  const parsed=z.object({login:z.string().trim().min(3).max(254),password:z.string().min(1).max(128)}).safeParse(req.body);if(!parsed.success)return res.status(400).json({error:'Логин немесе email мен құпиясөзді енгізіңіз.'});
  const login=parsed.data.login.toLowerCase();const {rows}=await pool.query('SELECT id,username,email,name,password_hash FROM users WHERE email=$1 OR username=$1',[login]);
  if(!rows[0]||!(await bcrypt.compare(parsed.data.password,rows[0].password_hash)))return res.status(401).json({error:'Логин/email немесе құпиясөз қате.'});
  const {password_hash,...user}=rows[0];await issueSession(user,res);res.json({user});
});
app.post('/api/auth/logout',async(req,res)=>{try{const payload=jwt.verify(req.cookies.kb_session||'',process.env.JWT_SECRET,{issuer:'kinobilet'});if(payload.jti)await pool.query('DELETE FROM sessions WHERE sid=$1',[payload.jti]);}catch{}res.clearCookie('kb_session',{...cookieOpts,maxAge:undefined}).status(204).end();});
app.get('/api/auth/me',auth,(req,res)=>res.json({user:req.user}));
app.get('/api/cities', async (_req,res) => { const {rows}=await pool.query('SELECT id,name_kk FROM cities ORDER BY name_kk'); res.json(rows); });
app.get('/api/cinemas', async (req,res) => { const city=z.string().min(2).max(40).safeParse(req.query.city); if(!city.success) return res.status(400).json({error:'Қаланы көрсетіңіз.'}); const {rows}=await pool.query('SELECT id,name,address,data_source FROM cinemas WHERE city_id=$1 ORDER BY name',[city.data]); res.json(rows); });
app.get('/api/showtimes', async (req,res) => { const parsed=z.object({cinema:z.string().min(2).max(100),from:z.coerce.date(),to:z.coerce.date()}).safeParse(req.query); if(!parsed.success) return res.status(400).json({error:'Кинотеатр мен күн аралығын көрсетіңіз.'}); const {rows}=await pool.query(`SELECT s.id,s.starts_at,s.price_kzt,f.id film_id,f.title_kk,f.title_original,f.genre,f.duration_minutes,f.age_rating,f.poster_url,h.name hall,c.id cinema_id,c.name cinema,c.address FROM showtimes s JOIN films f ON f.id=s.film_id JOIN halls h ON h.id=s.hall_id JOIN cinemas c ON c.id=h.cinema_id WHERE c.id=$1 AND s.starts_at >= $2 AND s.starts_at < $3 ORDER BY s.starts_at`,[parsed.data.cinema,parsed.data.from,parsed.data.to]); res.json(rows); });
app.post('/api/reservations', auth, async (req,res) => {
  const parsed=z.object({showtimeId:z.string().min(1).max(100),seats:z.array(z.string().min(1).max(12)).min(1).max(MAX_SEATS_PER_SHOWTIME),ticketTypes:z.array(z.enum(['adult','student','child'])).min(1).max(MAX_SEATS_PER_SHOWTIME)}).safeParse(req.body);
  if(!parsed.success||parsed.data.seats.length!==parsed.data.ticketTypes.length||new Set(parsed.data.seats).size!==parsed.data.seats.length) return res.status(400).json({error:'Сеанс пен орындар тізімін тексеріңіз.'});
  const client=await pool.connect();
  try { await client.query('BEGIN'); const show=(await client.query(`SELECT s.id,s.price_kzt,s.starts_at,h.seats,h.name hall,c.name cinema FROM showtimes s JOIN halls h ON h.id=s.hall_id JOIN cinemas c ON c.id=h.cinema_id WHERE s.id=$1 FOR UPDATE OF s`,[parsed.data.showtimeId])).rows[0]; if(!show) throw Object.assign(new Error('Сеанс табылмады.'),{status:404});
    const allowed=new Set(show.seats.map(x=>typeof x==='string'?x:x.code)); if(parsed.data.seats.some(seat=>!allowed.has(seat))) throw Object.assign(new Error('Залда мұндай орын жоқ.'),{status:400});
    const userSeats=await client.query(`SELECT count(*)::int AS seat_count FROM reservation_seats rs JOIN reservations r ON r.id=rs.reservation_id WHERE rs.showtime_id=$1 AND r.user_id=$2 AND r.status IN ('pending_payment','paid','refund_requested')`,[show.id,req.user.id]);
    if(!canAddSeats(userSeats.rows[0].seat_count,parsed.data.seats.length))throw Object.assign(new Error('Бір аккаунт бір сеансқа ең көбі 5 орын ала алады.'),{status:409});
    const occupied=await client.query(`SELECT rs.seat_code FROM reservation_seats rs JOIN reservations r ON r.id=rs.reservation_id WHERE rs.showtime_id=$1 AND r.status IN ('pending_payment','paid','refund_requested') AND rs.seat_code=ANY($2::text[]) FOR UPDATE OF rs`,[show.id,parsed.data.seats]); if(occupied.rowCount) throw Object.assign(new Error('Таңдалған орындардың бірін басқа адам алып қойды.'),{status:409});
    const prices=parsed.data.ticketTypes.map(type=>Math.round(show.price_kzt*(type==='student'?0.8:type==='child'?0.7:1))); const total=prices.reduce((a,b)=>a+b,0); const reservation=(await client.query(`INSERT INTO reservations(user_id,showtime_id,status,total_kzt) VALUES($1,$2,'pending_payment',$3) RETURNING id,status,total_kzt,created_at`,[req.user.id,show.id,total])).rows[0];
    for(let i=0;i<parsed.data.seats.length;i++) await client.query('INSERT INTO reservation_seats(reservation_id,showtime_id,seat_code,price_kzt) VALUES($1,$2,$3,$4)',[reservation.id,show.id,parsed.data.seats[i],prices[i]]);
    await client.query('COMMIT'); res.status(201).json({reservation,showtime:{starts_at:show.starts_at,cinema:show.cinema,hall:show.hall},seats:parsed.data.seats});
  } catch(e) { await client.query('ROLLBACK'); res.status(e.status||500).json({error:e.message||'Бронь жасалмады.'}); } finally { client.release(); }
});
app.delete('/api/reservations/:id', auth, async (req,res) => { const result=await pool.query(`UPDATE reservations SET status='cancelled',updated_at=now() WHERE id=$1 AND user_id=$2 AND status='pending_payment' RETURNING id`,[req.params.id,req.user.id]); if(!result.rowCount) return res.status(404).json({error:'Бас тартуға болатын тапсырыс табылмады.'}); res.status(204).end(); });
app.get('/api/tickets', auth, async (req,res) => { const {rows}=await pool.query(`SELECT t.public_code,t.qr_token,t.issued_at,t.redeemed_at,r.total_kzt,r.status,s.starts_at,f.title_kk,c.name cinema,h.name hall,array_agg(rs.seat_code ORDER BY rs.seat_code) seats FROM tickets t JOIN reservations r ON r.id=t.reservation_id JOIN showtimes s ON s.id=r.showtime_id JOIN films f ON f.id=s.film_id JOIN halls h ON h.id=s.hall_id JOIN cinemas c ON c.id=h.cinema_id JOIN reservation_seats rs ON rs.reservation_id=r.id WHERE r.user_id=$1 AND r.status IN ('paid','refund_requested') GROUP BY t.id,r.id,s.id,f.id,c.id,h.id ORDER BY t.issued_at DESC`,[req.user.id]); res.json(rows); });
app.post('/api/payments/:reservationId/start', auth, async (req,res) => { if(!process.env.HALYK_EPAY_CLIENT_ID||!process.env.HALYK_EPAY_CLIENT_SECRET||!process.env.HALYK_EPAY_TERMINAL_ID) return res.status(503).json({error:'Төлем жүйесі қосылмаған. Банк мерчант деректері қажет.'}); return res.status(501).json({error:'Halyk ePay төлем адаптері тек банк тест кабинетінің деректері мен callback URL алынғаннан кейін қосылады.'}); });
app.post('/api/refunds/:ticketCode', auth, async (req,res) => {
  const result=await pool.query(`UPDATE reservations r SET status='refund_requested',updated_at=now() FROM tickets t,showtimes s WHERE t.reservation_id=r.id AND s.id=r.showtime_id AND t.public_code=$1 AND r.user_id=$2 AND r.status='paid' AND t.redeemed_at IS NULL AND s.starts_at >= now() + interval '1 hour' RETURNING r.id`,[req.params.ticketCode,req.user.id]);
  if(!result.rowCount) return res.status(409).json({error:'Билетті сеанс басталуына кемінде 1 сағат қалғанда ғана қайтаруға болады. Қолданылған, қайтару сұранысы жіберілген немесе мерзімі өткен билет жарамайды.'});
  res.status(202).json({status:'refund_requested',message:'Қайтару өтініші тіркелді. Бұл жоба нұсқасында қаражат автоматты түрде қайтарылмайды.'});
});
app.post('/api/staff/tickets/:code/redeem', async (req,res) => { if(!process.env.STAFF_API_KEY||req.get('authorization')!==`Bearer ${process.env.STAFF_API_KEY}`) return res.status(401).json({error:'Қызметкер рұқсаты қажет.'}); const {rows}=await pool.query(`UPDATE tickets SET redeemed_at=now() WHERE public_code=$1 AND redeemed_at IS NULL RETURNING public_code,redeemed_at`,[req.params.code]); if(!rows[0]) return res.status(409).json({error:'Билет табылмады немесе бұрын қолданылған.'}); res.json({valid:true,ticket:rows[0]}); });
app.use((err,_req,res,_next)=>{ console.error(err); res.status(500).json({error:'Ішкі қате.'}); });
const port=Number(process.env.PORT||3000);
const init=async()=>{await pool.query(await readFile(new URL('./schema.sql',import.meta.url),'utf8'));await pool.query('DELETE FROM sessions WHERE expires_at<=now()');app.listen(port,()=>console.log(`KinoBilet API listening on ${port}`));};
init().catch(error=>{console.error('Startup failed',error);process.exit(1);});
