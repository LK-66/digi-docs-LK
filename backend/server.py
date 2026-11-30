from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import asyncio
import logging
import os
import re
import uuid
from contextlib import suppress
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Any, Literal

from fastapi import FastAPI, APIRouter, Depends, HTTPException, Request, Response, UploadFile, File, Form, Query
from fastapi.responses import HTMLResponse, JSONResponse
import requests
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from pymongo import ASCENDING, DESCENDING, IndexModel
from starlette.middleware.cors import CORSMiddleware

from auth import hash_password, verify_password, create_access_token, make_require_admin
from storage import init_storage, put_object, get_object
from ai import run_job

client = AsyncIOMotorClient(os.environ['MONGO_URL'])
db = client[os.environ['DB_NAME']]
APP_NAME = os.environ["APP_NAME"]
logger = logging.getLogger(__name__)
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')

INDEXES: dict[str, list[IndexModel]] = {
    "users": [IndexModel([("email", ASCENDING)], name="email", unique=True), IndexModel([("id", ASCENDING)], name="id")],
    "login_attempts": [IndexModel([("identifier", ASCENDING)], name="identifier")],
    "subjects": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("order", ASCENDING)], name="order"), IndexModel([("class_id", ASCENDING)], name="class_id")],
    "dashboards": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("subject_id", ASCENDING), ("order", ASCENDING)], name="subject_order")],
    "kv_docs": [IndexModel([("dash_id", ASCENDING), ("col", ASCENDING), ("doc_id", ASCENDING)], name="dash_col_doc", unique=True)],
    "classes": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "ai_jobs": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "materials": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("subject_id", ASCENDING)], name="subject_id")],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)

app = FastAPI()
api = APIRouter(prefix="/api")
require_admin = make_require_admin(db)
now_iso = lambda: datetime.now(timezone.utc).isoformat()
SHIM_JS = (ROOT_DIR / "shim.js").read_text()
HTML_CACHE: dict[str, str] = {}
JOB_TASKS: set = set()
COLORS = ["amber", "sky", "emerald", "violet", "orange", "cyan", "green", "rose", "indigo", "slate"]


