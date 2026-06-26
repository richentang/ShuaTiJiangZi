from pathlib import Path
from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.enum.section import WD_SECTION
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm

BASE = Path(r"H:\广州软件学院\微信小程序\week17-18周综合课设答辩")
OUT = BASE / "叶英豪-课程学习总结-完成版.docx"

images = [
    Path(r"C:\Users\86136\AppData\Local\Temp\codex-clipboard-0b4e3351-2eaa-49bd-b797-613cbcd9ddb7.png"),
    Path(r"C:\Users\86136\AppData\Local\Temp\codex-clipboard-cdea0369-a0de-48f3-9b89-a652bdf784a3.png"),
    Path(r"C:\Users\86136\AppData\Local\Temp\codex-clipboard-c9fec63c-2866-4b30-8265-23d3342cbb1a.png"),
    Path(r"C:\Users\86136\AppData\Local\Temp\codex-clipboard-42d4e46d-d622-467e-ad18-fb700bd5b11a.png"),
    Path(r"C:\Users\86136\AppData\Local\Temp\codex-clipboard-10088d51-e607-4329-822e-6252e18ac9f2.png"),
    Path(r"C:\Users\86136\AppData\Local\Temp\codex-clipboard-5776664e-fb3c-4105-8135-57eaa056fd63.png"),
    Path(r"C:\Users\86136\AppData\Local\Temp\codex-clipboard-ef0c92a2-35f1-4220-8291-611492c7df48.png"),
]


def set_cn_font(run, name="宋体"):
    run.font.name = name
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.rFonts
    rfonts.set(qn('w:eastAsia'), name)
    rfonts.set(qn('w:ascii'), 'Times New Roman')
    rfonts.set(qn('w:hAnsi'), 'Times New Roman')


def style_paragraph(paragraph, size=12, bold=False, color=None, align=None, first_line=0.74, line=1.5, before=0, after=6):
    fmt = paragraph.paragraph_format
    fmt.first_line_indent = Cm(first_line) if first_line else None
    fmt.line_spacing = line
    fmt.space_before = Pt(before)
    fmt.space_after = Pt(after)
    if align is not None:
        paragraph.alignment = align
    for run in paragraph.runs:
        set_cn_font(run)
        run.font.size = Pt(size)
        run.bold = bold
        if color:
            run.font.color.rgb = RGBColor(*color)


def add_text(doc, text, size=12, bold=False, color=None, align=WD_ALIGN_PARAGRAPH.JUSTIFY, first_line=0.74, before=0, after=6):
    p = doc.add_paragraph()
    r = p.add_run(text)
    set_cn_font(r)
    r.font.size = Pt(size)
    r.bold = bold
    if color:
        r.font.color.rgb = RGBColor(*color)
    style_paragraph(p, size=size, bold=bold, color=color, align=align, first_line=first_line, before=before, after=after)
    return p


def add_heading(doc, text, level=1):
    p = doc.add_paragraph()
    r = p.add_run(text)
    set_cn_font(r, '黑体')
    r.bold = True
    if level == 1:
        r.font.size = Pt(16)
        r.font.color.rgb = RGBColor(125, 16, 23)
        p.paragraph_format.space_before = Pt(14)
        p.paragraph_format.space_after = Pt(8)
    else:
        r.font.size = Pt(13)
        r.font.color.rgb = RGBColor(146, 39, 36)
        p.paragraph_format.space_before = Pt(8)
        p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.line_spacing = 1.2
    return p


def add_center_title(doc, text, size=20):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(text)
    set_cn_font(r, '黑体')
    r.bold = True
    r.font.size = Pt(size)
    r.font.color.rgb = RGBColor(60, 24, 18)
    p.paragraph_format.space_after = Pt(10)
    return p


def add_meta(doc, left, right):
    table = doc.add_table(rows=1, cols=2)
    table.autofit = False
    table.columns[0].width = Inches(3.0)
    table.columns[1].width = Inches(3.0)
    for idx, text in enumerate([left, right]):
        cell = table.rows[0].cells[idx]
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        r = p.add_run(text)
        set_cn_font(r)
        r.font.size = Pt(12)
        cell.width = Inches(3.0)
    # hide borders
    tbl = table._tbl
    tblPr = tbl.tblPr
    borders = OxmlElement('w:tblBorders')
    for edge in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'):
        el = OxmlElement(f'w:{edge}')
        el.set(qn('w:val'), 'nil')
        borders.append(el)
    tblPr.append(borders)
    doc.add_paragraph()


