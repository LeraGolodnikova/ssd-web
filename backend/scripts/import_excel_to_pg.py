#!/usr/bin/env python3
"""
import_excel_to_pg.py - импорт SSD с обновлением существующих записей
"""

import argparse
import re
import sys
from decimal import Decimal
from math import floor
from openpyxl import load_workbook
import psycopg2
from psycopg2.extras import execute_values

# ---------------------------
# Helpers: парсеры единиц (без изменений)
# ---------------------------

_RE_NUMBER = re.compile(r'[-+]?\d+(?:[.,]\d+)?')
def parse_number_from_token(tok):
    if tok is None: 
        return None
    s = str(tok).strip().replace(',', '.')
    m = _RE_NUMBER.search(s)
    if not m:
        return None
    try:
        return float(m.group(0))
    except:
        return None

def to_gb_from_string(s):
    """Парсит строку с ёмкостью"""
    if s is None:
        return (None, None, None)
    raw = str(s).strip()
    if raw == '':
        return (None, None, None)

    parts = re.split(r'\s*[-–—]\s*|\s+to\s+', raw)
    nums = []
    units = []
    for p in parts:
        if p.strip() == '':
            continue
        num = parse_number_from_token(p)
        if num is None:
            m = re.search(r'(\d+(?:[.,]\d+)?)([A-Za-z]+)', p.replace(' ', ''))
            if m:
                num = float(m.group(1).replace(',', '.'))
                unit = m.group(2)
            else:
                continue
        else:
            m2 = re.search(r'[A-Za-z%]+', p)
            unit = m2.group(0) if m2 else ''
        nums.append(num)
        units.append(unit.lower())

    def interpret_unit(u):
        if not u: return 'gb'
        u = u.lower()
        if 'tb' in u: return 'tb'
        if 't' == u: return 'tb'
        if 'gb' in u and 'gbit' not in u: return 'gb'
        if 'gbit' in u: return 'gbit'
        if 'mb' in u: return 'mb'
        if 'kb' in u: return 'kb'
        if 'g' == u or 'g' in u: return 'gb'
        return 'gb'

    if not nums:
        return (None, None, None)

    converted = []
    for num, u in zip(nums, units):
        kind = interpret_unit(u)
        if kind == 'tb':
            conv = float(num) * 1024.0
        elif kind == 'gb':
            conv = float(num)
        elif kind == 'mb':
            conv = float(num) / 1024.0
        elif kind == 'kb':
            conv = float(num) / (1024.0 * 1024.0)
        elif kind == 'gbit':
            conv = None
        else:
            conv = float(num)
        converted.append(conv)

    if any(c is None for c in converted):
        return (None, None, None)

    if len(converted) == 1:
        val = int(round(converted[0]))
        return (val, val, val)
    else:
        mn = int(round(min(converted)))
        mx = int(round(max(converted)))
        rep = int(round((mn + mx) / 2.0))
        return (rep, mn, mx)

def parse_memory_capacity_gbit(s):
    """Парсит ёмкость памяти в Gbit"""
    if not s: return None
    raw = str(s).strip()
    m = re.search(r'(\d+(?:[.,]\d+)?)', raw)
    if not m: return None
    num = float(m.group(1).replace(',', '.'))
    if re.search(r'tb', raw, re.I):
        return int(round(num * 8 * 1024))
    if re.search(r'gb', raw, re.I) and not re.search(r'gbit', raw, re.I):
        return int(round(num * 8))
    return int(round(num))

def parse_tech_process(s):
    """Парсит техпроцесс"""
    if not s: return (None, None, None)
    raw = str(s).strip()
    parts = re.split(r'\s*[-–—]\s*|\s+to\s+', raw)
    nums = []
    for p in parts:
        m = _RE_NUMBER.search(p)
        if m:
            try:
                nums.append(int(round(float(m.group(0).replace(',', '.')))))
            except:
                continue
    if not nums: return (None, None, None)
    if len(nums) == 1:
        return (nums[0], nums[0], nums[0])
    mn = min(nums); mx = max(nums)
    rep = int(round((mn + mx) / 2.0))
    return (rep, mn, mx)

def normalize_memory_type(value):
    if value is None: return None
    s = str(value).strip().upper()
    m = re.search(r'[A-Z]{1,4}', s)
    if m:
        return m.group(0)[:3]
    return s[:3]

# ---------------------------
# Excel helpers
# ---------------------------

def build_merged_map(ws):
    merged_map = {}
    for mr in ws.merged_cells.ranges:
        min_row = mr.min_row
        min_col = mr.min_col
        value = ws.cell(row=min_row, column=min_col).value
        for rr in range(mr.min_row, mr.max_row + 1):
            for cc in range(mr.min_col, mr.max_col + 1):
                merged_map[(rr, cc)] = value
    return merged_map

