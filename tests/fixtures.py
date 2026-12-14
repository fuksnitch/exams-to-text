"""Generate fictional records only. Requires Pillow, ReportLab and DejaVu Sans."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

out = Path(sys.argv[1])
font = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
pdfmetrics.registerFont(TTFont('DejaVu', font))

def picture(name, rows):
    im = Image.new('RGB', (1550, 580), 'white')
    d = ImageDraw.Draw(im)
    for i, row in enumerate(rows):
        d.text((75,55 + 80*i), row, fill='black', font=ImageFont.truetype(font, 43))
    im.save(out / name, quality=95)

picture('ecg.jpg', ['ЭКГ 14.03.2026', 'ЧСС 72 уд/мин', 'Заключение: синусовый ритм.'])
picture('doctor.png', ['Консультация кардиолога 15.03.2026',
                       'Заключение: диагноз не подтвержден.', 'Требуется уточнение при повторном осмотре.'])
picture('scan1.png', ['Анализ крови 10.03.2026', 'Гемоглобин 135 г/л', 'Глюкоза 5,2 ммоль/л'])
picture('scan2.png', ['Анализ крови 11.03.2026', 'Гемоглобин 139 г/л', 'СРБ <0,5 мг/л', 'Ферритин >120,7 нг/мл'])
picture('english.png', ['Blood test 12.03.2026', 'Glucose 5.3 mmol/L'])
pdf = canvas.Canvas(str(out / 'scan.pdf'), pagesize=(775,290))
for n in [1,2]:
    pdf.drawImage(str(out / f'scan{n}.png'),0,0,775,290)
    pdf.showPage()
pdf.save()

def lab(filename, person):
    pdf = canvas.Canvas(str(out / filename), pagesize=(640,370))
    pdf.setFont('DejaVu',16)
    for i, label in enumerate(['ФИО: ' + person, 'Дата рождения: 01.01.1990', 'Паспорт 0000 000000',
                  'Биохимический анализ крови 13.03.2026', 'Глюкоза 5,4 ммоль/л (3,9-5,8)',
                  'СРБ <0,5 мг/л', 'Ферритин >120,7 нг/мл', 'Антитела отрицательно']):
        pdf.drawString(35,340-i*36,label)
    # Visible image with an unreadable text layer at the same position.
    pdf.setFillColorRGB(1,1,1)
    pdf.drawString(35,52,'Калий ??? ммоль/л')
    im = Image.new('RGB',(1100,90),'white')
    ImageDraw.Draw(im).text((0,0),'Калий 4,3 ммоль/л',fill='black',font=ImageFont.truetype(font,64))
    pdf.drawInlineImage(im,35,46,275,22.5)
    pdf.save()

lab('lab.pdf', 'Тестов Пример Макетович')
lab('other.pdf', 'Образцов Макет Примерович')
for name in ['error.pdf','error.heic','error.png']:
    (out / name).write_bytes(b'invalid')
