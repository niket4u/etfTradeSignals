/**
 * Private phone page for the daily E*TRADE login (LoginPage.html is what you see).
 * Deployed as a web app that only your own Google account can open.
 * It uses the same login and ideas code as the Trade ideas tab. It never places an order.
 */
function doGet() {
  // remembered so the "log in" email can link here
  PropertiesService.getScriptProperties().setProperty('PHONE_PAGE', ScriptApp.getService().getUrl() || '');
  return HtmlService.createHtmlOutputFromFile('LoginPage').setTitle('E*TRADE login')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** What the page shows when it opens: the ideas if you are logged in, otherwise a login link. */
function phoneOpen() {
  return withLock(() => {
    const sheet = ideasSheet();
    startTimers();   // so you never need Apps Script on a computer just to switch them on
    return etradeStillLoggedIn() ? phoneIdeas(sheet) : phoneLink();
  });
}

function phoneNewLink() {
  return withLock(() => {
    forgetRequest();
    return phoneLink();
  });
}

function phoneLogin(code) {
  return withLock(() => {
    const sheet = ideasSheet();
    code = String(code || '').trim();
    if (!code) throw new Error('Paste the code first.');
    try {
      etradeLogin(code);
    } catch (e) {
      if (!e.login) throw e;
      forgetRequest();   // that link is used up
      throw new Error('E*TRADE refused that code (' + e.reason + '). Tap "Get a new link" and try again.');
    }
    forgetRequest();
    return phoneRun(sheet);
  });
}

function phoneCheck() {
  return withLock(() => {
    const sheet = ideasSheet();
    return etradeStillLoggedIn() ? phoneRun(sheet) : phoneLink();
  });
}

/** Looks for ideas. You are logged in by now, so a refusal here means something else is wrong. */
function phoneRun(sheet) {
  let status;
  try {
    status = runIdeas(sheet);
  } catch (e) {
    status = 'Problem: ' + (e.login ? 'you are logged in, but E*TRADE refused the price request (' + e.reason + '). ' +
      'Check that ETRADE_KEY is a live key, not a sandbox key.' : e.message);
  }
  sheet.getRange('B4').setValue(status);
  SpreadsheetApp.flush();
  return phoneIdeas(sheet);
}

/** Phones often reload a page when you switch back to it, so a link that still works is reused. */
function phoneLink() {
  const old = readToken('REQUEST');
  const link = old && old.until > Date.now() ? loginPageFor(old.token) : etradeLoginLink();
  return { loggedIn: false, link: link,
           until: Utilities.formatDate(new Date(readToken('REQUEST').until), TIMEZONE, 'h:mm a') + ' ET' };
}

function forgetRequest() {
  PropertiesService.getScriptProperties().deleteProperty('ETRADE_REQUEST_TOKEN');
}

/** Reads the Trade ideas tab: idea rows have an ETF in column B, notes have only column A. */
function phoneIdeas(sheet) {
  const count = sheet.getLastRow() - IDEAS_FIRST_ROW;
  const rows = count > 0 ? sheet.getRange(IDEAS_FIRST_ROW + 1, 1, count, IDEA_HEADERS.length).getDisplayValues() : [];
  return {
    loggedIn: true,
    status: String(sheet.getRange('B4').getValue()),
    ideas: rows.filter(r => r[1]).map(r => ({
      title: r[4] + ' x ' + r[1] + ' ' + r[2], details: r[3] || 'stop ' + r[6],
      price: r[5], cost: r[7], lose: r[8], why: r[10], ai: r[11]
    })),
    notes: rows.filter(r => r[0] && !r[1]).map(r => r[0]),
    lab: phoneLab()
  };
}

function ideasSheet() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(IDEAS_TAB);
  if (!sheet) throw new Error('The Trade ideas tab is missing. Run setupIdeas first.');
  return sheet;
}

/** Never at the same moment as the hourly check or the Trade ideas tab. */
function withLock(work) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('Busy with another check. Try again in a minute.');
  try { return work(); } finally { lock.releaseLock(); }
}
