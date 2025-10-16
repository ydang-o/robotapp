import asyncio
from bleak import BleakClient, BleakScanner

# 与ESP32代码中相同的UUID
SERVICE_UUID = "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
CHARACTERISTIC_UUID = "beb5483e-36e1-4688-b7f5-ea07361b26a8"


# 数据回调函数
def notification_handler(sender, data):
    # 解码接收到的数据
    data_str = data.decode('utf-8')
    values = data_str.split(',')

    if len(values) == 4:
        pitch1, roll1, pitch2, roll2 = values
        print(f"传感器1 - Pitch: {pitch1}°, Roll: {roll1}°")
        print(f"传感器2 - Pitch: {pitch2}°, Roll: {roll2}°")
        print("-" * 50)


async def main():
    print("正在搜索ESP32设备...")

    # 搜索设备
    devices = await BleakScanner.discover(timeout=5.0)
    target_device = None

    for device in devices:
        if device.name == "ESP32_IMU_Dual":
            target_device = device
            print(f"找到设备: {device.name} ({device.address})")
            break

    if not target_device:
        print("未找到ESP32_IMU_Dual设备，请确保ESP32已开机")
        return

    # 连接设备
    async with BleakClient(target_device.address) as client:
        print(f"已连接到 {target_device.name}")

        # 订阅通知
        await client.start_notify(CHARACTERISTIC_UUID, notification_handler)
        print("开始接收数据...\n")

        # 持续接收数据（按Ctrl+C停止）
        try:
            while True:
                await asyncio.sleep(1)
        except KeyboardInterrupt:
            print("\n停止接收")
        finally:
            await client.stop_notify(CHARACTERISTIC_UUID)


if __name__ == "__main__":
    print("=== ESP32双MPU6050 BLE接收程序 ===")
    print("按Ctrl+C停止\n")
    asyncio.run(main())