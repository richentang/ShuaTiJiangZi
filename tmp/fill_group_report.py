from pathlib import Path
from copy import deepcopy
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

src = Path(r"H:\广州软件学院\微信小程序\week17-18周综合课设答辩\班级+组号+选题+项目文档（每个项目组一份）.docx")
out = Path(r"H:\广州软件学院\微信小程序\week17-18周综合课设答辩\班级+组号+选题+项目文档-完成版.docx")
doc = Document(str(src))


def set_run_font(run, east='宋体', ascii_font='Times New Roman', size=12, bold=False, color=None):
    run.font.name = ascii_font
    run.font.size = Pt(size)
    run.bold = bold
    if color:
        run.font.color.rgb = RGBColor(*color)
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.rFonts
    rfonts.set(qn('w:eastAsia'), east)
    rfonts.set(qn('w:ascii'), ascii_font)
    rfonts.set(qn('w:hAnsi'), ascii_font)


def style_paragraph(p, size=12, first_line=2, after=6, before=0, line=1.5, align=WD_ALIGN_PARAGRAPH.JUSTIFY):
    p.alignment = align
    fmt = p.paragraph_format
    fmt.first_line_indent = Pt(first_line * 12)
    fmt.space_after = Pt(after)
    fmt.space_before = Pt(before)
    fmt.line_spacing = line
    for r in p.runs:
        set_run_font(r, size=size)


def clear_and_set(idx, text, bold=False, size=12, align=None, east='宋体'):
    p = doc.paragraphs[idx - 1]
    p.clear()
    r = p.add_run(text)
    set_run_font(r, east=east, size=size, bold=bold)
    p.paragraph_format.space_after = Pt(0)
    if align is not None:
        p.alignment = align
    return p


def insert_paragraph_after(paragraph, text='', style=None):
    new_p = OxmlElement('w:p')
    paragraph._p.addnext(new_p)
    new_para = paragraph._parent.add_paragraph()
    new_para._p = new_p
    if style is not None:
        new_para.style = style
    if text:
        new_para.add_run(text)
    return new_para


def add_body_after(idx, paragraphs, title=None):
    anchor = doc.paragraphs[idx - 1]
    current = anchor
    if title:
        hp = insert_paragraph_after(current)
        rr = hp.add_run(title)
        set_run_font(rr, east='黑体', size=13, bold=True, color=(125,16,23))
        hp.paragraph_format.space_before = Pt(8)
        hp.paragraph_format.space_after = Pt(6)
        hp.paragraph_format.line_spacing = 1.2
        hp.alignment = WD_ALIGN_PARAGRAPH.LEFT
        current = hp
    for text in paragraphs:
        p = insert_paragraph_after(current)
        r = p.add_run(text)
        set_run_font(r, size=12)
        style_paragraph(p)
        current = p
    return current


def add_caption_after(idx, caption, desc):
    anchor = doc.paragraphs[idx - 1]
    cp = insert_paragraph_after(anchor)
    cp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cr = cp.add_run(caption)
    set_run_font(cr, east='楷体', size=10.5, color=(110,85,78))
    cp.paragraph_format.space_after = Pt(4)

    dp = insert_paragraph_after(cp)
    rr = dp.add_run(desc)
    set_run_font(rr, size=11.5)
    style_paragraph(dp, size=11.5, first_line=2, after=8)
    return dp

# fill meta
clear_and_set(8, '课 程： 微信小程序应用开发   SS0020-0X', size=12)
clear_and_set(9, '组 号： 第____组', size=12)
clear_and_set(10, '组 员： 叶英豪  2520147133', size=12)
clear_and_set(11, '选 题： “刷题匠”题库管理与刷题练习微信小程序', size=12)

