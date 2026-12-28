# Google Sheets version

Emails BUY/SELL/HOLD signals each weekday morning. No Pi or server needed.

## Setup
1. Create a new Google Sheet.
2. Extensions > Apps Script. Delete the sample code, paste in `Code.gs`, Save.
3. Pick `setup` in the function list, click Run, and allow the permissions.
4. Pick `runDaily`, click Run, and check your email.

`setup` adds the `Tickers` and `History` tabs and schedules the run for about
8 AM New York time. To change tickers, edit the `Tickers` tab (crypto ends in `-USD`).

## Holdings
On the `Tickers` tab, fill in `Shares` and `Avg cost` (per share) for what you own.
The email then shows each holding's value and gain or loss. Leave blank if you don't own it.

## Rules
| Rule | +1 | -1 |
|---|---|---|
| Trend | price and 50-day average above 200-day | both below |
| 20-day move | up more than 2% | down more than 2% |
| RSI (14) | below 30 | above 70 |
| VIX (ETFs only) | - | above 30 |

Score of 2 or more = BUY, -2 or less = SELL, otherwise HOLD.
These rules have not been backtested. They are not financial advice.
