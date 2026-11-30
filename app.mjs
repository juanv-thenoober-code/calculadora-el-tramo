import { calculate, numberInput } from './calculator.mjs';

const $ = id => document.getElementById(id);
const STORAGE_KEY = 'el-tramo-calculator-v1';
const blankItem = () => ({ name: '', quantity: '1', price: '', markup: '25', agreed: '' });
const initial = () => ({ fx: '', tax: '7', rounding: 'none', expenseUSD: '', expenseCRC: '', items: [blankItem()] });
const money = (value, currency = 'CRC') => value === null || value === undefined ? (currency === 'CRC' ? '₡ —' : '$ —') : new Intl.NumberFormat('es-CR', { style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: currency === 'CRC' ? 0 : 2, maximumFractionDigits: 2 }).format(value);
let state = initial();
let touched = false;
let current;
let toastTimer;
let storageFailed = false;

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || typeof saved !== 'object' || !Array.isArray(saved.items) || saved.items.length < 1 || saved.items.length > 100) return;
    const cleanText = (value, limit = 100) => typeof value === 'string' || typeof value === 'number' ? String(value).slice(0, limit) : '';
    for (const key of ['fx', 'tax', 'expenseUSD', 'expenseCRC']) state[key] = cleanText(saved[key], 30);
    state.rounding = ['none', 'up1000', 'nearest1000'].includes(saved.rounding) ? saved.rounding : 'none';
    state.items = saved.items.map(item => Object.fromEntries(Object.keys(blankItem()).map(key => [key, cleanText(item?.[key])])));
  } catch { /* A blocked or empty storage must not prevent calculation. */ }
}

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch {
    if (!storageFailed) toast('El navegador no permite guardar este cálculo. Podés seguir calculando.');
    storageFailed = true;
  }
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
$('reset').addEventListener('click', () => $('reset-dialog').showModal());
$('reset-dialog').addEventListener('close', () => {
  if ($('reset-dialog').returnValue !== 'reset') return;
  state = initial(); touched = false; fillSettings(); mountItems(); save(); update(); $('fx').focus();
});

function summaryText() {
  const result = current;
  return [
    'EL TRAMO TO-GO · Resumen de ganancias',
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
    ['EL TRAMO TO-GO', 'Cálculo estimado'],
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
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = 'El_Tramo_Ganancias.csv'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('CSV descargado. Podés importarlo en Google Sheets.');
});

restore(); fillSettings(); mountItems(); update();
