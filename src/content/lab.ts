// The Lab: one small business, a numbered list of what happened, and the three statements to fill in, cell by cell.
// Every expected figure is worked out by the double-entry engine in engine/books.ts, so the income statement, the cash
// flow and the balance sheet always agree. Layouts follow the course templates: the income statement down to net
// profit, the indirect cash flow, and the balance sheet in net-assets form.
import { type Book, type BookEvent, balancesAfter, cashFlow, incomeStatement, openingPosition, position } from '../engine/books';
import { mulberry32, pickInt, pickOne } from '../engine/rng';

export type StatementId = 'is' | 'cf' | 'bs';

export interface LabRow {
  /** Qualified key, e.g. 'is.np'. */
  key: string;
  label: string;
  value: number;
  kind: 'line' | 'total' | 'head' | 'given';
  /** Cash flow figures keep their sign (money out is negative). Elsewhere amounts are typed as positive numbers. */
  signed?: boolean;
  /** A total: these rows, with these signs, add up to it. A total that's right for your own figures still counts. */
  parts?: { key: string; sign: 1 | -1 }[];
  /** Comes from another cell: your own figure there, plus `add`, also counts. */
  link?: { key: string; add: number };
  /** Shown before checking: how to build the cell, without giving the number away. */
  how: string;
  /** Shown after checking: the working, with the numbers. */
  why: string;
}

export interface LabStatement {
  id: StatementId;
  title: string;
  sub: string;
  rows: LabRow[];
}

export interface Business {
  name: string;
  what: string;
  founder: string;
  sells: string;
  stock: string;
  kit: string;
  kitName: string;
}

export interface LabExercise {
  level: number;
  n: number;
  seed: number;
  title: string;
  business: Business;
  period: string;
  /** The explainer box at the top. */
  lead: string;
  /** What happened, as numbered on the page. */
  story: string[];
  /** Small print under the list. */
  notes: string[];
  /** Balances at the start (year two only). */
  opening?: [string, number][];
  show: StatementId[];
  statements: LabStatement[];
  minutes: number;
  book: Book;
}

export const BUSINESSES: Business[] = [
  { name: 'Brew Lane', what: 'a coffee cart', founder: 'Maya', sells: 'coffees and pastries', stock: 'beans, milk and pastries', kit: 'an espresso machine', kitName: 'Espresso machine' },
  { name: 'Pedal & Spoke', what: 'a bike repair workshop', founder: 'Tomás', sells: 'repairs and parts', stock: 'parts and tyres', kit: 'workshop tools and a bike stand', kitName: 'Workshop equipment' },
  { name: 'Wick & Wax', what: 'a candle studio', founder: 'Ines', sells: 'candles', stock: 'wax, wicks and jars', kit: 'melting pots and moulds', kitName: 'Studio equipment' },
  { name: 'Crumb', what: 'a neighbourhood bakery', founder: 'Seán', sells: 'bread and cakes', stock: 'flour, butter and sugar', kit: 'a deck oven', kitName: 'Oven' },
  { name: 'Loop Yarns', what: 'a knitting shop', founder: 'Priya', sells: 'yarn and kits', stock: 'yarn', kit: 'shop fittings', kitName: 'Shop fittings' },
  { name: 'Fold', what: 'a print studio', founder: 'Kofi', sells: 'prints and cards', stock: 'paper and ink', kit: 'a printing press', kitName: 'Printing press' },
  { name: 'Petal Post', what: 'a flower delivery business', founder: 'Aisling', sells: 'bouquets', stock: 'flowers and wrapping', kit: 'a delivery van', kitName: 'Delivery van' },
  { name: 'Green Bowl', what: 'a salad bar', founder: 'Luca', sells: 'lunches', stock: 'fresh produce', kit: 'kitchen equipment', kitName: 'Kitchen equipment' },
];

export const LAB_LEVELS = [
  { level: 1, title: 'Foundations', blurb: 'One statement at a time, from a first month paid in cash. Learn what goes where.', count: 6, minutes: 8 },
  { level: 2, title: 'Linking', blurb: 'One month, three statements. Net profit flows into the cash flow and the balance sheet; the cash flow explains the cash.', count: 6, minutes: 10 },
  { level: 3, title: 'Working capital', blurb: 'Sales on credit, stock on the shelves, rent paid ahead and bills not yet paid. Profit and cash part company.', count: 6, minutes: 14 },
  { level: 4, title: 'Full build', blurb: 'A whole first year, as in the exam: depreciation, a loan and its interest, accruals and tax.', count: 6, minutes: 22 },
  { level: 5, title: 'Year two', blurb: 'An opening balance sheet, then a second year on top of it. Depreciation and retained earnings carry forward.', count: 6, minutes: 25 },
] as const;

const fmt = (n: number) => (Math.round(n) < 0 ? `(${Math.abs(Math.round(n)).toLocaleString('en-GB')})` : Math.round(n).toLocaleString('en-GB'));
const e = (n: number) => `€${Math.round(n).toLocaleString('en-GB')}`;

// ---------------------------------------------------------------- double entry for each kind of event