def add_image(doc, path, caption, width=Inches(5.8)):
    if not path.exists():
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run()
    r.add_picture(str(path), width=width)
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(4)
    cp = doc.add_paragraph()
    cp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cr = cp.add_run(caption)
    set_cn_font(cr)
    cr.font.size = Pt(10.5)
    cr.italic = True
    cr.font.color.rgb = RGBColor(110, 85, 78)
    cp.paragraph_format.space_after = Pt(8)


def set_page(doc):
    sec = doc.sections[0]
    sec.top_margin = Inches(1)
    sec.bottom_margin = Inches(1)
    sec.left_margin = Inches(1)
    sec.right_margin = Inches(1)
    sec.header_distance = Inches(0.4)
    sec.footer_distance = Inches(0.4)


def add_header_footer(doc):
    sec = doc.sections[0]
    header = sec.header
    p = header.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    r = p.add_run('微信小程序应用开发课程学习总结')
    set_cn_font(r)
    r.font.size = Pt(9)
    r.font.color.rgb = RGBColor(120, 104, 95)

    footer = sec.footer
    p2 = footer.paragraphs[0]
    p2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r2 = p2.add_run('叶英豪  ·  2520147133')
    set_cn_font(r2)
    r2.font.size = Pt(9)
    r2.font.color.rgb = RGBColor(120, 104, 95)


doc = Document()
set_page(doc)
add_header_footer(doc)

add_center_title(doc, '微信小程序应用开发课程学习总结', 20)
add_meta(doc, '姓名：叶英豪', '学号：2520147133')
add_meta(doc, '班级：__________', '项目名称：刷题匠微信小程序')

intro = (
    '本次课程综合项目围绕“刷题匠”微信小程序展开，项目目标是完成一个面向学习场景的题库管理与练习平台。'
    '在该项目中，我主要负责多个核心页面的前端界面重构、交互细节优化、导入草稿编辑流程调整，以及部分功能逻辑与原有接口的联调。'
    '本报告结合项目实际开发过程，从我承担的工作内容、开发中遇到的问题及解决方案、以及课程学习与项目实践总结三个方面进行归纳。'
)
add_text(doc, intro)

add_heading(doc, '一、项目中承担的工作内容', 1)
section1 = [
    '在本次项目开发中，我承担的核心工作是对小程序前端界面进行系统性重构，并在不破坏原有业务逻辑的前提下完成功能入口、页面结构、交互方式和视觉风格的整体统一。与单纯修改样式不同，这项工作需要同时兼顾界面表达、用户体验和功能可用性，因此我在开发过程中始终坚持“样式调整与逻辑保持并行”的原则。',
    '首先，我重点参与了首页、题库页、我的页面、上传题目页、背题页、刷题页、练习结果页、收藏夹页、错题复习页、登录页和导入草稿页等多个核心页面的重做工作。通过重新组织卡片层级、调整字体大小、按钮比例、图标布局、标题栏形态以及底部导航高亮逻辑，我逐步将原本风格分散的界面统一为更完整、更具有产品感的一套视觉系统。整个重构过程不仅改善了页面观感，也明显提升了功能入口的识别效率和页面信息层次。',
    '其次，我在页面重构时尽量复用了项目原有的数据结构、事件方法和接口调用流程。例如首页保留了题库管理、刷题练习、背题复习、上传题目等原本的业务入口；题库页继续复用原有的搜索、分类筛选、最近使用和题库列表逻辑；收藏页、错题页和本次练习页也继续沿用已有数据源，只对展示方式和交互细节进行了优化。这样做能够保证项目在界面焕新的同时，依然维持原有功能的稳定性。',
    '此外，我还参与了题库导入和草稿编辑流程的前端优化工作，包括上传 Word、Excel、TXT、PDF 文件后生成草稿、在草稿页进行逐题编辑、删除、增加题目以及最终提交题库等步骤。围绕这一流程，我重点优化了草稿列表页和编辑弹层的排版逻辑，使题目编辑过程更加直观，也更符合用户逐题校对、修正和整理题库的使用习惯。'
]
for para in section1:
    add_text(doc, para)