def get_cell(ws, merged_map, row, col):
    v = ws.cell(row=row, column=col).value
    if v is not None:
        return v
    return merged_map.get((row, col), None)

def detect_column_mapping(ws, merged_map, header_row1=1, header_row2=2):
    max_col = ws.max_column
    cols = {}
    for c in range(1, max_col + 1):
        parent = get_cell(ws, merged_map, header_row1, c)
        sub = get_cell(ws, merged_map, header_row2, c)
        parent_s = (str(parent).strip() if parent is not None else '').strip()
        sub_s = (str(sub).strip() if sub is not None else '').strip()
        key = None

        ps = parent_s.lower()
        ss = sub_s.lower()

        if 'пам' in ps or 'memory' in ps.lower():
            if 'тип' in ss or 'type' in ss:
                key = 'memory_type'
            elif 'производ' in ss and ('пам' in ps or 'memory' in ps.lower() or 'производитель' in ss):
                key = 'memory_manufacturer'
            elif 'тех' in ss or 'process' in ss:
                key = 'tech_process_raw'
            elif 'емк' in ss or 'емкость' in ss or 'емкость устройств' in ss:
                key = 'memory_capacity_raw'
            else:
                if 'manufacturer' in ss: key = 'memory_manufacturer'
                elif 'type' in ss: key = 'memory_type'
                elif 'process' in ss: key = 'tech_process_raw'
                elif 'capacity' in ss: key = 'memory_capacity_raw'
        else:
            if 'производ' in ss or 'manufacturer' in ss:
                key = 'manufacturer_name'
            elif 'сер' in ss:
                key = 'series'
            elif 'модель' in ss or 'model' in ss:
                key = 'model'
            elif 'интерф' in ss:
                key = 'interface'
            elif 'форм' in ss or 'form' in ss:
                key = 'form_factor'
            elif 'контрол' in ss or 'controller' in ss:
                key = 'controller'
            elif 'емк' in ss and not (' пам' in ps.lower()):
                key = 'capacity_raw'
            elif ss == '' and parent_s == '':
                if c in (1,2):
                    key = 'maybe_id'
                else:
                    key = None
            else:
                if 'производ' in parent_s.lower():
                    key = 'manufacturer_name'
                elif 'пам' in parent_s.lower() and ('производ' in ss or 'производитель' in ss):
                    key = 'memory_manufacturer'

        cols[c] = {'parent': parent_s, 'sub': sub_s, 'field': key}
    return cols

# ---------------------------
# Основная логика с UPSERT
# ---------------------------

