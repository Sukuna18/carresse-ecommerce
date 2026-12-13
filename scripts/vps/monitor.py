#!/usr/bin/env python3
"""
Surveillance du serveur de la boutique (cron, toutes les 5 min), reprise de celle de jamal_nadir.
Le domaine vient de APP_URL (ou NEXT_PUBLIC_APP_URL) dans /srv/shop/shop.env.
Envoie un e-mail à ALERT_TO quand :
  - disque libre < 5 Go
  - mémoire vive disponible < 400 Mo
  - le site ne répond pas (accueil, API) ou répond en 5xx
  - 3 erreurs serveur ou plus en 5 minutes (Caddy + application),
    sauf dans les 3 minutes qui suivent un (re)démarrage (mises à jour)
  - le conteneur du site ne tourne pas
Un e-mail par problème, répété toutes les 2 heures tant qu'il dure ; un e-mail « résolu » quand il disparaît.
Envoi avec la configuration e-mail du site (/srv/shop/shop.env) : boîte SMTP si SMTP_HOST, sinon Resend.
Usage : monitor.py [--test]
"""
import json, re, shutil, subprocess, sys, time, urllib.error, urllib.request
from datetime import datetime, timezone

ALERT_TO = "gossfall2022@gmail.com"
ENV_FILE = "/srv/shop/shop.env"
STATE = "/root/monitor-state.json"
DISK_MIN_GB = 5
RAM_MIN_MB = 400
ERRORS_MIN = 3
REPEAT_S = 2 * 3600
UA = "shop-monitor"


def env():
    out = {}
    with open(ENV_FILE) as f:
        for line in f:
            if "=" in line and not line.lstrip().startswith("#"):
                k, v = line.rstrip("\n").split("=", 1)
                out[k.strip()] = v
    return out


_e = env()
APP_URL = (_e.get("APP_URL") or _e.get("NEXT_PUBLIC_APP_URL") or "").rstrip("/")
SITE = APP_URL.split("://", 1)[-1]
URLS = [f"{APP_URL}/", f"{APP_URL}/api/storefront/settings"]


def run(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=60).stdout


def send(subject, text):
    """Même configuration et même expéditeur que les e-mails du site."""
    e = env()
    if e.get("SMTP_HOST"):
        import smtplib, ssl
        from email.message import EmailMessage
        msg = EmailMessage()
        msg["From"], msg["To"], msg["Subject"] = e.get("MAIL_FROM") or e["SMTP_USER"], ALERT_TO, subject
        msg.set_content(text)
        port = int(e.get("SMTP_PORT") or 465)
        if port == 465:
            server = smtplib.SMTP_SSL(e["SMTP_HOST"], port, timeout=30, context=ssl.create_default_context())
        else:
            server = smtplib.SMTP(e["SMTP_HOST"], port, timeout=30)
            server.starttls(context=ssl.create_default_context())
        with server:
            server.login(e["SMTP_USER"], e["SMTP_PASS"])
            server.send_message(msg)
        return
    body = json.dumps({"from": e["MAIL_FROM"], "to": [ALERT_TO], "subject": subject, "text": text}).encode()
    req = urllib.request.Request("https://api.resend.com/emails", data=body, method="POST", headers={
        "Authorization": f"Bearer {e['RESEND_API_KEY']}", "Content-Type": "application/json", "User-Agent": UA})
    urllib.request.urlopen(req, timeout=30).read()


