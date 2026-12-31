# Google Sheets version

Emails a trend signal for each ticker every weekday morning. No Pi or server needed.

## Setup
1. Create a new Google Sheet.
2. Extensions > Apps Script. Delete the sample code, paste in `Code.gs`, Save.
   For trade ideas, also add `Ideas.gs`, `Lab.gs`, `Phone.gs` and `LoginPage.html` with those names.
3. Pick `setup` in the function list, click Run, and allow the permissions.
4. Pick `runDaily`, click Run, and check your email.

`setup` adds the `Tickers`, `Holdings` and `History` tabs and schedules the run for about
8 AM New York time. To change tickers, edit the `Tickers` tab (crypto ends in `-USD`).

## Holdings
On the `Holdings` tab, list what you own with `Shares` and `Avg cost` (per share).
The email then shows each holding's value and gain or loss. It doesn't need to be on `Tickers`.

## Trade ideas (optional, needs E*TRADE)
Suggests an SPY call spread and shares of the 3 strongest sector ETFs that fit the limits on the
`Trades` tab. For paper trading. Neither kind reliably beat holding SPY in tests. It only reads
prices and never places an order.

1. Get a live (not sandbox) individual key at https://developer.etrade.com/getting-started
2. In Script Properties, add `ETRADE_KEY` and `ETRADE_SECRET`.
3. Run `setupIdeas`. It adds the `Trade ideas` tab and an hourly check while the market is open.
   Each check emails you, except on market holidays.
4. Log in once each trading day, on the `Trade ideas` tab or the phone page.
   An email with the phone page link comes at about 9 AM New York time on weekdays.

The `Trades` tab is not created by the script. Its settings, formulas and totals live in the Sheet.

**Phone page:** Deploy > New deployment > Web app, with access set to "Only myself". Bookmark the link.
After changing the code, edit that same deployment (new version), or the page keeps running the old code.

## Strategy lab (part of trade ideas)
`Lab.gs` paper trades 10 strategies on sector and commodity ETFs, to learn which ones work. It runs once
a day, in the first hourly check after 10 AM New York time, and emails the results.

- Each strategy opens up to 2 trades a day. An option trade can lose at most $200, fees included.
  Shares are sold at a 12% stop, or after about 30 days like everything else.
- It buys at the ask, sells at the bid and counts option fees, so new option trades start slightly negative.
- Three strategies pick at random. One that can't beat them isn't finding anything.
- It gives no verdict on a strategy before 12 closed trades.
- Tabs: `Lab` (results, and why trades were skipped), `Lab trades` and `Lab daily`. The script creates them.

Paper trades only. The script refuses every E*TRADE address except login and prices.

## AI market pulse (optional)
Gemini reads recent headlines and indicators and adds a second opinion, on the daily signals and on
each trade idea. It knows the trading rules (`AI_RULES` in `Code.gs`). It never changes a signal or an idea.
1. Get a key at https://aistudio.google.com (Get API key). Use a project without billing to stay free.
2. In Apps Script: Project Settings (gear) > Script Properties > add `GEMINI_API_KEY`.

Don't paste the key into the code. Your holdings, budget and quantities are not sent to Gemini.

## Backtest
In Apps Script, run `backtest`, then look at the `Backtest` tab.

It buys on BUY and sells to cash on SELL, at the next day's close. HOLD changes nothing.

- The rules add value only if they beat **Buy and hold**, or fall much less for a similar return.
- **20 days after BUY** should be higher than **after any day**; **after SELL** should be lower.
- Fees, taxes, dividends and interest on cash are ignored. The AI view is not tested.
- Past results don't predict future ones. Tuning rules to fit the past makes them look better than they are.

## Compare rules
Run `compareRules`, then look at the `Compare` tab. It tests the current rules, two
alternatives and buy and hold, before and after 2022, with 0.1% cost per trade.
The summary is at the top. It does not change what the daily email uses.

## What the email shows
| | Above the 200-day average | Below |
|---|---|---|
| Crypto | BUY | SELL |
| ETFs | ABOVE (information only) | BELOW |

Why: in `compareRules`, no rule beat buy and hold on ETFs. For crypto, trend only had the
smallest worst drop both before and after 2022 (still large). Taxes are not counted.

## Old score rules (used by `backtest` and the `Score` column)
| Rule | +1 | -1 |
|---|---|---|
| Trend | price and 50-day average above 200-day | both below |
| 20-day move | up more than 2% | down more than 2% |
| RSI (14) | below 30 | above 70 |
| VIX (ETFs only) | - | above 30 |

Score of 2 or more = BUY, -2 or less = SELL, otherwise HOLD.
These rules have not been backtested. They are not financial advice.