def import_file(path_xlsx, pg_dsn, sheet_name=None, header_row1=1, header_row2=2, start_row=3):
    wb = load_workbook(filename=path_xlsx, data_only=True)
    ws = wb[sheet_name] if sheet_name else wb.active

    merged_map = build_merged_map(ws)
    colmap = detect_column_mapping(ws, merged_map, header_row1, header_row2)

    conn = psycopg2.connect(pg_dsn)
    cur = conn.cursor()

    try:
        added = 0
        updated = 0
        skipped = 0

        for r in range(start_row, ws.max_row + 1):
            rowvals = {}
            mem_raw = None
            tech_raw = None
            
            for c, info in colmap.items():
                field = info['field']
                if field is None:
                    continue
                val = get_cell(ws, merged_map, r, c)
                if field == 'manufacturer_name':
                    rowvals['manufacturer_name'] = val
                elif field == 'series':
                    rowvals['series'] = val
                elif field == 'model':
                    rowvals['model'] = val
                elif field == 'interface':
                    rowvals['interface'] = val
                elif field == 'form_factor':
                    rowvals['form_factor'] = val
                elif field == 'controller':
                    rowvals['controller'] = val
                elif field == 'capacity_raw':
                    rowvals['capacity_raw'] = val
                elif field == 'memory_type':
                    rowvals['memory_type'] = val
                elif field == 'memory_manufacturer':
                    rowvals['memory_manufacturer'] = val
                elif field == 'tech_process_raw':
                    tech_raw = val
                elif field == 'memory_capacity_raw':
                    mem_raw = val
                elif field == 'maybe_id':
                    if 'manufacturer_ref_id' not in rowvals:
                        rowvals['manufacturer_ref_id'] = val
                    elif 'ssd_ref_id' not in rowvals:
                        rowvals['ssd_ref_id'] = val

            # Пропускаем пустые строки
            if not any(rowvals.get(k) for k in ('model', 'manufacturer_name', 'series', 'capacity_raw', 'memory_type', 'memory_manufacturer')):
                skipped += 1
                continue

            # Парсим данные
            capacity_rep, capacity_min, capacity_max = to_gb_from_string(rowvals.get('capacity_raw'))
            memory_capacity_gbit = parse_memory_capacity_gbit(mem_raw)
            tech_rep, tech_min, tech_max = parse_tech_process(tech_raw)
            mem_type_norm = normalize_memory_type(rowvals.get('memory_type')) if rowvals.get('memory_type') else None

            manuf_name = rowvals.get('manufacturer_name')
            manuf_id = None
            
            if manuf_name and str(manuf_name).strip() != '':
                # Получаем или создаём производителя
                cur.execute("SELECT id FROM manufacturers WHERE name = %s", (str(manuf_name).strip(),))
                existing = cur.fetchone()
                
                if existing:
                    manuf_id = existing[0]
                else:
                    cur.execute("INSERT INTO manufacturers(name) VALUES (%s) RETURNING id", (str(manuf_name).strip(),))
                    manuf_id = cur.fetchone()[0]
                    print(f"➕ Добавлен производитель: {manuf_name}")

            model_name = rowvals.get('model')
            
            if manuf_id and model_name:
                # ПРОВЕРЯЕМ, существует ли уже такой SSD
                cur.execute("""
                    SELECT s.id FROM ssds s
                    WHERE s.manufacturer_id = %s AND s.model = %s
                """, (manuf_id, model_name))
                
                existing_ssd = cur.fetchone()
                
                if existing_ssd:
                    # ОБНОВЛЯЕМ существующий SSD
                    ssd_id = existing_ssd[0]
                    cur.execute("""
                        UPDATE ssds SET
                            series = %s,
                            interface = %s,
                            form_factor = %s,
                            controller = %s,
                            capacity_gb = %s,
                            capacity_min_gb = %s,
                            capacity_max_gb = %s
                        WHERE id = %s
                    """, (
                        rowvals.get('series'),
                        rowvals.get('interface'),
                        rowvals.get('form_factor'),
                        rowvals.get('controller'),
                        capacity_rep, capacity_min, capacity_max,
                        ssd_id
                    ))
                    
                    # Обновляем memory_specs
                    cur.execute("""
                        UPDATE memory_specs SET
                            memory_type = %s,
                            memory_manufacturer = %s,
                            tech_process_nm = %s,
                            tech_process_min_nm = %s,
                            tech_process_max_nm = %s,
                            memory_capacity_gbit = %s
                        WHERE ssd_id = %s
                    """, (
                        mem_type_norm,
                        rowvals.get('memory_manufacturer'),
                        tech_rep, tech_min, tech_max,
                        memory_capacity_gbit,
                        ssd_id
                    ))
                    updated += 1
                    print(f"🔄 Обновлён SSD: {manuf_name} {model_name}")
                else:
                    # ДОБАВЛЯЕМ новый SSD
                    cur.execute("""
                        INSERT INTO ssds(
                            manufacturer_id, manufacturer_ref_id, ssd_ref_id, series, model, 
                            interface, form_factor, controller,
                            capacity_gb, capacity_min_gb, capacity_max_gb
                        ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                        RETURNING id
                    """, (
                        manuf_id,
                        rowvals.get('manufacturer_ref_id'),
                        rowvals.get('ssd_ref_id'),
                        rowvals.get('series'),
                        model_name,
                        rowvals.get('interface'),
                        rowvals.get('form_factor'),
                        rowvals.get('controller'),
                        capacity_rep, capacity_min, capacity_max
                    ))
                    ssd_id = cur.fetchone()[0]

                    # Добавляем memory_specs
                    if mem_type_norm or rowvals.get('memory_manufacturer') or memory_capacity_gbit is not None or tech_rep is not None:
                        cur.execute("""
                            INSERT INTO memory_specs(
                                ssd_id, memory_type, memory_manufacturer, 
                                tech_process_nm, tech_process_min_nm, tech_process_max_nm, 
                                memory_capacity_gbit
                            ) VALUES (%s,%s,%s,%s,%s,%s,%s)
                        """, (
                            ssd_id, mem_type_norm, rowvals.get('memory_manufacturer'),
                            tech_rep, tech_min, tech_max, memory_capacity_gbit
                        ))
                    
                    added += 1
                    print(f"➕ Добавлен SSD: {manuf_name} {model_name}")

            if (added + updated) % 50 == 0:
                conn.commit()

        conn.commit()
        print(f"\n✅ Импорт завершён: добавлено {added}, обновлено {updated}, пропущено {skipped}")
        
    except Exception as e:
        conn.rollback()
        print("ERROR during import:", e)
        raise
    finally:
        cur.close()
        conn.close()

def run_default():
    import_file(
        "/data/excel/ssds.xlsx",
        "postgresql://postgres:123@db:5432/ssd"
    )

if __name__ == '__main__':
    run_default()