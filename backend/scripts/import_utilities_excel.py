import psycopg2
from openpyxl import load_workbook
import sys
import os

DB_CONFIG = {
    "dbname": "ssd",
    "user": "postgres",
    "password": "123",
    "host": "db",
    "port": 5432
}

def main(excel_path):
    if not os.path.exists(excel_path):
        print(f"❌ Файл не найден: {excel_path}")
        return

    wb = load_workbook(excel_path, data_only=True)
    ws = wb.active

    conn = psycopg2.connect(**DB_CONFIG)
    cur = conn.cursor()

    added = 0
    updated = 0
    skipped = 0

    for row in ws.iter_rows(min_row=2, values_only=True):
        _, manufacturer, utility, note = row

        if not manufacturer or not utility:
            skipped += 1
            continue

        # Проверяем, существует ли уже такая утилита
        cur.execute("""
            SELECT id FROM ssd_utilities 
            WHERE manufacturer = %s AND utility_name = %s
        """, (manufacturer.strip(), utility.strip()))
        
        existing = cur.fetchone()
        
        if existing:
            # Обновляем существующую
            cur.execute("""
                UPDATE ssd_utilities SET note = %s
                WHERE manufacturer = %s AND utility_name = %s
            """, (note, manufacturer.strip(), utility.strip()))
            updated += 1
            print(f"🔄 Обновлена утилита: {manufacturer} - {utility}")
        else:
            # Добавляем новую
            cur.execute("""
                INSERT INTO ssd_utilities (manufacturer, utility_name, note)
                VALUES (%s, %s, %s)
            """, (manufacturer.strip(), utility.strip(), note))
            added += 1
            print(f"➕ Добавлена утилита: {manufacturer} - {utility}")

    conn.commit()
    cur.close()
    conn.close()

    print(f"\n✅ Импорт утилит завершён")
    print(f"➕ Добавлено: {added}")
    print(f"🔄 Обновлено: {updated}")
    print(f"⚠ Пропущено: {skipped}")

def run_default():
    main("/data/excel/utilities.xlsx")

if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Использование: python import_utilities_excel.py путь_к_утилиты.xlsx")
    else:
        main(sys.argv[1])