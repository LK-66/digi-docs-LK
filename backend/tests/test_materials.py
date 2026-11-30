# Materials feature: upload/list/file/patch/delete, auth, validation, subject-delete guard, material_count
import os
import struct
import zlib
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
EMAIL = "docente@scuola.ch"
PASSWORD = "Docente2026!"


def make_png(w=4, h=4):
    def chunk(t, d):
        c = struct.pack(">I", len(d)) + t + d
        return c + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    raw = b"".join(b"\x00" + b"\xff\x00\x00" * w for _ in range(h))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF"
PNG = make_png()


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": EMAIL, "password": PASSWORD})
    if r.status_code != 200:
        pytest.skip("login failed")
    return s


@pytest.fixture(scope="module")
def created():
    return {"subjects": [], "dashboards": [], "materials": []}


@pytest.fixture(scope="module", autouse=True)
def cleanup(created):
    yield
    s = requests.Session()
    s.post(f"{API}/auth/login", json={"email": EMAIL, "password": PASSWORD})
    for m in created["materials"]:
        s.delete(f"{API}/materials/{m}")
    for d in created["dashboards"]:
        s.delete(f"{API}/dashboards/{d}")
    for sid in created["subjects"]:
        s.delete(f"{API}/subjects/{sid}")


@pytest.fixture(scope="module")
def env(admin, created):
    cid = next(c for c in admin.get(f"{API}/classes").json() if c["name"] != "Strumenti")["id"]
    sids = []
    for n in ("TEST_MatA", "TEST_MatB"):
        r = admin.post(f"{API}/subjects", json={"name": n, "class_id": cid, "color": "cyan"})
        assert r.status_code == 200, r.text
        sids.append(r.json()["id"]); created["subjects"].append(r.json()["id"])
    dids = []
    for sid in sids:
        r = admin.post(f"{API}/subjects/{sid}/dashboards", files={"file": ("t.html", b"<html><body>x</body></html>", "text/html")}, data={"title": "TEST_MatDash"})
        assert r.status_code == 200, r.text
        dids.append(r.json()["id"]); created["dashboards"].append(r.json()["id"])
    return {"a": sids[0], "b": sids[1], "da": dids[0], "db": dids[1]}


def up(s, sid, name, data, **form):
    return s.post(f"{API}/subjects/{sid}/materials", files={"file": (name, data)}, data={"title": form.pop("title", "TEST_mat"), **form})


