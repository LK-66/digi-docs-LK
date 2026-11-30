# Rigenera Dashboard: lab_editable flag, PUT /html update of lab exports, shim edit messages
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
EMAIL = "docente@scuola.ch"
PASSWORD = "Docente2026!"


def lab_html(title, text):
    data = '{"title": "%s", "sections": [{"type": "leggi", "text": "%s"}]}' % (title, text)
    return (f"<!doctype html><html><head><title>{title}</title></head><body><div id=\"app\"></div>"
            f"<script>DashRender.mount(document.getElementById('app'), {data}, {{ images: {{}} }});</script></body></html>")


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": EMAIL, "password": PASSWORD})
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code}")
    return s


@pytest.fixture(scope="module")
def created():
    return []


@pytest.fixture(scope="module", autouse=True)
def cleanup(created):
    yield
    s = requests.Session()
    s.post(f"{API}/auth/login", json={"email": EMAIL, "password": PASSWORD})
    for d in created:
        s.delete(f"{API}/dashboards/{d}")


@pytest.fixture(scope="module")
def subject():
    subs = requests.get(f"{API}/subjects").json()
    return next(s for s in subs if s["name"] == "Storia")


def upload(admin, sid, html, title, created, fname="TEST_lab.html"):
    r = admin.post(f"{API}/subjects/{sid}/dashboards", files={"file": (fname, html, "text/html")},
                   data={"title": title, "kind": "pronta"})
    assert r.status_code == 200, r.text
    created.append(r.json()["id"])
    return r.json()


# Seeded dashboards are not lab-editable
def test_seeded_not_lab_editable():
    ds = requests.get(f"{API}/dashboards").json()
    seeded = [d for d in ds if d["original_filename"] in ("verbi_tedeschi.html", "conjugueur.html", "wortschatz_a1.html")]
    assert seeded
    assert all(d["lab_editable"] is False for d in seeded)


# Lab exports are lab_editable, plain html is not
def test_upload_lab_export_editable(admin, subject, created):
    d = upload(admin, subject["id"], lab_html("TEST_Rig", "Originale"), "TEST_Rigenera", created)
    assert d["lab_editable"] is True
    assert requests.get(f"{API}/dashboards/{d['id']}").json()["lab_editable"] is True


def test_upload_plain_not_editable(admin, subject, created):
    d = upload(admin, subject["id"], "<html><head></head><body>hi</body></html>", "TEST_Plain", created)
    assert d["lab_editable"] is False


# PUT /html replaces content, keeps title/subject and lab_editable
def test_update_lab_export(admin, subject, created):
    d = upload(admin, subject["id"], lab_html("TEST_Upd", "Prima"), "TEST_UpdTitle", created)
    r = admin.put(f"{API}/dashboards/{d['id']}/html", files={"file": ("TEST_lab.html", lab_html("TEST_Upd2", "Dopo"), "text/html")})
    assert r.status_code == 200, r.text
    u = r.json()
    assert u["id"] == d["id"] and u["title"] == "TEST_UpdTitle" and u["subject_id"] == subject["id"]
    assert u["lab_editable"] is True
    html = requests.get(f"{API}/dashboards/{d['id']}/html").text
    assert "Dopo" in html and "Prima" not in html
    assert "/api/shim.js?d=" in html


def test_update_requires_admin(admin, subject, created):
    d = upload(admin, subject["id"], lab_html("TEST_Auth", "x"), "TEST_Auth", created)
    r = requests.put(f"{API}/dashboards/{d['id']}/html", files={"file": ("a.html", "<html></html>", "text/html")})
    assert r.status_code == 401


def test_shim_has_edit_messages():
    js = requests.get(f"{API}/shim.js").text
    assert "edudash-open" in js and "edudash-ready" in js and "edudash-open-failed" in js
