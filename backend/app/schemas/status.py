from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field


class AlignmentDetail(BaseModel):
    pitch_deg: float = Field(..., description="Pitch 角度（度）")
    roll_deg: float = Field(..., description="Roll 角度（度）")
    alpha_deg: float = Field(..., description="上下环夹角（度）")
    height_delta_mm: float = Field(..., description="所需调节高度差（mm）")
    turn_count: float = Field(..., description="建议调节圈数")
    level_state: str = Field(..., description="平行状态分类")


class DeviceStatus(BaseModel):
    connected: bool = Field(..., description="设备是否连接")
    timestamp: datetime | None = Field(None, description="数据时间戳")
    alignment: AlignmentDetail | None = Field(None, description="平行度详情")


