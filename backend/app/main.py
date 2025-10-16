from __future__ import annotations

import asyncio
import logging
import webbrowser
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.api import routes
from app.bluetooth.manager import bluetooth_manager


logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await bluetooth_manager.start()
    try:
        yield
    finally:
        await bluetooth_manager.stop()


FRONTEND_DIR = Path(__file__).resolve().parents[2] / "frontend" / "dist"


app = FastAPI(title="Robot Alignment Service", lifespan=lifespan)
app.include_router(routes.router)

if FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")
    three_path = Path(__file__).resolve().parents[2] / "frontend" / "vendor"
    if three_path.exists():
        app.mount("/static/three", StaticFiles(directory=str(three_path)), name="three")


@app.on_event("startup")
async def open_browser() -> None:
    loop = asyncio.get_running_loop()
    loop.call_later(1.0, webbrowser.open, "http://127.0.0.1:8000")


@app.get("/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok"}

