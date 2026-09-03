import sys
import os
import time
import psycopg2

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, BASE_DIR)

from import_excel_to_pg import run_default as import_ssd
from import_utilities_excel import run_default as import_utils
from scan_firmware import main as scan_firmware
from scan_utilities import main as scan_utilities
from scan_datasheets import main as scan_datasheets


def wait_for_db():
    for _ in range(20):
        try:
            psycopg2.connect(
                dbname="ssd",
                user="postgres",
                password="123",
                host="db",
                port=5432
            ).close()
            return
        except:
            time.sleep(2)

def main():
    print("=== IMPORT START ===")
    wait_for_db()

    import_ssd()
    import_utils()

    scan_firmware()
    scan_utilities()
    scan_datasheets()

    print("=== IMPORT FINISHED ===")


if __name__ == "__main__":
    main()
