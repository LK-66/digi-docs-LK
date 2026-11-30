import asyncio
import os
import uuid
from datetime import datetime, timezone
from typing import Literal, Optional
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field

from storage import get_object, put_object

Tag = Literal["riassunto", "mappa", "esercizi", "altro"]
TYPES = {".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}
MAX_BYTES = 20 * 1024 * 1024


class Material(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    subject_id: str
    title: str
    description: str = ""
    tag: Tag = "altro"
    dashboard_id: str = ""
    storage_path: str
    filename: str
    content_type: str
    size: int
    is_deleted: bool = False
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class MaterialOut(BaseModel):
    id: str
    subject_id: str
    title: str
    description: str
    tag: str
    dashboard_id: str
    filename: str
    content_type: str
    size: int
    created_at: str


class MaterialPatch(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=120)
    description: Optional[str] = Field(None, max_length=300)
    tag: Optional[Tag] = None
    subject_id: Optional[str] = None
    dashboard_id: Optional[str] = None


def make_materials_router(db, require_admin, subject_or_404, dash_or_404) -> APIRouter:
    r = APIRouter(prefix="/api")
    out = lambda m: MaterialOut(**m).model_dump()

    async def material_or_404(mid: str) -> dict:
        m = await db.materials.find_one({"id": mid, "is_deleted": False}, {"_id": 0})
        if not m:
            raise HTTPException(status_code=404, detail="Materiale non trovato")
        return m

    async def check_dashboard(did: str, sid: str):
        if did and (await dash_or_404(did))["subject_id"] != sid:
            raise HTTPException(status_code=400, detail="La dashboard collegata deve essere nella stessa materia")

    @r.get("/subjects/{sid}/materials")
    async def list_materials(sid: str):
        docs = await db.materials.find({"subject_id": sid, "is_deleted": False}, {"_id": 0}).sort("created_at", -1).to_list(1000)
        return [out(m) for m in docs]

    @r.get("/materials")
    async def list_all():
        return [out(m) for m in await db.materials.find({"is_deleted": False}, {"_id": 0}).to_list(5000)]

    @r.get("/materials/{mid}")
    async def get_material(mid: str):
        return out(await material_or_404(mid))

    @r.post("/subjects/{sid}/materials")
    async def upload(sid: str, file: UploadFile = File(...), title: str = Form(...), description: str = Form(""),
                     tag: Tag = Form("altro"), dashboard_id: str = Form(""), _=Depends(require_admin)):
        await subject_or_404(sid)
        await check_dashboard(dashboard_id, sid)
        ext = os.path.splitext(file.filename or "")[1].lower()
        if ext not in TYPES:
            raise HTTPException(status_code=400, detail="Formato non supportato: usa PDF, PNG, JPG o WEBP")
        data = await file.read()
        if len(data) > MAX_BYTES:
            raise HTTPException(status_code=400, detail="File troppo grande (max 20 MB)")
        if not title.strip():
            raise HTTPException(status_code=400, detail="Titolo obbligatorio")
        path = f"{os.environ['APP_NAME']}/materials/{uuid.uuid4()}{ext}"
        res = await asyncio.to_thread(put_object, path, data, TYPES[ext])
        m = Material(subject_id=sid, title=title.strip()[:120], description=description.strip()[:300], tag=tag,
                     dashboard_id=dashboard_id, storage_path=res["path"], filename=file.filename,
                     content_type=TYPES[ext], size=len(data))
        await db.materials.insert_one(m.model_dump())
        return out(m.model_dump())

    @r.patch("/materials/{mid}")
    async def patch(mid: str, body: MaterialPatch, _=Depends(require_admin)):
        m = await material_or_404(mid)
        upd = body.model_dump(exclude_none=True)
        sid = upd.get("subject_id", m["subject_id"])
        if "subject_id" in upd:
            await subject_or_404(sid)
            if sid != m["subject_id"] and "dashboard_id" not in upd:
                upd["dashboard_id"] = ""
        if "dashboard_id" in upd:
            await check_dashboard(upd["dashboard_id"], sid)
        if upd:
            await db.materials.update_one({"id": mid}, {"$set": upd})
        return out(await material_or_404(mid))

    @r.delete("/materials/{mid}")
    async def delete(mid: str, _=Depends(require_admin)):
        await material_or_404(mid)
        await db.materials.update_one({"id": mid}, {"$set": {"is_deleted": True}})
        return {"ok": True}

    @r.get("/materials/{mid}/file")
    async def file(mid: str, download: bool = False):
        m = await material_or_404(mid)
        data = await asyncio.to_thread(get_object, m["storage_path"])
        disp = "attachment" if download else "inline"
        return Response(data, media_type=m["content_type"], headers={
            "Content-Disposition": f"{disp}; filename*=UTF-8''{quote(m['filename'])}", "Cache-Control": "private, max-age=3600"})

    return r
