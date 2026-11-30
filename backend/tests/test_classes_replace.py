# Iteration 2: classes (1ª-4ª media), subject class_id validation, replace HTML (Aggiorna versione) preserving KV
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
EMAIL = "docente@scuola.ch"
PASSWORD = "Docente2026!"
SEED_SUBJECTS = {"Italiano", "Francese", "Tedesco", "Inglese", "Storia"}


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": EMAIL, "password": PASSWORD})
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code}")
    return s


@pytest.fixture(scope="module")
def classes():
    return requests.get(f"{API}/classes").json()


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


# Classes
class TestClasses:
    def test_four_classes(self, classes):
        assert [c["name"] for c in classes if not c.get("is_tools")] == ["1ª media", "2ª media", "3ª media", "4ª media"]
        assert [c["order"] for c in classes if not c.get("is_tools")] == [0, 1, 2, 3]
        for c in classes:
            assert isinstance(c["subject_count"], int) and "_id" not in c

    def test_seed_subjects_in_first_class(self, classes):
        subs = requests.get(f"{API}/subjects", params={"class_id": classes[0]["id"]}).json()
        assert SEED_SUBJECTS.issubset({s["name"] for s in subs})
        assert all(s["class_id"] == classes[0]["id"] for s in subs)
        assert classes[0]["subject_count"] >= 5


# Subject class validation + move
class TestSubjectClass:
    def test_invalid_class(self, admin, classes, created):
        r = admin.post(f"{API}/subjects", json={"name": "TEST_x", "class_id": "nope"})
        assert r.status_code == 400
        r = admin.post(f"{API}/subjects", json={"name": "TEST_x"})
        assert r.status_code == 422

    def test_create_in_class2_and_move(self, admin, classes, created):
        c2, c3 = classes[1]["id"], classes[2]["id"]
        r = admin.post(f"{API}/subjects", json={"name": "TEST_Geo", "class_id": c2, "color": "sky"})
        assert r.status_code == 200, r.text
        sid = r.json()["id"]
        created["subjects"].append(sid)
        assert r.json()["class_id"] == c2
        assert sid in [s["id"] for s in requests.get(f"{API}/subjects", params={"class_id": c2}).json()]
        assert sid not in [s["id"] for s in requests.get(f"{API}/subjects", params={"class_id": classes[0]["id"]}).json()]
        # invalid move
        assert admin.put(f"{API}/subjects/{sid}", json={"name": "TEST_Geo", "class_id": "bad"}).status_code == 400
        r = admin.put(f"{API}/subjects/{sid}", json={"name": "TEST_Geo2", "class_id": c3})
        assert r.status_code == 200 and r.json()["class_id"] == c3
        got = requests.get(f"{API}/subjects/{sid}").json()
        assert got["class_id"] == c3 and got["name"] == "TEST_Geo2"
        cnt = {c["id"]: c["subject_count"] for c in requests.get(f"{API}/classes").json()}
        assert cnt[c3] >= 1


# Replace HTML
class TestReplaceHtml:
    def test_replace_flow(self, admin, classes, created):
        r = admin.post(f"{API}/subjects", json={"name": "TEST_Rep", "class_id": classes[3]["id"]})
        sid = r.json()["id"]
        created["subjects"].append(sid)
        v1 = b"<html><head><title>v1</title></head><body>TEST_VERSION_ONE</body></html>"
        r = admin.post(f"{API}/subjects/{sid}/dashboards", files={"file": ("v1.html", v1, "text/html")},
                       data={"title": "TEST_RepDash", "description": "d", "kind": "pronta"})
        assert r.status_code == 200, r.text
        did = r.json()["id"]
        created["dashboards"].append(did)
        assert "TEST_VERSION_ONE" in requests.get(f"{API}/dashboards/{did}/html").text
        # kv
        assert admin.put(f"{API}/kv/{did}/doc", params={"c": "test", "id": "a"}, json={"data": {"x": 42}}).status_code == 200
        # anon 401
        v2 = b"<html><head></head><body>TEST_VERSION_TWO</body></html>"
        assert requests.put(f"{API}/dashboards/{did}/html", files={"file": ("v2.html", v2, "text/html")}).status_code == 401
        # non-html
        r = admin.put(f"{API}/dashboards/{did}/html", files={"file": ("v2.txt", b"hi", "text/plain")})
        assert r.status_code == 400
        # 404
        assert admin.put(f"{API}/dashboards/nope/html", files={"file": ("v2.html", v2, "text/html")}).status_code == 404
        # replace
        r = admin.put(f"{API}/dashboards/{did}/html", files={"file": ("v2.html", v2, "text/html")})
        assert r.status_code == 200, r.text
        j = r.json()
        assert j["id"] == did and j["title"] == "TEST_RepDash" and j["subject_id"] == sid and j["original_filename"] == "v2.html"
        html = requests.get(f"{API}/dashboards/{did}/html").text
        assert "TEST_VERSION_TWO" in html and "TEST_VERSION_ONE" not in html and "shim.js" in html
        assert requests.get(f"{API}/kv/{did}/doc", params={"c": "test", "id": "a"}).json()["data"] == {"x": 42}
        assert len(requests.get(f"{API}/kv/{did}", params={"c": "test"}).json()) == 1
        admin.delete(f"{API}/kv/{did}/doc", params={"c": "test", "id": "a"})

    def test_replace_duplicate_does_not_affect_source(self, admin, classes, created):
        sid = created["subjects"][-1]
        v1 = b"<html><head></head><body>TEST_SRC</body></html>"
        src = admin.post(f"{API}/subjects/{sid}/dashboards", files={"file": ("s.html", v1, "text/html")},
                         data={"title": "TEST_Src"}).json()["id"]
        created["dashboards"].append(src)
        dup = admin.post(f"{API}/dashboards/{src}/duplicate", json={"subject_id": sid, "title": "TEST_Dup"}).json()["id"]
        created["dashboards"].append(dup)
        admin.put(f"{API}/dashboards/{dup}/html", files={"file": ("d.html", b"<html><head></head><body>TEST_DUPNEW</body></html>", "text/html")})
        assert "TEST_SRC" in requests.get(f"{API}/dashboards/{src}/html").text
        assert "TEST_DUPNEW" in requests.get(f"{API}/dashboards/{dup}/html").text
