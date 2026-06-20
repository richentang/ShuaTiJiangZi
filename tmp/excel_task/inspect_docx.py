import sys
from pathlib import Path
from docx import Document


DOCX_PATH = Path(r"H:\广州软件学院\设计模式解析-SS4004\测试题库改正版.docx")
OUTPUT_PATH = Path(r"H:\xiangmu\WeChatProgram\ShuaTiJiang\tmp\excel_task\docx_inspect.txt")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    doc = Document(str(DOCX_PATH))
    lines = [f"paragraphs {len(doc.paragraphs)}", f"tables {len(doc.tables)}", "PARAGRAPHS"]
    for i, para in enumerate(doc.paragraphs, start=1):
        text = para.text.strip()
        if text:
            lines.append(f"P{i}: {text}")
    lines.append("TABLES")
    for ti, table in enumerate(doc.tables, start=1):
        lines.append(f"TABLE {ti}: rows={len(table.rows)} cols={len(table.columns)}")
        for row in table.rows:
            values = [cell.text.strip().replace("\n", " / ") for cell in row.cells]
            lines.append(" | ".join(values))
    OUTPUT_PATH.write_text("\n".join(lines), encoding="utf-8")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
