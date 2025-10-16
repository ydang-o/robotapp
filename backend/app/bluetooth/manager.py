from __future__ import annotations

import asyncio
import logging
import os
from typing import Optional

from bleak import BleakClient, BleakScanner

from app.services.alignment import calc_alignment
from app.services.state_manager import state_manager


logger = logging.getLogger(__name__)


class BluetoothManager:
    def __init__(
        self,
        *,
        use_mock: bool = False,
        device_name: str | None = None,
        device_address: str | None = None,
        service_uuid: str | None = None,
        characteristic_uuid: str | None = None,
    ) -> None:
        self._task: Optional[asyncio.Task[None]] = None
        self._running = asyncio.Event()
        self._use_mock = use_mock
        self._device_name = device_name
        self._device_address = device_address
        self._service_uuid = service_uuid
        self._characteristic_uuid = characteristic_uuid
        self._notify_task: Optional[asyncio.Task[None]] = None

    async def start(self) -> None:
        if self._task is not None:
            return
        self._running.set()
        await state_manager.set_disconnected()
        self._task = asyncio.create_task(self._loop())

    async def stop(self) -> None:
        self._running.clear()
        if self._task:
            await self._task
        self._task = None

    async def _loop(self) -> None:
        if self._use_mock:
            await self._mock_loop()
            return

        while self._running.is_set():
            try:
                await self._ble_session()
            except asyncio.CancelledError:
                break
            except Exception:  # pragma: no cover - logging path
                logger.exception("BLE session error")
                await state_manager.set_disconnected()
                await asyncio.sleep(3)

    async def _mock_loop(self) -> None:
        while self._running.is_set():
            pitch, roll = await self._mock_data_source()
            result = calc_alignment(pitch_deg=pitch, roll_deg=roll)
            await state_manager.update_alignment(
                pitch_deg=pitch,
                roll_deg=roll,
                alpha_deg=result.alpha_deg,
                height_delta_mm=result.height_delta_mm,
                turn_count=result.turn_count,
                level_state=result.level_state,
            )
            await asyncio.sleep(1.0)

    async def _ble_session(self) -> None:
        device = await self._find_device()
        if device is None:
            logger.info("BLE device not found, retrying in 5s")
            await asyncio.sleep(5)
            return

        logger.info("Connecting to BLE device %s (%s)", device.name, device.address)
        try:
            async with BleakClient(device, timeout=10.0) as client:
                if self._service_uuid and self._service_uuid not in client.services:
                    logger.warning("Target service %s not found on device", self._service_uuid)

                async def handler(sender: int, data: bytearray) -> None:
                    asyncio.create_task(self._handle_notification(data))

                await client.start_notify(self._characteristic_uuid, handler)
                logger.info("BLE notify started, awaiting data")
                while self._running.is_set():
                    await asyncio.sleep(1.0)
        except asyncio.CancelledError:
            raise
        except Exception:  # pragma: no cover - logging path
            logger.exception("BLE connection failed")
            await asyncio.sleep(3)
        finally:
            await state_manager.set_disconnected()

    async def _handle_notification(self, payload: bytearray) -> None:
        try:
            text = payload.decode("utf-8").strip()
            values = [float(v.strip()) for v in text.split(",") if v.strip()]
            if len(values) < 2:
                raise ValueError("not enough values in payload")
            pitch_deg, roll_deg = values[0], values[1]
        except Exception:  # pragma: no cover - logging path
            logger.warning("Invalid BLE payload: %s", payload)
            return

        result = calc_alignment(pitch_deg=pitch_deg, roll_deg=roll_deg)
        await state_manager.update_alignment(
            pitch_deg=pitch_deg,
            roll_deg=roll_deg,
            alpha_deg=result.alpha_deg,
            height_delta_mm=result.height_delta_mm,
            turn_count=result.turn_count,
            level_state=result.level_state,
        )

    async def _find_device(self):
        if self._device_address:
            device = await BleakScanner.find_device_by_address(self._device_address, timeout=5.0)
            if device:
                return device

        if self._device_name:
            return await BleakScanner.find_device_by_filter(
                lambda d, _: d.name == self._device_name,
                timeout=5.0,
            )

        logger.debug("No BLE filter provided; scanning for first available device")
        devices = await BleakScanner.discover(timeout=5.0)
        return devices[0] if devices else None

    async def _mock_data_source(self) -> tuple[float, float]:
        return 0.3, -0.5


USE_MOCK_BLUETOOTH = os.getenv("USE_MOCK_BLUETOOTH", "0") == "1"
BLE_DEVICE_NAME = os.getenv("BLE_DEVICE_NAME", "ESP32_IMU_Dual") or None
BLE_DEVICE_ADDRESS = os.getenv("BLE_DEVICE_ADDRESS") or None
BLE_SERVICE_UUID = os.getenv("BLE_SERVICE_UUID", "4fafc201-1fb5-459e-8fcc-c5c9c331914b")
BLE_CHARACTERISTIC_UUID = os.getenv("BLE_CHARACTERISTIC_UUID", "beb5483e-36e1-4688-b7f5-ea07361b26a8")


bluetooth_manager = BluetoothManager(
    use_mock=USE_MOCK_BLUETOOTH,
    device_name=BLE_DEVICE_NAME,
    device_address=BLE_DEVICE_ADDRESS,
    service_uuid=BLE_SERVICE_UUID,
    characteristic_uuid=BLE_CHARACTERISTIC_UUID,
)


