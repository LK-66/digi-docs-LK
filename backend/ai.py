import json
import os
import re
import uuid

from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent, TextDelta, StreamDone

SYSTEM = ("Sei un assistente didattico per docenti di scuola media. Segui esattamente le istruzioni "
          "e rispondi SOLO con un oggetto JSON valido, senza testo prima o dopo e senza blocchi di codice.")


def parse_json(text: str):
    t = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    try:
        return json.loads(t)
    except json.JSONDecodeError:
        start, end = t.find("{"), t.rfind("}")
        if start == -1 or end <= start:
            raise
        return json.loads(t[start:end + 1])


async def run_job(db, job_id: str, prompt: str, images: list):
    chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"job-{uuid.uuid4()}",
                   system_message=SYSTEM).with_model("anthropic", "claude-sonnet-4-6").with_params(max_tokens=32000)
    msg = UserMessage(text=prompt, file_contents=[ImageContent(image_base64=b) for b in images] or None)
    text, last = "", 0
    try:
        async for ev in chat.stream_message(msg):
            if isinstance(ev, TextDelta):
                text += ev.content
                if len(text) - last > 800:
                    last = len(text)
                    await db.ai_jobs.update_one({"id": job_id}, {"$set": {"chars": last}})
            elif isinstance(ev, StreamDone):
                break
        result = parse_json(text)
        await db.ai_jobs.update_one({"id": job_id}, {"$set": {"status": "done", "result": result, "chars": len(text)}})
    except json.JSONDecodeError:
        await db.ai_jobs.update_one({"id": job_id}, {"$set": {"status": "error", "code": "bad_json", "error": "Risposta non valida"}})
    except Exception as exc:
        await db.ai_jobs.update_one({"id": job_id}, {"$set": {"status": "error", "code": "error", "error": str(exc)[:300]}})