const ev = (id: string, text: string, legs: BookEvent['legs'], cf?: BookEvent['cf'], cfLabel?: string): BookEvent => ({ id, text, why: '', legs, cf, cfLabel });
const E = {
  shares: (x: number) => ev('shares', `Shares issued for ${e(x)}`, { cash: x, shareCap: -x }, 'fin', 'Shares issued'),
  loan: (x: number) => ev('loan', `Loan drawn ${e(x)}`, { cash: x, loan: -x }, 'fin', 'Loan drawn'),
  loanRepay: (x: number) => ev('loanRepay', `Loan repaid ${e(x)}`, { loan: x, cash: -x }, 'fin', 'Loan repaid'),
  equip: (x: number, name: string) => ev('equip', `Bought ${name}`, { equip: x, cash: -x }, 'inv', `Purchase of ${name.toLowerCase()}`),
  cashSale: (x: number) => ev('cashSale', 'Cash sales', { cash: x, revenue: -x }, 'op'),
  creditSale: (x: number) => ev('creditSale', 'Sales on credit', { rec: x, revenue: -x }),
  receipt: (x: number) => ev('receipt', 'Cash from customers', { cash: x, rec: -x }, 'op'),
  stockUsed: (x: number) => ev('stockUsed', 'Stock bought and used, paid in cash', { cos: x, cash: -x }, 'op'),
  purchase: (x: number) => ev('purchase', 'Stock bought on credit', { inv: x, pay: -x }),
  payment: (x: number) => ev('payment', 'Paid suppliers', { pay: x, cash: -x }, 'op'),
  cos: (x: number) => ev('cos', 'Stock used (cost of sales)', { cos: x, inv: -x }),
  wages: (x: number) => ev('wages', 'Wages paid', { wages: x, cash: -x }, 'op'),
  rent: (x: number) => ev('rent', 'Rent paid', { rent: x, cash: -x }, 'op'),
  rentAhead: (paid: number, used: number) => ev('rentAhead', 'Rent paid, part in advance', { rent: used, prepaid: paid - used, cash: -paid }, 'op'),
  admin: (exp: number, accrOpen: number, accrClose: number) => ev('admin', 'Admin expenses', { admin: exp, accr: accrOpen - accrClose, cash: -(exp + accrOpen - accrClose) }, 'op'),
  dep: (x: number) => ev('dep', 'Depreciation', { depn: x, accDep: -x }),
  interest: (x: number) => ev('interest', 'Interest paid', { interest: x, cash: -x }, 'op'),
  taxPaid: (x: number) => ev('taxPaid', 'Tax paid', { taxOwed: x, cash: -x }, 'op'),
  taxCharge: (x: number) => ev('taxCharge', 'Tax charge', { taxExp: x, taxOwed: -x }),
  dividend: (x: number) => ev('dividend', 'Dividend paid', { dividends: x, cash: -x }, 'fin', 'Dividends paid'),
};

const book = (b: Business, period: string, events: BookEvent[], opening: Book['opening'] = {}): Book => ({ name: b.name, period, start: '', end: '', opening, events });

// ---------------------------------------------------------------- statement layouts

interface Ctx {
  book: Book;
  b: Business;
  /** Opening balances exist (year two). */
  mature: boolean;
  /** Interest or tax in the year: show operating profit and profit before tax. */
  full: boolean;
  /** Show a total operating expenses line (the course template does from Level 3). */
  opexTotal: boolean;
  dividends: number;
}

function incomeRows(c: Ctx): LabRow[] {
  const is = incomeStatement(c.book);
  const rows: LabRow[] = [];
  const line = (key: string, label: string, value: number, how: string, why: string) => rows.push({ key: `is.${key}`, label, value, kind: 'line', how, why });
  const total = (key: string, label: string, value: number, parts: LabRow['parts'], how: string, why: string) => rows.push({ key: `is.${key}`, label, value, kind: 'total', parts, how, why });
  line('rev', 'Sales', is.revenue, 'Every sale made in the period, whether the customer has paid yet or not.', `${fmt(is.revenue)} of sales. Revenue counts when it’s earned, not when the cash arrives.`);
  line('cos', 'Cost of sales', is.cos, 'The cost of the stock that was actually used or sold. Stock still on the shelf isn’t an expense yet.', `${fmt(is.cos)}: what was used up, not what was bought.`);
  total('gp', 'Gross profit', is.gp, [{ key: 'is.rev', sign: 1 }, { key: 'is.cos', sign: -1 }], 'Sales less cost of sales.', `${fmt(is.revenue)} − ${fmt(is.cos)} = ${fmt(is.gp)}.`);
  const exp: [string, string, number, string][] = [
    ['wages', 'Wages', is.wages, 'Wages for the period.'],
    ['rent', 'Rent', is.rent, 'Only the rent that belongs to this period. Rent paid for later months is a prepayment, not an expense.'],
    ['util', 'Heat and light', is.utilities, 'The cost for the period.'],
    ['admin', 'Admin expenses', is.admin, 'The whole cost for the period, including bills not yet paid (accruals).'],
    ['dep', 'Depreciation', is.dep, 'Cost × rate for the year. A cost with no cash leaving.'],
  ];
  const present = exp.filter(([, , v]) => v);
  for (const [k, label, v, how] of present) line(k, label, v, how, `${fmt(v)}.`);
  const opexParts = present.map(([k]) => ({ key: `is.${k}`, sign: 1 as const }));
  const npLabel = c.full ? 'Operating profit' : 'Net profit';
  const npKey = c.full ? 'op' : 'np';
  if (c.opexTotal) {
    total('opex', 'Total operating expenses', is.opex, opexParts, 'Add up the expenses above.', `${present.map(([, , v]) => fmt(v)).join(' + ')} = ${fmt(is.opex)}.`);
    total(npKey, npLabel, is.op, [{ key: 'is.gp', sign: 1 }, { key: 'is.opex', sign: -1 }], 'Gross profit less total operating expenses.', `${fmt(is.gp)} − ${fmt(is.opex)} = ${fmt(is.op)}.`);
  } else {
    total(npKey, npLabel, is.op, [{ key: 'is.gp', sign: 1 }, ...present.map(([k]) => ({ key: `is.${k}`, sign: -1 as const }))], 'Gross profit less every expense.', `${fmt(is.gp)} − ${fmt(is.opex)} = ${fmt(is.op)}.`);
  }
  if (c.full) {
    if (is.interest) line('int', 'Interest expense', is.interest, 'The interest charged for the period. Repaying the loan itself isn’t an expense.', `${fmt(is.interest)}.`);
    total('pbt', 'Profit before tax', is.pbt, [{ key: 'is.op', sign: 1 }, ...(is.interest ? [{ key: 'is.int', sign: -1 as const }] : [])], 'Operating profit less interest.', `${fmt(is.op)} − ${fmt(is.interest)} = ${fmt(is.pbt)}.`);
    if (is.tax) line('tax', 'Tax charge', is.tax, 'Tax on this year’s profit, even though it’s paid next year.', `${fmt(is.tax)}.`);
    total('np', 'Net profit', is.profit, [{ key: 'is.pbt', sign: 1 }, ...(is.tax ? [{ key: 'is.tax', sign: -1 as const }] : [])], 'Profit before tax less the tax charge.', `${fmt(is.pbt)} − ${fmt(is.tax)} = ${fmt(is.profit)}. This is the figure that joins the balance sheet.`);
  }
  return rows;
}

