from docx import Document
from docx.oxml.ns import qn
path = r"H:\广州软件学院\微信小程序\week17-18周综合课设答辩\班级+组号+选题+项目文档（每个项目组一份）.docx"
doc = Document(path)
ns = {'a': 'http://schemas.openxmlformats.org/drawingml/2006/main'}
for i, p in enumerate(doc.paragraphs, 1):
    txt = p.text.strip()
    drawing_count = len(p._p.xpath('.//w:drawing'))
    if txt or drawing_count:
        print(f'P{i}: text={txt!r} drawings={drawing_count}')
        if drawing_count:
            for j, dr in enumerate(p._p.xpath('.//w:drawing'), 1):
                blips = dr.xpath('.//a:blip/@r:embed', namespaces={'a':'http://schemas.openxmlformats.org/drawingml/2006/main','r':'http://schemas.openxmlformats.org/officeDocument/2006/relationships'})
                print('   drawing', j, 'embed', blips)
