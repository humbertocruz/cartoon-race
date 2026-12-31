# Gera as duas imagens do logo a partir da arte original: python3 tools/logo.py arte.webp
import sys
from PIL import Image, ImageDraw, ImageFilter
art = Image.open(sys.argv[1]).convert('RGB')
# abertura: arte inteira
art.resize((1344, 1008), Image.LANCZOS).save('public/logo-abertura.webp', quality=82, method=6)
# topo da tela: só o letreiro, recortado, com borda azul-escura
# contorno do letreiro, medido na arte com 2000 px de largura
letters = [(x * .896, y * .896) for x, y in [(240,520),(262,395),(330,270),(420,212),(500,202),(558,220),(590,268),(582,312),(640,296),(695,312),(705,300),(782,284),(784,192),(1086,146),(1094,170),(1056,240),(1098,252),(1180,212),(1240,210),(1284,234),(1290,202),(1420,182),(1466,204),(1478,250),(1424,446),(1562,430),(1944,382),(1886,478),(1940,498),(1866,591),(1810,714),(1724,750),(1384,742),(1161,786),(949,828),(820,833),(698,848),(694,950),(625,966),(525,866),(441,984),(219,1000),(371,714),(236,626),(300,602),(258,575)]]
art = art.resize((1792, 1344), Image.LANCZOS)
m = Image.new('L', (art.width // 2, art.height // 2), 0)
ImageDraw.Draw(m).polygon([(x / 2, y / 2) for x, y in letters], fill=255)
wide = m.filter(ImageFilter.MaxFilter(17)).filter(ImageFilter.GaussianBlur(5)).point(lambda v: max(0, min(255, (v - 118) * 12))).resize(art.size, Image.LANCZOS)
m = m.resize(art.size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.5))
out = Image.new('RGB', art.size, (4, 4, 44)); out.paste(art, (0, 0), m); out.putalpha(wide)
out = out.crop(out.getbbox()); w = 600
out.resize((w, round(out.height * w / out.width)), Image.LANCZOS).save('public/logo.webp', quality=88, method=6)
