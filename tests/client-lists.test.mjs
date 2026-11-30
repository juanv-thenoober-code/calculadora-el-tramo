import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../calculator.mjs';
import { STORAGE_KEY, LEGACY_KEY, initialCalculation, newBook, cleanBook, activeList, addList, renameList, switchList, removeActiveList, mergeBackup, loadBook, persistBook } from '../client-lists.mjs';

const storage = () => {
  const values = new Map();
  return { getItem: key => values.has(key) ? values.get(key) : null, setItem: (key, value) => values.set(key, String(value)) };
};
const entered = () => ({ ...initialCalculation(), fx: '500', expenseCRC: '1000', items: [{ name: 'Zapatos', quantity: '2', price: '100', markup: '15', agreed: '' }] });

test('existing single calculation migrates without changing its inputs or old stored copy', () => {
  const store = storage();
  const original = entered();
  const raw = JSON.stringify(original);
  store.setItem(LEGACY_KEY, raw);
  const loaded = loadBook(store);
  assert.equal(loaded.migrated, true);
  assert.deepEqual(activeList(loaded.book).calculation, original);
  assert.equal(activeList(loaded.book).clientName, 'Lista inicial');
  persistBook(store, loaded.book, loaded.raw);
  assert.equal(store.getItem(LEGACY_KEY), raw);
  assert.equal(loadBook(store).book.activeListId, loaded.book.activeListId);
});

test('client items, expenses, FX, and profit stay isolated after switching and reloading', () => {
  const book = newBook(entered());
  renameList(book, 'Cliente A');
  const originalId = book.activeListId;
  const original = structuredClone(activeList(book).calculation);
  const next = addList(book, 'Cliente B');
  next.calculation.fx = '520';
  next.calculation.expenseUSD = '5';
  next.calculation.items[0].price = '200';
  next.calculation.items[0].markup = '30';
  assert.notEqual(calculate(next.calculation).netCRC, calculate(original).netCRC);
  switchList(book, originalId);
  assert.deepEqual(activeList(book).calculation, original);
  const store = storage();
  persistBook(store, book, null);
  const recovered = loadBook(store).book;
  assert.equal(recovered.activeListId, originalId);
  assert.deepEqual(recovered.lists[1].calculation, next.calculation);
  assert.deepEqual(activeList(recovered).calculation, original);
});

test('clearing the selected calculation and deleting a list preserves all other clients', () => {
  const book = newBook(entered());
  const original = structuredClone(book.lists[0]);
  addList(book, 'Cliente B');
  activeList(book).calculation = initialCalculation();
  assert.deepEqual(book.lists[0], original);
  removeActiveList(book);
  assert.deepEqual(activeList(book), original);
  assert.throws(() => removeActiveList(book));
});

test('creation and rename reject blank or duplicate names without changing the active list', () => {
  const book = newBook();
  renameList(book, 'María López');
  const originalId = book.activeListId;
  assert.throws(() => addList(book, '  maría   lópez  '), /Ya existe/);
  assert.throws(() => addList(book, '   '));
  assert.equal(book.activeListId, originalId);
  addList(book, 'Cliente B');
  assert.throws(() => renameList(book, 'María López'), /Ya existe/);
  assert.equal(activeList(book).clientName, 'Cliente B');
  assert.throws(() => switchList(book, 'missing'));
});

test('backup round trip preserves complete and incomplete lists', () => {
  const book = newBook(entered());
  addList(book, 'Cliente pendiente');
  activeList(book).calculation.items[0].name = 'Artículo sin precio';
  assert.deepEqual(cleanBook(JSON.parse(JSON.stringify(book))), book);
});

test('import merges changed copies under a new name and never replaces an existing list', () => {
  const book = newBook(entered());
  renameList(book, 'Cliente A');
  const original = structuredClone(book.lists[0]);
  const backup = structuredClone(book);
  backup.lists[0].calculation.items[0].price = '99';
  assert.equal(mergeBackup(book, backup), 1);
  assert.deepEqual(book.lists[0], original);
  assert.notEqual(book.lists[1].id, original.id);
  assert.equal(book.lists[1].clientName, 'Cliente A (importada)');
  assert.equal(activeList(book).calculation.items[0].price, '99');
  assert.equal(mergeBackup(book, backup), 0);
  assert.equal(mergeBackup(book, structuredClone(book)), 0);
});

test('invalid backup is rejected atomically', () => {
  const book = newBook(entered());
  const before = JSON.stringify(book);
  const invalid = structuredClone(book);
  invalid.lists[0].calculation.items = [];
  assert.throws(() => mergeBackup(book, invalid));
  assert.equal(JSON.stringify(book), before);
  invalid.lists[0].calculation = entered();
  invalid.lists.push(structuredClone(invalid.lists[0]));
  assert.throws(() => cleanBook(invalid));
});

test('corrupt or blocked storage is not automatically overwritten', () => {
  const store = storage();
  store.setItem(STORAGE_KEY, '{broken');
  const loaded = loadBook(store);
  assert.equal(loaded.canSave, false);
  assert.ok(loaded.warning);
  assert.equal(store.getItem(STORAGE_KEY), '{broken');
  assert.equal(loadBook({ getItem() { throw new Error('blocked'); } }).canSave, false);
});

test('stale tabs cannot overwrite a newer set of client lists', () => {
  const store = storage();
  const book = newBook();
  const firstRaw = persistBook(store, book, null);
  const stale = loadBook(store);
  addList(book, 'Cliente nuevo');
  const newest = persistBook(store, book, firstRaw);
  addList(stale.book, 'Otra pestaña');
  assert.throws(() => persistBook(store, stale.book, stale.raw), /otra pestaña/);
  assert.equal(store.getItem(STORAGE_KEY), newest);
});
