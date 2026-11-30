import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  getOpeningTimeInput,
  getStoreStatus,
  isPendingOrder,
  readPendingOrder,
  writePendingOrder,
  PENDING_ORDER_KEY,
  PENDING_ORDER_TTL_MS,
  validateOrderTiming,
} from '../src/utils/checkout.ts';
import { shouldUseDocumentScrollMode } from '../src/ui/browser.ts';
import { getWhatsAppUrl, withOrderRequestStatus, WHATSAPP_NUMBER, WHATSAPP_URL_LIMIT } from '../src/utils/whatsapp.ts';

test('WhatsApp inquiries and web fallback use the same international number', () => {
  assert.equal(WHATSAPP_NUMBER, '639635913031');
  assert.equal(getWhatsAppUrl(), `https://wa.me/${WHATSAPP_NUMBER}`);
  assert.equal(new URL(getWhatsAppUrl('', true)).searchParams.get('phone'), WHATSAPP_NUMBER);
});

test('WhatsApp preserves the entire order text, special characters, emoji and line breaks', () => {
  const message = withOrderRequestStatus('Order #1: 50% + syrup & ice\nNote: "less sweet" 🍵\nSecond line');
  for (const web of [false, true]) {
    const link = getWhatsAppUrl(message, web);
    assert.ok(link.includes(`text=${encodeURIComponent(message)}`));
    assert.equal(new URL(link).searchParams.get('text'), message);
  }
  assert.ok(message.endsWith('Order request, awaiting confirmation.'));
  assert.equal(withOrderRequestStatus(message), message, 'Recovered summaries must not duplicate the request status');
});

test('WhatsApp length limit applies to encoded URLs rather than raw message length', () => {
  assert.equal(WHATSAPP_URL_LIMIT, 2000);
  const message = '🍵'.repeat(180);
  assert.ok(message.length < WHATSAPP_URL_LIMIT);
  assert.ok(getWhatsAppUrl(message).length > WHATSAPP_URL_LIMIT);
});

test('document-scroll order flow defaults on touch Safari with explicit comparison overrides', () => {
  assert.equal(shouldUseDocumentScrollMode('', true, true), true);
  assert.equal(shouldUseDocumentScrollMode('', true, false), false);
  assert.equal(shouldUseDocumentScrollMode('', false, true), false);
  assert.equal(shouldUseDocumentScrollMode('?docscroll=1', false, false), true);
  assert.equal(shouldUseDocumentScrollMode('?docscroll=0', true, true), false);
});

// Mon 2026-10-19 is a weekday; Sat 2026-10-24 and Sun 2026-10-25 are weekend days.
const at = (time, day = '2026-10-19') => new Date(`${day}T${time}:00+08:00`);
const saturday = (time) => at(time, '2026-10-24');
const sunday = (time) => at(time, '2026-10-25');

test('weekday hours are 9:00 AM to 11:00 PM in Manila time', () => {
  assert.equal(getStoreStatus(at('08:59')).isOpen, false);
  assert.equal(getStoreStatus(at('09:00')).isOpen, true);
  assert.equal(getStoreStatus(at('22:59')).isOpen, true);
  assert.equal(getStoreStatus(at('23:00')).isOpen, false);
});

test('weekend hours are 11:00 AM to 11:00 PM in Manila time', () => {
  for (const day of [saturday, sunday]) {
    assert.equal(getStoreStatus(day('09:00')).isOpen, false);
    assert.equal(getStoreStatus(day('10:00')).isOpen, false);
    assert.equal(getStoreStatus(day('10:59')).isOpen, false);
    assert.equal(getStoreStatus(day('11:00')).isOpen, true);
    assert.equal(getStoreStatus(day('22:59')).isOpen, true);
    assert.equal(getStoreStatus(day('23:00')).isOpen, false);
  }
});

test('store status text names the correct closing and next opening time', () => {
  assert.equal(getStoreStatus(at('12:00')).text, 'Open Now · Closes 11:00 PM');
  assert.equal(getStoreStatus(at('08:00')).text, 'Closed Now · Opens 9:00 AM');
  assert.equal(getStoreStatus(saturday('10:00')).text, 'Closed Now · Opens 11:00 AM');
  assert.equal(getStoreStatus(at('23:30')).text, 'Closed Now · Opens 9:00 AM', 'Monday night -> Tuesday');
  assert.equal(getStoreStatus(at('23:30', '2026-10-23')).text, 'Closed Now · Opens 11:00 AM', 'Friday night -> Saturday');
  assert.equal(getStoreStatus(sunday('23:30')).text, 'Closed Now · Opens 9:00 AM', 'Sunday night -> Monday');
  assert.equal(getStoreStatus(saturday('23:30')).text, 'Closed Now · Opens 11:00 AM', 'Saturday night -> Sunday');
});

