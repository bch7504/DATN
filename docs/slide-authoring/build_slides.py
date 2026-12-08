"""Local PDF slide builder. CLI: --content MODULE (default content_kts), --stage PATH required.
Input: typed, reviewed slide records and a trusted LaTeX math atlas compiled with Tectonic.
Output: 16:9 vector PDFs, per-page PNG renders and a validation/provenance JSON; exit 0 on success.
Side effects are confined to the explicit staging folder. Never reads env, uploads or databases.
Errors: invalid content, overflowing blocks/titles, TeX errors or broken output PDFs stop the build.
"""
from __future__ import annotations
import argparse, hashlib, importlib, json, math as numeric, subprocess, sys
from dataclasses import asdict
from pathlib import Path
from collections.abc import Sequence
import pymupdf as fitz
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor, Color, white
from PIL import Image, ImageDraw, ImageFont
from slide_model import Block, Slide, Deck

W,H=960.0,540.0
INK=HexColor('#1F2937'); MUTED=HexColor('#666666'); ORANGE=HexColor('#DE221A')
TEAL=HexColor('#DE221A'); PAPER=white; CREAM=HexColor('#FFF1F2')
ROOT=Path(__file__).resolve().parent
DIAGRAM_HEIGHT={'full_adder':142,'ripple_adder':146,'shift_register':146,'nand_not':132}
FONTS=Path('C:/Windows/Fonts')
for name,file in [('Arial','arial.ttf'),('Arial-Bold','arialbd.ttf'),('Arial-Italic','ariali.ttf'),('Mono','consola.ttf')]:
    pdfmetrics.registerFont(TTFont(name,str(FONTS/file)))

def wrapped(value: str, width: float, size: float, font: str='Arial') -> list[str]:
    """Args: text, positive width/font size and installed face. Returns: measured lines; no side effects."""
    result=[]
    for paragraph in value.split('\n'):
        line=''
        for word in paragraph.split():
            trial=f'{line} {word}'.strip()
            if line and pdfmetrics.stringWidth(trial,font,size)>width:
                result.append(line);line=word
            else: line=trial
        result.append(line)
    return result

def label(c: canvas.Canvas, value: str, x: float, top: float, size: float, bold: bool=False,
          color: Color=INK, width: float=880) -> float:
    """Args: PDF canvas and measured text placement. Returns: used height; paints native searchable text."""
    face='Arial-Bold' if bold else 'Arial'; lines=wrapped(value,width,size,face)
    c.setFont(face,size);c.setFillColor(color)
    for i,line in enumerate(lines): c.drawString(x,H-top-size-i*size*1.30,line)
    return len(lines)*size*1.30

def table_geometry(block: Block) -> tuple[list[float],list[float]]:
    """Args: rectangular text table. Returns: column widths and measured row heights; rejects ragged rows."""
    n=len(block.rows[0]);assert n>0 and all(len(r)==n for r in block.rows)
    weights=[max(60,min(300,max(pdfmetrics.stringWidth(row[i],'Arial',18.5) for row in block.rows)+28)) for i in range(n)]
    widths=[880*v/sum(weights) for v in weights]
    heights=[max(len(wrapped(cell,widths[i]-24,18.5,'Arial-Bold' if ri==0 else 'Arial')) for i,cell in enumerate(row))*24+12 for ri,row in enumerate(block.rows)]
    return widths,heights

