# helper: create/cleanup TEST subjects+dashboard for UI material tests (python ui_setup_materials.py setup|cleanup)
import json, os, sys, requests
sys.path.insert(0, os.path.dirname(__file__))
from test_materials import make_png, PDF
API = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
s = requests.Session(); s.post(f"{API}/auth/login", json={"email": "docente@scuola.ch", "password": "Docente2026!"})
STATE = "/tmp/ui_mat_state.json"
if sys.argv[1] == "setup":
    open("/tmp/TEST_mappa.png", "wb").write(make_png(300, 200))
    open("/tmp/TEST_riassunto.pdf", "wb").write(PDF)
    open("/tmp/TEST_bad.txt", "w").write("x")
    a = s.post(f"{API}/subjects", json={"name": "TEST_UIMat", "class_id": "55dc6fe3-fd43-457b-80ff-c5ce6494dad2", "color": "cyan"}).json()["id"]
    b = s.post(f"{API}/subjects", json={"name": "TEST_UIStrum", "class_id": "a26a191e-bb5e-433d-8b04-81fc1fa7240d", "color": "amber"}).json()["id"]
    d = s.post(f"{API}/subjects/{a}/dashboards", files={"file": ("t.html", b"<html><body>hi</body></html>", "text/html")}, data={"title": "TEST_UIDash"}).json()["id"]
    json.dump({"a": a, "b": b, "d": d}, open(STATE, "w")); print(open(STATE).read())
else:
    st = json.load(open(STATE))
    for sid in (st["a"], st["b"]):
        for m in s.get(f"{API}/subjects/{sid}/materials").json():
            print("del mat", m["title"], s.delete(f"{API}/materials/{m['id']}").status_code)
    print(s.delete(f"{API}/dashboards/{st['d']}").status_code)
    for sid in (st["a"], st["b"]):
        print(s.delete(f"{API}/subjects/{sid}").status_code)