test('opening time input value follows the Manila weekday', () => {
  assert.equal(getOpeningTimeInput(at('12:00')), '09:00');
  assert.equal(getOpeningTimeInput(saturday('12:00')), '11:00');
  assert.equal(getOpeningTimeInput(sunday('12:00')), '11:00');
});

test('ASAP is unavailable while closed and available while open', () => {
  assert.ok(validateOrderTiming('ASAP (~15-20 mins)', '', at('08:59')));
  assert.equal(validateOrderTiming('ASAP (~15-20 mins)', '', at('09:00')), null);
  assert.equal(validateOrderTiming('ASAP (~15-20 mins)', '', at('12:00')), null);
  assert.ok(validateOrderTiming('ASAP (~15-20 mins)', '', at('23:00')));
  assert.ok(validateOrderTiming('ASAP (~15-20 mins)', '', saturday('10:00')), 'weekend 10:00 is still closed');
  assert.equal(validateOrderTiming('ASAP (~15-20 mins)', '', saturday('11:00')), null);
});

test('relative timings cannot run into closing time', () => {
  assert.equal(validateOrderTiming('ASAP (~15-20 mins)', '', at('22:39')), null);
  assert.ok(validateOrderTiming('ASAP (~15-20 mins)', '', at('22:40')));
  assert.ok(validateOrderTiming('ASAP (~15-20 mins)', '', at('22:50')));
  assert.equal(validateOrderTiming('In 30 mins', '', at('22:29')), null);
  assert.ok(validateOrderTiming('In 30 mins', '', at('22:30')));
  assert.equal(validateOrderTiming('In 1 hour', '', at('21:59')), null);
  assert.ok(validateOrderTiming('In 1 hour', '', at('22:00')));
  assert.ok(validateOrderTiming('In 30 mins', '', at('08:00')));
});

test('custom timing accepts client placeholder formats and 24-hour times', () => {
  for (const time of ['2:45 PM', '5:30 PM', '14:45', '2 pm', ' 10:00 AM ']) {
    assert.equal(validateOrderTiming('Custom time', time, at('08:00')), null, time);
  }
});

test('custom timing rejects empty, impossible, and unparseable input', () => {
  for (const time of ['', 'tomorrow', '25:00', '12:60 PM', '0:30 PM', '13 PM', '2.45 PM']) {
    assert.ok(validateOrderTiming('Custom time', time, at('09:00')), time);
  }
});

test('custom timing rejects times outside the published hours', () => {
  for (const time of ['8:59 AM', '11:00 PM', '23:30', '12 AM', '00:00']) {
    assert.ok(validateOrderTiming('Custom time', time, at('08:00')), time);
  }
  assert.equal(validateOrderTiming('Custom time', '9:00 AM', at('08:00')), null);
  assert.equal(validateOrderTiming('Custom time', '10:59 PM', at('08:00')), null);
  assert.ok(validateOrderTiming('Custom time', '10:00 AM', saturday('08:00')), 'weekend opens at 11:00 AM');
  assert.equal(validateOrderTiming('Custom time', '11:00 AM', saturday('08:00')), null);
});

test('timing messages quote the correct hours for the day', () => {
  assert.equal(validateOrderTiming('Custom time', '8 AM', at('07:00')), 'Please choose a time from 9:00 AM to before 11:00 PM.');
  assert.equal(validateOrderTiming('Custom time', '10 AM', saturday('07:00')), 'Please choose a time from 11:00 AM to before 11:00 PM.');
  assert.equal(validateOrderTiming('ASAP (~15-20 mins)', '', at('22:50')), 'Please choose a time before 11:00 PM.');
  assert.equal(validateOrderTiming('Custom time', '11 AM', at('23:30')), 'The diner is closed for today. Please return after 9:00 AM.');
  assert.equal(validateOrderTiming('Custom time', '11 AM', at('23:30', '2026-10-23')), 'The diner is closed for today. Please return after 11:00 AM.');
});

