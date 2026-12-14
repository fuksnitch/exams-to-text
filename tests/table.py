"""Fictional skewed reports, generated locally. No patient documents."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

out = Path(sys.argv[1])
font = '/usr/share/fonts/truetype/liberation/LiberationMono'
def draw_report(name, multiple, tiny=False):
    im = Image.new('RGB',(2600,3500),(245,245,245))
    draw = ImageDraw.Draw(im)
    def text(x,y,s,sz=33,bold=False):
        face = font+('-Bold.ttf' if bold else '-Regular.ttf')
        draw.text((x,y),s,font=ImageFont.truetype(face,sz),fill='#202020',anchor='lm')
    def rule(x,y,u,v):
        draw.line((x,y,u,v),fill='#333333',width=4)
    draw.rectangle((140,120,2460,385),fill='#166699')
    text(220,530,'Клиника вымышленных исследований',36,True)
    text(220,590,'ФИО: Проверкин Макет Тестович')
    text(220,650,'Дата рождения: 10/02/1970')
    text(220,710,'Номер заказа: 7777777')
    text(220,770,'Номер образца: 00998877')
    text(1400,600,'Дата/время взятия материала: 07/04/2025 12:25',34)
    text(1400,650,'Дата доставки материала: 08/04/2025')
    text(1400,700,'Дата выдачи: 09/04/2025')
    text(1000,920,'Гематология' if multiple else 'Лабораторные исследования',36,True)
    bottom=3030 if multiple else 1225
    for y in [1000,1100,bottom]:
        rule(150,y,2450,y)
    for x in [150,2450]:
        rule(x,1000,x,bottom)
    if multiple:
        for x,s in [(370,'Наименование теста'),(1320,'Результат'),(1660,'Единицы'),(2030,'Референсные')]:
            text(x,1030,s,31,True)
        text(1650,1075,'измерения',31,True)
        text(2060,1075,'значения',31,True)
        text(230,1150,'Общий анализ крови с формулой',34,True)
        rows=[('Гемоглобин','146','г/л','115-155'),
              ('Эритроциты','4.80','10^12/л','3.60-5.30'),
              ('Средний объём эритроцитов','91.0','фл','78.0-101.0'),
              ('Гематокрит','42.0','%','32-47'),
              ('Тромбоциты','218','10^9/л','130-400'),
              ('Лейкоциты','7.40','10^9/л','4.0-10.0'),
              ('Нейтрофилы','58.10','%','40-75'),
              ('Эозинофилы','2.50','%','1-5'),
              ('Лимфоциты','32.00','%','20-40'),
              ('Нейтрофилы','4.30','10^9/л','2-7'),
              ('СОЭ (Westergren)','8','мм/час','1-18')]
        for i,row in enumerate(rows):
            for x,s in zip([210,1390,1630,2050],row):
                text(x,1220+44*i+(110 if i==10 else 0),s,38)
    else:
        for x in [740,1050,1400,1770,2100]:
            rule(x,1000,x,bottom)
        for x,s in [(165,'Тест'),(800,'Результат'),(1130,'Норма'),(1450,'Отклонение'),(1790,'Критичность'),(2180,'Ед. изм.')]:
            text(x,1050,s,31,True)
        text(170,1139,'Креатинин',32)
        text(170,1185,'сыворотки крови',32)
        for x,s in [(835,'72,0'),(1140,'50-100'),(1540,'-'),(1860,'-'),(2170,'мкмоль/л')]:
            text(x,1160,s,32,True)
    text(220,bottom+60,'Исполнитель: Макетов Н. П.')
    orig = np.array([[0,0],[2600,0],[2600,3500],[0,3500]])
    screen = np.array([[220,310],[1270,225],[1390,1910],[70,1810]]) if multiple else np.array([[135,340],[1360,170],[1470,1630],[-90,1590]])
    A,b=[],[]
    for (x,y),(u,v) in zip(screen,orig):
        A.extend([[x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]])
        b.extend([u,v])
    photo=im.transform((1440,1910),Image.Transform.PERSPECTIVE,np.linalg.solve(A,b),Image.Resampling.BICUBIC,fillcolor=(98,98,98))
    if tiny:
        photo=photo.resize((360,478),Image.Resampling.LANCZOS)
    photo.filter(ImageFilter.GaussianBlur(.6)).save(out/name,quality=91)

draw_report('angled.jpg',True)
draw_report('cells.jpg',False)
draw_report('tiny.jpg',True,True)
