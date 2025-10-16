from __future__ import annotations

import asyncio
from datetime import datetime
from typing import Optional

from app.schemas.status import AlignmentDetail, DeviceStatus


class StateManager:
    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._status = DeviceStatus(connected=False, timestamp=None, alignment=None)

    async def set_disconnected(self) -> None:
        async with self._lock:
            self._status = DeviceStatus(connected=False, timestamp=None, alignment=None)

    async def update_alignment(
        self,
        *,
        pitch_deg: float,
        roll_deg: float,
        alpha_deg: float,
        height_delta_mm: float,
        turn_count: float,
        level_state: str,
    ) -> None:
        detail = AlignmentDetail(
            pitch_deg=pitch_deg,
            roll_deg=roll_deg,
            alpha_deg=alpha_deg,
            height_delta_mm=height_delta_mm,
            turn_count=turn_count,
            level_state=level_state,
        )
        async with self._lock:
            self._status = DeviceStatus(
                connected=True,
                timestamp=datetime.utcnow(),
                alignment=detail,
            )

    async def get_latest_status(self) -> DeviceStatus:
        async with self._lock:
            return self._status


state_manager = StateManager()