test('custom timing must be later today and supports noon correctly', () => {
  assert.ok(validateOrderTiming('Custom time', '2:45 PM', at('14:45')));
  assert.ok(validateOrderTiming('Custom time', '2:45 PM', at('15:00')));
  assert.equal(validateOrderTiming('Custom time', '12 PM', at('11:00')), null);
  assert.equal(validateOrderTiming('Custom time', '10:59 PM', at('22:58')), null);
  assert.ok(validateOrderTiming('Custom time', '10 AM', at('22:00')));
  assert.ok(validateOrderTiming('Unknown option', '', at('12:00')));
});

test('saved summaries expire without extending their original lifetime', () => {
  const createdAt = at('12:00').getTime();
  const pending = { message: 'Order summary', createdAt };
  assert.equal(isPendingOrder(pending, createdAt + 1), true);
  assert.equal(isPendingOrder(pending, createdAt + PENDING_ORDER_TTL_MS - 1), true);
  assert.equal(isPendingOrder(pending, createdAt + PENDING_ORDER_TTL_MS), false);
  assert.equal(isPendingOrder(pending, createdAt - 1), false);
});

test('malformed saved data is rejected', () => {
  for (const value of [null, [], '', {}, { message: '', createdAt: Date.now() },
    { message: 'x', createdAt: 'today' }, { message: 'x', createdAt: Infinity }]) {
    assert.equal(isPendingOrder(value), false);
  }
});

test('pending summary survives rereading, clears explicitly, and removes stale data', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  const values = new Map();
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  } });
  try {
    const pending = { message: 'Summary with customer details', createdAt: Date.now() };
    assert.equal(writePendingOrder(pending), true);
    assert.deepEqual(readPendingOrder(), pending);
    assert.deepEqual(readPendingOrder(), pending);
    writePendingOrder(null);
    assert.equal(readPendingOrder(), null);
    values.set(PENDING_ORDER_KEY, '{broken json');
    assert.equal(readPendingOrder(), null);
    values.set(PENDING_ORDER_KEY, JSON.stringify({ ...pending, createdAt: Date.now() - PENDING_ORDER_TTL_MS }));
    assert.equal(readPendingOrder(), null);
    assert.equal(values.has(PENDING_ORDER_KEY), false);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'sessionStorage', descriptor);
    else delete globalThis.sessionStorage;
  }
});

test('blocked storage leaves the current session functional', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, get() { throw new Error('Storage blocked'); } });
  try {
    assert.equal(readPendingOrder(), null);
    assert.equal(writePendingOrder({ message: 'Summary', createdAt: Date.now() }), false);
    assert.equal(writePendingOrder(null), false);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'sessionStorage', descriptor);
    else delete globalThis.sessionStorage;
  }
});

test('cart size labels match across menu keys and the modal, and drink specs keep sweetness and ice', async () => {
  const { sizeLabel, sizeKey, cartItemSpecs } = await import('../src/utils/cart.ts');
  assert.equal(sizeLabel('16oz'), '16 oz');
  assert.equal(sizeLabel('16 oz'), '16 oz');
  assert.equal(sizeKey(sizeLabel('22oz')), '22oz');
  assert.deepEqual(
    cartItemSpecs({ key: 'k', id: 'x', size: '22 oz', temperature: 'Iced', sweetness: '50% Sweet', iceLevel: 'Less Ice', quantity: 1, price: 1 }),
    ['22 oz', 'Iced', '50% Sweet', 'Less Ice'],
  );
});

test('customer names allow periods and accented letters but not markup', async () => {
  const { validateCustomerName } = await import('../src/utils/checkout.ts');
  for (const ok of ['Ma. Peña Jr.', 'Juan Dela Cruz Jr.', "O'Neil-Santos", 'Zoë']) assert.equal(validateCustomerName(ok), null, ok);
  for (const bad of ['', ' ', 'A', 'QA <b>x</b>', 'Juan 2']) assert.notEqual(validateCustomerName(bad), null, bad);
});

test('removing a drink also removes the add-ons attached to it', async () => {
  const { dropOrphanedModifiers } = await import('../src/utils/cart.ts');
  const shot = { key: 'mod-shot-latte', id: 'shot', forKey: 'latte', quantity: 1, price: 40 };
  const loose = { key: 'mod-oat-unassigned', id: 'oat', quantity: 1, price: 35 };
  const mocha = { key: 'mocha', id: 'mocha', quantity: 1, price: 180 };
  assert.deepEqual(dropOrphanedModifiers([mocha, shot, loose]), [mocha, loose]);
  const latte = { key: 'latte', id: 'latte', quantity: 1, price: 170 };
  assert.deepEqual(dropOrphanedModifiers([latte, shot]), [latte, shot]);
});
