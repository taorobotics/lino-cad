"""Local-first HTTP API. The browser owns project history; no shared global plan."""
from __future__ import annotations

from pathlib import Path
import asyncio
import os
from urllib.parse import urlparse

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, Response, Query
from fastapi.exceptions import RequestValidationError
from starlette.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import geometry as cad
from .commands import Chat, OperationRequest, PlanData, execute, parse_op, present
from .ai import API_KEY, MODEL_ID, Model, PROVIDERS, custom_base_url, reconcile
from .local_intent import parse_local
from . import trace, trace_input, trace_ai, trace_export, trace_studio

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")
PUBLIC = os.getenv("LINO_PUBLIC", "1") != "0"
CUSTOM_BASE_URL = os.getenv("LINO_CUSTOM_BASE_URL", "").strip()
if CUSTOM_BASE_URL:
    CUSTOM_BASE_URL = custom_base_url(CUSTOM_BASE_URL)
model = Model(key="") if PUBLIC else Model()
hosts = [h.strip() for h in os.getenv("LINO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",") if h.strip()]
if not PUBLIC or not hosts:
    hosts = ["localhost", "127.0.0.1"]
if "*" in hosts:
    raise ValueError("请列出允许访问的域名，不能使用星号。")
MAX_DXF = 4 * 1024 * 1024
TRACE_PATHS = {"/api/trace/preview", "/api/trace/run"}
trace_slots = asyncio.Semaphore(2)


app = FastAPI(title="Lino CAD", version="0.7.0")
app.add_middleware(TrustedHostMiddleware, allowed_hosts=[*hosts, "testserver"])


def customer_model(request: Request, *, required: bool = False):
    """One client per request. A supplied key must never fall through to another provider."""
    providers = request.headers.getlist("x-lino-provider")
    names = request.headers.getlist("x-lino-model")
    auth = request.headers.getlist("authorization")
    bases = request.headers.getlist("x-lino-base-url")
    if not (auth or providers or names or bases) and not required:
        return model
    if len(providers) != 1:
        raise HTTPException(400, "请选择支持的 API 服务商。")
    provider = providers[0]
    base_url = None
    if provider == "custom":
        # The header acknowledges the public destination. Only server config
        # can choose where the user's key and drawing requests are sent.
        if not CUSTOM_BASE_URL or bases != [CUSTOM_BASE_URL]:
            raise HTTPException(400, "自定义服务未启用或地址与服务器配置不一致。")
        base_url = CUSTOM_BASE_URL
    elif provider not in PROVIDERS or bases:
        raise HTTPException(400, "请选择支持的 API 服务商。")
    if len(names) != 1 or not MODEL_ID.fullmatch(names[0]):
        raise HTTPException(400, "请检查模型 ID。")
    if len(auth) != 1 or not auth[0].startswith("Bearer ") or not API_KEY.fullmatch(auth[0][7:]):
        raise HTTPException(401, "请填写当前服务商的 API 密钥。")
    key, name = auth[0][7:], names[0]
    if key in name or name.lower().startswith("sk-"):
        raise HTTPException(400, "模型 ID 不能填写密钥。")
    if base_url and key in base_url:
        raise HTTPException(400, "服务地址不能包含密钥。")
    return Model(provider=provider, key=key, name=name, base_url=base_url)


@app.middleware("http")
async def local_requests(request: Request, call_next):
    if request.method == "POST":
        path = request.url.path.rstrip("/")
        upload = path == "/api/reference" or path in TRACE_PATHS
        expected = "application/octet-stream" if upload else "application/json"
        if request.headers.get("content-type","").split(";")[0] != expected:
            return JSONResponse({"detail": "不支持这种请求格式。"}, 415)
        origin = request.headers.get("origin")
        if (request.headers.get("sec-fetch-site") in ("cross-site", "same-site") or
            origin and urlparse(origin).netloc.lower() != request.headers.get("host","").lower()):
            return JSONResponse({"detail": "禁止跨站提交。"}, 403)
        length = request.headers.get("content-length", "")
        limit = (trace_input.MAX_BYTES if path in TRACE_PATHS else
                 MAX_DXF if upload else 512_000 if path in ("/api/trace/export","/api/trace/studio") else
                 650_000 if path in ("/api/render","/api/plan","/api/chat","/api/export") else 160_000)
        if not length.isdigit() or len(length) > 8 or int(length) > limit:
            return JSONResponse({"detail": "工程文件过大。"}, 413)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def invalid_request(_, exc):
    return JSONResponse({"detail": "请求参数无效，请检查输入的名称、尺寸和单位。"}, 422)


@app.exception_handler(ValueError)
async def bad_geometry(_, exc):
    return JSONResponse({"detail": str(exc)}, status_code=422)


@app.get("/api/status")
async def status():
    info = model.status()
    if CUSTOM_BASE_URL:
        info["customBaseUrl"] = CUSTOM_BASE_URL
    return info


@app.post("/api/check")
async def check_provider(request: Request):
    client = customer_model(request, required=True)
    try:
        return await client.check()
    except RuntimeError as exc:
        raise HTTPException(502, str(exc)) from None


@app.post("/api/reference")
async def reference(request: Request):
    from .reference import analyze_dxf
    data = await request.body()
    if len(data) > MAX_DXF:
        raise HTTPException(413, "图纸不能超过 4 MiB。")
    return await run_in_threadpool(analyze_dxf, data)


async def trace_bytes(request: Request):
    # Stream instead of caching the entire PDF on Request while the model runs.
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > trace_input.MAX_BYTES:
            raise HTTPException(413, "文件不能超过 24 MiB。")
        data.extend(chunk)
    return bytes(data)


@app.post("/api/trace/preview")
async def trace_preview(request: Request, page: int = Query(1, ge=1)):
    async with trace_slots:
        return await run_in_threadpool(trace_input.preview, await trace_bytes(request), page)


@app.post("/api/trace/run")
async def trace_run(request: Request, page: int = Query(1, ge=1),
                    box: str = Query("0,0,1,1", max_length=128),
                    mm: int = Query(0, ge=0, le=1000000),
                    span: float = Query(1, ge=0, le=1), ai: bool = False):
    client = customer_model(request) if ai else None
    if client and not client.ready:
        raise HTTPException(401, "请先接入支持图片输入的 API。")
    async with trace_slots:
        info, marked = await run_in_threadpool(trace.prepare, await trace_bytes(request), page, box, mm, span, ai)
    labels = {}
    if client and marked:
        try:
            labels = await trace_ai.classify(client, info[-1], marked)
        except RuntimeError as exc:
            raise HTTPException(502, str(exc)) from None
    async with trace_slots:
        return await run_in_threadpool(trace.finish, info, labels, client.name if client else "")


@app.post("/api/trace/export")
async def trace_dxf(drawing: dict):
    async with trace_slots:
        data = await run_in_threadpool(trace_export.export_dxf, drawing)
    return Response(content=data, media_type="application/dxf",
                    headers={"Content-Disposition": 'attachment; filename="lino-trace.dxf"'})


@app.post("/api/trace/studio")
def trace_to_studio(drawing: dict):
    return trace_studio.present(*trace_studio.build(drawing))


@app.post("/api/render")
def render(data: PlanData):
    if data.plan.get("kind") == "trace":
        return trace_studio.present(*trace_studio.check(data.plan))
    cad.validate_plan(data.plan)
    return present(data.plan)


@app.post("/api/plan")
def plan(data: OperationRequest):
    if data.plan and data.plan.get("kind") == "trace":
        return execute(data.command,data.plan,trace_studio.check(data.plan))
    return execute(data.command, data.plan)


@app.post("/api/chat")
async def chat(data: Chat, request: Request):
    if not data.message.strip():
        raise HTTPException(422, "请先输入需求。")
    restored = None
    if data.plan and data.plan.get("kind") == "trace":
        restored = await run_in_threadpool(trace_studio.check,data.plan)
    elif data.plan is not None:
        cad.validate_plan(data.plan)
    context = [t.model_dump() for t in data.history]
    args = (data.message, restored[0] if restored else data.plan, data.selected, context)
    adjusted = False
    if data.mode == "local":
        raw = parse_local(*args)
        source = "本地指令"
    else:
        client = customer_model(request)
        try:
            proposal = await client.propose(*args, locale=data.locale)
        except RuntimeError as e:
            raise HTTPException(503, str(e)) from None
        raw, adjusted = reconcile(proposal, *args)
        source = client.source
    try:
        command = parse_op.validate_python(raw)
    except ValidationError as e:
        raise HTTPException(422, "操作不完整，请明确房间、尺寸和单位后再试。") from e
    result = await run_in_threadpool(execute,command,data.plan,restored)
    return {**result, "source": source, "adjusted": adjusted}


@app.post("/api/export")
def export(data: PlanData):
    content = (trace_studio.export(*trace_studio.check(data.plan))
               if data.plan.get("kind") == "trace" else cad.export_dxf(data.plan))
    return Response(content=content, media_type="application/dxf",
                    headers={"Content-Disposition": 'attachment; filename="lino.dxf"'})


if (ROOT / "dist").is_dir():
    app.mount("/", StaticFiles(directory=ROOT / "dist", html=True), name="web")
