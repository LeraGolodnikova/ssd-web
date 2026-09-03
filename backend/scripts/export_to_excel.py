#!/usr/bin/env python3
"""
export_to_excel.py - экспорт данных в Excel
"""

import sys
import json
import openpyxl
from openpyxl.styles import Font, Alignment, Border, Side
from datetime import datetime
import os

def create_ssd_export(ws, data):
    """Создаёт Excel в формате исходного ssds.xlsx"""
    
    # Заголовки (как в исходном файле)
    headers_row1 = ['', '', 'Производитель', 'Серия', 'Модель', 'Интерфейс', 
                    'Форм-фактор', 'Емкость', 'Контроллер', 'Память', '', '', '', 'Архитектура']
    headers_row2 = ['', '', '', '', '', '', '', '', '', 'Тип', 'Производитель', 'Техпроцесс', 'Емкость устройств', '']
    
    # Записываем заголовки
    for col, val in enumerate(headers_row1, 1):
        cell = ws.cell(row=1, column=col, value=val)
        cell.font = Font(bold=True)
        cell.alignment = Alignment(horizontal='center')
    
    for col, val in enumerate(headers_row2, 1):
        cell = ws.cell(row=2, column=col, value=val)
        cell.font = Font(bold=True)
        cell.alignment = Alignment(horizontal='center')
    
    # Записываем данные
    for row_idx, item in enumerate(data, start=3):
        ws.cell(row=row_idx, column=3, value=item.get('manufacturer', ''))
        ws.cell(row=row_idx, column=4, value=item.get('series', ''))
        ws.cell(row=row_idx, column=5, value=item.get('model', ''))
        ws.cell(row=row_idx, column=6, value=item.get('interface', ''))
        ws.cell(row=row_idx, column=7, value=item.get('form_factor', ''))
        ws.cell(row=row_idx, column=8, value=item.get('capacity', ''))
        ws.cell(row=row_idx, column=9, value=item.get('controller', ''))
        ws.cell(row=row_idx, column=10, value=item.get('memory_type', ''))
        ws.cell(row=row_idx, column=11, value=item.get('memory_manufacturer', ''))
        ws.cell(row=row_idx, column=12, value=item.get('tech_process', ''))
        ws.cell(row=row_idx, column=13, value=item.get('memory_capacity', ''))
        
        # Номера строк
        ws.cell(row=row_idx, column=1, value=row_idx - 2)
        ws.cell(row=row_idx, column=2, value=row_idx - 2)
    
    # Настройка ширины колонок
    column_widths = [5, 5, 15, 15, 20, 15, 15, 15, 20, 12, 18, 15, 18, 10]
    for i, width in enumerate(column_widths, 1):
        ws.column_dimensions[openpyxl.utils.get_column_letter(i)].width = width

def create_firmware_export(ws, data):
    """Создаёт Excel для прошивок"""
    
    # Заголовки
    headers = ['ID', 'Производитель', 'Серия', 'Путь', 'Дата сканирования']
    for col, val in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=val)
        cell.font = Font(bold=True)
        cell.alignment = Alignment(horizontal='center')
    
    # Записываем данные
    for row_idx, item in enumerate(data, start=2):
        ws.cell(row=row_idx, column=1, value=item.get('id', ''))
        ws.cell(row=row_idx, column=2, value=item.get('manufacturer', ''))
        ws.cell(row=row_idx, column=3, value=item.get('series', ''))
        ws.cell(row=row_idx, column=4, value=item.get('relative_path', ''))
        
        scanned_at = item.get('scanned_at')
        if scanned_at:
            if isinstance(scanned_at, str):
                scanned_at = scanned_at[:19]
            ws.cell(row=row_idx, column=5, value=scanned_at)
    
    # Настройка ширины колонок
    ws.column_dimensions['A'].width = 8
    ws.column_dimensions['B'].width = 20
    ws.column_dimensions['C'].width = 20
    ws.column_dimensions['D'].width = 50
    ws.column_dimensions['E'].width = 20

def main():
    if len(sys.argv) < 3:
        print("Использование: python export_to_excel.py <output_file> <type>")
        print("type: ssd или firmware")
        sys.exit(1)
    
    output_file = sys.argv[1]
    export_type = sys.argv[2]
    
    # Читаем данные из stdin
    data_str = sys.stdin.read()
    if not data_str:
        print("Нет данных для экспорта")
        sys.exit(1)
    
    try:
        data = json.loads(data_str)
    except json.JSONDecodeError as e:
        print(f"Ошибка парсинга JSON: {e}")
        sys.exit(1)
    
    # Создаём книгу Excel
    wb = openpyxl.Workbook()
    ws = wb.active
    
    if export_type == 'ssd':
        ws.title = "SSD"
        create_ssd_export(ws, data)
    elif export_type == 'firmware':
        ws.title = "Firmware"
        create_firmware_export(ws, data)
    else:
        print(f"Неизвестный тип экспорта: {export_type}")
        sys.exit(1)
    
    # Сохраняем файл
    wb.save(output_file)
    print(f"Файл сохранён: {output_file}")

if __name__ == "__main__":
    main()