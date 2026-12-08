import test from 'node:test';
import assert from 'node:assert/strict';
import { canAddSeats, countSeatsForShowtime, MAX_SEATS_PER_SHOWTIME } from '../booking-core.mjs';
import { digitsOnly, formatCardNumber, formatCardholderName, formatExpiry, validateDemoCard } from '../payment-core.mjs';

test('limits every account to five seats for one showing across multiple reservations', () => {
  assert.equal(MAX_SEATS_PER_SHOWTIME, 5);
  assert.equal(canAddSeats(0, 5), true);
  assert.equal(canAddSeats(3, 2), true);
  assert.equal(canAddSeats(4, 2), false);
  assert.equal(canAddSeats(0, 6), false);
  assert.equal(canAddSeats(0, 0), false);
  const rows = [{ id: 'r1', session: 'astana/movie/18:00', seats: ['A1', 'A2'] }, { id: 'r2', session: 'astana/movie/18:00', seats: ['A3'] }, { id: 'r3', session: 'astana/movie/20:00', seats: ['B1'] }];
  assert.equal(countSeatsForShowtime(rows, 'astana/movie/18:00'), 3);
  assert.equal(countSeatsForShowtime(rows, 'astana/movie/18:00', { excludeId: 'r2' }), 2);
});

test('card masks retain digits only and group the 16 digit number', () => {
  assert.equal(formatCardNumber('4242ab 4242-4242 4242'), '4242 4242 4242 4242');
  assert.equal(formatExpiry('1a2299'), '12/29');
  assert.equal(digitsOnly('12a3 4', 3), '123');
});

test('name mask uppercases letters and removes digits and symbols', () => {
  assert.equal(formatCardholderName('Nazерке 45 K.').replace(/\s+/g, ' ').trim(), 'NAZЕРКЕ K');
  assert.equal(validateDemoCard({ number: '4242 4242 4242 4242', expiry: '12/29', cvv: '123', name: 'NAZERKE KHALYK' }, new Date(2026, 11, 1)).valid, true);
});

test('rejects non-Luhn random numbers, invalid expiry, non-three-digit CVV, and names with numbers', () => {
  const invalid = validateDemoCard({ number: '1234567890123456', expiry: '01/26', cvv: '1234', name: 'Nazерке 45' }, new Date(2026, 11, 1));
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.number);
  assert.ok(invalid.errors.expiry);
  assert.ok(invalid.errors.cvv);
  assert.ok(invalid.errors.name);
});

test('expiry allows the current month through ten years and rejects dates after that', () => {
  const now = new Date(2026, 11, 1);
  const base = { number: '4242424242424242', cvv: '123', name: 'NAZERKE KHALYK' };
  assert.equal(validateDemoCard({ ...base, expiry: '12/26' }, now).errors.expiry, undefined);
  assert.equal(validateDemoCard({ ...base, expiry: '12/36' }, now).errors.expiry, undefined);
  assert.ok(validateDemoCard({ ...base, expiry: '01/37' }, now).errors.expiry);
});
