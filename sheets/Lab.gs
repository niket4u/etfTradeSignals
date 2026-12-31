/**
 * Strategy lab: ten strategies paper trade side by side on real E*TRADE prices, each with its own
 * paper account. It runs by itself once each trading day, from the hourly check. Never places an order.
 *
 * Every strategy follows the same rules, so the results can be compared:
 *   up to $200 at risk per trade, up to 2 new trades a day, sold after about 21 trading days,
 *   the same ETF at most once a week, never more open than the $5,000 can pay for,
 *   buy at the ask, sell at the bid, and pay E*TRADE's option fee.
 * The "Random" strategies are the test: one that cannot beat them is not finding anything.
 */
const LAB_CASH = 5000, LAB_LIMIT = 200, LAB_PER_DAY = 2;
const LAB_OPEN_OPTIONS = 25, LAB_OPEN_SHARES = 5;   // $200 or $1,000 each, so $5,000 in all
const LAB_FEE = 0.65;                 // per option contract, each time you buy or sell. Check yours.
const LAB_HOLD_DAYS = 30;             // calendar days, about 21 trading days
const LAB_FROM = '10:00';             // skip the first half hour, when option prices are often poor
const LAB_ENOUGH = 12;                // closed trades before the lab says anything about a strategy
const LAB_WEEKS = 12;                 // trades from this many different weeks before it is more than an early read
const LAB_DROP = 0.15;                // "coiled spring": at least this far below its 1-year high...
const LAB_RICH = 1.05;                // ...and 2-month options at least 5% dearer than 6-month ones
const LAB_JUMP = 1.3;                 // put sale: last 30 days at least 1.3 times as jumpy as the last year
// Easier than the Trade ideas limits: sector options trade less, and the ask/bid cost is counted anyway
const LAB_MIN_INTEREST = 100, LAB_MAX_GAP = 0.15;
const LAB_MAX_START_LOSS = 0.25;      // skip a trade that would lose over 25% of its price if closed straight away
const LAB_ETFS = ['XLB', 'XLE', 'XLF', 'XLI', 'XLK', 'XLP', 'XLU', 'XLV', 'XLY',
                  'SMH', 'SOXX', 'USD', 'XBI', 'XOP', 'KRE', 'XME', 'GDX',
                  'GLD', 'SLV', 'USO', 'UNG', 'CPER', 'COPX', 'URA', 'DBA'];
const LAB_NAMES = { SPY: 'S&P 500', XLB: 'materials', XLE: 'energy', XLF: 'banks and finance', XLI: 'industrials', XLK: 'technology',
                    XLP: 'consumer staples', XLU: 'utilities', XLV: 'health care', XLY: 'consumer discretionary',
                    SMH: 'chip makers', SOXX: 'chip makers', USD: '2x chip makers', XBI: 'biotech', XOP: 'oil and gas producers',
                    KRE: 'regional banks', XME: 'metals and mining', GDX: 'gold miners', GLD: 'gold', SLV: 'silver', USO: 'oil',
                    UNG: 'natural gas', CPER: 'copper', COPX: 'copper miners', URA: 'uranium', DBA: 'farm goods' };
const LAB_HEADERS = ['No.', 'Strategy', 'ETF', 'Type', 'Details', 'Quantity', 'Opened', 'ETF price then', 'Paid',
                     'Cost', 'Exit by', 'Worth now', 'Profit or loss', 'Status', 'Closed', 'Why closed', 'Why picked'];
const LAB_DAILY_HEADERS = ['Date', 'No.', 'Strategy', 'ETF', 'ETF price', 'Worth', 'Profit or loss'];
const LAB_SCORE_HEADERS = ['Strategy', 'Total', 'Closed trades', 'Won', 'Average closed trade', 'Worst closed trade',
                           'Open trades', 'Verdict', 'Today', 'Why not more'];

