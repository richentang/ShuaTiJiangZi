from docx import Document
path = r"H:\广州软件学院\微信小程序\week17-18周综合课设答辩\班级+学号+姓名+课程学习总结（每个组员一份）.docx"
doc = Document(path)
print('PARAGRAPHS')
for i, p in enumerate(doc.paragraphs, 1):
    print(i, repr(p.text))
print('TABLES', len(doc.tables))
for ti, table in enumerate(doc.tables, 1):
    print('TABLE', ti, 'rows', len(table.rows), 'cols', len(table.columns))
    for ri, row in enumerate(table.rows, 1):
        print('ROW', ri, [repr(c.text) for c in row.cells])
