import os
import time
import requests

STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"
storage_key = None


def init_storage(force: bool = False):
    global storage_key
    if storage_key and not force:
        return storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": os.environ["EMERGENT_LLM_KEY"]}, timeout=30)
    resp.raise_for_status()
    storage_key = resp.json()["storage_key"]
    return storage_key


def _request(method, path, **kw):
    headers = kw.pop("headers", {})
    for attempt in range(4):
        try:
            resp = requests.request(method, f"{STORAGE_URL}/objects/{path}",
                                    headers={"X-Storage-Key": init_storage(force=attempt == 1), **headers}, **kw)
        except requests.RequestException:
            if attempt == 3:
                raise
            time.sleep(1 + attempt)
            continue
        if resp.status_code == 404 and attempt == 0:
            continue
        if resp.status_code >= 500 and attempt < 3:
            time.sleep(1 + attempt)
            continue
        resp.raise_for_status()
        return resp
    resp.raise_for_status()
    return resp


def put_object(path: str, data: bytes, content_type: str) -> dict:
    return _request("PUT", path, headers={"Content-Type": content_type}, data=data, timeout=120).json()


def get_object(path: str) -> bytes:
    return _request("GET", path, timeout=60).content