/** pick() returns the ETFs to try, best first. m = today's prices and history (see labMarket). */
const LAB_STRATEGIES = [
  { name: 'Coiled spring spread', about: 'Fell 15%+ and near options are expensive: bet on a rebound', type: 'Call spread', rich: true, pick: m => coiled(m) },
  // no price test here: with it, almost nothing fits $200. The difference is still written down.
  { name: 'Coiled spring diagonal', about: 'Same idea, with a longer option bought', type: 'Diagonal', pick: m => coiled(m) },
  { name: 'Dip in an uptrend', about: 'Rising ETF that just dropped sharply', type: 'Call spread', pick: m => dips(m) },
  { name: 'Strongest sectors', about: 'Shares of the top 3 sectors this year', type: 'Shares', pick: m => strongest(m) },
  { name: 'SPY spread', about: 'Bet on the whole market, once a week', type: 'Call spread', pick: () => [{ etf: 'SPY', why: 'Once a week' }] },
  { name: 'Sector call spread', about: 'Options on the top 3 sectors', type: 'Call spread', pick: m => strongest(m) },
  { name: 'Put sale after a jump', about: 'Collect money when prices have been jumpy', type: 'Put spread sale', pick: m => jumpy(m) },
  { name: 'Random put sale', about: 'Same as put sales, ETF picked at random', type: 'Put spread sale', random: true, pick: m => shuffled(m, LAB_ETFS) },
  { name: 'Random spread', about: 'Same as call spreads, ETF picked at random', type: 'Call spread', random: true, pick: m => shuffled(m, LAB_ETFS) },
  { name: 'Random sector', about: 'Shares of a sector picked at random', type: 'Shares', random: true, pick: m => shuffled(m, SECTORS) }
];

// ---- The strategies ----

/** CNBC "coiled spring": far below the high. The option price test is in openOption(). */
function coiled(m) {
  return LAB_ETFS.filter(t => m[t] && m[t].drop >= LAB_DROP).sort((a, b) => m[b].drop - m[a].drop)
    .map(t => ({ etf: t, why: (m[t].drop * 100).toFixed(0) + '% below its 1-year high' }));
}

/** Above the 200-day average, but down sharply over 2 days. */
function dips(m) {
  return LAB_ETFS.filter(t => m[t] && m[t].price > m[t].sma200 && m[t].rsi2 < 10).sort((a, b) => m[a].rsi2 - m[b].rsi2)
    .map(t => ({ etf: t, why: 'Above its 200-day average, 2-day RSI ' + m[t].rsi2.toFixed(0) }));
}

/** Price swings have jumped, so people pay more for protection. The strategy sells some, with a loss limit. */
function jumpy(m) {
  return LAB_ETFS.filter(t => m[t] && m[t].jump >= LAB_JUMP).sort((a, b) => m[b].jump - m[a].jump)
    .map(t => ({ etf: t, why: 'Price swings ' + m[t].jump.toFixed(1) + ' times the past year\'s' }));
}

function strongest(m) {
  return m.strongest || (m.strongest = SECTORS.filter(t => m[t]).map(t => ({ etf: t, year: yearReturn(t) })).sort((a, b) => b.year - a.year).slice(0, 3)
    .map((s, i) => ({ etf: s.etf, why: 'Sector no. ' + (i + 1) + ' over 12 months (' + (s.year * 100).toFixed(1) + '%)' })));
}

function shuffled(m, etfs) {
  return etfs.filter(t => m[t]).map(t => [Math.random(), t]).sort((a, b) => a[0] - b[0])
    .map(x => ({ etf: x[1], why: 'Chosen at random' }));
}

// ---- The daily run ----

