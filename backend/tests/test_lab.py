# Laboratorio docente (lab) endpoint tests: /api/lab auth, hidden from listings, kv save, export-save upload flow
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
EMAIL = "docente@scuola.ch"
PASSWORD = "Docente2026!"


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": EMAIL, "password": PASSWORD})
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code}")
    return s


@pytest.fixture(scope="module")
def created():
    return {"dashboards": [], "kv": []}


@pytest.fixture(scope="module", autouse=True)
def cleanup(created):
    yield
    s = requests.Session()
    s.post(f"{API}/auth/login", json={"email": EMAIL, "password": PASSWORD})
    for d in created["dashboards"]:
        s.delete(f"{API}/dashboards/{d}")
    for did, c, i in created["kv"]:
        s.delete(f"{API}/kv/{did}/doc", params={"c": c, "id": i})


@pytest.fixture(scope="module")
def lab(admin):
    r = admin.get(f"{API}/lab")
    assert r.status_code == 200, r.text
    return r.json()


# Lab auth
def test_lab_requires_login():
    r = requests.get(f"{API}/lab")
    assert r.status_code == 401


def test_lab_admin(lab):
    assert lab["kind"] == "laboratorio"
    assert lab["subject_id"] == ""
    assert isinstance(lab["id"], str)


# Lab hidden from listings
def test_lab_not_in_dashboards(lab):
    r = requests.get(f"{API}/dashboards")
    assert r.status_code == 200
    ids = [d["id"] for d in r.json()]
    assert lab["id"] not in ids
    assert all(d["kind"] != "laboratorio" for d in r.json())


def test_lab_not_in_any_subject(lab):
    subs = requests.get(f"{API}/subjects").json()
    for s in subs:
        ds = requests.get(f"{API}/subjects/{s['id']}/dashboards").json()
        assert lab["id"] not in [d["id"] for d in ds]


def test_lab_html_has_shim(admin, lab):
    assert requests.get(f"{API}/dashboards/{lab['id']}/html").status_code == 404  # hidden from non-admins
    r = admin.get(f"{API}/dashboards/{lab['id']}/html")
    assert r.status_code == 200
    assert f"/api/shim.js?d={lab['id']}" in r.text
    assert 'id="export"' in r.text and 'id="dashjs"' in r.text


def test_shim_has_export_message():
    r = requests.get(f"{API}/shim.js")
    assert r.status_code == 200
    assert "edudash-export" in r.text and "Salva in una materia" in r.text


# Lab library KV save (teacher) + anon denied
def test_lab_kv_save(admin, lab, created):
    did, doc_id = lab["id"], f"TEST_{uuid.uuid4().hex[:8]}"
    r = admin.put(f"{API}/kv/{did}/doc", params={"c": "dashboards", "id": doc_id},
                  json={"data": {"title": "TEST_lib", "updatedAt": 1}})
    assert r.status_code == 200
    created["kv"].append((did, "dashboards", doc_id))
    lst = admin.get(f"{API}/kv/{did}", params={"c": "dashboards"}).json()
    assert any(x["id"] == doc_id and x["data"]["title"] == "TEST_lib" for x in lst)
    r2 = requests.put(f"{API}/kv/{did}/doc", params={"c": "dashboards", "id": doc_id}, json={"data": {}})
    assert r2.status_code == 401


# Export-save flow (same API the ExportSaveDialog uses)
def test_export_save_creates_pronta(admin, created):
    subs = requests.get(f"{API}/subjects").json()
    sid = subs[0]["id"]
    html = "<!doctype html><html><head><title>TEST_Ciclo</title></head><body><div id='app'>TEST ciclo acqua</div></body></html>"
    r = admin.post(f"{API}/subjects/{sid}/dashboards",
                   files={"file": ("il-ciclo.html", html, "text/html")},
                   data={"title": "TEST_Ciclo export", "description": "", "kind": "pronta"})
    assert r.status_code == 200, r.text
    d = r.json()
    created["dashboards"].append(d["id"])
    assert d["kind"] == "pronta" and d["subject_id"] == sid
    ds = requests.get(f"{API}/subjects/{sid}/dashboards").json()
    assert d["id"] in [x["id"] for x in ds]
    h = requests.get(f"{API}/dashboards/{d['id']}/html")
    assert h.status_code == 200 and "TEST ciclo acqua" in h.text
