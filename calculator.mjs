// All money in USD is rounded per line: tax first, then markup.
export const round2 = value => Math.round((value + Number.EPSILON * Math.max(1, Math.abs(value))) * 100) / 100;

export function numberInput(value, { optional = false, integer = false, max = 1e9 } = {}) {
  const text = String(value ?? '').trim();
  if (text === '') return optional ? 0 : null;
  if (!(integer ? /^\d+$/ : /^\d+(?:[.,]\d{1,2})?$/).test(text)) return null;
  const number = Number(text.replace(',', '.'));
  return Number.isFinite(number) && number >= 0 && number <= max ? number : null;
}

export function calculate(state, forcedMarkup) {
  const errors = [];
  const fx = numberInput(state.fx, { max: 100000 });
  const taxRate = numberInput(state.tax, { max: 100 });
  const expenseUSD = numberInput(state.expenseUSD, { optional: true });
  const expenseCRC = numberInput(state.expenseCRC, { optional: true });
  if (fx === null || fx <= 0) errors.push('Ingresá un tipo de cambio mayor que cero.');
  if (taxRate === null) errors.push('El impuesto debe estar entre 0 y 100.');
  if (expenseUSD === null || expenseCRC === null) errors.push('Revisá los gastos: usá montos positivos con hasta dos decimales.');
  const items = (state.items ?? []).map((item, index) => {
    const price = numberInput(item.price, { max: 10000000 });
    const quantity = numberInput(item.quantity, { integer: true, max: 10000 });
    const markup = forcedMarkup ?? Number(item.markup);
    const hasAgreed = String(item.agreed ?? '').trim() !== '';
    const agreed = hasAgreed ? numberInput(item.agreed) : null;
    const name = String(item.name ?? '').trim() || `Artículo ${index + 1}`;
    const invalid = price === null || !quantity || ![10, 15, 25, 30].includes(markup) || (hasAgreed && agreed === null) || taxRate === null;
    if (invalid) {
      errors.push(`Revisá ${name}: precio, cantidad y precio acordado deben ser válidos.`);
      return { name, invalid: true };
    }
    const baseUSD = round2(price * quantity);
    const taxUSD = round2(baseUSD * taxRate / 100);
    const costUSD = round2(baseUSD + taxUSD);
    const markupUSD = round2(costUSD * markup / 100);
    const suggestedUSD = round2(costUSD + markupUSD);
    const hasFX = fx !== null && fx > 0;
    const convertedCRC = hasFX ? round2(suggestedUSD * fx) : null;
    let saleCRC = convertedCRC;
    if (hasAgreed) saleCRC = agreed;
    else if (hasFX && state.rounding === 'up1000') saleCRC = Math.ceil(convertedCRC / 1000) * 1000;
    else if (hasFX && state.rounding === 'nearest1000') saleCRC = Math.round(convertedCRC / 1000) * 1000;
    const costCRC = hasFX ? round2(costUSD * fx) : null;
    return { name, price, quantity, markup, baseUSD, taxUSD, costUSD, markupUSD, suggestedUSD, convertedCRC, saleCRC, costCRC, hasAgreed, adjustmentCRC: hasFX ? round2(saleCRC - convertedCRC) : null, grossCRC: hasFX ? round2(saleCRC - costCRC) : null, invalid: false };
  });
  if (!items.length) errors.push('Agregá al menos un artículo.');
  const valid = errors.length === 0;
  const sum = key => round2(items.reduce((total, row) => total + (row[key] ?? 0), 0));
  const costUSD = sum('costUSD');
  const saleCRC = valid ? sum('saleCRC') : null;
  const costCRC = valid ? sum('costCRC') : null;
  const expensesCRC = valid ? round2(expenseUSD * fx + expenseCRC) : null;
  const netCRC = valid ? round2(saleCRC - costCRC - expensesCRC) : null;
  return {
    valid, errors, items, fx, taxRate, expenseUSD, expenseCRC,
    baseUSD: sum('baseUSD'), taxUSD: sum('taxUSD'), costUSD, markupUSD: sum('markupUSD'), suggestedUSD: sum('suggestedUSD'),
    quantity: items.reduce((total, row) => total + (row.quantity ?? 0), 0),
    saleCRC, costCRC, expensesCRC, netCRC,
    grossCRC: valid ? round2(saleCRC - costCRC) : null,
    netUSD: valid ? round2(netCRC / fx) : null,
    saleUSD: valid ? round2(saleCRC / fx) : null,
    margin: valid && saleCRC > 0 ? netCRC / saleCRC * 100 : null,
    adjustmentCRC: valid ? sum('adjustmentCRC') : null
  };
}
