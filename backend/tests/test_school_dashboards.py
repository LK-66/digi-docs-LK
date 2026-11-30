import os
import time
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
EMAIL = "docente@scuola.ch"
PASSWORD = "Docente2026!"
SEED_TITLES = {"Verbi Tedeschi per Capitolo", "Wortschatz A1", "Conjugueur français", "Français Étapes", "Laboratorio Schede"}


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": EMAIL, "password": PASSWORD})
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code} {r.text}")
    return s


@pytest.fixture(scope="module")
def anon():
    return requests.Session()


@pytest.fixture(scope="module")
def created():
    return {"subjects": [], "dashboards": []}


@pytest.fixture(scope="module", autouse=True)
def cleanup(created):
    yield
    s = requests.Session()
    s.post(f"{API}/auth/login", json={"email": EMAIL, "password": PASSWORD})
    for d in created["dashboards"]:
        s.delete(f"{API}/dashboards/{d}")
    for sid in created["subjects"]:
        s.delete(f"{API}/subjects/{sid}")


# Auth
class TestAuth:
    def test_login_sets_httponly_cookie(self):
        r = requests.post(f"{API}/auth/login", json={"email": EMAIL, "password": PASSWORD})
        assert r.status_code == 200
        assert r.json()["role"] == "admin"
        sc = r.headers.get("set-cookie", "").lower()
        assert "access_token=" in sc and "httponly" in sc and "secure" in sc and "samesite=none" in sc

    def test_wrong_password(self):
        r = requests.post(f"{API}/auth/login", json={"email": f"TEST_{uuid.uuid4().hex[:6]}@x.ch", "password": "bad"})
        assert r.status_code == 401
        assert "detail" in r.json()

    def test_me_anon_401(self, anon):
        assert anon.get(f"{API}/auth/me").status_code == 401

    def test_me_admin(self, admin):
        r = admin.get(f"{API}/auth/me")
        assert r.status_code == 200 and r.json()["email"] == EMAIL and "password_hash" not in r.json()

    def test_brute_force_lockout(self):
        em = f"test_lock_{uuid.uuid4().hex[:6]}@x.ch"
        codes = [requests.post(f"{API}/auth/login", json={"email": em, "password": "x"}).status_code for _ in range(6)]
        assert codes[:5] == [401] * 5
        assert codes[5] == 429

    def test_cors_credentials(self):
        r = requests.options(f"{API}/subjects", headers={"Origin": BASE_URL, "Access-Control-Request-Method": "POST"})
        assert r.headers.get("access-control-allow-credentials") == "true"
        assert r.headers.get("access-control-allow-origin") in (BASE_URL, )


# Public read
class TestPublic:
    def test_subjects_seeded(self, anon):
        r = anon.get(f"{API}/subjects")
        assert r.status_code == 200
        names = {s["name"] for s in r.json()}
        assert {"Italiano", "Francese", "Tedesco", "Inglese", "Storia"} <= names
        assert all("_id" not in s and "dashboard_count" in s for s in r.json())

    def test_seed_dashboards_present(self, anon):
        r = anon.get(f"{API}/dashboards")
        assert r.status_code == 200
        assert SEED_TITLES <= {d["title"] for d in r.json()}

    def test_html_has_shim(self, anon):
        d = next(d for d in anon.get(f"{API}/dashboards").json() if d["title"] == "Verbi Tedeschi per Capitolo")
        r = anon.get(f"{API}/dashboards/{d['id']}/html")
        assert r.status_code == 200
        assert f'<script src="/api/shim.js?d={d["id"]}"></script>' in r.text
        s = anon.get(f"{API}/shim.js")
        assert s.status_code == 200 and "window.claude" in s.text

    def test_404s(self, anon):
        assert anon.get(f"{API}/subjects/nope").status_code == 404
        assert anon.get(f"{API}/dashboards/nope").status_code == 404


# Non-admin protection
class TestUnauthorized:
    def test_writes_401(self, anon):
        did = anon.get(f"{API}/dashboards").json()[0]["id"]
        sid = anon.get(f"{API}/subjects").json()[0]["id"]
        calls = [
            anon.post(f"{API}/subjects", json={"name": "TEST_x"}),
            anon.put(f"{API}/subjects/{sid}", json={"name": "TEST_x"}),
            anon.delete(f"{API}/subjects/{sid}"),
            anon.post(f"{API}/subjects/{sid}/dashboards", files={"file": ("a.html", b"<html></html>")}, data={"title": "TEST"}),
            anon.put(f"{API}/kv/{did}/doc", params={"c": "x", "id": "y"}, json={"data": 1}),
            anon.delete(f"{API}/kv/{did}/doc", params={"c": "x", "id": "y"}),
            anon.post(f"{API}/ai/jobs", json={"prompt": "hi", "images": []}),
            anon.patch(f"{API}/dashboards/{did}", json={"title": "TEST"}),
            anon.delete(f"{API}/dashboards/{did}"),
            anon.post(f"{API}/dashboards/{did}/duplicate", json={"subject_id": sid, "title": "TEST"}),
        ]
        assert [c.status_code for c in calls] == [401] * len(calls)


