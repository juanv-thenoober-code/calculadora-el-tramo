import { calculate, numberInput } from './calculator.mjs?v=recargo-10';
import { STORAGE_KEY, MAX_LISTS, blankItem, initialCalculation, newBook, activeList, addList, renameList, switchList, removeActiveList, mergeBackup, loadBook, persistBook } from './client-lists.mjs?v=clientes-1';

const $ = id => document.getElementById(id);
const money = (value, currency = 'CRC') => value === null || value === undefined ? (currency === 'CRC' ? '₡ —' : '$ —') : new Intl.NumberFormat('es-CR', { style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: currency === 'CRC' ? 0 : 2, maximumFractionDigits: 2 }).format(value);
let book = newBook();
let state = activeList(book).calculation;
let storage;
let savedRaw = null;
let canSave = true;
let clientDialogMode = 'create';
let touched = false;
let current;
let toastTimer;
let storageFailed = false;

function restore() {
  try { storage = window.localStorage; } catch { storage = null; }
  const loaded = loadBook(storage);
  book = loaded.book; state = activeList(book).calculation;
  savedRaw = loaded.raw; canSave = loaded.canSave;
  if (loaded.warning) showStorageError(loaded.warning);
  if (canSave) save();
  if (loaded.migrated) toast('Tu cálculo anterior se conservó en Lista inicial. Podés cambiarle el nombre.');
}

function save() {
  const list = activeList(book);
  list.calculation = state;
  list.updatedAt = new Date().toISOString();
  if (!canSave) return;
  try {
    savedRaw = persistBook(storage, book, savedRaw);
    storageFailed = false;
    $('storage-status').classList.remove('storage-error');
    $('storage-status').textContent = `${book.lists.length} ${book.lists.length === 1 ? 'lista guardada' : 'listas guardadas'} en este navegador`;
  } catch (error) {
    showStorageError(error.message || 'No se pudieron guardar los cambios. Descargá un respaldo antes de cerrar.');
  }
}

function showStorageError(message) {
  $('storage-status').classList.add('storage-error');
  $('storage-status').textContent = `Sin guardar: ${message}`;
  if (!storageFailed) toast('No se pudieron guardar los cambios. Descargá un respaldo antes de cerrar.');
  storageFailed = true;
}

function mountClients() {
  const select = $('client-list');
  select.replaceChildren();
  for (const list of book.lists) {
    const option = document.createElement('option');
    option.value = list.id; option.textContent = list.clientName; select.append(option);
  }
  const list = activeList(book);
  select.value = list.id;
  $('active-client-name').textContent = `Lista de ${list.clientName}`;
  $('summary-client').textContent = list.clientName;
  $('delete-client').disabled = book.lists.length < 2;
  $('new-client').disabled = book.lists.length >= MAX_LISTS;
}

function showActiveList() {
  state = activeList(book).calculation;
  touched = false;
  fillSettings(); mountItems(); mountClients(); update();
}

function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4500);
}

function mountItems() {
  $('items').replaceChildren();
  state.items.forEach((item, index) => {
    const card = $('item-template').content.firstElementChild.cloneNode(true);
    card.dataset.index = String(index);
    card.querySelector('.item-label').textContent = `Artículo ${index + 1}`;
    const remove = card.querySelector('.remove-button');
    remove.hidden = state.items.length === 1;
    remove.setAttribute('aria-label', `Eliminar artículo ${index + 1}`);
    for (const input of card.querySelectorAll('[data-field]')) {
      input.value = item[input.dataset.field];
      input.id = `item-${index}-${input.dataset.field}`;
      input.closest('label').htmlFor = input.id;
    }
    if (item.agreed !== '') card.querySelector('details').open = true;
    $('items').append(card);
  });
  $('item-count').textContent = `${state.items.length} ${state.items.length === 1 ? 'artículo' : 'artículos'}`;
  $('add-item').disabled = state.items.length >= 100;
}

function fillSettings() {
  for (const [id, key] of [['fx', 'fx'], ['tax', 'tax'], ['rounding', 'rounding'], ['expense-usd', 'expenseUSD'], ['expense-crc', 'expenseCRC']]) $(id).value = state[key];
}