/** Returns a status text, or '' if there is nothing to do right now. */
function runLab() {
  const props = PropertiesService.getScriptProperties();
  const today = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
  if (Utilities.formatDate(new Date(), TIMEZONE, 'HH:mm') < LAB_FROM || props.getProperty('LAB_DAY') === today) return '';

  const ss = SpreadsheetApp.getActive();
  const quotes = labQuotes(['SPY'].concat(LAB_ETFS));
  if (!quotes.open) return 'Lab waiting: E*TRADE says the market is closed';   // holidays end here
  if (!props.getProperty('LAB_START')) props.setProperty('LAB_START', JSON.stringify({ day: today, spy: quotes.price.SPY }));

  const sheet = labTab(ss, 'Lab trades', LAB_HEADERS, ['E:E', 'G:G', 'K:K', 'O:O']);
  const chains = {};   // each option list is fetched once per run
  const news = { opened: [], closed: [], today: {}, whyNot: {}, unpriced: 0 };

  // 1. Price the open trades, and close the ones that are due
  const trades = readLab(sheet);
  trades.filter(t => t.status !== 'Closed').forEach(t => {
    try {
      t.worth = labWorth(t, quotes.price, chains);
      t.profit = labProfit(t);
      const stopped = t.type === 'Shares' && t.worth <= t.paid * (1 - STOP_PART);
      t.status = stopped || today >= t.exitBy ? 'Closed' : 'Open';
      if (t.status === 'Closed') {
        t.closed = today;
        t.whyClosed = stopped ? '12% stop' : 'Held the planned time';
        news.closed.push(t);
      }
    } catch (e) {
      if (e.login) throw e;
      t.status = 'Needs a price';   // keeps its last value, and is tried again tomorrow
    }
  });

  saveLab(sheet, trades);
  news.unpriced = trades.filter(t => t.status === 'Needs a price').length;

  // 2. Let each strategy open up to 2 trades
  const market = labMarket(quotes.price);
  LAB_STRATEGIES.forEach(s => {
    const most = s.type === 'Shares' ? LAB_OPEN_SHARES : LAB_OPEN_OPTIONS;
    try {
      while (true) {
        const mine = trades.filter(t => t.strategy === s.name);
        const todays = mine.filter(t => t.opened === today).map(t => t.etf);
        const open = mine.filter(t => t.status !== 'Closed').length;
        news.today[s.name] = todays.length ? 'Opened ' + todays.join(' and ') : 'Full: ' + open + ' open';
        if (todays.length >= LAB_PER_DAY || open >= most) return;
        const t = labOpen(s, market, mine, chains, today);
        if (t.why) {
          news.whyNot[s.name] = t.why;
          if (!todays.length) news.today[s.name] = t.short;
          return;
        }
        t.no = trades.reduce((top, x) => Math.max(top, x.no), 0) + 1;
        trades.push(t);
        sheet.appendRow(labRow(t));   // saved at once, so a crash later cannot open it twice
        news.opened.push(t);
      }
    } catch (e) {
      if (e.login) throw e;
      news.today[s.name] = 'Problem';
      news.whyNot[s.name] = 'Problem: ' + e.message;
    }
  });

  // 3. Remember today's values. This history lets us test other exit rules later.
  const daily = labTab(ss, 'Lab daily', LAB_DAILY_HEADERS, ['A:A']);
  addRows(daily, trades.filter(t => t.status === 'Open' || t.closed === today)
    .map(t => [today, t.no, t.strategy, t.etf, quotes.price[t.etf], t.worth, t.profit]));
  props.setProperty('LAB_DAY', today);

  const scores = labScores(trades, news.today, news.whyNot);
  const spy = labSpy(JSON.parse(props.getProperty('LAB_START')), quotes.price.SPY);
  fillLab(ss, scores, spy, today);
  sendMail('Strategy lab ' + shortDay(today) + ': ' + news.opened.length + ' new, ' + news.closed.length + ' closed', labText(scores, spy, news), labHtml(scores, spy, news, today, ss.getUrl()));
  return 'Lab done: ' + news.opened.length + ' opened, ' + news.closed.length + ' closed';
}

/** Prices in groups of 25, E*TRADE's limit. open = false on a holiday or outside market hours. */
function labQuotes(tickers) {
  const out = { price: {}, open: false };
  for (let i = 0; i < tickers.length; i += 25) {
    const reply = etradeJson('quote/' + tickers.slice(i, i + 25).join(','), {}).QuoteResponse;
    asList(reply && reply.QuoteData).forEach(q => {
      const price = q.All && Number(q.All.lastTrade);
      if (price > 0) out.price[q.Product.symbol] = price;
      if (q.Product.symbol === 'SPY') out.open = price > 0 && ['REALTIME', 'DELAYED'].indexOf(q.quoteStatus) >= 0;
    });
  }
  return out;
}

/** What the strategies look at. An ETF with a missing price or history is left out today. */
function labMarket(prices) {
  const m = {};
  LAB_ETFS.concat('SPY').forEach(t => {
    try {
      const closes = fetchCloses(t).map(b => b.close), price = prices[t];
      if (!price || closes.length < 252) return;
      m[t] = { price: price, drop: 1 - price / Math.max.apply(null, closes.slice(-252).concat(price)),
               sma200: average(closes.slice(-200)), rsi2: calcRsi(closes, 2),
               jump: swings(closes, 30) / swings(closes, 251) };
    } catch (e) { /* left out */ }
  });
  return m;
}

/** How much the price moves on a typical day, over the last n days. */
function swings(closes, n) {
  const c = closes.slice(-n - 1);
  return Math.sqrt(average(c.slice(1).map((x, i) => Math.pow(Math.log(x / c[i]), 2))));
}

/** Tries up to 6 ETFs. Returns the new trade, or { why } if nothing fits. */
function labOpen(s, m, mine, chains, today) {
  const weekAgo = addDays(today, -7);
  const list = s.pick(m).filter(c => m[c.etf] && !mine.some(t => t.etf === c.etf && t.opened > weekAgo)).slice(0, 6);
  if (!list.length) return { why: 'No new ETF matches', short: 'No new ETF matches' };
  const misses = [];
  for (let i = 0; i < list.length; i++) {
    const c = list[i], price = m[c.etf].price;
    const t = { strategy: s.name, etf: c.etf, type: s.type, opened: today, etfPrice: price, status: 'Open',
                closed: '', whyClosed: '', whyPicked: c.why, exitBy: addDays(today, LAB_HOLD_DAYS) };
    try {
      if (s.type === 'Shares') {
        t.details = 'stop ' + money(price * (1 - STOP_PART));
        t.quantity = sizeShares(price, LAB_LIMIT, LAB_CASH / LAB_OPEN_SHARES);
        t.paid = t.worth = price;
        if (!t.quantity) throw new Error('one share costs too much');
        t.cost = price * t.quantity;
      } else if (s.type === 'Put spread sale') {
        openPutSale(t, price, chains);
      } else {
        openOption(t, s, price, chains);
        t.cost = t.paid * 100;
      }
      t.profit = labProfit(t);
      return t;
    } catch (e) {
      if (e.login) throw e;
      misses.push(c.etf + ': ' + e.message);
    }
  }
  return { why: misses.join('; '), short: 'Nothing fits the limits' };
}

