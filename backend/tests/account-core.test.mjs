import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { accountConflict, accountStorageKey, createPasswordRecord, findAccount, validatePassword, validateRegistration, verifyPassword } from '../account-core.mjs';

test('accepts a strong passphrase and enforces registration field rules',()=>{
  const result=validateRegistration({username:'naz_45',email:'Naz@example.kz',name:'Назерке',password:'КиноғаБүгінБарамыз2026'});
  assert.equal(result.valid,true);
  assert.equal(result.normalizedEmail,'naz@example.kz');
  assert.equal(result.normalizedUsername,'naz_45');
  assert.equal(validateRegistration({username:'naz_45',email:'naz@example.kz',name:'Назерке',password:'КиноғаБүгінБарамыз2026',confirmPassword:'қате'}).errors.confirmPassword!==undefined,true);
});
test('rejects short, common, and overlong passwords',()=>{
  assert.equal(validatePassword('short123').minLength,false);
  assert.equal(validatePassword('password1234').notCommon,false);
  assert.equal(validatePassword('я'.repeat(40)).maxBytes,false);
});
test('rejects invalid and reserved usernames',()=>{
  assert.equal(validateRegistration({username:'a!',email:'a@b.kz',name:'AB',password:'КиноғаБүгінБарамыз2026'}).valid,false);
  assert.equal(validateRegistration({username:'admin',email:'a@b.kz',name:'AB',password:'КиноғаБүгінБарамыз2026'}).errors.username.includes('бос емес'),true);
});
test('password records are salted, do not contain the password, and verify only the right password',async()=>{
  const password='КиноғаБүгінБарамыз2026';
  const a=await createPasswordRecord(password,webcrypto,100_000);
  const b=await createPasswordRecord(password,webcrypto,100_000);
  assert.notEqual(a.salt,b.salt);
  assert.notEqual(a.passwordHash,b.passwordHash);
  assert.equal(JSON.stringify(a).includes(password),false);
  assert.equal(await verifyPassword(password,a,webcrypto),true);
  assert.equal(await verifyPassword('БасқаҚұпиясөз2026',a,webcrypto),false);
});
test('account names are unique case-insensitively and login accepts either username or email',()=>{
  const accounts=[{username:'naz_45',email:'naz@example.kz',id:'user-a'}];
  assert.equal(accountConflict(accounts,'NAZ_45','other@example.kz'),true);
  assert.equal(accountConflict(accounts,'other','NAZ@example.kz'),true);
  assert.equal(accountConflict(accounts,'other','other@example.kz'),false);
  assert.equal(findAccount(accounts,'NAZ_45').id,'user-a');
  assert.equal(findAccount(accounts,'NAZ@example.kz').id,'user-a');
});
test('each account receives a distinct booking storage namespace',()=>{
  const db=new Map();const set=(id,value)=>db.set(accountStorageKey(id),JSON.stringify(value));const get=id=>JSON.parse(db.get(accountStorageKey(id))||'{"tickets":[]}');
  set('user-a',{tickets:['A-ticket']});set('user-b',{tickets:['B-ticket']});
  assert.deepEqual(get('user-a').tickets,['A-ticket']);assert.deepEqual(get('user-b').tickets,['B-ticket']);
  assert.notEqual(accountStorageKey('user-a'),accountStorageKey('user-b'));
  assert.throws(()=>accountStorageKey(''));
});
