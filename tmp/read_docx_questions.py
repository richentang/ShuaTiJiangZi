from docx import Document
path = r"H:\广州软件学院\微信小程序\week17-18周综合课设答辩\班级+学号+姓名+课程学习总结（每个组员一份）.docx"
doc = Document(path)
for i, p in enumerate(doc.paragraphs, 1):
    t = p.text.strip()
    if t:
        print(f"P{i}: {t}")
for ti, table in enumerate(doc.tables, 1):
    print(f"---TABLE {ti}---")
    for ri, row in enumerate(table.rows, 1):
        vals = [c.text.replace("\n", " ").strip() for c in row.cells]
        print(f"R{ri}: " + " | ".join(vals))