class TestMaterials:
    def test_anon_upload_401(self, env):
        assert up(requests, env["a"], "a.png", PNG).status_code == 401

    def test_upload_png_pdf_and_list(self, admin, env, created):
        r = up(admin, env["a"], "mappa.png", PNG, title="TEST_Mappa", tag="mappa", dashboard_id=env["da"], description="desc")
        assert r.status_code == 200, r.text
        m = r.json(); created["materials"].append(m["id"])
        assert m["content_type"] == "image/png" and m["tag"] == "mappa" and m["dashboard_id"] == env["da"] and m["size"] == len(PNG)
        r2 = up(admin, env["a"], "Riassunto è.PDF", PDF, title="TEST_Riass", tag="riassunto")
        assert r2.status_code == 200, r2.text
        created["materials"].append(r2.json()["id"])
        assert r2.json()["content_type"] == "application/pdf"
        lst = requests.get(f"{API}/subjects/{env['a']}/materials").json()
        assert {x["id"] for x in lst} == {m["id"], r2.json()["id"]}
        assert "storage_path" not in lst[0] and "_id" not in lst[0]
        assert m["id"] in {x["id"] for x in requests.get(f"{API}/materials").json()}
        subj = next(s for s in requests.get(f"{API}/subjects").json() if s["id"] == env["a"])
        assert subj["material_count"] == 2

    @pytest.mark.parametrize("ext", ["jpg", "jpeg", "webp"])
    def test_other_image_exts(self, admin, env, created, ext):
        r = up(admin, env["a"], f"x.{ext}", PNG, tag="altro")
        assert r.status_code == 200, r.text
        created["materials"].append(r.json()["id"])
        assert r.json()["content_type"] == ("image/webp" if ext == "webp" else "image/jpeg")
        assert admin.delete(f"{API}/materials/{r.json()['id']}").status_code == 200

    def test_reject_bad_ext_and_big_and_bad_tag(self, admin, env):
        assert up(admin, env["a"], "a.txt", b"x").status_code == 400
        assert up(admin, env["a"], "a.gif", b"x").status_code == 400
        assert up(admin, env["a"], "big.pdf", b"0" * (20 * 1024 * 1024 + 1)).status_code == 400
        assert up(admin, env["a"], "a.png", PNG, tag="foo").status_code == 422
        assert up(admin, env["a"], "a.png", PNG, title="   ").status_code == 400

    def test_dashboard_other_subject_400(self, admin, env):
        assert up(admin, env["a"], "a.png", PNG, dashboard_id=env["db"]).status_code == 400
        assert up(admin, "nope", "a.png", PNG).status_code == 404

    def test_file_inline_and_download(self, env):
        lst = requests.get(f"{API}/subjects/{env['a']}/materials").json()
        pdf = next(x for x in lst if x["content_type"] == "application/pdf")
        r = requests.get(f"{API}/materials/{pdf['id']}/file")
        assert r.status_code == 200 and r.content == PDF
        assert r.headers["content-type"].startswith("application/pdf")
        assert r.headers["content-disposition"].startswith("inline")
        r = requests.get(f"{API}/materials/{pdf['id']}/file?download=1")
        assert r.headers["content-disposition"].startswith("attachment")
        png = next(x for x in lst if x["content_type"] == "image/png")
        r = requests.get(f"{API}/materials/{png['id']}/file")
        assert r.headers["content-type"].startswith("image/png") and r.content == PNG

    def test_patch_auth_and_fields(self, admin, env):
        mid = next(x for x in requests.get(f"{API}/subjects/{env['a']}/materials").json() if x["content_type"] == "application/pdf")["id"]
        assert requests.patch(f"{API}/materials/{mid}", json={"title": "x"}).status_code == 401
        assert requests.delete(f"{API}/materials/{mid}").status_code == 401
        r = admin.patch(f"{API}/materials/{mid}", json={"title": "TEST_Renamed", "tag": "esercizi", "dashboard_id": env["da"], "description": "dd"})
        assert r.status_code == 200 and r.json()["title"] == "TEST_Renamed" and r.json()["tag"] == "esercizi" and r.json()["dashboard_id"] == env["da"]
        assert admin.get(f"{API}/materials/{mid}").json()["title"] == "TEST_Renamed"
        assert admin.patch(f"{API}/materials/{mid}", json={"dashboard_id": env["db"]}).status_code == 400
        assert admin.patch(f"{API}/materials/{mid}", json={"title": ""}).status_code == 422

    def test_move_subject_clears_link(self, admin, env):
        mid = next(x for x in requests.get(f"{API}/subjects/{env['a']}/materials").json() if x["title"] == "TEST_Renamed")["id"]
        r = admin.patch(f"{API}/materials/{mid}", json={"subject_id": env["b"]})
        assert r.status_code == 200 and r.json()["subject_id"] == env["b"] and r.json()["dashboard_id"] == ""
        assert mid in {x["id"] for x in requests.get(f"{API}/subjects/{env['b']}/materials").json()}
        assert admin.patch(f"{API}/materials/{mid}", json={"subject_id": "nope"}).status_code == 404

    def test_patch_after_linked_dashboard_deleted(self, admin, env, created):
        # material linked to a dashboard that is later deleted should still be editable
        r = admin.post(f"{API}/subjects/{env['a']}/dashboards", files={"file": ("t.html", b"<html></html>", "text/html")}, data={"title": "TEST_Tmp"})
        did = r.json()["id"]; created["dashboards"].append(did)
        m = up(admin, env["a"], "z.png", PNG, dashboard_id=did).json(); created["materials"].append(m["id"])
        assert admin.delete(f"{API}/dashboards/{did}").status_code == 200
        r = admin.patch(f"{API}/materials/{m['id']}", json={"title": "TEST_after_dash_delete"})
        assert r.status_code == 200, f"{r.status_code} {r.text}"

    def test_subject_delete_blocked_then_soft_delete(self, admin, env):
        assert admin.delete(f"{API}/subjects/{env['b']}").status_code == 400
        for x in requests.get(f"{API}/subjects/{env['b']}/materials").json():
            assert admin.delete(f"{API}/materials/{x['id']}").status_code == 200
            assert requests.get(f"{API}/materials/{x['id']}").status_code == 404
            assert requests.get(f"{API}/materials/{x['id']}/file").status_code == 404
        assert requests.get(f"{API}/subjects/{env['b']}/materials").json() == []