# section 1
sec1 = [
    '本项目的选题背景来源于当前大学生和考证学习者在日常复习中普遍面临的几个问题：题库资料分散、刷题入口不统一、错题和收藏内容难以沉淀、背题与刷题流程割裂，以及题库整理和导入效率较低。很多同学在准备课程考试、职业资格考试或计算机相关考试时，往往需要在多个文档、聊天记录和笔记软件之间来回切换，不仅查找成本高，而且复习路径不连续。基于这一实际痛点，我们设计并实现了“刷题匠”微信小程序，希望通过移动端小程序的轻量化优势，构建一个集题库导入、题库管理、刷题练习、背题复习、错题整理和收藏管理于一体的学习工具。',
    '在系统角色设计上，本项目主要面向普通学习用户。用户既是题库的使用者，也是题库内容的维护者。也就是说，用户不仅可以选择已有题库进行练习，还可以通过上传文档、自行整理草稿、编辑题目等方式构建自己的专属题库。系统围绕这一核心角色展开功能设计，不强调复杂的后台管理，而是突出移动端自主整理、自主练习和自主复习的场景。',
    '从用户需求角度来看，系统重点满足了以下几类需求：第一，用户希望快速导入题库，因此系统提供了 Word、Excel、TXT、PDF 等多种导入方式，并支持先生成草稿再进行人工校对；第二，用户希望题库内容可分类、可搜索、可持续维护，因此系统设计了题库列表、热门分类、最近使用、题库详情等功能；第三，用户希望练习路径完整，因此系统提供刷题、背题、收藏复习、错题复习、本次练习结果等连续场景；第四，用户希望界面简洁、上手轻松，因此我们在前端层面对多个页面进行了统一重构，提升了整体易用性和视觉一致性。',
    '综合来看，“刷题匠”并不是单纯的刷题页面集合，而是一个围绕学习过程构建的小程序应用。它既能帮助用户完成题库导入和整理，也能帮助用户在刷题、背题、错题回顾和收藏复习之间形成闭环，从而提高日常学习效率和复习质量。'
]
add_body_after(15, sec1)

# section 2
sec2 = [
    '本项目在实现方案上采用微信小程序前端为主、本地数据存储与云端能力兼容扩展的架构思路。前端部分负责页面展示、交互逻辑、用户操作响应和状态切换，核心页面包括首页、题库页、上传页、导入草稿页、刷题页、背题页、收藏夹页、错题复习页、练习结果页和个人中心页等。系统通过组件化页面结构与统一样式风格，使不同业务页面在交互体验上保持一致。',
    '在数据处理方面，项目主要依赖本地存储管理题库、题目、收藏、错题和导入草稿等数据，同时保留云端同步接口能力，以适应登录用户的数据上传与题库导入场景。题目结构在系统内部被统一规范化，包括题型、题干、选项、答案、解析、材料信息、章节与难度等字段。这样做的好处是，无论题目来自 Word、Excel 还是手工编辑，最终都能落入统一的数据模型，方便后续的刷题、背题与复习逻辑复用。',
    '从业务流程来看，系统的总体实现可概括为“导入或创建题库—生成草稿—人工编辑与校验—保存题库—刷题与复习—结果沉淀”。其中，上传模块负责从多种文档中提取可解析文本；导入草稿页负责对题目进行逐条编辑和确认；题库页负责展示题库数据并提供分类、搜索与入口分发；刷题页和背题页分别负责练习型与记忆型复习场景；收藏夹和错题页则承担学习结果沉淀与再次复习的功能。',
    '在系统实现过程中，我们还针对微信小程序的显示特点做了大量适配工作。例如自定义悬浮标题栏需要动态避让系统状态栏和胶囊按钮区域，底部导航需要实现点击位置对应图标高亮，题库导入需要处理不同文档格式的解析兼容性，练习结果页需要与本次练习数据保持联动等。这些实现方案共同支撑了本项目从题库进入到练习结束的完整业务链路。'
]
add_body_after(32, sec2)

# section 3 before images
sec3_intro = [
    '本项目的业务页面设计围绕“题库进入—内容整理—刷题练习—复习沉淀”四个阶段展开。为了更清晰地说明系统页面与逻辑设计，这里结合模板中的关键页面截图进行图文分析。所展示的页面均来自本项目实际开发过程中的主要界面，能够反映项目在前端重构、交互优化和业务流程组织上的实现思路。'
]
add_body_after(42, sec3_intro)