add_image(doc, images[0], '图1 首页与整体视觉风格重构效果图')
add_text(doc, '图1展示了登录界面重构后的首页风格定位。通过统一色彩、卡片结构和按钮层级，项目视觉从原先的功能堆叠式布局，转变为更有学习产品气质的界面体系。这一部分工作体现了我在整体视觉统一、页面信息分区和界面调性塑造上的参与。', first_line=0.74)

add_image(doc, images[1], '图2 导入草稿列表页布局优化效果图')
add_text(doc, '图2展示了导入草稿页的列表样式调整结果。该页面涉及题目浏览、编辑与删除等操作，我在保留原有草稿数据结构的基础上，对卡片布局、底部操作区和图标位置进行了多轮调整，使草稿页既能清晰展示题目内容，也能方便用户快速处理题目。', first_line=0.74)

add_image(doc, images[2], '图3 编辑题目弹层重构效果图')
add_text(doc, '图3展示了草稿编辑页面的重构结果。这里我重点处理了题型选择、题干输入、选项编辑、正确答案勾选、解析填写和底部操作按钮等区域，使原本偏系统化的弹层结构转变为更符合移动端使用习惯的可视化编辑界面。', first_line=0.74)

add_heading(doc, '二、开发过程中遇到的问题及解决方法', 1)
section2 = [
    '在项目开发过程中，我遇到的问题主要集中在三个方面：一是界面重构后如何保持原有逻辑不失效；二是自定义交互细节在小程序环境中的兼容性问题；三是文件导入解析流程在真实场景下的稳定性问题。这些问题都不是单纯依靠改样式就能解决的，而是需要在结构、逻辑和运行机制层面一起排查。',
    '第一个比较典型的问题是页面改动后逻辑容易“被带坏”。例如题库页改版后，搜索、分类切换和最近使用区域仍然需要读取原有数据；刷题页和背题页改版后，题目加载、进度更新、收藏与错题逻辑不能丢失；导入草稿页重构后，编辑、删除、提交题库等行为也必须保持有效。为解决这一问题，我在修改页面时尽量不动底层业务方法，而是优先改造 WXML 结构和 WXSS 表现层，再通过细粒度联调去确认每个点击入口、每个列表渲染和每个结果页状态都能正常延续原有逻辑。',
    '第二类问题是微信小程序环境下的交互适配问题。例如自定义标题栏很容易与系统状态栏或胶囊按钮区域发生遮挡，特别是在上传页、背题页和刷题页中，返回按钮和收藏按钮的实际可视位置与可点击区域经常出现偏移。为了解决这个问题，我通过动态获取状态栏高度和胶囊按钮信息，重新计算标题栏的内边距、按钮定位和内容区留白，使标题栏既能保持悬浮效果，又不会遮住系统区域。',
    '第三类问题出现在题库导入与编辑流程中。后期测试发现，原先支持的 Word 和 Excel 文件导入会出现“暂时无法解析该文件”的报错。进一步分析后我发现，问题并不在页面层，而在文件读取和解压流程本身：原有实现依赖小程序端先解压文档再读取内部 XML，这在不同设备环境下兼容性不稳定。最终，我将 Word 和 Excel 的读取方式调整为直接在内存中解析压缩包结构，再提取 document.xml 与 workbook/sheet.xml 内容，从而绕开了解压目录兼容性问题，恢复了 docx 与 xlsx 的导入能力。',
    '除此之外，在导入草稿编辑页面中，正确答案的勾选交互也出现过实际点击不到的情况。表面上看是一个很小的视觉控件问题，但实质上是输入框区域抢占了点击事件，导致正确答案圆形勾选虽然能看到，却无法正常切换。针对这一问题，我重新拆分了节点结构，并扩大了实际点击区域，最终在保持小圆勾视觉形态的前提下，确保了点击交互的可靠性。'
]
for para in section2:
    add_text(doc, para)

add_image(doc, images[3], '图4 刷题页重构与练习流程展示图')
add_text(doc, '图4展示了刷题页在重构后的整体效果。该页面不仅需要呈现题目、选项、进度和提交入口，还涉及收藏、错题记录、练习模式切换和结果页跳转等逻辑。因此我在样式还原的同时，也特别注意保留原有的刷题流程与状态切换机制。', first_line=0.74)

