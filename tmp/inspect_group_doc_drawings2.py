from docx import Document
from docx.oxml.ns import qn
path = r"H:\广州软件学院\微信小程序\week17-18周综合课设答辩\班级+组号+选题+项目文档（每个项目组一份）.docx"
doc = Document(path)
for i, p in enumerate(doc.paragraphs, 1):
    txt = p.text.strip()
    drawings = p._p.xpath('.//w:drawing')
    if txt or drawings:
        print(f'P{i}: text={txt!r} drawings={len(drawings)}')
        for j, dr in enumerate(drawings, 1):
            blips = dr.xpath('.//*[local-name()="blip"]')
            embeds = []
            for b in blips:
                embeds.append(b.get(qn('r:embed')))
            print('   drawing', j, 'embed', embeds)