function labExpiries(etf, chains) {
  return chains[etf] || (chains[etf] = asList(
    (etradeJson('optionexpiredate', { symbol: etf }).OptionExpireDateResponse || {}).ExpirationDate));
}

/**
 * Sells a put below today's price and buys a lower one, which limits the loss. You receive money, so
 * Paid is negative. Cost is the most it can lose. Gains if the ETF rises, stays put or falls only a little.
 */
function openPutSale(t, price, chains) {
  const expiry = pickExpiry(labExpiries(t.etf, chains), Date.now());
  if (!expiry) throw new Error('no expiry about 2 months away');
  const puts = labCalls(t.etf, expiry, price, chains, 'PUT');
  const move = price * (impliedVol(puts, price) || 0.3) * Math.sqrt(expiry.days / 365);   // a normal move by then
  const target = price - move / 2;
  const sells = puts.filter(p => p.strikePrice < price && Math.abs(p.strikePrice - target) <= move / 4)
    .sort((a, b) => Math.abs(a.strikePrice - target) - Math.abs(b.strikePrice - target));
  const sell = sells.filter(labEasy)[0];
  if (!sell) throw new Error(labHard(sells, puts));
  const buys = puts.filter(p => p.strikePrice < sell.strikePrice && p.strikePrice >= price - move * 1.1);
  if (!buys.some(labEasy)) throw new Error('lower strike: ' + labHard(buys, puts));
  const pair = labFit(buys.filter(labEasy).map(buy => {
    const received = cents(sell.bid - buy.ask), back = cents(sell.ask - buy.bid);
    return { buy: buy, received: received, back: back, risk: cents(sell.strikePrice - buy.strikePrice - received),
             startLoss: received > 0 ? back / received - 1 : Infinity, ok: received * 100 > LAB_FEE * 4 };
  }))[0];   // lowest strike first = widest
  t.quantity = 1;
  t.details = 'buy ' + isoDay(expiry) + ' ' + pair.buy.strikePrice + ', sell ' + isoDay(expiry) + ' ' + sell.strikePrice + ' put';
  t.paid = -pair.received;
  t.worth = -pair.back;
  t.cost = pair.risk * 100;
}

/** Fills in a call spread (one expiry) or a diagonal (buy about 6 months out, sell about 2 months out). */
function openOption(t, s, price, chains) {
  const dates = labExpiries(t.etf, chains);
  const near = pickExpiry(dates, Date.now());
  if (!near) throw new Error('no expiry about 2 months away');
  const nearCalls = labCalls(t.etf, near, price, chains);
  let far = near, farCalls = nearCalls;

  if (s.rich || s.type === 'Diagonal') {
    far = halfYear(dates);
    if (!far) throw new Error('no expiry about 6 months away');
    farCalls = labCalls(t.etf, far, price, chains);
  }
  if (far !== near) {
    const a = impliedVol(nearCalls, price), b = impliedVol(farCalls, price);
    if (s.rich && (!a || !b)) throw new Error('no option volatility');
    if (s.rich && a / b < LAB_RICH) throw new Error('2-month options not expensive enough, ' + (a / b).toFixed(2) + ' of ' + LAB_RICH);
    if (a && b) t.whyPicked += ', near/far option volatility ' + (a / b).toFixed(2);
  }
  if (s.type === 'Call spread') { far = near; farCalls = nearCalls; }

  let pair;
  try {
    pair = pickPair(farCalls, nearCalls, price, near.days, far === near);
  } catch (e) {
    if (t.etf === 'SPY') e.message += '. ' + strikeList(nearCalls, price, near, labEasy);   // SPY should nearly always fit
    throw e;
  }
  t.quantity = 1;
  t.details = 'buy ' + isoDay(far) + ' ' + pair.buy.strikePrice + ', sell ' + isoDay(near) + ' ' + pair.sell.strikePrice;
  t.paid = pair.cost;
  t.worth = Math.max(0, cents(pair.buy.bid - pair.sell.ask));
}

