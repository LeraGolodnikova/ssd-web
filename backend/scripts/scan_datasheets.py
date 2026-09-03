import os
import json
import psycopg2
from datetime import datetime

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CONFIG_PATH = os.path.join(BASE_DIR, "config", "enterprise-paths.json")

with open(CONFIG_PATH, "r", encoding="utf-8") as f:
    CONTROLLERS_DIR = json.load(f)["controllers_root"]

DB_CONFIG = {
    "host": "db",
    "database": "ssd",
    "user": "postgres",
    "password": "123"
}

def main():
    conn = psycopg2.connect(**DB_CONFIG)
    cur = conn.cursor()
    
    added = 0
    updated = 0

    if not os.path.isdir(CONTROLLERS_DIR):
        raise FileNotFoundError(f"Папка не найдена: {CONTROLLERS_DIR}")

    for file_name in os.listdir(CONTROLLERS_DIR):
        if not file_name.lower().endswith(".pdf"):
            continue

        manufacturer = os.path.splitext(file_name)[0]
        relative_path = os.path.join("DATAsheet контроллеры", file_name)

        # Проверяем, существует ли уже такой даташит
        cur.execute("""
            SELECT manufacturer FROM controller_datasheets 
            WHERE manufacturer = %s
        """, (manufacturer,))
        
        existing = cur.fetchone()
        
        if existing:
            # Обновляем существующий
            cur.execute("""
                UPDATE controller_datasheets SET
                    file_name = %s,
                    relative_path = %s,
                    scanned_at = %s
                WHERE manufacturer = %s
            """, (file_name, relative_path, datetime.now(), manufacturer))
            updated += 1
            print(f"🔄 Обновлён даташит: {manufacturer}")
        else:
            # Добавляем новый
            cur.execute("""
                INSERT INTO controller_datasheets (manufacturer, file_name, relative_path, scanned_at)
                VALUES (%s, %s, %s, %s)
            """, (manufacturer, file_name, relative_path, datetime.now()))
            added += 1
            print(f"➕ Добавлен даташит: {manufacturer}")

    conn.commit()
    cur.close()
    conn.close()

    print(f"\n✅ Datasheet контроллеров просканированы")
    print(f"➕ Добавлено: {added}")
    print(f"🔄 Обновлено: {updated}")

if __name__ == "__main__":
    main()