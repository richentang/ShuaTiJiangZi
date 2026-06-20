import sys
from pathlib import Path

from openpyxl import load_workbook


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    path = Path(sys.argv[1])
    wb = load_workbook(path)
    if "版本号" in wb.sheetnames:
        wb["版本号"].sheet_state = "hidden"
    wb.save(path)
    print(f"updated {path}")


if __name__ == "__main__":
    main()