function renderTable(result) {
  const body = $('details');
  body.replaceChildren();
  if (result.items.some(row => row.invalid)) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 8;
    cell.className = 'empty-row';
    cell.textContent = 'Completá los precios para ver el desglose de tus artículos.';
    row.append(cell); body.append(row); return;
  }
  for (const item of result.items) {
    const row = document.createElement('tr');
    const name = document.createElement('td');
    name.textContent = item.name;
    if (item.hasAgreed) {
      const badge = document.createElement('span');
      badge.className = 'agreed-badge'; badge.textContent = 'Precio final acordado'; name.append(badge);
    }
    row.append(name);
    for (const value of [item.quantity, money(item.baseUSD, 'USD'), money(item.taxUSD, 'USD'), money(item.costUSD, 'USD'), `${money(item.markupUSD, 'USD')} (${item.markup}%)`, money(item.saleCRC), money(item.grossCRC)]) {
      const cell = document.createElement('td'); cell.textContent = value; row.append(cell);
    }
    if (item.grossCRC < 0) row.lastElementChild.className = 'negative';
    body.append(row);
  }
}

function update() {
  const result = calculate(state);
  current = result;
  const valid = result.valid;
  $('net-crc').textContent = money(result.netCRC);
  $('net-crc').classList.toggle('negative', valid && result.netCRC < 0);
  $('loss-note').hidden = !valid || result.netCRC >= 0;
  $('net-usd').textContent = valid ? `${money(result.netUSD, 'USD')} USD · ${result.quantity} ${result.quantity === 1 ? 'unidad' : 'unidades'}` : 'Completá los precios y el tipo de cambio para ver tu ganancia.';
  $('sale-crc').textContent = money(result.saleCRC);
  $('cost-crc').textContent = money(result.costCRC);
  $('expenses-crc').textContent = money(result.expensesCRC);
  $('margin').textContent = result.margin === null ? '—' : `${result.margin.toLocaleString('es-CR', { maximumFractionDigits: 2 })}%`;
  $('margin-bar').style.width = `${Math.max(0, Math.min(100, result.margin ?? 0))}%`;
  $('copy').disabled = !valid;
  $('export').disabled = !valid;
  $('compare-10').textContent = money(calculate(state, 10).netCRC);
  $('compare-15').textContent = money(calculate(state, 15).netCRC);
  $('compare-25').textContent = money(calculate(state, 25).netCRC);
  $('compare-30').textContent = money(calculate(state, 30).netCRC);
  for (let index = 0; index < state.items.length; index++) {
    const row = result.items[index];
    const card = $('items').children[index];
    card.querySelector('.item-cost').textContent = `Costo: ${money(row.invalid ? null : row.costUSD, 'USD')}`;
    card.querySelector('.item-sale').textContent = `Venta: ${money(row.invalid ? null : row.saleCRC)}`;
    for (const input of card.querySelectorAll('input[data-field]')) {
      const field = input.dataset.field;
      if (field === 'name') continue;
      const raw = input.value.trim();
      const parsed = numberInput(raw, { optional: field === 'agreed', integer: field === 'quantity', max: field === 'quantity' ? 10000 : field === 'price' ? 10000000 : 1e9 });
      const bad = (touched || raw !== '') && (parsed === null || (field === 'quantity' && parsed === 0));
      input.setAttribute('aria-invalid', String(bad));
    }
  }
  const showErrors = touched && !valid;
  $('errors').hidden = !showErrors;
  $('errors').replaceChildren();
  if (showErrors) for (const error of result.errors) {
    const p = document.createElement('p'); p.textContent = error; $('errors').append(p);
  }
  const fxBad = (touched || state.fx !== '') && (!result.fx || result.fx <= 0);
  $('fx').setAttribute('aria-invalid', String(fxBad));
  $('tax').setAttribute('aria-invalid', String(result.taxRate === null));
  for (const [id, amount] of [['expense-usd', result.expenseUSD], ['expense-crc', result.expenseCRC]]) $(id).setAttribute('aria-invalid', String(amount === null));
  $('rounding-note').textContent = 'La ganancia bruta por artículo todavía no descuenta los gastos de la operación.' + (valid && result.adjustmentCRC !== 0 ? ` Ajuste total por redondeo o precio acordado: ${money(result.adjustmentCRC)}.` : '');
  renderTable(result);
}