/**
 * Buy a call near today's price, sell a higher one. Picks the highest strike that fits the limit,
 * but no further away than a normal move for that ETF. If nothing fits, the error says why.
 */
function pickPair(buyCalls, sellCalls, price, days, sameExpiry) {
  const top = price * (1 + (impliedVol(sellCalls, price) || 0.3) * Math.sqrt(days / 365));
  const near = buyCalls.filter(c => Math.abs(c.strikePrice / price - 1) <= 0.025)
    .sort((a, b) => Math.abs(a.strikePrice - price) - Math.abs(b.strikePrice - price));
  const buys = near.filter(labEasy);
  if (!buys.length) throw new Error(labHard(near, buyCalls));
  const higher = sellCalls.filter(c => c.strikePrice > buys[0].strikePrice && c.strikePrice <= top);
  if (!higher.some(labEasy)) throw new Error('higher strike: ' + labHard(higher, sellCalls));
  let why;
  for (let i = 0; i < buys.length; i++) {
    const buy = buys[i];
    const pairs = sellCalls.filter(labEasy).filter(c => c.strikePrice > buy.strikePrice && c.strikePrice <= top).map(sell => {
      const cost = cents(buy.ask - sell.bid);
      return { buy: buy, sell: sell, cost: cost, risk: cost, startLoss: 1 - cents(buy.bid - sell.ask) / cost,
               ok: cost > 0 && (!sameExpiry || cost < sell.strikePrice - buy.strikePrice) };
    });
    try { if (pairs.length) return lastOf(labFit(pairs)); } catch (e) { why = why || e; }   // the strike nearest the price explains it best
  }
  throw why;
}

/** The pairs that keep every limit. If there are none, the error says which limit stopped them. */
function labFit(pairs) {
  const least = (list, key) => Math.min.apply(null, list.map(p => p[key]));
  const right = pairs.filter(p => p.ok && p.risk > 0);
  if (!right.length) throw new Error('the prices leave nothing to gain');
  const small = right.filter(p => p.risk * 100 + LAB_FEE * 4 <= LAB_LIMIT);
  if (!small.length) throw new Error('smallest risk is ' + money(least(right, 'risk') * 100 + LAB_FEE * 4) + ', limit ' + money(LAB_LIMIT));
  const fair = small.filter(p => p.startLoss <= LAB_MAX_START_LOSS + 1e-9);
  if (!fair.length) {
    throw new Error('buy/sell gap would lose ' + Math.round(least(small, 'startLoss') * 100) + '% at once, limit ' + LAB_MAX_START_LOSS * 100 + '%');
  }
  return fair;
}

function labHard(options, all) { return whyHard(options, all, LAB_MIN_INTEREST, LAB_MAX_GAP); }

function labEasy(c) {
  const bid = Number(c.bid), ask = Number(c.ask);
  return bid > 0 && ask >= bid && Number(c.openInterest) >= LAB_MIN_INTEREST && (ask - bid) / ((ask + bid) / 2) <= LAB_MAX_GAP;
}

/** Volatility built into the price of the call nearest to today's price. 0.4 = 40% a year. */
function impliedVol(calls, price) {
  const near = calls.filter(c => c.OptionGreeks && Number(c.OptionGreeks.iv) > 0)
    .sort((a, b) => Math.abs(a.strikePrice - price) - Math.abs(b.strikePrice - price))[0];
  if (!near || Math.abs(near.strikePrice / price - 1) > 0.05) return 0;
  const iv = Number(near.OptionGreeks.iv);
  return iv > 5 ? iv / 100 : iv;   // in case it arrives as 40 instead of 0.4
}

function halfYear(dates) {
  return dates.map(d => ({ year: d.year, month: d.month, day: d.day, days: (Date.UTC(d.year, d.month - 1, d.day) - Date.now()) / 86400000 }))
    .filter(d => d.days >= 120 && d.days <= 270).sort((a, b) => Math.abs(a.days - 180) - Math.abs(b.days - 180))[0] || null;
}

/**
 * Options for one expiry. E*TRADE sends 40 strikes at a time, so this asks again if the list so far does
 * not reach far enough: to the exact strike of an open trade, or 10 strikes each side for a new one.
 */
