#!/usr/bin/env python3
"""
Daily beginning-of-day health check for etfTradeSignals.
Checks the Flask app, webpage, and all data sources.
Sends a summary email and appends to a log file.

Cron setup (9 AM weekdays, in the Pi's local time):
  0 9 * * 1-5  /usr/bin/python3 /home/pi/etfTradeSignals/healthcheck.py
"""

import logging
import os
import smtplib
from datetime import datetime
from email.mime.application import MIMEApplication
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from pathlib import Path

import requests
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent / ".env")

import etf_bot as bot  # reuse the app's own fetch functions

# ── Config ────────────────────────────────────────────────────────────────────
APP_HOST   = os.getenv("HEALTHCHECK_HOST", "localhost")
APP_PORT   = int(os.getenv("HEALTHCHECK_PORT", "5000"))
BASE_URL   = f"http://{APP_HOST}:{APP_PORT}"
TIMEOUT    = 15  # seconds per request

GMAIL_USER   = os.getenv("GMAIL_USER")
GMAIL_PASS   = os.getenv("GMAIL_PASS")
REPORT_EMAIL = os.getenv("REPORT_EMAIL", GMAIL_USER)  # defaults to self

LOG_DIR  = Path(__file__).parent / "logs"
LOG_FILE = LOG_DIR / "healthcheck.log"

# ── Logging ───────────────────────────────────────────────────────────────────
LOG_DIR.mkdir(exist_ok=True)
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s",
    handlers=[
        logging.FileHandler(LOG_FILE, encoding="utf-8"),
        logging.StreamHandler(),
    ],
)
log = logging.getLogger(__name__)


# ── Helpers ───────────────────────────────────────────────────────────────────
def check(label, url, *, timeout=TIMEOUT):
    """Return (ok, status_code_or_error, elapsed_ms, json_body)."""
    try:
        r = requests.get(url, timeout=timeout)
        elapsed = int(r.elapsed.total_seconds() * 1000)
        try:
            body = r.json()
        except Exception:
            body = None
        ok = r.status_code == 200
        log.info("%-30s %s  %dms", label, r.status_code, elapsed)
        return ok, r.status_code, elapsed, body
    except requests.exceptions.ConnectionError:
        log.error("%-30s CONNECTION REFUSED", label)
        return False, "Connection refused", 0, None
    except requests.exceptions.Timeout:
        log.error("%-30s TIMEOUT (>%ds)", label, timeout)
        return False, f"Timeout >{timeout}s", 0, None
    except Exception as e:
        log.error("%-30s ERROR: %s", label, e)
        return False, str(e), 0, None


def tick(ok): return "✅" if ok else "❌"


# ── Checks ────────────────────────────────────────────────────────────────────
def run_checks():
    results = {}
    now = datetime.utcnow().strftime("%Y-%m-%d %H:%M UTC")

    # 1. App health
    ok, code, ms, body = check("App /health", f"{BASE_URL}/health")
    results["app_health"] = {
        "ok": ok, "code": code, "ms": ms,
        "version": (body or {}).get("version", "—"),
    }

    # 2. Webpage
    ok, code, ms, _ = check("Webpage /", f"{BASE_URL}/")
    results["webpage"] = {"ok": ok, "code": code, "ms": ms}

    # 3. Macro indicators (VIX, Put/Call, Fear & Greed)
    ok, code, ms, body = check("Macro /api/macro", f"{BASE_URL}/api/macro", timeout=30)
    macro = body or {}
    results["macro"] = {"ok": ok}
    for key in ("vix", "put_call", "fear_greed"):
        item = macro.get(key) or {}
        good = bool(item.get("available"))
        results["macro"][key] = {"ok": good, "value": item.get("value") if good else "unavailable"}

    # 4. Each data source on its own
    results["sources"] = check_sources()

    # 5. Dashboard — all ETF/crypto signals
    ok, code, ms, body = check("Dashboard /api/dashboard", f"{BASE_URL}/api/dashboard", timeout=120)
    items = (body or {}).get("items", [])
    signals = {"BUY": 0, "SELL": 0, "HOLD": 0}
    degraded = []
    for asset in items:
        sig = asset.get("signal", {})
        signals[sig.get("signal")] = signals.get(sig.get("signal"), 0) + 1
        active, total = sig.get("sources_active", 0), sig.get("sources_total", 0)
        problems = []
        if active < total:
            problems.append(f"{active}/{total} sources")
        if asset.get("price") is None:
            problems.append("no price")
        if problems:
            degraded.append(f"{asset.get('ticker', '?')}: {', '.join(problems)}")

    results["dashboard"] = {
        "ok": ok and bool(items),
        "etf_count": sum(a.get("type") == "ETF" for a in items),
        "crypto_count": sum(a.get("type") == "Crypto" for a in items),
        "signals": signals,
        "degraded": degraded,
    }

    return now, results


