from pathlib import Path
import json
import html
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

root=Path("film-english-stage/data/film-english")
font=Path("/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc")
assert font.is_file(), "Chinese font is missing"
pdfmetrics.registerFont(TTFont("Lesson",str(font),subfontIndex=0))
style={
"title":ParagraphStyle("title",fontName="Lesson",fontSize=23,leading=31,textColor=colors.HexColor("#28364b"),spaceAfter=12,wordWrap="CJK"),
"meta":ParagraphStyle("meta",fontName="Lesson",fontSize=10,leading=15,textColor=colors.HexColor("#65758b"),spaceAfter=12,wordWrap="CJK"),
"h":ParagraphStyle("h",fontName="Lesson",fontSize=14,leading=20,textColor=colors.HexColor("#6042a0"),spaceBefore=12,spaceAfter=6,keepWithNext=True,wordWrap="CJK"),
"body":ParagraphStyle("body",fontName="Lesson",fontSize=10.5,leading=16,spaceAfter=5,wordWrap="CJK"),
"note":ParagraphStyle("note",fontName="Lesson",fontSize=9,leading=14,textColor=colors.HexColor("#65758b"),spaceAfter=5,wordWrap="CJK")}
def p(value,kind="body"):
    return Paragraph(html.escape(str(value)).replace("\n","<br/>"),style[kind])
def footer(c,doc):
    w,h=A4;c.setStrokeColor(colors.HexColor("#d9dce5"));c.line(42,36,w-42,36);c.setFont("Lesson",9);c.setFillColor(colors.HexColor("#65758b"));c.drawString(42,23,"一起学英语 · 影视精读");c.drawRightString(w-42,23,str(doc.page))
for cfgfile in sorted(root.glob("kung-fu-panda-1-[0-9][0-9].json")):
    cfg=json.loads(cfgfile.read_text());folder=root/cfg["courseId"];m=json.loads((folder/"materials.json").read_text())
    s=[p("KUNG FU PANDA · LESSON %02d"%cfg["lessonId"],"meta"),p(cfg["title"],"title"),p("Level %s  /  %.1f 分钟  /  单词、短语、语法、测验"%(cfg["level"],(cfg["clipEnd"]-cfg["clipStart"])/60),"meta"),p("学习任务：观看片段，结合双语字幕精听；用重点词句练习表达；完成测验后核对答案。"),p("01  Vocabulary · 重点词汇","h")]
    for i,x in enumerate(m["vocabulary"],1):
        s.append(p(f"{i}. {x['word']}  |  {x.get('meaningZh','')}"))
        if x.get("definition"):s.append(p(x["definition"],"note"))
        if x.get("example"):s.append(p(x["example"],"note"))
        if x.get("exampleZh"):s.append(p(x["exampleZh"],"note"))
    s.append(p("02  Phrases · 实用短语","h"))
    for i,x in enumerate(m["phrases"],1):
        s.extend([p(f"{i}. {x['phrase']}  |  {x['meaningZh']}"),p(x["example"],"note")])
        if x.get("exampleZh"):s.append(p(x["exampleZh"],"note"))
    s.append(p("03  Grammar · 语法","h"))
    for i,x in enumerate(m["grammar"],1):
        s.extend([p(f"{i}. {x['title']}"),p(x["explanationZh"]),p(x["example"],"note")])
        if x.get("exampleZh"):s.append(p(x["exampleZh"],"note"))
    s.extend([PageBreak(),p("04  Quiz · 理解测验","h"),p("选择最合适的答案。完成后翻页查看解析。","meta")])
    for i,q in enumerate(m["quiz"]["questions"],1):
        s.append(p(f"{i}. {q['question']}"))
        for j,o in enumerate(q["options"]):s.append(p(f"   {'ABCD'[j]}. {o}","note"))
        s.append(Spacer(1,5))
    s.extend([PageBreak(),p("05  Answer key · 答案与解析","h")])
    for i,q in enumerate(m["quiz"]["questions"],1):
        s.append(p(f"{i}. {'ABCD'[q['answerIndex']]}  {q['options'][q['answerIndex']]}"))
        if q.get("explanation"):s.append(p(q["explanation"],"note"))
    s.append(p("06  Practice · 听写与跟读","h"))
    s.append(p("返回课程播放器，选取本课字幕中的句子，先隐藏字幕听写，再检查原文；跟读时录音并与原声对照。"))
    s.append(p("教学资料依据已有字幕生成，短语和语法为规则筛选的初稿，需人工复核。","note"))
    out=folder/"handout.pdf"
    SimpleDocTemplate(str(out),pagesize=A4,rightMargin=42,leftMargin=42,topMargin=40,bottomMargin=48,title=cfg["title"],author="一起学英语").build(s,onFirstPage=footer,onLaterPages=footer)
    assert out.stat().st_size>3000
assert len(list(root.glob("kung-fu-panda-1-*/handout.pdf")))==13
