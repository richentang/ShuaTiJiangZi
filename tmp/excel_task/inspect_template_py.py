import sys
from pathlib import Path

from openpyxl import load_workbook


XLSX_PATH = Path(r"D:\xwechat_files\wxid_bj0iwbjlda4422_d7e4\msg\file\2026-06\excel.xlsx")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    wb = load_workbook(XLSX_PATH)
    for ws in wb.worksheets:
        print(f"SHEET {ws.title} rows={ws.max_row} cols={ws.max_column} state={ws.sheet_state}")
        for row in ws.iter_rows(min_row=1, max_row=min(ws.max_row, 8), values_only=True):
            print(row)
        print("---")


if __name__ == "__main__":
    main()
