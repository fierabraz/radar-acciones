"""Genera un Excel descargable por empresa (tikr_vs_<ticker>.xlsx) con la comparación
TIKR vs. cifras oficiales. Diseño propio: no copia la plantilla del curso."""
import os
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.formatting.rule import FormulaRule
from openpyxl.utils import get_column_letter as L

AZUL = PatternFill('solid', fgColor='2952CC')
GRIS = PatternFill('solid', fgColor='F4F6FB')
ROJO_F = PatternFill('solid', fgColor='FDECEF')
VERDE_F = PatternFill('solid', fgColor='E8F6F0')
BL = Font(bold=True, color='FFFFFF')
B = Font(bold=True)
MUTED = Font(color='6B7280', italic=True)
LINEA = Border(top=Side(style='thin', color='E6E9F0'))
CLAVE = ('ventas', 'ebit', 'neta', 'bpa', 'cfo', 'capex', 'fcf')


def _difiere(m):
    tol = 0.011 if m.get('dec') else 1.5
    return any(a is not None and b is not None and abs(b - a) > tol for a, b in zip(m['meta'], m['tikr']))


def _importantes(emp):
    return [m for m in emp['metricas'] if m['id'] in CLAVE or _difiere(m)]


def _hoja(wb, emp):
    ws = wb.create_sheet('Comparación')
    anios = emp['anios']
    n = len(anios)
    ws['A1'] = f'{emp["nombre"]} ({emp["ticker"]}): cifras clave y las que no coinciden'
    ws['A1'].font = Font(bold=True, size=14)
    ws['A2'] = 'Millones de US$ (utilidad por acción en US$). Las celdas en azul son datos; diferencia y % son fórmulas. Rojo = no coincide (más de 1 millón, o 0,01 en por acción).'
    ws['A2'].font = MUTED
    r = 4
    hdr = ['Métrica', 'Fuente'] + anios + ['Fila en TIKR', 'Nota']
    for c, v in enumerate(hdr, 1):
        x = ws.cell(r, c, v); x.font = BL; x.fill = AZUL; x.alignment = Alignment(horizontal='center' if 2 < c <= 2 + n else 'left')
    r += 1
    c0, c1 = L(3), L(2 + n)
    for m in _importantes(emp):
        dec = m.get('dec', 0)
        fmt = '#,##0.00' if dec else '#,##0'
        tol = 0.011 if dec else 1.5
        ro, rt, rd, rp = r, r + 1, r + 2, r + 3
        ws.cell(ro, 1, m['nombre']).font = B
        ws.cell(ro, 2, 'Oficial'); ws.cell(rt, 2, 'TIKR'); ws.cell(rd, 2, 'Diferencia'); ws.cell(rp, 2, 'Diferencia %')
        for i in range(n):
            col = 3 + i; cl = L(col)
            for rr, v in ((ro, m['meta'][i]), (rt, m['tikr'][i])):
                x = ws.cell(rr, col, v); x.number_format = fmt; x.font = Font(color='1F4FBF')
            x = ws.cell(rd, col, f'=IF(OR({cl}{ro}="",{cl}{rt}=""),"",{cl}{rt}-{cl}{ro})'); x.number_format = '+' + fmt + ';-' + fmt + ';0'
            x = ws.cell(rp, col, f'=IF(OR({cl}{ro}="",{cl}{rt}="",{cl}{ro}=0),"",({cl}{rt}-{cl}{ro})/ABS({cl}{ro}))'); x.number_format = '+0.0%;-0.0%;0.0%'
        rng = f'{c0}{rd}:{c1}{rp}'
        ws.conditional_formatting.add(f'{c0}{rt}:{c1}{rt}', FormulaRule(formula=[f'AND(ISNUMBER({c0}{rd}),ABS({c0}{rd})>{tol})'], fill=ROJO_F, font=Font(color='C4314B', bold=True)))
        ws.conditional_formatting.add(rng, FormulaRule(formula=[f'AND(ISNUMBER({c0}${rd}),ABS({c0}${rd})>{tol})'], fill=ROJO_F, font=Font(color='C4314B')))
        ws.conditional_formatting.add(rng, FormulaRule(formula=[f'AND(ISNUMBER({c0}${rd}),ABS({c0}${rd})<={tol})'], fill=VERDE_F, font=Font(color='12805C')))
        ws.cell(ro, 3 + n, m['tikr_fila']).font = MUTED
        ws.cell(ro, 4 + n, m['nota']).alignment = Alignment(wrap_text=True, vertical='top')
        ws.merge_cells(start_row=ro, start_column=4 + n, end_row=rp, end_column=4 + n)
        for c in range(1, 5 + n):
            ws.cell(ro, c).border = LINEA
        for rr in (rd, rp):
            for c in range(2, 3 + n):
                ws.cell(rr, c).fill = GRIS
        r += 5
    ws.column_dimensions['A'].width = 30
    ws.column_dimensions['B'].width = 13
    for i in range(n):
        ws.column_dimensions[L(3 + i)].width = 11
    ws.column_dimensions[L(3 + n)].width = 26
    ws.column_dimensions[L(4 + n)].width = 70
    ws.freeze_panes = 'C5'