function labCalls(etf, expiry, near, chains, type, exact) {
  const key = etf + isoDay(expiry) + (type || '');
  const saved = chains[key] || (chains[key] = { list: [], asked: {} });
  const below = saved.list.filter(c => Number(c.strikePrice) <= near).length;
  const enough = exact ? saved.list.some(c => Number(c.strikePrice) === near)
    : below >= 10 && saved.list.length - below >= 10;
  if (!enough && !saved.asked[Math.round(near)]) {
    saved.asked[Math.round(near)] = true;
    const have = saved.list.map(c => Number(c.strikePrice));
    saved.list = saved.list.concat(etradeCalls(etf, expiry, near, type).calls.filter(c => have.indexOf(Number(c.strikePrice)) < 0))
      .sort((a, b) => a.strikePrice - b.strikePrice);
  }
  return saved.list;
}

/** What closing the trade would bring in right now: sell at the bid, buy back at the ask. */
function labWorth(t, prices, chains) {
  if (!prices[t.etf]) throw new Error('no price');
  if (t.type === 'Shares') return prices[t.etf];
  const d = t.details.match(/^buy (\d{4})-(\d\d)-(\d\d) ([\d.]+), sell (\d{4})-(\d\d)-(\d\d) ([\d.]+)( put)?$/);
  if (!d) throw new Error('cannot read the details');
  const find = (y, m, day, strike) => {
    const c = labCalls(t.etf, { year: Number(y), month: Number(m), day: Number(day) }, Number(strike), chains, d[9] && 'PUT', true)
      .filter(x => Number(x.strikePrice) === Number(strike))[0];
    if (!c || !(c.ask > 0)) throw new Error('no price for the ' + strike + ' option');
    return c;
  };
  const worth = cents(find(d[1], d[2], d[3], d[4]).bid - find(d[5], d[6], d[7], d[8]).ask);
  // a put sale costs money to close, but never more than the gap between its strikes
  return d[9] ? Math.min(0, Math.max(worth, cents(d[4] - d[8]))) : Math.max(0, worth);
}

/** After fees: 2 options, bought and sold. */
function labProfit(t) {
  return t.type === 'Shares' ? cents((t.worth - t.paid) * t.quantity)
    : cents(((t.worth - t.paid) * 100 - LAB_FEE * 4) * t.quantity);
}

// ---- Results ----

function labScores(trades, today, whyNot) {
  const list = LAB_STRATEGIES.map(s => {
    const mine = trades.filter(t => t.strategy === s.name);
    const done = mine.filter(t => t.status === 'Closed').map(t => t.profit);
    return { name: s.name, about: s.about, whyNot: whyNot[s.name] || '', total: mine.reduce((sum, t) => sum + t.profit, 0), closed: done.length,
             won: done.filter(p => p > 0).length,
             weeks: mine.filter(t => t.status === 'Closed').map(t => monday(t.opened)).filter((w, i, all) => all.indexOf(w) === i).length, type: s.type, random: s.random, average: done.length ? average(done) : null,
             worst: done.length ? Math.min.apply(null, done) : null, open: mine.length - done.length, today: today[s.name] || '' };
  });
  list.forEach(s => {
    // each is compared with the same kind of trade picked at random (a diagonal with a call spread)
    const random = list.filter(r => r.random && r.type === (s.type === 'Diagonal' ? 'Call spread' : s.type))[0];
    s.verdict = s.random ? 'The one to beat'
      : s.closed < LAB_ENOUGH ? 'Too early: ' + s.closed + ' of ' + LAB_ENOUGH + ' closed'
      : (s.weeks < LAB_WEEKS ? 'Early read: ' : '') + (s.average <= 0 ? 'losing'
        : random.closed < LAB_ENOUGH ? 'making money, waiting for ' + random.name
        : s.average > random.average ? 'promising, not proven' : 'no better than random');
  });
  return list;
}

function labSpy(start, price) {
  return { day: start.day, profit: LAB_CASH * (price / start.spy - 1) };
}

function labSpyText(spy) {
  return money(LAB_CASH) + ' in SPY since ' + shortDay(spy.day) + ': ' + signed(spy.profit) + ', dividends not counted';
}

function fillLab(ss, scores, spy, today) {
  const sheet = labTab(ss, 'Lab', ['Strategy lab'], []);
  sheet.getRange(2, 1, 2, 1).setValues([['Updated ' + today], [labSpyText(spy)]]);
  sheet.getRange(5, 1, 1, LAB_SCORE_HEADERS.length).setValues([LAB_SCORE_HEADERS]).setFontWeight('bold');
  sheet.getRange(6, 1, scores.length, LAB_SCORE_HEADERS.length).setValues(scores.map(s =>
    [s.name, signed(s.total), s.closed, s.won, s.average === null ? '' : signed(s.average),
     s.worst === null ? '' : signed(s.worst), s.open, s.verdict, s.today, s.whyNot]));
}

// ---- The daily email ----