# ---------- Models ----------
class Subject(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    color: str = "indigo"
    description: str = ""
    class_id: str = ""
    order: int = 0
    created_at: str = Field(default_factory=now_iso)


class SchoolClass(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    order: int = 0
    is_tools: bool = False


class SubjectIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    class_id: str
    color: Literal[tuple(COLORS)] = "indigo"
    description: str = Field("", max_length=200)


class Dashboard(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    subject_id: str
    title: str
    description: str = ""
    kind: Literal["pronta", "generatore", "laboratorio"] = "pronta"
    storage_path: str
    original_filename: str = ""
    order: int = 0
    is_deleted: bool = False
    lab_editable: bool = False
    created_at: str = Field(default_factory=now_iso)


class DashboardOut(BaseModel):
    id: str
    subject_id: str
    title: str
    description: str
    kind: str
    original_filename: str
    created_at: str
    lab_editable: bool = False

class DashboardPatch(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = Field(None, max_length=300)
    kind: Optional[Literal["pronta", "generatore"]] = None
    subject_id: Optional[str] = None


class DuplicateIn(BaseModel):
    subject_id: str
    title: str = Field(min_length=1, max_length=100)
    description: str = Field("", max_length=300)


class LoginIn(BaseModel):
    email: str
    password: str


class KvIn(BaseModel):
    data: Any


class JobIn(BaseModel):
    prompt: str = Field(min_length=1, max_length=400000)
    images: List[str] = Field(default_factory=list, max_length=5)


# ---------- Auth ----------
@api.post("/auth/login")
async def login(body: LoginIn, request: Request, response: Response):
    email = body.email.strip().lower()
    ip = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip() or (request.client.host if request.client else "")
    ident = f"{ip}:{email}"
    att = await db.login_attempts.find_one({"identifier": ident})
    if att and att.get("count", 0) >= 5 and att.get("locked_until", "") > now_iso():
        raise HTTPException(status_code=429, detail="Troppi tentativi. Riprova tra 15 minuti.")
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(body.password, user["password_hash"]):
        count = (att.get("count", 0) if att else 0) + 1
        await db.login_attempts.update_one({"identifier": ident}, {"$set": {
            "count": count, "locked_until": (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()}}, upsert=True)
        raise HTTPException(status_code=401, detail="Email o password non corretti")
    await db.login_attempts.delete_many({"identifier": ident})
    response.set_cookie("access_token", create_access_token(user["id"], email), httponly=True, secure=True,
                        samesite="none", max_age=7 * 86400, path="/")
    return {"id": user["id"], "email": email, "name": user.get("name", ""), "role": user["role"]}


@api.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/", secure=True, samesite="none")
    return {"ok": True}


@api.get("/auth/me")
async def me(user=Depends(require_admin)):
    return user


# ---------- Subjects ----------
async def subject_or_404(sid: str) -> dict:
    s = await db.subjects.find_one({"id": sid}, {"_id": 0})
    if not s:
        raise HTTPException(status_code=404, detail="Materia non trovata")
    return s


async def class_or_400(cid: str):
    if not await db.classes.find_one({"id": cid}):
        raise HTTPException(status_code=400, detail="Classe non valida")


@api.get("/classes")
async def list_classes():
    classes = await db.classes.find({}, {"_id": 0}).sort("order", 1).to_list(50)
    counts = {c["_id"]: c["n"] async for c in db.subjects.aggregate([{"$group": {"_id": "$class_id", "n": {"$sum": 1}}}])}
    return [{**SchoolClass(**c).model_dump(), "subject_count": counts.get(c["id"], 0)} for c in classes]


@api.get("/subjects")
async def list_subjects(class_id: Optional[str] = None):
    subjects = await db.subjects.find({"class_id": class_id} if class_id else {}, {"_id": 0}).sort("order", 1).to_list(500)
    counts = {c["_id"]: c["n"] async for c in db.dashboards.aggregate(
        [{"$match": {"is_deleted": False}}, {"$group": {"_id": "$subject_id", "n": {"$sum": 1}}}])}
    mcounts = {c["_id"]: c["n"] async for c in db.materials.aggregate(
        [{"$match": {"is_deleted": False}}, {"$group": {"_id": "$subject_id", "n": {"$sum": 1}}}])}
    return [{**Subject(**s).model_dump(), "dashboard_count": counts.get(s["id"], 0),
             "material_count": mcounts.get(s["id"], 0)} for s in subjects]


@api.get("/subjects/{sid}")
async def get_subject(sid: str):
    return Subject(**await subject_or_404(sid)).model_dump()


@api.post("/subjects")
async def create_subject(body: SubjectIn, _=Depends(require_admin)):
    await class_or_400(body.class_id)
    last = await db.subjects.find_one({}, sort=[("order", -1)])
    s = Subject(**body.model_dump(), order=(last["order"] + 1) if last else 0)
    await db.subjects.insert_one(s.model_dump())
    return {**s.model_dump(), "dashboard_count": 0}


@api.put("/subjects/{sid}")
async def update_subject(sid: str, body: SubjectIn, _=Depends(require_admin)):
    await subject_or_404(sid)
    await class_or_400(body.class_id)
    await db.subjects.update_one({"id": sid}, {"$set": body.model_dump()})
    return Subject(**await subject_or_404(sid)).model_dump()


@api.delete("/subjects/{sid}")
async def delete_subject(sid: str, _=Depends(require_admin)):
    await subject_or_404(sid)
    if await db.dashboards.count_documents({"subject_id": sid, "is_deleted": False}):
        raise HTTPException(status_code=400, detail="Sposta o elimina prima le dashboard di questa materia")
    if await db.materials.count_documents({"subject_id": sid, "is_deleted": False}):
        raise HTTPException(status_code=400, detail="Sposta o elimina prima i materiali di questa materia")
    await db.subjects.delete_one({"id": sid})
    return {"ok": True}


# ---------- Dashboards ----------
def out(d: dict) -> dict:
    return DashboardOut(**d).model_dump()


async def dash_or_404(did: str, request: Optional[Request] = None) -> dict:
    d = await db.dashboards.find_one({"id": did, "is_deleted": False}, {"_id": 0})
    if not d:
        raise HTTPException(status_code=404, detail="Dashboard non trovata")
    if request is not None and d["kind"] == "laboratorio" and not await is_admin(request):
        raise HTTPException(status_code=404, detail="Dashboard non trovata")
    return d


async def is_admin(request: Request) -> bool:
    try:
        await require_admin(request)
        return True
    except HTTPException:
        return False


async def next_order(sid: str) -> int:
    last = await db.dashboards.find_one({"subject_id": sid}, sort=[("order", -1)])
    return (last["order"] + 1) if last else 0


@api.get("/subjects/{sid}/dashboards")
async def list_dashboards(sid: str):
    docs = await db.dashboards.find({"subject_id": sid, "is_deleted": False}, {"_id": 0}).sort("order", 1).to_list(500)
    return [out(d) for d in docs]


@api.get("/dashboards")
async def list_all_dashboards():
    docs = await db.dashboards.find({"is_deleted": False, "kind": {"$ne": "laboratorio"}}, {"_id": 0}).sort("created_at", 1).to_list(1000)
    return [out(d) for d in docs]


@api.get("/lab")
async def get_lab(_=Depends(require_admin)):
    d = await db.dashboards.find_one({"kind": "laboratorio", "is_deleted": False}, {"_id": 0})
    if not d:
        raise HTTPException(status_code=404, detail="Laboratorio non disponibile")
    return out(d)


@api.get("/dashboards/{did}")
async def get_dashboard(did: str, request: Request):
    return out(await dash_or_404(did, request))


LAB_MARKER = re.compile(rb"DashRender\.mount\(document\.getElementById\('app'\), \{")


def is_lab_export(data: bytes) -> bool:
    return bool(LAB_MARKER.search(data))


async def store_html(data: bytes) -> str:
    path = f"{APP_NAME}/dashboards/{uuid.uuid4()}.html"
    res = await asyncio.to_thread(put_object, path, data, "text/html; charset=utf-8")
    return res["path"]


@api.post("/subjects/{sid}/dashboards")
async def upload_dashboard(sid: str, file: UploadFile = File(...), title: str = Form(...),
                           description: str = Form(""), kind: Literal["pronta", "generatore"] = Form("pronta"),
                           _=Depends(require_admin)):
    await subject_or_404(sid)
    if not (file.filename or "").lower().endswith((".html", ".htm")):
        raise HTTPException(status_code=400, detail="Carica un file .html")
    data = await file.read()
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File troppo grande (max 8 MB)")
    if not title.strip():
        raise HTTPException(status_code=400, detail="Titolo obbligatorio")
    d = Dashboard(subject_id=sid, title=title.strip()[:100], description=description.strip()[:300], kind=kind,
                  storage_path=await store_html(data), original_filename=file.filename, order=await next_order(sid),
                  lab_editable=is_lab_export(data))
    await db.dashboards.insert_one(d.model_dump())
    return out(d.model_dump())


@api.post("/dashboards/{did}/duplicate")
async def duplicate_dashboard(did: str, body: DuplicateIn, _=Depends(require_admin)):
    src = await dash_or_404(did)
    await subject_or_404(body.subject_id)
    d = Dashboard(subject_id=body.subject_id, title=body.title.strip(), description=body.description.strip(),
                  kind=src["kind"], storage_path=src["storage_path"], original_filename=src["original_filename"],
                  order=await next_order(body.subject_id), lab_editable=src.get("lab_editable", False))
    await db.dashboards.insert_one(d.model_dump())
    return out(d.model_dump())


@api.put("/dashboards/{did}/html")
async def replace_html(did: str, file: UploadFile = File(...), _=Depends(require_admin)):
    await dash_or_404(did)
    if not (file.filename or "").lower().endswith((".html", ".htm")):
        raise HTTPException(status_code=400, detail="Carica un file .html")
    data = await file.read()
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File troppo grande (max 8 MB)")
    await db.dashboards.update_one({"id": did}, {"$set": {
        "storage_path": await store_html(data), "original_filename": file.filename, "updated_at": now_iso(),
        "lab_editable": is_lab_export(data)}})
    return out(await dash_or_404(did))


@api.patch("/dashboards/{did}")
async def patch_dashboard(did: str, body: DashboardPatch, _=Depends(require_admin)):
    await dash_or_404(did)
    upd = body.model_dump(exclude_none=True)
    if "subject_id" in upd:
        await subject_or_404(upd["subject_id"])
    if upd:
        await db.dashboards.update_one({"id": did}, {"$set": upd})
    return out(await dash_or_404(did))


@api.delete("/dashboards/{did}")
async def delete_dashboard(did: str, _=Depends(require_admin)):
    await dash_or_404(did)
    await db.dashboards.update_one({"id": did}, {"$set": {"is_deleted": True}})
    await db.materials.update_many({"dashboard_id": did}, {"$set": {"dashboard_id": ""}})
    return {"ok": True}


@api.get("/dashboards/{did}/html", response_class=HTMLResponse)
async def dashboard_html(did: str, request: Request):
    d = await dash_or_404(did, request)
    path = d["storage_path"]
    if path not in HTML_CACHE:
        HTML_CACHE[path] = (await asyncio.to_thread(get_object, path)).decode("utf-8", errors="replace")
    html = HTML_CACHE[path]
    tag = f'<script src="/api/shim.js?d={did}"></script>'
    m = re.search(r"<head[^>]*>", html, re.I)
    html = html[:m.end()] + tag + html[m.end():] if m else tag + html
    return HTMLResponse(html, headers={"Cache-Control": "no-store"})


@api.get("/shim.js")
async def shim():
    return Response(SHIM_JS, media_type="application/javascript", headers={"Cache-Control": "no-cache"})


# ---------- Dashboard data store (used by the shim) ----------
@api.get("/kv/{did}")
async def kv_list(did: str, c: str, request: Request, order: Optional[str] = None, dir: str = "asc", limit: int = Query(500, ge=1, le=1000)):
    await dash_or_404(did, request)
    cur = db.kv_docs.find({"dash_id": did, "col": c}, {"_id": 0})
    if order and re.fullmatch(r"[\w.]+", order):
        cur = cur.sort(f"data.{order}", DESCENDING if dir == "desc" else ASCENDING)
    return [{"id": x["doc_id"], "data": x["data"]} async for x in cur.limit(limit)]


@api.get("/kv/{did}/doc")
async def kv_get(did: str, c: str, id: str, request: Request):
    await dash_or_404(did, request)
    x = await db.kv_docs.find_one({"dash_id": did, "col": c, "doc_id": id}, {"_id": 0})
    return {"data": x["data"] if x else None}


@api.put("/kv/{did}/doc")
async def kv_set(did: str, c: str, id: str, body: KvIn, _=Depends(require_admin)):
    await dash_or_404(did)
    await db.kv_docs.update_one({"dash_id": did, "col": c, "doc_id": id},
                                {"$set": {"data": body.data, "updated_at": now_iso()}}, upsert=True)
    return {"ok": True}


@api.delete("/kv/{did}/doc")
async def kv_delete(did: str, c: str, id: str, _=Depends(require_admin)):
    await db.kv_docs.delete_one({"dash_id": did, "col": c, "doc_id": id})
    return {"ok": True}


# ---------- AI generation ----------
@api.post("/ai/jobs")
async def create_job(body: JobIn, _=Depends(require_admin)):
    job_id = str(uuid.uuid4())
    await db.ai_jobs.insert_one({"id": job_id, "status": "running", "chars": 0, "created_at": now_iso()})
    task = asyncio.create_task(run_job(db, job_id, body.prompt, body.images))
    JOB_TASKS.add(task)
    task.add_done_callback(JOB_TASKS.discard)
    return {"id": job_id}


@api.get("/ai/jobs/{job_id}")
async def get_job(job_id: str, _=Depends(require_admin)):
    j = await db.ai_jobs.find_one({"id": job_id}, {"_id": 0})
    if not j:
        raise HTTPException(status_code=404, detail="Job non trovato")
    return j


from materials import make_materials_router

app.include_router(api)
app.include_router(make_materials_router(db, require_admin, subject_or_404, dash_or_404))


@app.exception_handler(requests.RequestException)
async def storage_error(_, __):
    return JSONResponse(status_code=503, content={"detail": "Archivio file momentaneamente non disponibile. Riprova tra poco."})

app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=os.environ['CORS_ORIGINS'].split(','),
                   allow_methods=["*"], allow_headers=["*"])

# ---------- Seed ----------
SEED_SUBJECTS = [("Italiano", "emerald", "Lettura, grammatica e schede di studio"),
                 ("Francese", "sky", "Verbi, vocaboli ed étapes"),
                 ("Tedesco", "amber", "Verben und Wortschatz"),
                 ("Inglese", "violet", "Vocabulary and grammar"),
                 ("Storia", "orange", "Epoche, eventi e personaggi")]
SEED_DASH = [("Tedesco", "verbi_tedeschi.html", "Verbi Tedeschi per Capitolo", "Coniugazioni dei verbi divise per capitolo", "pronta"),
             ("Tedesco", "wortschatz_a1.html", "Wortschatz A1", "Vocaboli di livello A1 con esercizi", "pronta"),
             ("Francese", "conjugueur.html", "Conjugueur français", "Coniugatore dei verbi francesi", "pronta"),
             ("Francese", "francais_etapes.html", "Français Étapes", "Carica i PDF delle étapes: l'AI estrae vocaboli, verbi e grammatica", "generatore"),
             ("Italiano", "laboratorio_schede.html", "Laboratorio Schede", "Carica una scheda: l'AI crea letture, glossario, flashcard e quiz", "generatore")]


async def seed_tools():
    """One-time: create the 'Strumenti' section and move the all-year verb tools into it."""
    if await db.classes.find_one({"is_tools": True}):
        return
    tools = SchoolClass(name="Strumenti", order=99, is_tools=True)
    await db.classes.insert_one(tools.model_dump())
    for i, (name, color, desc, fname) in enumerate([("Francese", "sky", "Strumenti per tutte le classi", "conjugueur.html"),
                                                     ("Tedesco", "amber", "Strumenti per tutte le classi", "verbi_tedeschi.html")]):
        s = Subject(name=name, color=color, description=desc, order=i, class_id=tools.id)
        await db.subjects.insert_one(s.model_dump())
        await db.dashboards.update_many({"original_filename": fname, "is_deleted": False, "kind": "pronta"},
                                        {"$set": {"subject_id": s.id}})


async def seed():
    email = os.environ["ADMIN_EMAIL"].lower()
    if not await db.users.find_one({"email": email}):
        await db.users.insert_one({"id": str(uuid.uuid4()), "email": email, "name": "Docente", "role": "admin",
                                   "password_hash": hash_password(os.environ["ADMIN_PASSWORD"]), "created_at": now_iso()})
    if not await db.classes.count_documents({}):
        for i in range(4):
            await db.classes.insert_one(SchoolClass(name=f"{i + 1}ª media", order=i).model_dump())
    first = await db.classes.find_one({}, sort=[("order", 1)])
    await db.subjects.update_many({"$or": [{"class_id": {"$exists": False}}, {"class_id": ""}]}, {"$set": {"class_id": first["id"]}})
    await seed_tools()
    for d in await db.dashboards.find({"lab_editable": {"$exists": False}, "is_deleted": False}, {"_id": 0}).to_list(500):
        data = await asyncio.to_thread(get_object, d["storage_path"])
        await db.dashboards.update_one({"id": d["id"]}, {"$set": {"lab_editable": is_lab_export(data)}})
    if not await db.dashboards.find_one({"kind": "laboratorio", "is_deleted": False}):
        path = await store_html((ROOT_DIR / "seed_html" / "laboratorio_docente.html").read_bytes())
        await db.dashboards.insert_one(Dashboard(subject_id="", title="Laboratorio docente", kind="laboratorio",
                                                 description="Crea nuove dashboard dai documenti", storage_path=path,
                                                 original_filename="Laboratorio Schede.html").model_dump())
    if await db.subjects.count_documents({}):
        return
    ids = {}
    for i, (name, color, desc) in enumerate(SEED_SUBJECTS):
        s = Subject(name=name, color=color, description=desc, order=i, class_id=first["id"])
        await db.subjects.insert_one(s.model_dump())
        ids[name] = s.id
    for i, (subj, fname, title, desc, kind) in enumerate(SEED_DASH):
        path = await store_html((ROOT_DIR / "seed_html" / fname).read_bytes())
        d = Dashboard(subject_id=ids[subj], title=title, description=desc, kind=kind, storage_path=path,
                      original_filename=fname, order=i)
        await db.dashboards.insert_one(d.model_dump())


@app.on_event("startup")
async def startup():
    app.state.index_task = asyncio.create_task(ensure_indexes())
    await db.ai_jobs.update_many({"status": "running"}, {"$set": {"status": "error", "code": "error", "error": "Interrotto"}})
    try:
        await asyncio.to_thread(init_storage)
        await seed()
    except Exception as exc:
        logger.error("startup seed failed: %s", exc)


@app.on_event("shutdown")
async def shutdown():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
