import os
import psycopg2
import json
from datetime import datetime

BASE_DIR = os.path.dirname(__file__)
CONFIG_PATH = os.path.join(BASE_DIR, "config", "enterprise-paths.json")

with open(CONFIG_PATH, "r", encoding="utf-8") as f:
    ROOT = json.load(f)["firmware_root"]

conn = psycopg2.connect(
    dbname="ssd",
    user="postgres",
    password="123",
    host="db",
    port=5432
)

def main():
    cur = conn.cursor()
    added = 0
    updated = 0

    for manufacturer in os.listdir(ROOT):
        manu_path = os.path.join(ROOT, manufacturer)
        if not os.path.isdir(manu_path):
            continue

        for series in os.listdir(manu_path):
            series_path = os.path.join(manu_path, series)
            if not os.path.isdir(series_path):
                continue

            # 🔥 ИСПРАВЛЕНО: полный путь от корня проекта
            # Получаем имя корневой папки firmware_root
            root_folder = os.path.basename(ROOT)
            # Формируем путь: "firmware_root/Производитель/Серия"
            rel_path = os.path.join(root_folder, manufacturer, series).replace('\\', '/')

            # Проверяем, существует ли уже такая запись
            cur.execute("""
                SELECT manufacturer, series FROM firmware_presence 
                WHERE manufacturer = %s AND series = %s
            """, (manufacturer, series))
            
            existing = cur.fetchone()
            
            if existing:
                # Обновляем путь
                cur.execute("""
                    UPDATE firmware_presence SET 
                        relative_path = %s,
                        scanned_at = %s
                    WHERE manufacturer = %s AND series = %s
                """, (rel_path, datetime.now(), manufacturer, series))
                updated += 1
                print(f"🔄 Обновлена прошивка: {manufacturer}/{series} -> {rel_path}")
            else:
                # Добавляем новую
                cur.execute("""
                    INSERT INTO firmware_presence (manufacturer, series, relative_path, scanned_at)
                    VALUES (%s, %s, %s, %s)
                """, (manufacturer, series, rel_path, datetime.now()))
                added += 1
                print(f"➕ Добавлена прошивка: {manufacturer}/{series} -> {rel_path}")

    conn.commit()
    cur.close()
    conn.close()
    
    print(f"\n✅ Прошивки просканированы")
    print(f"➕ Добавлено: {added}")
    print(f"🔄 Обновлено: {updated}")

if __name__ == "__main__":
    main()