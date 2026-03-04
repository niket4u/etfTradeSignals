#!/usr/bin/env python3
"""
Daily beginning-of-day health check for etfTradeSignals.
Checks the Flask app, webpage, and all data sources.
Sends a summary email and appends to a log file.

Cron setup (runs at 9 AM ET = 13:00 UTC on weekdays):
  0 13 * * 1-5  /usr/bin/python3 /home/pi/etfTradeSignals/healthcheck.py
"""

import json
import logging
import os
import smtplib
import socket
from datetime import datetime
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from pathlib import Path

import requests
from dotenv import load_dotenv

load_dotenv()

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
        logging.FileHandler(LOG_FILE),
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
    vix_ok = macro.get("vix") not in (None, 0, "N/A")
    pc_ok  = macro.get("put_call") not in (None, 0, "N/A")
    fg_ok  = macro.get("fear_greed") not in (None, 0, "N/A")
    results["macro"] = {
        "ok": ok,
        "vix": {"ok": vix_ok, "value": macro.get("vix", "—")},
        "put_call": {"ok": pc_ok, "value": macro.get("put_call", "—")},
        "fear_greed": {"ok": fg_ok, "value": macro.get("fear_greed", "—")},
    }

    # 4. Dashboard — all ETF/crypto signals + source health
    ok, code, ms, body = check("Dashboard /api/dashboard", f"{BASE_URL}/api/dashboard", timeout=60)
    dashboard = body or {}
    etfs   = dashboard.get("etfs", [])
    crypto = dashboard.get("crypto", [])

    signals = {"BUY": 0, "SELL": 0, "HOLD": 0, "ERROR": 0}
    sources_ok   = 0
    sources_total = 0
    failed_tickers = []

    all_assets = etfs + crypto
    for asset in all_assets:
        sig = asset.get("signal", {})
        s = sig.get("signal", "ERROR")
        signals[s] = signals.get(s, 0) + 1
        active = sig.get("sources_active", 0)
        total  = sig.get("sources_total", 0)
        sources_ok    += active
        sources_total += total
        if active < total:
            failed_tickers.append({
                "ticker": asset.get("ticker", asset.get("name", "?")),
                "active": active,
                "total": total,
            })

    summary_counts = dashboard.get("summary", {})
    results["dashboard"] = {
        "ok": ok,
        "etf_count": len(etfs),
        "crypto_count": len(crypto),
        "signals": signals,
        "sources_ok": sources_ok,
        "sources_total": sources_total,
        "failed_tickers": failed_tickers,
        "summary": summary_counts,
    }

    return now, results


# ── Email ─────────────────────────────────────────────────────────────────────
def build_email(now, results):
    app   = results["app_health"]
    web   = results["webpage"]
    macro = results["macro"]
    dash  = results["dashboard"]

    all_ok = all([
        app["ok"], web["ok"], macro["ok"], dash["ok"],
        macro["vix"]["ok"], macro["put_call"]["ok"],
        not dash["failed_tickers"],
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
        "── Signal Dashboard ─────────────────────",
        f"{tick(dash['ok'])}  Dashboard endpoint",
        f"   ETFs: {dash['etf_count']}  |  Crypto: {dash['crypto_count']}",
        f"   Signals → BUY: {dash['signals'].get('BUY',0)}  "
        f"SELL: {dash['signals'].get('SELL',0)}  "
        f"HOLD: {dash['signals'].get('HOLD',0)}",
        f"   Data sources: {dash['sources_ok']}/{dash['sources_total']} active",
    ]

    if dash["failed_tickers"]:
        lines.append("")
        lines.append("   Degraded tickers (partial data sources):")
        for t in dash["failed_tickers"]:
            lines.append(f"   • {t['ticker']}: {t['active']}/{t['total']} sources")
    else:
        lines.append("   All tickers: full data sources active")

    lines += [
        "",
        "── Log ──────────────────────────────────",
        f"   {LOG_FILE}",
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

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"]    = GMAIL_USER
    msg["To"]      = REPORT_EMAIL
    msg.attach(MIMEText(plain, "plain"))
    msg.attach(MIMEText(html,  "html"))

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
