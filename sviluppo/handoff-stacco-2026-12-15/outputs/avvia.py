"""Server locale per il laboratorio. Uso: python3 avvia.py [--port 8765]."""
import argparse
import functools
import http.server
import json
from pathlib import Path
import urllib.request
import webbrowser

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--port", type=int, default=8765)
parser.add_argument("--open", action="store_true", help="Apri il laboratorio nel browser")
args = parser.parse_args()
directory = Path(__file__).resolve().parent
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(directory))
url = f"http://127.0.0.1:{args.port}/"
try:
    server = http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler)
except OSError:
    try:
        with urllib.request.urlopen(url + "manifest-laboratorio.json", timeout=2) as response:
            same = json.load(response).get("id") == "stacco-due-strade-2026-12-13"
    except Exception:
        same = False
    if same:
        print("Laboratorio già disponibile: " + url, flush=True)
        if args.open:
            webbrowser.open(url)
        raise SystemExit(0)
    raise SystemExit(f"Porta {args.port} non disponibile. Prova: python3 avvia.py --port {args.port + 1} --open")
with server:
    print(f"Laboratorio stacco: {url}", flush=True)
    print("Per chiudere: Ctrl+C", flush=True)
    if args.open:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