function cashRows(c: Ctx): LabRow[] {
  const cf = cashFlow(c.book);
  const rows: LabRow[] = [];
  const head = (label: string) => rows.push({ key: `cf.h${rows.length}`, label, value: 0, kind: 'head', how: '', why: '' });
  const line = (key: string, label: string, value: number, how: string, why: string, link?: LabRow['link']) => rows.push({ key: `cf.${key}`, label, value, kind: 'line', signed: true, how, why, link });
  const total = (key: string, label: string, value: number, parts: LabRow['parts'], how: string, why: string) => rows.push({ key: `cf.${key}`, label, value, kind: 'total', signed: true, parts, how, why });
  head('Operating activities');
  const startKey = c.full ? 'is.op' : 'is.np';
  line('profit', c.full ? 'Operating profit' : 'Net profit', cf.op, `Start from the income statement: copy its ${c.full ? 'operating profit' : 'net profit'}.`, `${fmt(cf.op)}, straight from the income statement.`, { key: startKey, add: 0 });
  const op: string[] = ['cf.profit'];
  const add = (key: string, label: string, value: number, how: string, why: string) => {
    if (!value) return;
    line(key, label, value, how, why);
    op.push(`cf.${key}`);
  };
  add('dep', 'Add back depreciation', cf.dep, 'Depreciation was taken off profit but no cash left: add it back.', `+${fmt(cf.dep)}.`);
  const wc = (key: string, name: string, change: number, asset: boolean) => {
    const v = asset ? -change : change;
    const word = change >= 0 ? 'Increase' : 'Decrease';
    add(key, `${word} in ${name}`, v, asset ? `More ${name} means cash tied up (minus); less means cash released (plus). Compare the start and the end.` : `More ${name} means cash kept back from others (plus); less means cash paid out (minus).`, `${name[0].toUpperCase()}${name.slice(1)} ${change >= 0 ? 'rose' : 'fell'} by ${fmt(Math.abs(change))}: ${v >= 0 ? '+' : '−'}${fmt(Math.abs(v))}.`);
  };
  wc('inv', 'inventory', cf.dInv, true);
  wc('rec', 'trade debtors', cf.dRec, true);
  wc('pre', 'prepayments', cf.dPrepaid, true);
  wc('pay', 'trade creditors', cf.dPay, false);
  wc('acc', 'accruals', cf.dAccr, false);
  add('int', 'Interest paid', -cf.interestPaid, 'Interest paid in cash, as a minus. (Operating here; financing is also allowed.)', `−${fmt(cf.interestPaid)}.`);
  add('tax', 'Tax paid', -cf.taxPaid, 'Only tax actually paid this year: usually last year’s bill.', `−${fmt(cf.taxPaid)}${c.mature ? ': last year’s bill' : ''}.`);
  total('op', 'Cash from operating activities', cf.cfo, op.map((key) => ({ key, sign: 1 as const })), 'Add the operating lines, keeping their signs.', `= ${fmt(cf.cfo)}.`);
  if (cf.invLines.length) {
    head('Investing activities');
    cf.invLines.forEach((l, i) => line(`i${i}`, l.label, l.amount, 'Cash spent on long-term assets is a minus; cash from selling them is a plus.', `${fmt(l.amount)}.`));
    total('cfi', 'Cash from investing activities', cf.cfi, cf.invLines.map((_, i) => ({ key: `cf.i${i}`, sign: 1 as const })), 'Add the investing lines.', `= ${fmt(cf.cfi)}.`);
  }
  if (cf.finLines.length) {
    head('Financing activities');
    cf.finLines.forEach((l, i) => line(`f${i}`, l.label, l.amount, 'Money in from owners and lenders is a plus; repayments and dividends are minuses.', `${fmt(l.amount)}.`));
    total('cff', 'Cash from financing activities', cf.cff, cf.finLines.map((_, i) => ({ key: `cf.f${i}`, sign: 1 as const })), 'Add the financing lines.', `= ${fmt(cf.cff)}.`);
  }
  const sections = ['cf.op', ...(cf.invLines.length ? ['cf.cfi'] : []), ...(cf.finLines.length ? ['cf.cff'] : [])];
  total('net', 'Net change in cash', cf.net, sections.map((key) => ({ key, sign: 1 as const })), 'Operating + investing + financing.', `${[cf.cfo, ...(cf.invLines.length ? [cf.cfi] : []), ...(cf.finLines.length ? [cf.cff] : [])].map(fmt).join(' + ')} = ${fmt(cf.net)}.`);
  rows.push({ key: 'cf.open', label: 'Opening cash', value: cf.open, kind: 'given', signed: true, how: c.mature ? 'From the opening balance sheet.' : 'A new business starts with nothing.', why: '' });
  total('close', 'Closing cash', cf.close, [{ key: 'cf.net', sign: 1 }, { key: 'cf.open', sign: 1 }], 'Opening cash plus the net change. It must equal the cash on the balance sheet.', `${fmt(cf.open)} + ${fmt(cf.net)} = ${fmt(cf.close)}.`);
  return rows;
}