# Admin CRUD
class TestAdminCrud:
    def test_subject_crud(self, admin, created):
        cid = requests.get(f"{API}/classes").json()[0]["id"]
        r = admin.post(f"{API}/subjects", json={"name": "TEST_Geo", "color": "cyan", "description": "d", "class_id": cid})
        assert r.status_code == 200
        sid = r.json()["id"]
        created["subjects"].append(sid)
        assert r.json()["dashboard_count"] == 0
        r = admin.put(f"{API}/subjects/{sid}", json={"name": "TEST_Geo2", "color": "rose", "description": "e", "class_id": cid})
        assert r.status_code == 200 and r.json()["name"] == "TEST_Geo2"
        g = admin.get(f"{API}/subjects/{sid}").json()
        assert g["color"] == "rose"
        assert admin.post(f"{API}/subjects", json={"name": "TEST_bad", "color": "pink", "class_id": cid}).status_code == 422
        assert admin.post(f"{API}/subjects", json={"name": "", "class_id": cid}).status_code == 422

    def test_upload_view_edit_delete(self, admin, created, anon):
        sid = created["subjects"][0]
        html = b"<html><head><title>T</title></head><body>TEST_HELLO</body></html>"
        bad = admin.post(f"{API}/subjects/{sid}/dashboards", files={"file": ("a.txt", b"x")}, data={"title": "TEST"})
        assert bad.status_code == 400
        r = admin.post(f"{API}/subjects/{sid}/dashboards", files={"file": ("t.html", html, "text/html")},
                       data={"title": "TEST_Upload", "kind": "pronta"})
        assert r.status_code == 200, r.text
        did = r.json()["id"]
        created["dashboards"].append(did)
        h = anon.get(f"{API}/dashboards/{did}/html")
        assert "TEST_HELLO" in h.text and f"shim.js?d={did}" in h.text
        # subject with dashboards cannot be deleted
        rd = admin.delete(f"{API}/subjects/{sid}")
        assert rd.status_code == 400
        # patch
        p = admin.patch(f"{API}/dashboards/{did}", json={"title": "TEST_Up2", "kind": "generatore"})
        assert p.status_code == 200 and p.json()["kind"] == "generatore"
        assert admin.patch(f"{API}/dashboards/{did}", json={"subject_id": "nope"}).status_code == 404
        # delete
        assert admin.delete(f"{API}/dashboards/{did}").status_code == 200
        assert anon.get(f"{API}/dashboards/{did}").status_code == 404
        assert anon.get(f"{API}/subjects").json() and next(
            s for s in anon.get(f"{API}/subjects").json() if s["id"] == sid)["dashboard_count"] == 0
        # now subject deletable
        assert admin.delete(f"{API}/subjects/{sid}").status_code == 200
        assert anon.get(f"{API}/subjects/{sid}").status_code == 404
        created["subjects"].remove(sid)

    def test_duplicate_and_kv(self, admin, created, anon):
        dashes = anon.get(f"{API}/dashboards").json()
        lab = next(d for d in dashes if d["title"] == "Laboratorio Schede")
        storia = next(s for s in anon.get(f"{API}/subjects").json() if s["name"] == "Storia")
        r = admin.post(f"{API}/dashboards/{lab['id']}/duplicate", json={"subject_id": storia["id"], "title": "TEST_Lab Storia"})
        assert r.status_code == 200
        nd = r.json()
        created["dashboards"].append(nd["id"])
        assert nd["kind"] == "generatore" and nd["subject_id"] == storia["id"]
        assert nd["id"] in [d["id"] for d in anon.get(f"{API}/subjects/{storia['id']}/dashboards").json()]
        # KV
        did = nd["id"]
        assert admin.put(f"{API}/kv/{did}/doc", params={"c": "dashboards", "id": "x"}, json={"data": {"title": "t", "updatedAt": 1}}).status_code == 200
        admin.put(f"{API}/kv/{did}/doc", params={"c": "dashboards", "id": "y"}, json={"data": {"title": "u", "updatedAt": 2}})
        lst = anon.get(f"{API}/kv/{did}", params={"c": "dashboards", "order": "updatedAt", "dir": "desc"}).json()
        assert [x["id"] for x in lst] == ["y", "x"]
        assert anon.get(f"{API}/kv/{did}/doc", params={"c": "dashboards", "id": "x"}).json()["data"]["title"] == "t"
        assert admin.delete(f"{API}/kv/{did}/doc", params={"c": "dashboards", "id": "x"}).status_code == 200
        assert anon.get(f"{API}/kv/{did}/doc", params={"c": "dashboards", "id": "x"}).json()["data"] is None
        admin.delete(f"{API}/kv/{did}/doc", params={"c": "dashboards", "id": "y"})
        # source kv untouched / separate
        assert anon.get(f"{API}/kv/{lab['id']}", params={"c": "dashboards"}).status_code == 200


# AI jobs
class TestAI:
    def test_ai_job(self, admin):
        r = admin.post(f"{API}/ai/jobs", json={"prompt": 'Rispondi con JSON {"ok":true}', "images": []})
        assert r.status_code == 200
        jid = r.json()["id"]
        j = None
        for _ in range(30):
            time.sleep(2)
            j = admin.get(f"{API}/ai/jobs/{jid}").json()
            if j["status"] != "running":
                break
        assert j["status"] == "done", j
        assert j["result"].get("ok") is True
        assert admin.get(f"{API}/ai/jobs/nope").status_code == 404