def checks():
    problems = {}
    free_gb = shutil.disk_usage("/").free / 1e9
    if free_gb < DISK_MIN_GB:
        problems["disk"] = f"Disque presque plein : {free_gb:.1f} Go libres (seuil {DISK_MIN_GB} Go)."

    with open("/proc/meminfo") as f:
        mem = {k: int(v.split()[0]) for k, v in (line.split(":", 1) for line in f)}
    avail_mb = mem["MemAvailable"] / 1024
    if avail_mb < RAM_MIN_MB:
        problems["ram"] = f"Mémoire vive faible : {avail_mb:.0f} Mo disponibles sur {mem['MemTotal'] / 1024:.0f} Mo (seuil {RAM_MIN_MB} Mo)."

    state = run("docker inspect -f '{{.State.Status}} {{.State.StartedAt}}' shop 2>/dev/null").split()
    running = bool(state) and state[0] == "running"
    if not running:
        problems["app"] = f"Le conteneur du site ne tourne pas (état : {state[0] if state else 'introuvable'})."
    started = datetime.fromisoformat(state[1][:26].rstrip("Z") + "+00:00") if len(state) > 1 else None
    age = (datetime.now(timezone.utc) - started).total_seconds() if started else None
    # Mise à jour automatique en cours (shop-update) : le site est coupé quelques secondes exprès.
    updating = run("systemctl is-active shop-update.service").strip() in ("active", "activating")
    fresh = updating or (age is not None and age < 180)
    # On ne compte les erreurs qu'à partir d'1 minute après le démarrage (pas celles du redémarrage).
    since = "5 min ago"
    if age is not None and age < 360:
        since = f"{max(1, int(age - 60))} sec ago"

    if not fresh:
        down = []
        for url in URLS:
            try:
                code = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=20).status
            except urllib.error.HTTPError as err:
                code = err.code
            except Exception as err:  # délai dépassé, DNS, refus
                code = type(err).__name__
            if not (isinstance(code, int) and code < 500):
                down.append(f"{url} → {code}")
        if down:
            problems["site"] = "Le site ne répond pas correctement :\n" + "\n".join(down)

        lines = []
        for line in run(f"journalctl -u caddy --since '{since}' --no-pager -o cat").splitlines():
            try:
                d = json.loads(line)
            except ValueError:
                continue
            if d.get("level") != "error":
                continue
            err = str(d.get("error", "")) + " " + str(d.get("msg", ""))
            # « context canceled », « broken pipe »… : le téléphone du visiteur a coupé, pas une panne du serveur.
            if any(x in err for x in ("context canceled", "(remote)", "broken pipe", "connection reset")):
                continue
            if int(d.get("status", 0) or 0) >= 500 or "dial tcp" in err or "connection refused" in err:
                lines.append(f"{d.get('status', '')} {d.get('request', {}).get('uri', '')[:60]} — {err[:100]}")
        for line in run(f"journalctl -u shop --since '{since}' --no-pager -o cat").splitlines():
            # « No such container » : message normal de docker au redémarrage.
            # « Server Reference ID » : un robot qui teste une faille Next.js (le site n'a pas d'actions serveur) : rejeté, sans danger.
            if re.search(r"⨯|\bError\b|Unhandled|FATAL", line) and "No such container" not in line and "Server Reference ID" not in line:
                lines.append(line[:160])
        if len(lines) >= ERRORS_MIN:
            problems["errors"] = f"{len(lines)} erreurs serveur ces 5 dernières minutes :\n" + "\n".join(lines[:15])
    return problems


def main():
    if "--test" in sys.argv:
        current = checks()
        send(f"✅ Surveillance {SITE} activée",
             f"La surveillance du serveur {SITE} est en place (toutes les 5 minutes).\n\n"
             f"Tu recevras un e-mail si : disque < {DISK_MIN_GB} Go libres, RAM < {RAM_MIN_MB} Mo disponibles, "
             f"site injoignable ou en erreur, conteneur arrêté, ou {ERRORS_MIN}+ erreurs serveur en 5 minutes.\n\n"
             f"État actuel : {json.dumps(current, ensure_ascii=False) if current else 'tout va bien.'}")
        return
    try:
        with open(STATE) as f:
            sent = json.load(f)
    except (OSError, ValueError):
        sent = {}
    now = time.time()
    problems = checks()
    for key, text in problems.items():
        if now - sent.get(key, 0) >= REPEAT_S:
            send(f"⚠️ {SITE} : {text.splitlines()[0][:90]}", text + "\n\n(Prochain rappel dans 2 h si le problème continue.)")
            sent[key] = now
    for key in [k for k in sent if k not in problems]:
        send(f"✅ {SITE} : problème résolu", f"Résolu : {key}.")
        del sent[key]
    with open(STATE, "w") as f:
        json.dump(sent, f)


if __name__ == "__main__":
    main()