def prepare_math(decks: Sequence[Deck], stage: Path) -> tuple[fitz.Document,dict[str,int],list[fitz.Rect]]:
    """Args: trusted reviewed decks and stage. Returns: vector atlas, expression-to-page index and ink crops.
    Errors: TeX/geometry failures. Runs Tectonic locally; math content is never sent to a model/API.
    """
    expressions=list(dict.fromkeys(b.tex for d in decks for s in d.slides for b in s.blocks if b.kind=='math'))
    if not expressions:
        return fitz.open(),{},[]
    md=stage/'math';md.mkdir(parents=True,exist_ok=True)
    tex='''\\documentclass{article}
\\usepackage[paperwidth=400mm,paperheight=110mm,margin=8mm]{geometry}
\\usepackage{fontspec,unicode-math,amsmath,xcolor}
\\setmainfont{Arial}
\\setmathfont{Cambria Math}
\\pagestyle{empty}
\\begin{document}
\\fontsize{30}{40}\\selectfont
'''
    tex+='\n\\newpage\n'.join('\\[\\displaystyle '+e+'\\]' for e in expressions)+'\n\\end{document}\n'
    (md/'formula-atlas.tex').write_text(tex,encoding='utf-8')
    result=subprocess.run(['tectonic','-X','compile',str(md/'formula-atlas.tex'),'--outdir',str(md)],capture_output=True,text=True,encoding='utf-8',errors='replace',timeout=420)
    (md/'compile-diagnostics.txt').write_text(result.stdout+result.stderr,encoding='utf-8')
    if result.returncode: raise RuntimeError('Formula compilation failed; inspect local math diagnostics')
    doc=fitz.open(md/'formula-atlas.pdf')
    if len(doc)!=len(expressions): raise ValueError(f'Math atlas page count {len(doc)} != {len(expressions)}')
    crops=[]
    for p in doc:
        rect=fitz.Rect()
        for typ,bbox in p.get_bboxlog():
            if typ in {'fill-text','stroke-text','fill-path','stroke-path'}: rect|=fitz.Rect(bbox)
        if rect.is_empty: raise ValueError('Empty formula')
        crops.append(rect+(-2,-2,2,2))
    return doc,{e:i for i,e in enumerate(expressions)},crops

def height(block: Block,index: dict[str,int],crops: list[fitz.Rect]) -> float:
    """Args: block and measured math cache. Returns: required non-overlapping height; invalid blocks fail."""
    if block.kind=='text': return len(wrapped(block.text,880,21))*27.3+8
    if block.kind=='table': return sum(table_geometry(block)[1])+(34 if block.note else 0)
    if block.kind=='math':
        crop=crops[index[block.tex]];scale=min(1.05,840/crop.width)
        return 42+crop.height*scale+(len(wrapped(block.note,840,16))*21+8 if block.note else 4)
    if block.kind=='diagram': return DIAGRAM_HEIGHT.get(block.text,158)+(26 if block.note else 0)
    if block.kind=='code': return len(block.text.splitlines())*25+30+(30 if block.note else 0)
    raise ValueError('Unknown block kind')

def line(c: canvas.Canvas, x1: float, y1: float, x2: float, y2: float, arrow: bool=False) -> None:
    """Args: canvas and top-based endpoints. Output: void; paints a vector connector with optional target arrow."""
    c.setStrokeColor(INK);c.setLineWidth(2);c.line(x1,H-y1,x2,H-y2)
    if arrow:
        a=numeric.atan2(y2-y1,x2-x1)
        p=c.beginPath();p.moveTo(x2,H-y2)
        for delta in (-.45,.45):p.lineTo(x2-9*numeric.cos(a+delta),H-(y2-9*numeric.sin(a+delta)))
        p.close();c.setFillColor(INK);c.drawPath(p,fill=1,stroke=0)

def box(c: canvas.Canvas, text: str, x: float, top: float, width: float, h: float) -> None:
    """Args: block label and geometry. Output: void; paints a native diagram block with centered label."""
    c.setStrokeColor(TEAL);c.setFillColor(HexColor('#FFF1F2'));c.setLineWidth(1.5)
    c.roundRect(x,H-top-h,width,h,7,fill=1,stroke=1)
    c.setFont('Arial-Bold',20);c.setFillColor(INK);c.drawCentredString(x+width/2,H-top-h/2-7,text)

