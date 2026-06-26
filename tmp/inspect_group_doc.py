from docx import Document
path = r"H:\广州软件学院\微信小程序\week17-18周综合课设答辩\班级+组号+选题+项目文档（每个项目组一份）.docx"
doc = Document(path)
print('PARAGRAPHS')
for i, p in enumerate(doc.paragraphs, 1):
    t = p.text.strip()
    if t:
        print(f'P{i}: {t}')
print('TABLES', len(doc.tables))
for ti, table in enumerate(doc.tables, 1):
    print(f'---TABLE {ti} rows={len(table.rows)} cols={len(table.columns)}---')
    for ri, row in enumerate(table.rows, 1):
        vals = [c.text.replace('\n', ' ').strip() for c in row.cells]
        print(f'R{ri}: ' + ' | '.join(vals))
print('INLINE_SHAPES', len(doc.inline_shapes))