add_image(doc, images[4], '图5 收藏夹与错题复习页面优化效果图')
add_text(doc, '图5展示了收藏夹页与错题复习页的调整结果。在这些页面中，我不仅统一了页面风格，还修复了参考答案仅显示字母的问题，使选择题答案能够带出完整选项文本，从而提升用户在复习场景下的信息可读性。', first_line=0.74)

add_image(doc, images[6], '图6 导入失败问题定位与修复背景图')
add_text(doc, '图6对应的是项目后期测试中发现的导入失败提示。通过对导入链路的排查，我定位到问题出在文档压缩内容的解析方式，而不是界面本身。修复后，Word 与 Excel 文件导入的稳定性得到了明显提升，也保证了项目核心功能的可用性。', first_line=0.74)

add_heading(doc, '三、课程学习和项目总结', 1)
section3 = [
    '通过本学期《微信小程序应用开发》课程的学习，以及本次综合项目的完整实践，我对微信小程序开发的理解已经从“会写页面、能实现功能”逐渐提升到了“能够围绕用户体验和项目整体性去思考前端实现”的层面。以前我更多关注某个页面是否能跑起来、某个按钮是否有响应，而这次项目让我更明确地认识到，一个真正可交付的小程序项目，必须同时兼顾结构清晰、逻辑稳定、视觉统一和交互自然。',
    '在技术能力方面，我对微信小程序的页面组织方式、组件使用、事件绑定、页面跳转、数据流转、本地存储以及前后端逻辑衔接有了更扎实的掌握。尤其是在这次项目中，我不再只是孤立地处理某一个页面，而是开始从完整流程出发考虑问题，例如首页入口如何引导后续操作、导入草稿如何衔接题库管理、刷题结果如何回流到收藏与错题页面等。这种从单页开发转向流程级思考的变化，是我本学期最大的收获之一。',
    '在项目实践层面，我也切身体会到前端开发绝不是简单的“页面美化”。本次我承担了大量 UI 重构和交互细节优化工作，开发过程中经常会遇到“样式改动影响逻辑”“布局调整影响点击行为”“系统区域遮挡影响交互体验”等连锁问题。这让我意识到，前端开发实际上是视觉设计、交互逻辑、程序实现和用户体验之间的综合平衡。只有把这些因素都考虑进去，做出来的页面才真正称得上是可用、好用的产品界面。',
    '同时，这门课程也锻炼了我独立定位问题和解决问题的能力。从标题栏遮挡、正确答案勾选失效，到 Word/Excel 导入解析失败，再到答案显示不完整等问题，我学会了先判断问题属于结构层、表现层还是逻辑层，再逐层缩小排查范围。这种调试思路的形成，对我后续继续学习前端开发和小程序开发都会有很大的帮助。',
    '总体来看，这次课程项目不仅让我掌握了微信小程序开发的关键技术，也提升了我的项目意识、界面意识和产品思维。我更加理解了“功能实现”和“用户体验”同样重要，也更加明确了自己在今后的开发实践中，需要继续加强代码组织、交互设计和系统性分析能力。未来如果继续进行类似项目开发，我希望自己能够在保证功能稳定的基础上，把页面完成度、使用流畅度和项目可维护性做得更好。'
]
for para in section3:
    add_text(doc, para)

add_image(doc, images[5], '图7 登录页面与整体产品调性优化效果图')
add_text(doc, '图7展示了登录页改版后的整体效果。登录页虽然功能相对简单，但它决定了用户对产品的第一印象。通过对版式、按钮、说明区和整体风格的统一优化，我进一步加深了对“页面气质”和“产品调性”关系的理解，这也是本次课程项目中非常重要的一项实践收获。', first_line=0.74)

closing = doc.add_paragraph()
closing.alignment = WD_ALIGN_PARAGRAPH.RIGHT
rr = closing.add_run('总结人：叶英豪\n日期：2026年6月22日')
set_cn_font(rr)
rr.font.size = Pt(12)
closing.paragraph_format.space_before = Pt(16)

OUT.parent.mkdir(parents=True, exist_ok=True)
doc.save(OUT)
print(str(OUT))
