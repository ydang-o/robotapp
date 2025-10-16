from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass
class AlignmentResult:
    alpha_deg: float
    height_delta_mm: float
    turn_count: float
    level_state: str


def _classify(alpha_deg: float) -> str:
    if alpha_deg <= 0.5:
        return "perfect" if alpha_deg <= 0 else "perfect"
    if alpha_deg <= 2:
        return "adjust"
    return "error"


def calc_alignment(
    *,
    pitch_deg: float,
    roll_deg: float,
    radius_mm: float = 80.0,
    pitch_thread_mm_per_turn: float = 1.0,
) -> AlignmentResult:
    pitch_rad = math.radians(pitch_deg)
    roll_rad = math.radians(roll_deg)

    nx1 = math.sin(pitch_rad) * math.cos(roll_rad)
    ny1 = -math.sin(roll_rad)
    nz1 = math.cos(pitch_rad) * math.cos(roll_rad)

    dot = nz1  # 与理想状态 (0,0,1) 的夹角
    dot = max(-1.0, min(1.0, dot))
    alpha = math.acos(dot)
    alpha_deg = math.degrees(alpha)

    height_delta_mm = radius_mm * math.sin(alpha)
    turn_count = height_delta_mm / pitch_thread_mm_per_turn

    return AlignmentResult(
        alpha_deg=alpha_deg,
        height_delta_mm=height_delta_mm,
        turn_count=turn_count,
        level_state=_classify(alpha_deg),
    )