function balanceRows(c: Ctx): LabRow[] {
  const p = position(c.book);
  const o = openingPosition(c.book);
  const is = incomeStatement(c.book);
  const rows: LabRow[] = [];
  const head = (label: string) => rows.push({ key: `bs.h${rows.length}`, label, value: 0, kind: 'head', how: '', why: '' });
  const line = (key: string, label: string, value: number, how: string, why: string, link?: LabRow['link']) => rows.push({ key: `bs.${key}`, label, value, kind: 'line', how, why, link });
  const total = (key: string, label: string, value: number, parts: LabRow['parts'], how: string, why: string) => rows.push({ key: `bs.${key}`, label, value, kind: 'total', parts, how, why });
  head('Non-current assets');
  let ncaKey = 'bs.eq';
  if (p.accDep) {
    line('cost', `${c.b.kitName} at cost`, p.equipCost, c.mature ? 'Cost at the start plus anything bought this year.' : 'What it cost.', `${fmt(p.equipCost)}.`);
    line('ad', 'Accumulated depreciation', p.accDep, c.mature ? 'Last year’s accumulated depreciation plus this year’s charge.' : 'In the first year, just this year’s charge.', c.mature ? `${fmt(o.accDep)} + ${fmt(is.dep)} = ${fmt(p.accDep)}.` : `${fmt(p.accDep)}: the same as the charge in year one.`, { key: 'is.dep', add: o.accDep });
    total('nbv', 'Net book value', p.nbv, [{ key: 'bs.cost', sign: 1 }, { key: 'bs.ad', sign: -1 }], 'Cost less accumulated depreciation.', `${fmt(p.equipCost)} − ${fmt(p.accDep)} = ${fmt(p.nbv)}.`);
    ncaKey = 'bs.nbv';
  } else if (p.nbv) {
    line('eq', c.b.kitName, p.nbv, 'What it cost (no depreciation here).', `${fmt(p.nbv)}.`);
  }
  head('Current assets');
  const ca: string[] = [];
  const caLine = (key: string, label: string, v: number, how: string, why: string, link?: LabRow['link']) => {
    if (!v && key !== 'cash') return;
    line(key, label, v, how, why, link);
    ca.push(`bs.${key}`);
  };
  caLine('inv', 'Inventory', p.inv, 'Stock still unsold at the end, at cost.', `${fmt(p.inv)}.`);
  caLine('rec', 'Trade debtors', p.rec, 'Sales customers haven’t paid for yet.', `${fmt(p.rec)}.`);
  caLine('pre', 'Prepayments', p.prepaid, 'Paid now for a later period: an asset until that period comes.', `${fmt(p.prepaid)}.`);
  caLine('cash', 'Cash', p.cash, 'The closing cash from the cash flow statement.', `${fmt(p.cash)}: the same as the cash flow’s closing cash.`, { key: 'cf.close', add: 0 });
  const hasCl = p.pay || p.accr || p.tax;
  if (ca.length > 1 || hasCl) total('tca', 'Total current assets', p.ca, ca.map((key) => ({ key, sign: 1 as const })), 'Add the current assets.', `= ${fmt(p.ca)}.`);
  const tcaKey = ca.length > 1 || hasCl ? 'bs.tca' : 'bs.cash';
  let assetsParts: LabRow['parts'] = [...(p.nbv ? [{ key: ncaKey, sign: 1 as const }] : []), { key: tcaKey, sign: 1 }];
  if (hasCl) {
    head('Current liabilities');
    const cl: string[] = [];
    const clLine = (key: string, label: string, v: number, how: string, why: string) => {
      if (!v) return;
      line(key, label, v, how, why);
      cl.push(`bs.${key}`);
    };
    clLine('pay', 'Trade creditors', p.pay, 'What’s still owed to suppliers.', `${fmt(p.pay)}.`);
    clLine('acc', 'Accruals', p.accr, 'Expenses already in profit but not yet paid.', `${fmt(p.accr)}.`);
    clLine('tax', 'Tax payable', p.tax, 'This year’s tax charge, paid next year.', `${fmt(p.tax)}.`);
    total('tcl', 'Total current liabilities', p.cl, cl.map((key) => ({ key, sign: 1 as const })), 'Add the current liabilities (typed as a positive number).', `= ${fmt(p.cl)}.`);
    total('nca', 'Net current assets', p.ca - p.cl, [{ key: 'bs.tca', sign: 1 }, { key: 'bs.tcl', sign: -1 }], 'Current assets less current liabilities.', `${fmt(p.ca)} − ${fmt(p.cl)} = ${fmt(p.ca - p.cl)}.`);
    assetsParts = [...(p.nbv ? [{ key: ncaKey, sign: 1 as const }] : []), { key: 'bs.nca', sign: 1 }];
  }
  const totalAssets = p.nbv + p.ca - p.cl;
  total('ta', hasCl ? 'Total assets less current liabilities' : 'Total assets', totalAssets, assetsParts, hasCl ? 'Non-current assets plus net current assets (the course template calls this “total assets”).' : 'Everything the business owns.', `= ${fmt(totalAssets)}.`);
  if (p.loan) {
    head('Long-term liabilities');
    line('loan', 'Bank loan', p.loan, 'The loan still owed, due after more than a year.', `${fmt(p.loan)}.`);
    total('na', 'Net assets', totalAssets - p.loan, [{ key: 'bs.ta', sign: 1 }, { key: 'bs.loan', sign: -1 }], 'Total assets less the long-term liabilities.', `${fmt(totalAssets)} − ${fmt(p.loan)} = ${fmt(totalAssets - p.loan)}.`);
  }
  head('Equity');
  line('sc', 'Share capital', p.shareCap, c.mature ? 'At the start, plus any new shares.' : 'What the owners put in for shares.', `${fmt(p.shareCap)}.`);
  const reHow = c.mature
    ? `Retained earnings at the start, plus this year’s net profit${c.dividends ? ', less dividends' : ''}.`
    : `This year’s net profit${c.dividends ? ', less the dividend paid' : ''}. In year one there’s nothing before it.`;
  const reWhy = c.mature ? `${fmt(o.retained)} + ${fmt(is.profit)}${c.dividends ? ` − ${fmt(c.dividends)}` : ''} = ${fmt(p.retained)}.` : `${fmt(is.profit)}${c.dividends ? ` − ${fmt(c.dividends)}` : ''} = ${fmt(p.retained)}.`;
  line('re', 'Retained earnings', p.retained, reHow, reWhy, { key: 'is.np', add: o.retained - c.dividends });
  total('te', 'Total equity', p.equity, [{ key: 'bs.sc', sign: 1 }, { key: 'bs.re', sign: 1 }], 'Share capital plus retained earnings. It should equal net assets.', `${fmt(p.shareCap)} + ${fmt(p.retained)} = ${fmt(p.equity)}.`);
  return rows;
}