def draw_diagram(c: canvas.Canvas,name: str,top: float) -> None:
    """Args: diagram key and available top. Output: void; paints bounded course diagrams, no raster assets."""
    if name in {'ripple_adder','shift_register'}:
        for i in range(4):
            x=95+i*205;box(c,('FA' if name=='ripple_adder' else 'D-FF')+str(i),x,top+40,135,64)
            if i<3:line(c,x+135,top+72,x+205,top+72,True)
            label(c,('A'+str(i)+'   B'+str(i)) if name=='ripple_adder' else 'Q'+str(i),x+15,top+7,17)
            label(c,'S'+str(i) if name=='ripple_adder' else 'CLK',x+42,top+115,16)
        label(c,'Cin' if name=='ripple_adder' else 'D vào',43,top+56,16);line(c,47,top+72,95,top+72,True)
    elif name=='full_adder':
        box(c,'Half Adder 1',150,top+15,200,58);box(c,'Half Adder 2',475,top+15,200,58);box(c,'OR',718,top+99,110,45)
        label(c,'A, B',55,top+25,20);line(c,105,top+44,150,top+44,True)
        line(c,350,top+44,475,top+44,True);label(c,'S1',396,top+13,18)
        label(c,'Cin',390,top+88,18);line(c,448,top+109,448,top+60);line(c,448,top+60,475,top+60,True)
        line(c,675,top+44,838,top+44,True);label(c,'S',848,top+29,20)
        line(c,295,top+73,295,top+120);line(c,295,top+120,718,top+120,True);label(c,'C1',370,top+122,16)
        line(c,635,top+73,635,top+96);line(c,635,top+96,750,top+96);line(c,750,top+96,750,top+99,True)
        line(c,828,top+120,875,top+120,True);label(c,'Cout',875,top+109,15)
    elif name=='nand_not':
        box(c,'NAND',380,top+40,190,70);label(c,'A',180,top+57,24)
        line(c,220,top+76,290,top+76);line(c,290,top+76,290,top+57);line(c,290,top+76,290,top+94)
        line(c,290,top+57,380,top+57,True);line(c,290,top+94,380,top+94,True)
        line(c,570,top+76,735,top+76,True);label(c,'NOT A',750,top+56,24)
    elif name=='state_model':
        box(c,'Logic tổ hợp',275,top+20,220,65);box(c,'Bộ nhớ',650,top+20,155,65)
        label(c,'X',120,top+37,22);line(c,150,top+53,275,top+53,True)
        line(c,495,top+53,650,top+53,True);label(c,'Q kế',537,top+20,16)
        line(c,805,top+53,864,top+53);line(c,864,top+53,864,top+130);line(c,864,top+130,245,top+130)
        line(c,245,top+130,245,top+70);line(c,245,top+70,275,top+70,True);label(c,'Q hiện tại',510,top+132,16)
    elif name=='setup_hold':
        label(c,'CLK',50,top+80,18);label(c,'D',50,top+18,18)
        c.setFillColor(CREAM);c.rect(410,H-top-125,170,125,fill=1,stroke=0)
        line(c,130,top+105,495,top+105);line(c,495,top+105,495,top+65);line(c,495,top+65,840,top+65)
        line(c,130,top+35,260,top+35);line(c,260,top+35,278,top+12);line(c,278,top+12,840,top+12)
        label(c,'setup',410,top+128,17);label(c,'hold',521,top+128,17)
        c.setStrokeColor(ORANGE);c.setDash(4,3);c.line(495,H-top-146,495,H-top+4);c.setDash()
    elif name=='seven_segment':
        ox=230;oy=top+5
        segments={'a':(ox+25,oy,ox+105,oy),'g':(ox+25,oy+66,ox+105,oy+66),'d':(ox+25,oy+132,ox+105,oy+132),'f':(ox+10,oy+12,ox+10,oy+55),'b':(ox+120,oy+12,ox+120,oy+55),'e':(ox+10,oy+78,ox+10,oy+121),'c':(ox+120,oy+78,ox+120,oy+121)}
        for key,(x1,y1,x2,y2) in segments.items():
            c.setStrokeColor(TEAL if key!='g' else HexColor('#C5D4D3'));c.setLineWidth(8);c.line(x1,H-y1,x2,H-y2)
            label(c,key,(x1+x2)/2+(12 if x1==x2 else -4),(y1+y2)/2-8,16)
        label(c,'Số 0: a, b, c, d, e, f sáng',460,top+33,22,width=420)
        label(c,'Đoạn g tắt',460,top+83,22,width=420)
    else: raise ValueError('Unknown diagram '+name)