$('items').addEventListener('input', event => {
  const field = event.target.dataset.field;
  if (!field) return;
  state.items[Number(event.target.closest('.item-card').dataset.index)][field] = event.target.value;
  touched = true; save(); update();
});
$('items').addEventListener('click', event => {
  if (!event.target.closest('.remove-button')) return;
  const index = Number(event.target.closest('.item-card').dataset.index);
  state.items.splice(index, 1); mountItems(); save(); update();
  $('items').children[Math.min(index, state.items.length - 1)].querySelector('input').focus();
});
for (const [id, key] of [['fx', 'fx'], ['tax', 'tax'], ['rounding', 'rounding'], ['expense-usd', 'expenseUSD'], ['expense-crc', 'expenseCRC']]) {
  $(id).addEventListener('input', event => { state[key] = event.target.value; touched = true; save(); update(); });
}
$('add-item').addEventListener('click', () => {
  if (state.items.length >= 100) return;
  state.items.push(blankItem()); mountItems(); save(); update();
  $('items').lastElementChild.querySelector('input').focus();
});
$('reset').addEventListener('click', () => {
  $('reset-description').textContent = `Se limpiarán únicamente los artículos, gastos y configuración de “${activeList(book).clientName}”. Las demás listas se conservan.`;
  $('reset-dialog').returnValue = '';
  $('reset-dialog').showModal();
});
$('reset-dialog').addEventListener('close', () => {
  if ($('reset-dialog').returnValue !== 'reset') return;
  activeList(book).calculation = initialCalculation();
  showActiveList(); save(); $('fx').focus();
});

$('client-list').addEventListener('change', event => {
  save(); switchList(book, event.target.value); showActiveList(); save();
});

function openClientDialog(mode) {
  clientDialogMode = mode;
  $('client-dialog-title').textContent = mode === 'create' ? 'Crear lista de cliente' : 'Cambiar nombre del cliente';
  $('save-client').textContent = mode === 'create' ? 'Crear lista' : 'Guardar nombre';
  $('client-name').value = mode === 'create' ? '' : activeList(book).clientName;
  $('client-name-error').hidden = true;
  $('client-dialog').showModal();
  $('client-name').focus(); $('client-name').select();
}
$('new-client').addEventListener('click', () => openClientDialog('create'));
$('rename-client').addEventListener('click', () => openClientDialog('rename'));
$('cancel-client').addEventListener('click', () => $('client-dialog').close());
$('client-form').addEventListener('submit', event => {
  event.preventDefault();
  try {
    save();
    if (clientDialogMode === 'create') addList(book, $('client-name').value);
    else renameList(book, $('client-name').value);
    showActiveList(); save(); $('client-dialog').close();
    toast(clientDialogMode === 'create' ? 'Lista creada. Ya podés agregar los artículos de este cliente.' : 'Nombre actualizado.');
  } catch (error) {
    $('client-name-error').textContent = error.message;
    $('client-name-error').hidden = false;
  }
});
$('delete-client').addEventListener('click', () => {
  if (book.lists.length < 2) return;
  $('delete-client-description').textContent = `Se eliminarán “${activeList(book).clientName}” y todos sus artículos y gastos. Las demás listas se conservan.`;
  $('delete-client-dialog').returnValue = '';
  $('delete-client-dialog').showModal();
});
$('delete-client-dialog').addEventListener('close', () => {
  if ($('delete-client-dialog').returnValue !== 'delete') return;
  removeActiveList(book); showActiveList(); save(); toast('Lista eliminada.');
});

function downloadFile(contents, type, filename) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const safeFilename = name => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60) || 'Cliente';
$('backup-clients').addEventListener('click', () => {
  save();
  downloadFile(JSON.stringify(book, null, 2), 'application/json;charset=utf-8', 'El_Tramo_Listas_Clientes.json');
  toast('Respaldo descargado. Podés importarlo en otro navegador o dispositivo.');
});
$('import-clients').addEventListener('click', () => $('backup-file').click());
$('backup-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 10 * 1024 * 1024) throw new Error('El respaldo supera el tamaño máximo de 10 MB.');
    const raw = JSON.parse(await file.text());
    const count = mergeBackup(book, raw);
    showActiveList(); save();
    toast(count ? `${count} ${count === 1 ? 'lista importada' : 'listas importadas'}. Tus listas anteriores se conservaron.` : 'Estas listas ya estaban guardadas. No se duplicaron.');
  } catch (error) { toast(error instanceof SyntaxError ? 'El archivo no es un respaldo JSON válido.' : error.message); }
  finally { event.target.value = ''; }
});