const STATEMENT_HEADS: Record<StatementId, [string, string]> = {
  is: ['Income statement', 'Performance over the period'],
  cf: ['Cash flow statement', 'Cash in and out over the period'],
  bs: ['Balance sheet', 'Position at the end of the period'],
};

function statements(c: Ctx, show: StatementId[]): LabStatement[] {
  const all: Record<StatementId, () => LabRow[]> = { is: () => incomeRows(c), cf: () => cashRows(c), bs: () => balanceRows(c) };
  return (['is', 'cf', 'bs'] as StatementId[]).filter((s) => show.includes(s)).map((id) => ({ id, title: STATEMENT_HEADS[id][0], sub: STATEMENT_HEADS[id][1], rows: all[id]() }));
}

// ---------------------------------------------------------------- scenarios

const k = (rng: () => number, lo: number, hi: number, step: number) => pickInt(rng, Math.ceil(lo / step), Math.floor(hi / step)) * step;

function firstMonthCash(rng: () => number, b: Business, withDividend: boolean) {
  for (let t = 0; t < 50; t++) {
    const shares = k(rng, 10000, 40000, 5000);
    const loan = rng() < 0.6 ? k(rng, 5000, 20000, 5000) : 0;
    const equip = k(rng, 4000, Math.min(20000, shares + loan - 4000), 1000);
    const sales = k(rng, 8000, 30000, 1000);
    const stock = k(rng, sales * 0.25, sales * 0.45, 500);
    const wages = k(rng, sales * 0.12, sales * 0.3, 500);
    const rent = k(rng, 1000, 3000, 500);
    const profit = sales - stock - wages - rent;
    const div = withDividend && rng() < 0.6 ? k(rng, 500, profit * 0.5, 500) : 0;
    if (profit < 1000 || shares + loan - equip + profit - div < 1000) continue;
    const events = [E.shares(shares), ...(loan ? [E.loan(loan)] : []), E.equip(equip, b.kitName), E.cashSale(sales), E.stockUsed(stock), E.wages(wages), E.rent(rent), ...(div ? [E.dividend(div)] : [])];
    const story = [
      `${b.founder} invests ${e(shares)} for shares.`,
      ...(loan ? [`Bank loan of ${e(loan)}.`] : []),
      `${b.kit[0].toUpperCase()}${b.kit.slice(1)} bought for ${e(equip)} cash.`,
      `Sales of ${b.sells}: ${e(sales)}, all paid at the till.`,
      `${b.stock[0].toUpperCase()}${b.stock.slice(1)} bought and used: ${e(stock)} cash.`,
      `Wages ${e(wages)} and rent ${e(rent)}, both paid in cash.`,
      ...(div ? [`${b.founder} takes a dividend of ${e(div)}.`] : []),
    ];
    return { events, story, dividends: div };
  }
  throw new Error('no month');
}