# captions/descriptions for existing image anchors
captions = [
    (46, '图1 首页页面设计', '首页是用户进入系统后的第一层入口页面。该页面集中承载题库管理、导入题库、最近使用和快捷功能入口等模块。我在该页面中重点优化了整体布局结构和视觉层次，使用户进入系统后能够快速找到“导入题库”“开始练习”“最近使用题库”等核心入口。首页在业务上承担的是总导航枢纽作用，它决定了整个系统的第一印象和操作起点。'),
    (49, '图2 题库页面与上传页面设计', '题库页面主要负责展示当前可用题库、热门分类、搜索筛选和快速开始练习等功能；上传页面则主要负责导入模板说明、文件上传和生成题库草稿。二者共同组成了题库“进入”和“构建”的前半段流程。前者解决“用什么题库练”的问题，后者解决“如何把题库导入系统”的问题，因此它们在业务逻辑上是前后衔接关系。'),
    (53, '图3 导入草稿页与编辑题目页设计', '当用户上传文档后，系统并不会直接入库，而是先生成题库草稿。导入草稿页负责展示当前解析出的题目列表，用户可对题目进行逐条检查；编辑题目弹层则负责修改题型、题干、选项、正确答案和解析等字段。这一设计有效避免了文档解析后直接入库可能带来的错误问题，提升了题库整理的准确性和可维护性。'),
    (54, '图4 刷题页、背题页、收藏夹页、错题复习页、结果页与我的页面设计', '这一组页面共同构成了系统后半段的练习与沉淀流程。刷题页用于标准化答题训练，背题页更偏向记忆与浏览复习；收藏夹页和错题复习页用于保留重点内容和错误内容，以便后续二次学习；本次练习结果页则对练习数据进行总结反馈；我的页面用于承接用户个人统计和功能入口。通过这些页面的联动，系统实现了从一次练习到长期复习沉淀的完整闭环。')
]
for idx, cap, desc in captions:
    add_caption_after(idx, cap, desc)

# section 4
sec4 = [
    '本系统的第一个亮点在于题库导入与题库编辑流程的完整性。传统刷题工具通常只提供固定题库，而本项目允许用户通过 Word、Excel、TXT、PDF 等多种文档格式导入题库，并在入库前先生成草稿，支持逐题编辑、删除和补充。这样的设计既提升了题库来源的灵活性，也保证了题库内容的可校验性。',
    '第二个亮点在于学习流程的闭环设计。项目不仅有常规刷题页，还提供背题页、收藏夹页、错题复习页和练习结果页，使用户可以根据不同学习需求选择不同复习方式。刷题解决“检测掌握程度”，背题解决“记忆强化”，错题与收藏解决“重点回看”，结果页解决“练习反馈”，这些模块共同构成了较为完整的学习闭环。',
    '第三个亮点在于前端页面的统一重构与交互优化。项目中多个页面原本在布局、标题栏、按钮大小、图标高亮、提示文案和信息密度上存在不统一的问题。通过本次重构，我们将首页、题库页、刷题页、上传页、导入草稿页、收藏与错题页等核心页面统一到同一套视觉语言中，同时保留原有业务逻辑和接口结构，从而使系统在可用性和完整性上都有明显提升。',
    '第四个亮点在于对细节问题的持续修复与适配。例如自定义悬浮标题栏对系统区域的避让、底部导航激活图标的红色高亮逻辑、参考答案完整选项展示、Word/Excel 导入兼容性恢复、正确答案圆形勾选交互优化等，都是在真实使用和反复测试过程中不断完善的结果。这些细节改进虽然零碎，但它们共同提高了系统在实际使用中的稳定性与体验质量。'
]
add_body_after(59, sec4)

# section 5
sec5 = [
    '通过本次综合项目开发，我们完成了“刷题匠”微信小程序从题库导入、题库管理、刷题练习到复习沉淀的完整业务链路实现。项目在功能层面已经具备较为完整的学习工具雏形，能够支持用户进行题库导入、题目校对、分类浏览、刷题训练、背题复习、错题整理和收藏回顾等多种操作。尤其是在页面重构和交互优化之后，系统在视觉统一性和使用流畅度上有了较明显提升。',
    '当然，项目中仍然存在一些可以继续完善的地方。例如组号与成员协作信息展示还可以进一步标准化；题库导入规则虽然已经支持多种格式，但针对极端复杂的 Word 表格、扫描 PDF 或老式 Excel 文件的兼容性还可以继续增强；此外，如果后续继续扩展，还可以增加云端同步、学习统计图表、题库分享和批量管理等功能，使系统更接近真正可推广使用的学习产品。',
    '总体而言，本项目不仅锻炼了我们对微信小程序页面开发、样式重构、交互优化和数据逻辑联调的能力，也让我们更加深刻地理解了“能实现功能”和“真正做出一个可用产品”之间的区别。后续如果继续迭代该项目，我们将重点从稳定性、扩展性和用户体验三个维度出发，进一步提高系统整体质量。'
]
add_body_after(72, sec5)

out.parent.mkdir(parents=True, exist_ok=True)
doc.save(str(out))
print(str(out))