window.addEventListener('storage', event => {
  if (event.key === STORAGE_KEY || event.key === null) showStorageError('Las listas cambiaron en otra pestaña. Respaldá los cambios de esta pestaña y recargá antes de seguir.');
});

function summaryText() {
  const result = current;
  return [
    'EL TRAMO TO-GO · Resumen de ganancias',
    `Cliente: ${activeList(book).clientName}`,
    ...result.items.map(item => `${item.name} × ${item.quantity}: ${money(item.saleCRC)}${item.hasAgreed ? ' (acordado)' : ` (recargo ${item.markup}%)`}`),
    `Tipo de cambio: ${money(result.fx)} por USD 1`,
    `Impuesto: ${result.taxRate}%`,
    `Total a cobrar: ${money(result.saleCRC)}`,
    `Compra con impuesto: ${money(result.costCRC)} (${money(result.costUSD, 'USD')} USD)`,
    `Gastos: ${money(result.expensesCRC)}`,
    `Ganancia neta estimada: ${money(result.netCRC)} (${money(result.netUSD, 'USD')} USD)`,
    `Margen neto: ${result.margin === null ? 'No aplica' : result.margin.toFixed(2) + '%'}`,
    'Estimación según costos y gastos ingresados. No incluye abonos.'
  ].join('\n');
}
$('copy').addEventListener('click', async () => {
  if (!current.valid) return;
  try { await navigator.clipboard.writeText(summaryText()); toast('Resumen copiado.'); }
  catch { toast('No se pudo copiar. Usá Descargar CSV para guardar el resumen.'); }
});

// Neutralize spreadsheet formulas in user-entered product names.
const csvCell = value => '"' + String(/^[\s]*[=+\-@\t\r]/.test(String(value)) ? "'" + value : value).replaceAll('"', '""') + '"';
const csvMoney = value => Number(value).toFixed(2);
$('export').addEventListener('click', () => {
  const r = current;
  if (!r.valid) return;
  const rows = [
    ['EL TRAMO TO-GO', 'Cálculo estimado'], ['Cliente', activeList(book).clientName],
    ['Tipo de cambio CRC/USD', r.fx], ['Impuesto %', r.taxRate], ['Redondeo', $('rounding').selectedOptions[0].text], [],
    ['Artículo', 'Cantidad', 'Precio unitario USD', 'Base USD', 'Impuesto USD', 'Costo USD', 'Recargo %', 'Recargo USD calculado', 'Precio calculado USD', 'Precio final acordado CRC', 'Venta CRC', 'Costo CRC', 'Ganancia bruta CRC'],
    ...r.items.map(item => [item.name, item.quantity, csvMoney(item.price), csvMoney(item.baseUSD), csvMoney(item.taxUSD), csvMoney(item.costUSD), item.markup, csvMoney(item.markupUSD), csvMoney(item.suggestedUSD), item.hasAgreed ? csvMoney(item.saleCRC) : '', csvMoney(item.saleCRC), csvMoney(item.costCRC), csvMoney(item.grossCRC)]), [],
    ['Total a cobrar CRC', csvMoney(r.saleCRC)], ['Costo compra CRC', csvMoney(r.costCRC)],
    ['Gastos USD ingresados', csvMoney(r.expenseUSD)], ['Gastos CRC ingresados', csvMoney(r.expenseCRC)],
    ['Gastos totales CRC', csvMoney(r.expensesCRC)], ['Ganancia neta estimada CRC', csvMoney(r.netCRC)],
    ['Margen neto %', r.margin === null ? '' : csvMoney(r.margin)],
    ['Nota', 'Ganancia estimada según costos y gastos ingresados. Los abonos no son ganancia.']
  ];
  const csv = '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
  downloadFile(csv, 'text/csv;charset=utf-8', `El_Tramo_${safeFilename(activeList(book).clientName)}.csv`);
  toast('CSV descargado. Podés importarlo en Google Sheets.');
});

restore(); showActiveList();
