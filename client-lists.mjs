export const STORAGE_KEY = 'el-tramo-client-lists-v2';
export const LEGACY_KEY = 'el-tramo-calculator-v1';
export const MAX_LISTS = 200;
export const blankItem = () => ({ name: '', quantity: '1', price: '', markup: '25', agreed: '' });
export const initialCalculation = () => ({ fx: '', tax: '7', rounding: 'none', expenseUSD: '', expenseCRC: '', items: [blankItem()] });
const text = (value, max = 100) => {
  if (!['string', 'number'].includes(typeof value) || String(value).length > max) throw new Error('El respaldo contiene datos no válidos.');
  return String(value);
};
const nameKey = name => name.normalize('NFC').toLocaleLowerCase('es').replace(/\s+/g, ' ').trim();

export function cleanCalculation(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items) || raw.items.length < 1 || raw.items.length > 100) throw new Error('El respaldo contiene una lista no válida.');
  const result = initialCalculation();
  for (const key of ['fx', 'tax', 'expenseUSD', 'expenseCRC']) result[key] = text(raw[key], 30);
  if (!['none', 'up1000', 'nearest1000'].includes(raw.rounding)) throw new Error('El respaldo contiene un redondeo no válido.');
  result.rounding = raw.rounding;
  result.items = raw.items.map(item => Object.fromEntries(Object.keys(blankItem()).map(key => [key, text(item?.[key])])));
  return result;
}

export function createList(name, calculation = initialCalculation()) {
  const clientName = String(name).trim();
  if (!clientName || clientName.length > 80) throw new Error('Ingresá un nombre de cliente de hasta 80 caracteres.');
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), clientName, createdAt: now, updatedAt: now, calculation: cleanCalculation(calculation) };
}

export function newBook(calculation = initialCalculation()) {
  const list = createList('Lista inicial', calculation);
  return { version: 2, activeListId: list.id, lists: [list] };
}

export function cleanBook(raw) {
  if (raw?.version !== 2 || !Array.isArray(raw.lists) || raw.lists.length < 1 || raw.lists.length > MAX_LISTS) throw new Error('Seleccioná un respaldo de listas de El Tramo.');
  const ids = new Set();
  const lists = raw.lists.map(list => {
    const id = text(list?.id, 80);
    const clientName = text(list?.clientName, 80).trim();
    if (!/^[a-zA-Z0-9-]{1,80}$/.test(id) || ids.has(id) || !clientName) throw new Error('El respaldo contiene identificadores o nombres no válidos.');
    ids.add(id);
    const createdAt = text(list.createdAt, 40);
    const updatedAt = text(list.updatedAt, 40);
    return { id, clientName, createdAt, updatedAt, calculation: cleanCalculation(list.calculation) };
  });
  return { version: 2, activeListId: ids.has(raw.activeListId) ? raw.activeListId : lists[0].id, lists };
}

export const activeList = book => book.lists.find(list => list.id === book.activeListId);

export function addList(book, name) {
  if (book.lists.length >= MAX_LISTS) throw new Error(`Podés guardar hasta ${MAX_LISTS} listas en este navegador.`);
  const list = createList(name);
  if (book.lists.some(existing => nameKey(existing.clientName) === nameKey(list.clientName))) throw new Error('Ya existe una lista con ese nombre. Seleccionala o usá otro nombre.');
  book.lists.push(list);
  book.activeListId = list.id;
  return list;
}

export function renameList(book, name) {
  const clientName = String(name).trim();
  if (!clientName || clientName.length > 80) throw new Error('Ingresá un nombre de cliente de hasta 80 caracteres.');
  if (book.lists.some(list => list.id !== book.activeListId && nameKey(list.clientName) === nameKey(clientName))) throw new Error('Ya existe una lista con ese nombre.');
  const list = activeList(book);
  list.clientName = clientName;
  list.updatedAt = new Date().toISOString();
}

export function switchList(book, id) {
  if (!book.lists.some(list => list.id === id)) throw new Error('La lista seleccionada no existe.');
  book.activeListId = id;
  return activeList(book);
}

export function removeActiveList(book) {
  if (book.lists.length < 2) throw new Error('Conservá al menos una lista. Podés limpiar sus artículos.');
  const index = book.lists.findIndex(list => list.id === book.activeListId);
  book.lists.splice(index, 1);
  book.activeListId = book.lists[Math.min(index, book.lists.length - 1)].id;
  return activeList(book);
}

// Import is additive. Existing client calculations are never replaced.
export function mergeBackup(book, raw) {
  const incoming = cleanBook(raw);
  const additions = [];
  const existing = [...book.lists];
  for (const list of incoming.lists) {
    const duplicate = existing.find(entry => (nameKey(entry.clientName) === nameKey(list.clientName) || nameKey(entry.clientName.replace(/ \(importada(?: \d+)?\)$/, '')) === nameKey(list.clientName)) && JSON.stringify(entry.calculation) === JSON.stringify(list.calculation));
    if (duplicate) continue;
    let name = list.clientName;
    let suffix = 1;
    while (existing.some(entry => nameKey(entry.clientName) === nameKey(name))) {
      const ending = ` (importada${suffix > 1 ? ` ${suffix}` : ''})`;
      name = list.clientName.slice(0, 80 - ending.length) + ending;
      suffix++;
    }
    const copy = { ...list, id: existing.some(entry => entry.id === list.id) ? crypto.randomUUID() : list.id, clientName: name };
    additions.push(copy); existing.push(copy);
  }
  if (existing.length > MAX_LISTS) throw new Error(`El respaldo supera el límite de ${MAX_LISTS} listas. No se importó ninguna.`);
  book.lists.push(...additions);
  if (additions.length) book.activeListId = additions[0].id;
  return additions.length;
}

export function loadBook(storage) {
  let raw = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
    if (raw !== null) return { book: cleanBook(JSON.parse(raw)), raw, canSave: true, migrated: false };
    const legacy = storage.getItem(LEGACY_KEY);
    return { book: newBook(legacy === null ? initialCalculation() : cleanCalculation(JSON.parse(legacy))), raw: null, canSave: true, migrated: legacy !== null };
  } catch {
    return { book: newBook(), raw, canSave: false, migrated: false, warning: 'No se pudieron leer las listas guardadas. Se conservaron los datos anteriores. Este cálculo queda temporal: descargá un respaldo de lo nuevo antes de cerrar.' };
  }
}

export function persistBook(storage, book, expectedRaw) {
  if (storage.getItem(STORAGE_KEY) !== expectedRaw) throw new Error('Las listas cambiaron en otra pestaña. Respaldá tus cambios y recargá esta página antes de seguir.');
  const raw = JSON.stringify(cleanBook(book));
  storage.setItem(STORAGE_KEY, raw);
  return raw;
}