def check_sources():
    """Return {source name: number of items fetched (0 = failed)}."""
    def feed(url):
        return len(bot._parse_rss(bot._fetch_url(url)))

    sources = {f"RSS {url.split('//')[1]}": feed(url) for url in bot.RSS_FEEDS}
    for name, url in bot.REDDIT_RSS.items():
        sources[f"Reddit ({name})"] = feed(url)
    sources["Yahoo Finance news"] = len(bot.fetch_news_yahoo_ticker("SPY"))
    if bot.NEWS_API_KEY:
        sources["NewsAPI"] = len(bot.fetch_newsapi("stock market"))
    sources["Yahoo Finance prices"] = int(bot.compute_rsi("SPY")["available"])
    sources["CoinGecko"] = int(bot.get_crypto_data("bitcoin")["price"] is not None)

    for name, count in sources.items():
        log.info("%-60s %s", name, count or "FAILED")
    return sources


# ── Email ─────────────────────────────────────────────────────────────────────
def build_email(now, results):
    app   = results["app_health"]
    web   = results["webpage"]
    macro = results["macro"]
    dash  = results["dashboard"]

    sources = results["sources"]
    all_ok = all([
        app["ok"], web["ok"], macro["ok"], dash["ok"],
        macro["vix"]["ok"], macro["put_call"]["ok"], macro["fear_greed"]["ok"],
        all(sources.values()),
        not dash["degraded"],
    ])
    status_line = "ALL SYSTEMS GO" if all_ok else "⚠ ISSUES DETECTED"

    lines = [
        f"ETF Trade Signals — Daily Health Check",
        f"{now}",
        f"Status: {status_line}",
        "",
        "── App ──────────────────────────────────",
        f"{tick(app['ok'])}  Flask app  ({app['code']}, {app['ms']}ms, v{app['version']})",
        f"{tick(web['ok'])}  Webpage    ({web['code']}, {web['ms']}ms)",
        "",
        "── Macro Indicators ─────────────────────",
        f"{tick(macro['vix']['ok'])}  VIX          {macro['vix']['value']}",
        f"{tick(macro['put_call']['ok'])}  Put/Call     {macro['put_call']['value']}",
        f"{tick(macro['fear_greed']['ok'])}  Fear & Greed {macro['fear_greed']['value']}",
        "",
        "── Data Sources ─────────────────────────",
        *[f"{tick(n)}  {name}" for name, n in sources.items()],
        "",
        "── Signal Dashboard ─────────────────────",
        f"{tick(dash['ok'])}  Dashboard endpoint",
        f"   ETFs: {dash['etf_count']}  |  Crypto: {dash['crypto_count']}",
        f"   Signals → BUY: {dash['signals']['BUY']}  "
        f"SELL: {dash['signals']['SELL']}  "
        f"HOLD: {dash['signals']['HOLD']}",
    ]

    if dash["degraded"]:
        lines += ["", "   Degraded tickers:", *[f"   • {t}" for t in dash["degraded"]]]

    lines += [
        "",
        "── Log ──────────────────────────────────",
        f"   Attached (last 300 lines of {LOG_FILE})",
    ]

    body = "\n".join(lines)

    # Also build a minimal HTML version
    html_body = body.replace("\n", "<br>").replace("✅", "&#9989;").replace("❌", "&#10060;").replace("⚠", "&#9888;")
    html_body = f"<pre style='font-family:monospace;font-size:13px'>{html_body}</pre>"

    subject = f"[ETF Signals] Health Check — {status_line} — {now}"
    return subject, body, html_body


def send_email(subject, plain, html):
    if not GMAIL_USER or not GMAIL_PASS:
        log.error("GMAIL_USER or GMAIL_PASS not set — skipping email")
        return False
    if not REPORT_EMAIL:
        log.error("REPORT_EMAIL not set — skipping email")
        return False

    msg = MIMEMultipart("mixed")
    msg["Subject"] = subject
    msg["From"]    = GMAIL_USER
    msg["To"]      = REPORT_EMAIL
    text = MIMEMultipart("alternative")
    text.attach(MIMEText(plain, "plain"))
    text.attach(MIMEText(html,  "html"))
    msg.attach(text)

    tail = LOG_FILE.read_text(encoding="utf-8").splitlines()[-300:]
    attachment = MIMEApplication("\n".join(tail).encode("utf-8"))
    attachment.add_header("Content-Disposition", "attachment", filename="healthcheck.log")
    msg.attach(attachment)

    try:
        with smtplib.SMTP("smtp.gmail.com", 587) as smtp:
            smtp.ehlo()
            smtp.starttls()
            smtp.login(GMAIL_USER, GMAIL_PASS)
            smtp.sendmail(GMAIL_USER, REPORT_EMAIL, msg.as_string())
        log.info("Email sent to %s", REPORT_EMAIL)
        return True
    except Exception as e:
        log.error("Failed to send email: %s", e)
        return False


# ── Main ──────────────────────────────────────────────────────────────────────
def main():
    log.info("=" * 50)
    log.info("Starting daily health check")

    now, results = run_checks()
    subject, plain, html = build_email(now, results)

    log.info("--- Email summary ---")
    for line in plain.splitlines():
        log.info(line)
    log.info("--------------------")

    send_email(subject, plain, html)
    log.info("Health check complete")
    log.info("=" * 50)


if __name__ == "__main__":
    main()