def render_deck(deck: Deck,stage: Path,atlas: fitz.Document,index: dict[str,int],crops: list[fitz.Rect]) -> dict[str,object]:
    """Args: reviewed deck and formula resources. Returns: verified metadata; writes native PDF and all PNG pages.
    Raises: overflow or invalid saved PDF. Originals are not modified by this staging function.
    """
    dest=stage/deck.subject;dest.mkdir(parents=True,exist_ok=True)
    base=dest/(Path(deck.filename).stem+'-base.pdf');final=dest/deck.filename
    c=canvas.Canvas(str(base),pagesize=(W,H));c.setTitle(deck.chapter+' - '+deck.subject);c.setAuthor('StudyFlow')
    placements=[];page_sources=[];page_no=0
    for item in deck.slides:
        if item.title.endswith('.'): raise ValueError('Heading ends in period: '+item.title)
        title_lines=wrapped(item.title,880,30,'Arial-Bold');top=80+len(title_lines)*39
        if len(title_lines)>2: raise ValueError('Title too long')
        chunks=[];current=[];used=0.0;limit=486-top
        for b in item.blocks:
            required=height(b,index,crops)
            if required>limit: raise ValueError('Block too tall: '+item.title+' / '+b.kind)
            if current and used+required+12>limit:chunks.append(current);current=[];used=0
            current.append(b);used+=required+12
        if current: chunks.append(current)
        if item.cover: chunks=[item.blocks]
        for part,blocks in enumerate(chunks):
            c.setFillColor(PAPER);c.rect(0,0,W,H,fill=1,stroke=0)
            c.setFillColor(ORANGE);c.rect(0,H-8,W,8,fill=1,stroke=0)
            if item.cover:
                label(c,'HỌC VIỆN CÔNG NGHỆ',118,34,19,True,TEAL)
                label(c,'BƯU CHÍNH VIỄN THÔNG',118,62,19,True,TEAL)
                label(c,deck.subject.upper(),40,125,17,True,TEAL)
                label(c,item.title,40,177,42,True,TEAL,width=870)
                label(c,deck.chapter,40,298,19,True,INK)
                yy=352
                for b in blocks:yy+=label(c,b.text,40,yy,24,width=875)+18
            else:
                label(c,deck.subject+' / '+item.section,40,28,12,True,TEAL)
                title=item.title+(' (tiếp)' if part else '')
                label(c,title,40,61,30,True,INK)
                yy=top
                extra=min(16,max(0,(limit-sum(height(b,index,crops) for b in blocks)-12*(len(blocks)-1))/(len(blocks)+1)))
                yy+=extra
                for b in blocks:
                    bh=height(b,index,crops)
                    if b.kind=='text':label(c,b.text,40,yy,21,width=880)
                    elif b.kind=='table':
                        widths,heights=table_geometry(b);cy=yy
                        for ri,row in enumerate(b.rows):
                            xx=40
                            c.setFillColor(CREAM if ri==0 else (HexColor('#FAFAFA') if ri%2 else white))
                            c.rect(40,H-cy-heights[ri],880,heights[ri],fill=1,stroke=0)
                            for ci,cell in enumerate(row):label(c,cell,xx+12,cy+7,18.5,ri==0,width=widths[ci]-24);xx+=widths[ci]
                            cy+=heights[ri]
                        if b.note:label(c,b.note,40,cy+8,16,color=MUTED)
                    elif b.kind=='math':
                        c.setFillColor(CREAM);c.roundRect(40,H-yy-bh,880,bh,9,fill=1,stroke=0)
                        c.setFillColor(ORANGE);c.rect(40,H-yy-bh,4,bh,fill=1,stroke=0)
                        label(c,b.text,58,yy+10,16,True,TEAL,width=840)
                        crop=crops[index[b.tex]];scale=min(1.05,840/crop.width);mh=crop.height*scale
                        placements.append((page_no,index[b.tex],fitz.Rect(60,yy+37,900,yy+37+mh)))
                        if b.note:label(c,b.note,60,yy+43+mh,16,color=MUTED,width=840)
                    elif b.kind=='diagram':
                        draw_diagram(c,b.text,yy)
                        if b.note:label(c,b.note,40,yy+DIAGRAM_HEIGHT.get(b.text,158)+1,16,color=MUTED)
                    elif b.kind=='code':
                        c.setFillColor(HexColor('#FAFAFA'));c.roundRect(40,H-yy-bh,880,bh,7,fill=1,stroke=0)
                        c.setFont('Mono',18);c.setFillColor(INK)
                        for li,value in enumerate(b.text.splitlines()):
                            if pdfmetrics.stringWidth(value,'Mono',18)>840:raise ValueError('Code exceeds slide width')
                            c.drawString(58,H-yy-25-li*25,value)
                        if b.note:label(c,b.note,58,yy+len(b.text.splitlines())*25+18,16,color=MUTED)
                    yy+=bh+12+extra
            c.setStrokeColor(HexColor('#EAC9C8'));c.setLineWidth(.6);c.line(40,38,920,38)
            label(c,item.source or ('Nguồn: tài liệu '+deck.subject+' được cung cấp'),40,510,9,color=MUTED,width=825)
            c.setFont('Arial',10);c.setFillColor(MUTED);c.drawRightString(920,17,str(page_no+1))
            page_sources.append({'title':item.title,'part':part+1,'source':item.source,'cover':item.cover,'blocks':[b.kind for b in blocks]})
            c.showPage();page_no+=1
    c.save()
    doc=fitz.open(base)
    for page,math_page,rect in placements:doc[page].show_pdf_page(rect,atlas,math_page,clip=crops[math_page])
    with fitz.open(ROOT/'ptit-logo.pdf') as logo:
        for page,record in zip(doc,page_sources):
            rect=fitz.Rect(40,25,98,96) if record['cover'] else fitz.Rect(884,18,918,60)
            page.show_pdf_page(rect,logo,0)
    doc.save(final,garbage=4,deflate=True);doc.close();base.unlink()
    checked=fitz.open(final);render_dir=dest/(Path(deck.filename).stem+'-preview');render_dir.mkdir(exist_ok=True)
    for i,p in enumerate(checked):
        if len(p.get_text().strip())<35:raise ValueError('Missing text layer')
        if abs(p.rect.width/p.rect.height-16/9)>.001:raise ValueError('Wrong aspect ratio')
        p.get_pixmap(matrix=fitz.Matrix(1.1,1.1)).save(render_dir/f'{i+1:03}.png')
    result={'path':str(final),'subject':deck.subject,'chapter':deck.chapter,'pages':len(checked),'formulas':len(placements),'sha256':hashlib.sha256(final.read_bytes()).hexdigest(),'page_sources':page_sources}
    checked.close();return result

def main() -> int:
    """Args: content module and stage path. Returns: exit 0; validates all deck records before writing outputs."""
    sys.stdout.reconfigure(encoding='utf-8')
    parser=argparse.ArgumentParser();parser.add_argument('--content',default='content_kts');parser.add_argument('--stage',type=Path,required=True)
    args=parser.parse_args();args.stage.mkdir(parents=True,exist_ok=True)
    decks=importlib.import_module(args.content).DECKS
    atlas,index,crops=prepare_math(decks,args.stage)
    results=[]
    for d in decks:
        result=render_deck(d,args.stage,atlas,index,crops);results.append(result)
        print(json.dumps({k:v for k,v in result.items() if k!='page_sources'},ensure_ascii=False),flush=True)
    (args.stage/'validation.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
    atlas.close();return 0

if __name__=='__main__':raise SystemExit(main())