def _resumen(wb, emp):
    ws = wb.active
    ws.title = 'Resumen'
    ws['A1'] = f'TIKR vs. {emp["nombre"]} ({emp["ticker"]})'
    ws['A1'].font = Font(bold=True, size=16)
    ws['A2'] = 'Radar de acciones · revisado el 20 dic 2026 · lo oficial siempre manda'
    ws['A2'].font = MUTED
    ws['A4'] = 'En qué se equivoca TIKR'; ws['A4'].font = Font(bold=True, size=12)
    r = 5
    for i, (t, x) in enumerate(emp['errores'], 1):
        ws.cell(r, 1, f'{i}. {t}').font = B
        c = ws.cell(r, 2, x); c.alignment = Alignment(wrap_text=True, vertical='top')
        ws.cell(r, 1).alignment = Alignment(wrap_text=True, vertical='top')
        ws.row_dimensions[r].height = max(30, 15 * (len(x) // 95 + 1))
        r += 1
    r += 1
    for t, x in (('Lo que sí está bien', emp['ok_txt']),
                 ('Fuente oficial', f'{emp["fuente_txt"]} ({emp["fuente_oficial"]})')):
        ws.cell(r, 1, t).font = B
        c = ws.cell(r, 2, x); c.alignment = Alignment(wrap_text=True, vertical='top')
        ws.row_dimensions[r].height = max(18, 15 * (len(x) // 95 + 1))
        r += 1
    r += 1
    ws.cell(r, 1, 'Hojas').font = B
    ws.cell(r, 2, 'Comparación: ventas, EBIT, utilidad, utilidad por acción, flujo operativo, CapEx y FCF, más toda métrica donde TIKR no coincide. Diferencias en rojo.')
    ws.cell(r + 2, 1, 'Información educativa, no es asesoría financiera.').font = MUTED
    ws.column_dimensions['A'].width = 42
    ws.column_dimensions['B'].width = 110


def _estado(wb, emp, est):
    ws = wb.create_sheet('Estado de resultados TIKR')
    anios = est['anios']
    n = len(anios)
    ws['A1'] = f'{emp["nombre"]} ({emp["ticker"]}): estado de resultados completo según TIKR'
    ws['A1'].font = Font(bold=True, size=14)
    ws['A2'] = f'Millones de US$, tal como lo muestra TIKR (gastos en negativo). Fuente: {est["fuente"]}. La comparación con las cifras oficiales está en la hoja Comparación.'
    ws['A2'].font = MUTED
    for c, v in enumerate(['Income Statement | TIKR'] + anios, 1):
        x = ws.cell(4, c, v); x.font = BL; x.fill = PatternFill('solid', fgColor='2B2B2B')
        x.alignment = Alignment(horizontal='left' if c == 1 else 'right')
    r = 5
    for f in est['filas']:
        pct = f['tipo'] == 'p'
        x = ws.cell(r, 1, ('   ' if pct else '') + f['nombre'])
        x.font = Font(bold=f['total'], italic=pct)
        for i, v in enumerate(f['valores']):
            if v is None:
                continue
            c = ws.cell(r, 2 + i, v / 100 if pct else v)
            c.number_format = '0.0%;[Red](0.0%)' if pct else '#,##0;[Red](#,##0)'
            c.font = Font(bold=f['total'], italic=pct)
        if f['total']:
            for c in range(1, 2 + n):
                ws.cell(r, c).border = LINEA
        r += 1
    ws.column_dimensions['A'].width = 46
    for i in range(n):
        ws.column_dimensions[L(2 + i)].width = 11
    ws.freeze_panes = 'B5'


def generar(emp, ruta, est=None):
    wb = Workbook()
    _resumen(wb, emp)
    _hoja(wb, emp)
    if est:
        _estado(wb, emp, est)
    wb.save(ruta)