function firstQuarterCredit(rng: () => number, b: Business) {
  for (let t = 0; t < 80; t++) {
    const shares = k(rng, 20000, 50000, 5000);
    const equip = k(rng, 5000, shares - 8000, 1000);
    const sales = k(rng, 30000, 90000, 1000);
    const unpaid = k(rng, sales * 0.15, sales * 0.4, 500);
    const cashSales = rng() < 0.4 ? k(rng, 2000, 10000, 500) : 0;
    const bought = k(rng, sales * 0.4, sales * 0.65, 500);
    const unsold = k(rng, bought * 0.1, bought * 0.35, 500);
    const owed = k(rng, bought * 0.15, bought * 0.4, 500);
    const wages = k(rng, sales * 0.1, sales * 0.2, 500);
    const monthly = k(rng, 600, 2000, 100);
    const bill = k(rng, 1000, 4000, 100);
    const billOwed = k(rng, bill * 0.2, bill * 0.6, 100);
    const used = monthly * 3;
    const events = [
      E.shares(shares),
      E.equip(equip, b.kitName),
      E.creditSale(sales),
      E.receipt(sales - unpaid),
      ...(cashSales ? [E.cashSale(cashSales)] : []),
      E.purchase(bought),
      E.payment(bought - owed),
      E.cos(bought - unsold),
      E.wages(wages),
      E.rentAhead(monthly * 6, used),
      E.admin(bill, 0, billOwed),
    ];
    const bk = book(b, 'q', events);
    if (incomeStatement(bk).profit < 1000 || position(bk).cash < 1000) continue;
    const story = [
      `${b.founder} invests ${e(shares)} for shares and buys ${b.kit} for ${e(equip)} in cash.`,
      `Sales of ${e(sales)} on credit. By the end of March, customers still owe ${e(unpaid)}.`,
      ...(cashSales ? [`Cash sales at a weekend market: ${e(cashSales)}.`] : []),
      `${b.stock[0].toUpperCase()}${b.stock.slice(1)} bought on credit for ${e(bought)}. ${e(unsold)} of it is still unsold at the end of March, and suppliers are still owed ${e(owed)}.`,
      `Wages of ${e(wages)} paid in cash.`,
      `Rent is ${e(monthly)} a month. ${b.founder} paid six months up front on 1 January: ${e(monthly * 6)}.`,
      `Phone, power and insurance bills for the quarter come to ${e(bill)}. ${e(billOwed)} of that hadn’t been paid by the end of March.`,
    ];
    return { events, story, dividends: 0 };
  }
  throw new Error('no quarter');
}

function firstYearFull(rng: () => number, b: Business) {
  for (let t = 0; t < 120; t++) {
    const shares = k(rng, 20000, 80000, 5000);
    const loan = k(rng, 20000, 100000, 5000);
    const rate = pickOne(rng, [20, 25]);
    const equip = k(rng, 20000, Math.min(shares + loan - 10000, 120000), 4000);
    const dep = (equip * rate) / 100;
    const sales = k(rng, 120000, 400000, 5000);
    const debtors = k(rng, sales * 0.08, sales * 0.2, 1000);
    const bought = k(rng, sales * 0.45, sales * 0.65, 5000);
    const unsold = k(rng, bought * 0.1, bought * 0.3, 1000);
    const creditors = k(rng, bought * 0.08, bought * 0.2, 1000);
    const intPct = pickOne(rng, [5, 6, 8, 10]);
    const interest = (loan * intPct) / 100;
    const wages = rng() < 0.5 ? k(rng, sales * 0.08, sales * 0.15, 1000) : 0;
    const admin = k(rng, sales * 0.1, sales * 0.2, 1000);
    const accrued = k(rng, 1000, admin * 0.1, 500);
    const pre = [E.shares(shares), E.equip(equip, b.kitName), E.dep(dep), E.creditSale(sales), E.receipt(sales - debtors), E.purchase(bought), E.payment(bought - creditors), E.cos(bought - unsold), E.loan(loan), E.interest(interest), ...(wages ? [E.wages(wages)] : []), E.admin(admin, 0, accrued)];
    const pbt = incomeStatement(book(b, 'y', pre)).pbt;
    if (pbt < 5000) continue;
    const tax = Math.round((pbt * 0.125) / 100) * 100;
    const div = rng() < 0.4 ? k(rng, 1000, (pbt - tax) * 0.4, 1000) : 0;
    const events = [...pre, E.taxCharge(tax), ...(div ? [E.dividend(div)] : [])];
    const bk = book(b, 'y', events);
    if (position(bk).cash < 2000) continue;
    const story = [
      `Share capital of ${e(shares)} was issued for cash.`,
      `${b.kitName} costing ${e(equip)} was bought for cash. It’s depreciated at ${rate}% a year, with a full year’s charge in the year it’s bought.`,
      `Sales of ${e(sales)} were made on credit; at the year end customers still owed ${e(debtors)}.`,
      `${b.stock[0].toUpperCase()}${b.stock.slice(1)} costing ${e(bought)} were bought on credit, of which ${e(unsold)} were unsold at the year end. Suppliers were owed ${e(creditors)} at the year end.`,
      `A bank loan of ${e(loan)} was taken out on 1 January, not due until five years’ time. Interest of ${intPct}% (${e(interest)}) was paid in cash.`,
      ...(wages ? [`Wages of ${e(wages)} were paid in cash.`] : []),
      `Admin expenses for the year cost ${e(admin)}: ${e(admin - accrued)} was billed and paid, and ${e(accrued)} of bills had not been received by the year end (an accrual).`,
      `Tax on the year’s profit is ${e(tax)}, payable next year.`,
      ...(div ? [`A dividend of ${e(div)} was paid.`] : []),
    ];
    return { events, story, dividends: div, rate };
  }
  throw new Error('no year');
}

