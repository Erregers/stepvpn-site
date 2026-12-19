"""Лист sheet.png из скриншотов docs/shots-site-app/: строки — ширина и тема, столбцы — сценарии."""
import os
from PIL import Image, ImageDraw
D = os.path.join(os.path.dirname(__file__), '..', 'docs', 'shots-site-app')
cols = [('1-tariffs', 'тарифы'), ('2-pay', 'оплата'), ('3-success', 'success'), ('4-expired', 'link_expired'), ('5-manage', 'manage')]
rows = [(w, t) for w in (320, 375, 390, 430, 1280) for t in ('light', 'dark')]
CW, CH, PAD, HEAD = 260, 560, 12, 34
sheet = Image.new('RGB', (PAD + len(cols) * (CW + PAD) + 150, HEAD + len(rows) * (CH + PAD + 22)), (40, 42, 48))
dr = ImageDraw.Draw(sheet)
for j, (_, name) in enumerate(cols):
    dr.text((150 + PAD + j * (CW + PAD), 10), name, fill=(230, 232, 236))
for i, (w, t) in enumerate(rows):
    y = HEAD + i * (CH + PAD + 22)
    dr.text((PAD, y + 4), f'{w} px, {"светлая" if t == "light" else "тёмная"}', fill=(230, 232, 236))
    for j, (k, _) in enumerate(cols):
        f = os.path.join(D, f'{w}-{t}-{k}.png')
        if not os.path.exists(f): continue
        im = Image.open(f).convert('RGB')
        s = CW / im.width
        im = im.resize((CW, max(1, int(im.height * s))))
        im = im.crop((0, 0, CW, min(CH, im.height)))
        sheet.paste(im, (150 + PAD + j * (CW + PAD), y))
sheet.save(os.path.join(D, 'sheet.png'))
print(sheet.size)