/** One trade in plain words. lose and gain are after fees. */
function labPlain(t) {
  const d = t.details.match(/^buy (\S+) (\S+), sell (\S+) (\S+)/), fees = LAB_FEE * 4;
  const name = t.etf + (LAB_NAMES[t.etf] ? ' (' + LAB_NAMES[t.etf] + ')' : '');
  if (t.type === 'Shares') {
    return { name: name, order: 'Buy ' + t.quantity + ' shares at ' + money(t.paid), goal: 'Gains if it rises. Sold early if it drops 12%, to ' +
               money(t.paid * (1 - STOP_PART)), lose: t.cost * STOP_PART, gain: 'No limit' };
  }
  const now = ', now ' + money(t.etfPrice);
  if (t.type === 'Put spread sale') {
    return { name: name, order: 'Sell the ' + shortDay(d[3]) + ' $' + d[4] + ' put, buy the $' + d[2] + ' put',
             goal: 'Gains if it stays above $' + d[4] + now, lose: t.cost + fees, gain: money(-t.paid * 100 - fees) };
  }
  if (t.type === 'Diagonal') {
    return { name: name, order: 'Buy the ' + shortDay(d[1]) + ' $' + d[2] + ' call, sell the ' + shortDay(d[3]) + ' $' + d[4] + ' call',
             goal: 'Gains if it rises slowly toward $' + d[4] + now, lose: t.cost + fees, gain: 'Varies' };
  }
  return { name: name, order: 'Buy the ' + shortDay(d[1]) + ' $' + d[2] + ' call, sell the $' + d[4] + ' call',
           goal: 'Gains if it rises. Best at $' + d[4] + ' or more' + now, lose: t.cost + fees, gain: money((d[4] - d[2]) * 100 - t.cost - fees) };
}

/** The first lines of the email: what happened, how it is going, and whether it means anything yet. */
function labSummary(scores, spy, news) {
  const sum = key => scores.reduce((n, s) => n + s[key], 0), judged = scores.filter(s => !s.random && s.closed >= LAB_ENOUGH);
  const good = judged.filter(s => /promising/.test(s.verdict));
  return [
    news.opened.length + ' new paper trade' + (news.opened.length === 1 ? '' : 's') + ' today, ' + news.closed.length + ' closed. ' + sum('open') + ' open now.',
    'All strategies together: ' + signed(sum('total')) + ' since ' + shortDay(spy.day) + '.',
    good.length ? 'Beating random picks so far, not proven: ' + good.map(s => s.name).join(', ') + '.'
      : judged.length ? 'No strategy is beating random picks yet.'
      : 'Too early to judge. Each strategy needs ' + LAB_ENOUGH + ' closed trades first, and each trade is held about ' + LAB_HOLD_DAYS + ' days.'
  ].concat(news.unpriced ? [news.unpriced + ' trade(s) had no price today, so they show their last value.'] : []);
}

function labHtml(scores, spy, news, today, url) {
  const small = text => '<br><span style="font-size:12px;color:' + GREY + '">' + esc(text) + '</span>';
  const pl = n => n ? colored(signed(n), n < 0 ? RED : GREEN) : money(0);
  const count = s => s.open + '&nbsp;open' + (s.closed ? '<br>' + s.closed + '&nbsp;closed' : '');
  const results = list => table(['Strategy', '#Result', '#Trades'], list.map(s =>
    [bold(s.name) + small(s.about) + (!s.random && s.closed >= LAB_ENOUGH ? small('So far: ' + s.verdict) : ''), pl(s.total), count(s)]));
  const less = scores.filter(s => s.whyNot);
  return '<div style="font-family:Arial,sans-serif;font-size:14px;color:#202124;max-width:680px">' +
    '<h1 style="font-size:20px;margin:0 0 4px">Strategy lab, ' + esc(shortDay(today)) + '</h1>' +
    '<div style="color:' + GREY + '">Paper trades only. Nothing for you to do.</div>' +
    '<div style="background:#f1f3f4;border-radius:8px;padding:10px 12px;margin:12px 0 0;line-height:1.5">' +
    labSummary(scores, spy, news).map(esc).join('<br>') + '</div>' +
    (news.closed.length ? section('Closed today', '', table(['Trade', '#Result'], news.closed.map(t => {
      const p = labPlain(t);
      return [bold(p.name) + small(t.strategy) + small(p.order) + small(t.whyClosed), pl(t.profit)];
    }))) : '') +
    section('Results so far', '', results(scores.filter(s => !s.random)) +
      note('New option trades start slightly negative, because of fees and the gap between buying and selling prices.')) +
    section('Random picks', 'the ones to beat', results(scores.filter(s => s.random)) + note(labSpyText(spy))) +
    (news.opened.length ? section('New trades today', 'to sell about ' + shortDay(addDays(today, LAB_HOLD_DAYS)),
      table(['Trade', '#Could lose', '#Could gain'], news.opened.map(t => {
        const p = labPlain(t);
        return [bold(p.name) + small(t.strategy) + '<br>' + esc(p.order) + small(p.goal), couldLose(p.lose), esc(p.gain)];
      })) + note('After fees. "Could lose" is the most for options. Shares can lose more if the price jumps past the stop.')) : '') +
    (less.length ? section('Why some opened fewer than ' + LAB_PER_DAY, '', table(['Strategy', 'What stopped it'], less.map(s =>
      [bold(s.name), s.whyNot.split('; ').map(esc).join('<br>')]))) : '') +
    '<p style="margin:24px 0 0"><a href="' + esc(url) + '">Open the sheet</a></p></div>';
}