function yearTwo(rng: () => number, b: Business) {
  for (let t = 0; t < 120; t++) {
    const y1 = firstYearFull(rng, b);
    const y1book = book(b, 'y1', y1.events);
    const o = position(y1book);
    const ob = balancesAfter(y1book);
    // Year one's retained earnings become the opening balance; the engine works it out from the rest.
    const opening: Book['opening'] = { equip: ob.equip, accDep: ob.accDep, inv: ob.inv, rec: ob.rec, prepaid: ob.prepaid, cash: ob.cash, pay: ob.pay, accr: ob.accr, taxOwed: ob.taxOwed, loan: ob.loan, shareCap: ob.shareCap };
    const growth = 1.05 + rng() * 0.25;
    const sales = Math.round((incomeStatement(y1book).revenue * growth) / 5000) * 5000;
    const debtorsEnd = k(rng, sales * 0.08, sales * 0.2, 1000);
    const bought = k(rng, sales * 0.45, sales * 0.62, 5000);
    const invEnd = k(rng, o.inv * 0.7, o.inv * 1.5, 1000);
    const cos = o.inv + bought - invEnd;
    const credEnd = k(rng, bought * 0.08, bought * 0.2, 1000);
    const newEquip = rng() < 0.5 ? k(rng, 4000, 30000, 4000) : 0;
    const rate = y1.rate;
    const dep = ((o.equipCost + newEquip) * rate) / 100;
    const repay = rng() < 0.5 ? k(rng, 5000, o.loan * 0.4, 5000) : 0;
    const intPct = Math.round((incomeStatement(y1book).interest / o.loan) * 100);
    const interest = Math.round(((o.loan - repay / 2) * intPct) / 100 / 100) * 100;
    const admin = k(rng, sales * 0.1, sales * 0.2, 1000);
    const accrEnd = k(rng, 1000, admin * 0.1, 500);
    const wages = incomeStatement(y1book).wages ? k(rng, sales * 0.08, sales * 0.15, 1000) : 0;
    const pre = [
      E.creditSale(sales),
      E.receipt(o.rec + sales - debtorsEnd),
      E.purchase(bought),
      E.payment(o.pay + bought - credEnd),
      E.cos(cos),
      ...(newEquip ? [E.equip(newEquip, b.kitName)] : []),
      E.dep(dep),
      ...(repay ? [E.loanRepay(repay)] : []),
      E.interest(interest),
      ...(wages ? [E.wages(wages)] : []),
      E.admin(admin, o.accr, accrEnd),
      E.taxPaid(o.tax),
    ];
    const pbt = incomeStatement(book(b, 'y2', pre, opening)).pbt;
    if (pbt < 5000 || cos <= 0) continue;
    const tax = Math.round((pbt * 0.125) / 100) * 100;
    const div = rng() < 0.5 ? k(rng, 1000, (pbt - tax) * 0.5, 1000) : 0;
    const events = [...pre, E.taxCharge(tax), ...(div ? [E.dividend(div)] : [])];
    const bk = book(b, 'y2', events, opening);
    if (position(bk).cash < 2000) continue;
    const story = [
      `Sales of ${e(sales)}, all on credit. Customers paid everything they owed at the start of the year, and at the year end they owe ${e(debtorsEnd)}.`,
      `${b.stock[0].toUpperCase()}${b.stock.slice(1)} bought on credit for ${e(bought)}. Stock on hand at the year end cost ${e(invEnd)}. Suppliers are owed ${e(credEnd)} at the year end.`,
      ...(newEquip ? [`More ${b.kitName.toLowerCase()} bought for ${e(newEquip)} in cash on the first day of the year.`] : []),
      `Depreciation continues at ${rate}% a year on the cost of everything owned.`,
      ...(repay ? [`${e(repay)} of the loan was repaid.`] : []),
      `Loan interest of ${e(interest)} was paid in cash.`,
      ...(wages ? [`Wages of ${e(wages)} were paid in cash.`] : []),
      `Admin expenses for the year cost ${e(admin)}. Last year’s accrual was paid, and ${e(accrEnd)} of this year’s bills are still unpaid at the year end.`,
      `Last year’s tax bill of ${e(o.tax)} was paid. Tax on this year’s profit is ${e(tax)}, payable next year.`,
      ...(div ? [`A dividend of ${e(div)} was paid.`] : []),
    ];
    const openingTable: [string, number][] = [
      [`${b.kitName} at cost`, o.equipCost],
      ['Accumulated depreciation', o.accDep],
      ['Inventory', o.inv],
      ['Trade debtors', o.rec],
      ['Cash', o.cash],
      ['Trade creditors', o.pay],
      ['Accruals', o.accr],
      ['Tax payable', o.tax],
      ['Bank loan', o.loan],
      ['Share capital', o.shareCap],
      ['Retained earnings', o.retained],
    ];
    return { events, story, dividends: div, opening, openingTable };
  }
  throw new Error('no year two');
}

// ---------------------------------------------------------------- exercises

const L1_SHOWS: StatementId[][] = [['is'], ['bs'], ['cf'], ['is', 'bs'], ['is', 'cf'], ['is', 'cf', 'bs']];

