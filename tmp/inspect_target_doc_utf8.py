from docx import Document
path = r"H:\广州软件学院\微信小程序\课程设计\6班_5组_刷题小程序（叶英昱）.docx"
doc = Document(path)
for i, p in enumerate(doc.paragraphs, 1):
    t = p.text.strip()
    if t:
        print(f'P{i}: {t}')
