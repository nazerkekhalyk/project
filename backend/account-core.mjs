export const PASSWORD_MIN_CHARS = 12;
export const PASSWORD_MAX_BYTES = 72;
export const PASSWORD_ITERATIONS = 600_000;
const COMMON_PASSWORDS = new Set([
  'password1234','password12345','qwerty123456','qwertyuiop12','123456789012',
  '123456789123','111111111111','admin1234567','iloveyou1234','welcome12345',
  'парольпароль','пароль123456','кинотеатр123'
]);

export function normalizeUsername(value) {
  return String(value ?? '').trim().toLowerCase();
}
export function normalizeEmail(value) {
  return String(value ?? '').trim().toLowerCase();
}
export function validatePassword(password) {
  const value=String(password ?? '');
  const bytes=new TextEncoder().encode(value).length;
  const normalized=value.toLowerCase();
  const isCommon=COMMON_PASSWORDS.has(normalized) || COMMON_PASSWORDS.has(normalized.replace(/[!@#$%^&*._-]/g,''));
  return {
    minLength:Array.from(value).length>=PASSWORD_MIN_CHARS,
    maxBytes:bytes<=PASSWORD_MAX_BYTES,
    notCommon:!isCommon,
    notBlank:value.trim().length>0,
    valid:Array.from(value).length>=PASSWORD_MIN_CHARS&&bytes<=PASSWORD_MAX_BYTES&&!isCommon&&value.trim().length>0
  };
}
export function validateRegistration({username,email,password,name,confirmPassword}={}) {
  const normalizedUsername=normalizeUsername(username);
  const normalizedEmail=normalizeEmail(email);
  const passwordRules=validatePassword(password);
  const errors={};
  if(!/^[a-z0-9_]{3,24}$/.test(normalizedUsername)) errors.username='Логин: 3–24 латинские буквы, цифры или _.';
  if(['admin','support','kinobilet','root'].includes(normalizedUsername)) errors.username='Бұл логин бос емес. Басқасын таңдаңыз.';
  if(normalizedEmail.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) errors.email='Email мекенжайын дұрыс енгізіңіз.';
  if(String(name??'').trim().length<2||String(name??'').trim().length>80) errors.name='Атыңыз 2–80 таңбадан тұруы керек.';
  if(confirmPassword!==undefined&&password!==confirmPassword)errors.confirmPassword='Құпиясөздерді қайта тексеріңіз.';
  if(!passwordRules.minLength) errors.password='Кемінде 12 таңбадан тұратын құпиясөз қолданыңыз.';
  else if(!passwordRules.maxBytes) errors.password='Құпиясөз тым ұзын. UTF-8 өлшемі 72 байттан аспауы керек.';
  else if(!passwordRules.notCommon) errors.password='Жиі қолданылатын құпиясөзді таңдамаңыз.';
  return {valid:Object.keys(errors).length===0,errors,normalizedUsername,normalizedEmail,passwordRules};
}
function bytesToHex(bytes){return [...bytes].map(x=>x.toString(16).padStart(2,'0')).join('');}
function hexToBytes(hex){if(typeof hex!=='string'||hex.length%2||!/^[0-9a-f]*$/i.test(hex))throw new Error('Invalid salt');return Uint8Array.from(hex.match(/.{2}/g)||[],x=>parseInt(x,16));}
async function derive(password,salt,iterations,cryptoImpl){
  const material=await cryptoImpl.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
  const bits=await cryptoImpl.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations},material,256);
  return new Uint8Array(bits);
}
export async function createPasswordRecord(password,cryptoImpl=globalThis.crypto,iterations=PASSWORD_ITERATIONS){
  const salt=cryptoImpl.getRandomValues(new Uint8Array(16));
  const hash=await derive(password,salt,iterations,cryptoImpl);
  return {salt:bytesToHex(salt),passwordHash:bytesToHex(hash),passwordIterations:iterations};
}
export async function verifyPassword(password,record,cryptoImpl=globalThis.crypto){
  if(!record||!Number.isInteger(record.passwordIterations)||record.passwordIterations<100_000||record.passwordIterations>2_000_000)return false;
  try{
    const expected=hexToBytes(record.passwordHash);const actual=await derive(password,hexToBytes(record.salt),record.passwordIterations,cryptoImpl);
    if(expected.length!==actual.length)return false;
    let mismatch=0;for(let i=0;i<actual.length;i++)mismatch|=expected[i]^actual[i];return mismatch===0;
  }catch{return false;}
}
export function accountStorageKey(userId){
  if(typeof userId!=='string'||!userId||userId.length>100)throw new Error('Invalid account ID');
  return `kinobilet.bookings.v3:account:${userId}`;
}

export function accountConflict(accounts,username,email){
  const normalizedUsername=normalizeUsername(username),normalizedEmail=normalizeEmail(email);
  return (accounts||[]).some(account=>account.username===normalizedUsername||account.email===normalizedEmail);
}
export function findAccount(accounts,login){
  const normalized=String(login??'').trim().toLowerCase();
  return (accounts||[]).find(account=>account.username===normalized||account.email===normalized)||null;
}