const LEADS: Record<number, string> = {
  1: 'Start with one statement. The income statement is performance over the period, the balance sheet is the position at the end, and the cash flow statement is cash in and out.',
  2: 'These are not three separate reports. They are three views of the same transactions. Net profit from the income statement becomes the first line of the cash flow statement and is added to retained earnings. The cash flow statement explains how the cash figure on the balance sheet got there.',
  3: 'Now profit and cash part company. Credit sales are profit before they’re cash; stock on the shelf is cash spent that isn’t an expense yet; rent paid ahead and bills not yet paid move one and not the other. The working capital lines in the cash flow are where the gap is explained.',
  4: 'A full first year, laid out as the exam expects. In year one, accumulated depreciation equals the year’s charge, and retained earnings equal net profit (less any dividend).',
  5: 'A mature business. The opening balance sheet is the starting point: depreciation adds to what’s already accumulated, retained earnings add to last year’s, and this year’s cash pays last year’s tax.',
};

export function labExercise(level: number, n: number, seed = level * 1000 + n): LabExercise {
  const rng = mulberry32(seed);
  const b = BUSINESSES[seed % BUSINESSES.length];
  const meta = LAB_LEVELS[level - 1];
  let events: BookEvent[];
  let story: string[];
  let dividends = 0;
  let opening: Book['opening'] = {};
  let openingTable: [string, number][] | undefined;
  let period: string;
  let notes: string[];
  let show: StatementId[];
  let title: string;
  if (level <= 2) {
    const m = firstMonthCash(rng, b, level === 2);
    ({ events, story, dividends } = m);
    period = 'its first month';
    notes = [`${b.name}’s first month, starting from zero. Ignore tax, interest and depreciation.`];
    show = level === 1 ? L1_SHOWS[(n > 0 ? n - 1 : seed) % L1_SHOWS.length] : ['is', 'cf', 'bs'];
    title = level === 1 ? (show.length === 1 ? `One month, the ${STATEMENT_HEADS[show[0]][0].toLowerCase()}` : 'One month, two statements') : 'One month, three statements';
    if (show.length === 3) title = 'One month, three statements';
  } else if (level === 3) {
    ({ events, story, dividends } = firstQuarterCredit(rng, b));
    period = 'its first three months, January to March';
    notes = [`${b.name}’s first quarter, starting from zero. Ignore tax, interest and depreciation.`];
    show = ['is', 'cf', 'bs'];
    title = 'Profit isn’t cash';
  } else if (level === 4) {
    ({ events, story, dividends } = firstYearFull(rng, b));
    period = 'its first year, to 31 December';
    notes = [`${b.name} started business on 1 January. These are the totals for the year.`];
    show = ['is', 'cf', 'bs'];
    title = 'A first year, the full build';
  } else {
    const y = yearTwo(rng, b);
    ({ events, story, dividends, opening, openingTable } = y);
    period = 'its second year, to 31 December';
    notes = [`${b.name}’s second year. Start from the balance sheet at 1 January.`];
    show = ['is', 'cf', 'bs'];
    title = 'Year two, on top of year one';
  }
  const bk = book(b, period, events, opening);
  const is = incomeStatement(bk);
  const ctx: Ctx = { book: bk, b, mature: level === 5, full: !!(is.interest || is.tax), opexTotal: level >= 3, dividends };
  return {
    level,
    n,
    seed,
    title,
    business: b,
    period,
    lead: LEADS[level],
    story,
    notes: [...notes, 'Type numbers only. Expenses and liabilities go in as positive numbers; in the cash flow, money out is a minus. Brackets work too: (12,000).'],
    opening: openingTable,
    show,
    statements: statements(ctx, show),
    minutes: meta.minutes,
    book: bk,
  };
}

// ---------------------------------------------------------------- marking

export type CellMark = 'ok' | 'ecf' | 'bad' | 'empty';

const near = (a: number, b: number) => Math.abs(a - b) <= 0.5;

/** Marks every typed cell. Totals that are right for your own figures, and cells copied from your own figure elsewhere, still count. */
export function markLab(ex: LabExercise, typed: Record<string, number | null>): Record<string, CellMark> {
  const out: Record<string, CellMark> = {};
  const rows = ex.statements.flatMap((s) => s.rows);
  const byKey = Object.fromEntries(rows.map((r) => [r.key, r]));
  const own = (key: string) => {
    const r = byKey[key];
    if (!r) return null;
    if (r.kind === 'given') return r.value;
    const v = typed[key];
    return v === null || v === undefined ? null : r.signed ? v : Math.abs(v);
  };
  for (const r of rows) {
    if (r.kind === 'head' || r.kind === 'given') continue;
    const v = typed[r.key];
    if (v === null || v === undefined) {
      out[r.key] = 'empty';
      continue;
    }
    const mine = r.signed ? v : Math.abs(v);
    const truth = r.signed ? r.value : Math.abs(r.value);
    if (near(mine, truth)) {
      out[r.key] = 'ok';
      continue;
    }
    let ecf = false;
    if (r.link) {
      const src = own(r.link.key);
      if (src !== null && near(mine, src + r.link.add)) ecf = true;
    }
    if (!ecf && r.parts) {
      const vals = r.parts.map((p) => own(p.key));
      if (vals.every((x) => x !== null)) {
        const sum = r.parts.reduce((s, p, i) => s + p.sign * (vals[i] as number), 0);
        if (near(mine, r.signed ? sum : Math.abs(sum))) ecf = true;
      }
    }
    out[r.key] = ecf ? 'ecf' : 'bad';
  }
  return out;
}

export const labCells = (ex: LabExercise) => ex.statements.flatMap((s) => s.rows).filter((r) => r.kind === 'line' || r.kind === 'total');
