import sys
from pathlib import Path

from openpyxl import load_workbook


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    path = Path(sys.argv[1])
    wb = load_workbook(path)
    print(f"path {path}")
    print(f"sheets {wb.sheetnames}")
    for ws in wb.worksheets:
        print(f"SHEET {ws.title} rows={ws.max_row} cols={ws.max_column} state={ws.sheet_state}")
        for row in ws.iter_rows(
            min_row=1,
            max_row=min(ws.max_row, 5),
            max_col=min(ws.max_column, 12),
            values_only=True,
        ):
            print(row)
        print("---")


if __name__ == "__main__":
    main()
