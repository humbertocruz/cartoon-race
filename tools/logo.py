# Gera as duas imagens do logo a partir da arte original: python3 tools/logo.py arte.webp
import sys
from PIL import Image, ImageDraw, ImageFilter
art = Image.open(sys.argv[1]).convert('RGB')
# abertura: arte inteira
art.resize((1344, 1008), Image.LANCZOS).save('public/logo-abertura.webp', quality=82, method=6)
# topo da tela: só o letreiro, recortado, com borda azul-escura
# contorno do letreiro, medido na arte com 2000 px de largura
letters = [(x * .896, y * .896) for x, y in [(238,480),(250,420),(300,300),(360,232),(450,205),(545,212),(584,268),(578,300),(660,288),(778,275),(798,186),(1082,144),(1098,185),(1078,236),(1130,240),(1200,208),(1282,212),(1308,193),(1442,180),(1478,215),(1480,262),(1424,448),(1520,440),(1648,416),(1668,450),(1594,512),(1545,632),(1592,622),(1550,736),(1244,768),(1218,792),(948,798),(942,826),(862,852),(704,852),(690,838),(640,842),(505,858),(442,978),(222,1002),(300,862),(382,700),(292,632),(378,596),(300,588),(248,540)]]
art = art.resize((1792, 1344), Image.LANCZOS)
m = Image.new('L', (art.width // 2, art.height // 2), 0)
ImageDraw.Draw(m).polygon([(x / 2, y / 2) for x, y in letters], fill=255)
wide = m.filter(ImageFilter.MaxFilter(17)).filter(ImageFilter.GaussianBlur(5)).point(lambda v: max(0, min(255, (v - 118) * 12))).resize(art.size, Image.LANCZOS)
m = m.resize(art.size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.5))
out = Image.new('RGB', art.size, (4, 4, 44)); out.paste(art, (0, 0), m); out.putalpha(wide)
out = out.crop(out.getbbox()); w = 600
out.resize((w, round(out.height * w / out.width)), Image.LANCZOS).save('public/logo.webp', quality=88, method=6)
