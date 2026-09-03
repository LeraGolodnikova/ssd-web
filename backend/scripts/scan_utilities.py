import os
import psycopg2
import json
from datetime import datetime

BASE_DIR = os.path.dirname(__file__)
CONFIG_PATH = os.path.join(BASE_DIR, "config", "enterprise-paths.json")

with open(CONFIG_PATH, "r", encoding="utf-8") as f:
    ROOT = json.load(f)["utilities_root"]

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

        # 🔥 ИСПРАВЛЕНО: полный путь от корня проекта
        root_folder = os.path.basename(ROOT)
        rel_path = os.path.join(root_folder, manufacturer).replace('\\', '/')

        # Проверяем, существует ли уже такая запись
        cur.execute("""
            SELECT manufacturer FROM utility_presence 
            WHERE manufacturer = %s
        """, (manufacturer,))
        
        existing = cur.fetchone()
        
        if existing:
            # Обновляем путь
            cur.execute("""
                UPDATE utility_presence SET 
                    relative_path = %s,
                    scanned_at = %s
                WHERE manufacturer = %s
            """, (rel_path, datetime.now(), manufacturer))
            updated += 1
            print(f"🔄 Обновлена утилита (папка): {manufacturer} -> {rel_path}")
        else:
            # Добавляем новую
            cur.execute("""
                INSERT INTO utility_presence (manufacturer, relative_path, scanned_at)
                VALUES (%s, %s, %s)
            """, (manufacturer, rel_path, datetime.now()))
            added += 1
            print(f"➕ Добавлена утилита (папка): {manufacturer} -> {rel_path}")

    conn.commit()
    cur.close()
    conn.close()
    
    print(f"\n✅ Утилиты (папки) просканированы")
    print(f"➕ Добавлено: {added}")
    print(f"🔄 Обновлено: {updated}")

if __name__ == "__main__":
    main()