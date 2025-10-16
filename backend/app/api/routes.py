from __future__ import annotations

from fastapi import APIRouter

from app.schemas.status import DeviceStatus
from app.services.state_manager import state_manager


router = APIRouter(prefix="/api", tags=["api"])


@router.get("/status", response_model=DeviceStatus)
async def get_status() -> DeviceStatus:
    return await state_manager.get_latest_status()


@router.post("/mock_status")
async def set_mock_status(payload: DeviceStatus) -> DeviceStatus:
    if payload.alignment:
        await state_manager.update_alignment(
            pitch_deg=payload.alignment.pitch_deg,
            roll_deg=payload.alignment.roll_deg,
            alpha_deg=payload.alignment.alpha_deg,
            height_delta_mm=payload.alignment.height_delta_mm,
            turn_count=payload.alignment.turn_count,
            level_state=payload.alignment.level_state,
        )
    else:
        await state_manager.set_disconnected()
    return await state_manager.get_latest_status()


@router.get("/test/mock", response_model=DeviceStatus)
async def trigger_mock_status() -> DeviceStatus:
    mock = dict(
        pitch_deg=2.0,
        roll_deg=-1.8,
        alpha_deg=1.4,
        height_delta_mm=4.8,
        turn_count=1.9,
        level_state="adjust",
    )
    await state_manager.update_alignment(**mock)
    return await state_manager.get_latest_status()