function labText(scores, spy, news) {
  const line = t => { const p = labPlain(t); return p.name + ', ' + t.strategy + ': ' + p.order; };
  return labSummary(scores, spy, news).concat(
    news.closed.length ? ['', 'CLOSED TODAY'].concat(news.closed.map(t => line(t) + '. Result ' + signed(t.profit))) : [],
    ['', 'RESULTS SO FAR'], scores.map(s => s.name + ': ' + signed(s.total) + ', ' + s.open + ' open, ' + s.closed + ' closed'), labSpyText(spy),
    news.opened.length ? ['', 'NEW TRADES TODAY'].concat(news.opened.map(t => line(t) + '. Could lose ' + money(-labPlain(t).lose))) : [],
    ['', 'WHY SOME OPENED FEWER THAN ' + LAB_PER_DAY], scores.filter(s => s.whyNot).map(s => s.name + ': ' + s.whyNot)).join('\n');
}

/** For the phone page. Empty until the lab has run once. */
function phoneLab() {
  const sheet = SpreadsheetApp.getActive().getSheetByName('Lab');
  if (!sheet || sheet.getLastRow() < 6) return null;
  return { notes: sheet.getRange(2, 1, 2, 1).getDisplayValues().map(r => r[0]),
           rows: sheet.getRange(6, 1, LAB_STRATEGIES.length, LAB_SCORE_HEADERS.length).getDisplayValues()
             .map(r => ({ name: r[0], total: r[1], closed: r[2], open: r[6], verdict: r[7], today: r[8] })) };
}

// ---- Small helpers ----

/** Finds or makes a tab. textColumns keep dates as text, so Sheets does not change them. */
function labTab(ss, name, headers, textColumns) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    textColumns.forEach(c => sheet.getRange(c).setNumberFormat('@'));
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function labRow(t) {
  return [t.no, t.strategy, t.etf, t.type, t.details, t.quantity, t.opened, t.etfPrice, t.paid, t.cost, t.exitBy,
          t.worth, t.profit, t.status, t.closed, t.whyClosed, t.whyPicked];
}

/** Writes all trades back in one go, in the order they were read. */
function saveLab(sheet, trades) {
  if (trades.length) sheet.getRange(2, 1, trades.length, LAB_HEADERS.length).setValues(trades.map(labRow));
}

function addRows(sheet, rows) {
  if (!rows.length) return;
  const first = sheet.getLastRow() + 1, missing = first + rows.length - 1 - sheet.getMaxRows();
  if (missing > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missing);
  sheet.getRange(first, 1, rows.length, rows[0].length).setValues(rows);
}

function readLab(sheet) {
  const count = sheet.getLastRow() - 1;
  if (count < 1) return [];
  return sheet.getRange(2, 1, count, LAB_HEADERS.length).getValues().map(r => (
    { no: Number(r[0]), strategy: r[1], etf: r[2], type: r[3], details: String(r[4]), quantity: Number(r[5]),
      opened: dayText(r[6]), etfPrice: Number(r[7]), paid: Number(r[8]), cost: Number(r[9]), exitBy: dayText(r[10]),
      worth: Number(r[11]), profit: Number(r[12]), status: r[13], closed: dayText(r[14]), whyClosed: r[15], whyPicked: r[16] }));
}

function dayText(v) { return v && v.getTime ? Utilities.formatDate(v, TIMEZONE, 'yyyy-MM-dd') : String(v); }
function isoDay(d) { return [d.year, two(d.month), two(d.day)].join('-'); }
function addDays(day, n) { return new Date(Date.parse(day + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
function monday(day) { return addDays(day, -((new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7)); }
function shortDay(day) { return Utilities.formatDate(new Date(day + 'T17:00:00Z'), TIMEZONE, 'MMM d'); }
function cents(n) { return Math.round(n * 100) / 100; }
function signed(n) { return (n > 0 ? '+' : '') + money(n); }
