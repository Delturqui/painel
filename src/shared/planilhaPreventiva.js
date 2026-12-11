// src/shared/planilhaPreventiva.js
// Monta a planilha de Manutenção Preventiva (ExcelJS) com formatação, fórmulas e meta editável.

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const SERVICOS = [
  { chave: 'wd', rotulo: 'WD-40' },
  { chave: 'limpa_contato', rotulo: 'Limpa Contato' },
  { chave: 'outros', rotulo: 'Outros' }
]

const COR = {
  azul: 'FF1F3A5F', azulClaro: 'FFDCE6F2', cinza: 'FFF2F2F2', borda: 'FFBFBFBF',
  verdeFundo: 'FFC6EFCE', verdeTexto: 'FF006100', amareloFundo: 'FFFFEB9C', amareloTexto: 'FF9C5700',
  vermelhoFundo: 'FFFFC7CE', vermelhoTexto: 'FF9C0006', entrada: 'FFFFF2CC'
}

const BORDA = { style: 'thin', color: { argb: COR.borda } }
const BORDAS = { top: BORDA, left: BORDA, bottom: BORDA, right: BORDA }

export function nomeDoMes(mes) { return MESES[(mes || 1) - 1] }

// Excel guarda a data sem fuso: ajusta para o horário local ficar correto na planilha
function paraExcel(iso) {
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
}

function estilizarCabecalho(row) {
  row.height = 24
  row.eachCell(cell => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COR.azul } }
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    cell.border = BORDAS
  })
}

function regraStatus(ws, ref) {
  ws.addConditionalFormatting({
    ref,
    rules: [
      { type: 'cellIs', operator: 'equal', formulae: ['"Feito"'], style: { font: { bold: true, color: { argb: COR.verdeTexto } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: COR.verdeFundo } } } },
      { type: 'cellIs', operator: 'equal', formulae: ['"Pendente"'], style: { font: { bold: true, color: { argb: COR.amareloTexto } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: COR.amareloFundo } } } }
    ]
  })
}

function configurarImpressao(ws, linhaTitulos) {
  ws.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } }
  if (linhaTitulos) ws.pageSetup.printTitlesRow = `${linhaTitulos}:${linhaTitulos}`
  ws.headerFooter = { oddFooter: '&LPainel de Manutenção&RPágina &P de &N' }
}

function titulo(ws, texto, subtitulo, ultimaColuna) {
  ws.mergeCells(`A1:${ultimaColuna}1`)
  const t = ws.getCell('A1')
  t.value = texto
  t.font = { bold: true, size: 16, color: { argb: COR.azul } }
  t.alignment = { vertical: 'middle' }
  ws.getRow(1).height = 28
  ws.mergeCells(`A2:${ultimaColuna}2`)
  const s = ws.getCell('A2')
  s.value = subtitulo
  s.font = { size: 11, color: { argb: 'FF595959' } }
}

// ---------- Abas de equipamentos ----------
function abaInterna(wb, lista, subtitulo) {
  const ws = wb.addWorksheet('Interna', { views: [{ state: 'frozen', ySplit: 4, showGridLines: false }] })
  ws.columns = [
    { width: 9 }, { width: 18 }, { width: 38 }, { width: 12 },
    { width: 11 }, { width: 15 }, { width: 11 }, { width: 18 }, { width: 45 }
  ]
  titulo(ws, 'Manutenção Preventiva – Interna', subtitulo, 'I')

  ws.getRow(4).values = ['Nº', 'ID Equipamento', 'Localização', 'Status', 'WD-40', 'Limpa Contato', 'Outros', 'Data/Hora', 'Observação']
  estilizarCabecalho(ws.getRow(4))

  lista.forEach((p, i) => {
    const prev = p.preventiva
    const servicos = prev?.servicos_realizados || []
    const row = ws.getRow(5 + i)
    row.values = [
      p.numero, p.identificador, p.localizacao || '', prev ? 'Feito' : 'Pendente',
      ...SERVICOS.map(s => (servicos.includes(s.chave) ? 'Sim' : '')),
      prev?.created_at ? paraExcel(prev.created_at) : null,
      prev?.observacao || ''
    ]
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      cell.border = BORDAS
      cell.alignment = { vertical: 'middle', horizontal: [1, 4, 5, 6, 7, 8].includes(col) ? 'center' : 'left', wrapText: col === 3 || col === 9 }
    })
    row.getCell(8).numFmt = 'dd/mm/yyyy hh:mm'
  })

  const ultima = Math.max(5, 4 + lista.length)
  ws.autoFilter = { from: 'A4', to: `I${ultima}` }
  regraStatus(ws, `D5:D${ultima}`)
  configurarImpressao(ws, 4)
  return { ws, ultima }
}

function abaExterna(wb, lista, subtitulo) {
  const ws = wb.addWorksheet('Externa', { views: [{ state: 'frozen', ySplit: 4, showGridLines: false }] })
  ws.columns = [{ width: 9 }, { width: 18 }, { width: 38 }, { width: 12 }, { width: 11 }, { width: 18 }, { width: 45 }]
  titulo(ws, 'Manutenção Preventiva – Externa', subtitulo, 'G')

  ws.getRow(4).values = ['Nº', 'ID Equipamento', 'Localização', 'Status', 'Foto', 'Data/Hora', 'Observação']
  estilizarCabecalho(ws.getRow(4))

  lista.forEach((p, i) => {
    const prev = p.preventiva
    const row = ws.getRow(5 + i)
    row.values = [
      p.numero, p.identificador, p.localizacao || '', prev ? 'Feito' : 'Pendente',
      prev?.foto_url ? 'Sim' : (prev ? 'Não' : ''),
      prev?.created_at ? paraExcel(prev.created_at) : null,
      prev?.observacao || ''
    ]
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      cell.border = BORDAS
      cell.alignment = { vertical: 'middle', horizontal: [1, 4, 5, 6].includes(col) ? 'center' : 'left', wrapText: col === 3 || col === 7 }
    })
    row.getCell(6).numFmt = 'dd/mm/yyyy hh:mm'
  })

  const ultima = Math.max(5, 4 + lista.length)
  ws.autoFilter = { from: 'A4', to: `G${ultima}` }
  regraStatus(ws, `D5:D${ultima}`)
  configurarImpressao(ws, 4)
  return { ws, ultima }
}

// ---------- Aba Resumo ----------
function abaResumo(wb, { cidadeNome, semana, mes, ano, interna, externa }, ultimaInterna, ultimaExterna) {
  const ws = wb.addWorksheet('Resumo', { views: [{ showGridLines: false }] })
  ws.columns = [{ width: 34 }, { width: 16 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 20 }]

  ws.mergeCells('A1:F1')
  const t = ws.getCell('A1')
  t.value = 'Relatório de Manutenção Preventiva'
  t.font = { bold: true, size: 18, color: { argb: COR.azul } }
  ws.getRow(1).height = 30

  const info = [
    ['Cidade', cidadeNome],
    ['Período', `Semana ${semana} · ${nomeDoMes(mes)}/${ano}`],
    ['Gerado em', paraExcel(new Date().toISOString())]
  ]
  info.forEach(([k, v], i) => {
    const r = 3 + i
    ws.getCell(`A${r}`).value = k
    ws.getCell(`A${r}`).font = { bold: true }
    ws.getCell(`B${r}`).value = v
    ws.mergeCells(`B${r}:D${r}`)
    ws.getCell(`B${r}`).alignment = { horizontal: 'left' }
  })
  ws.getCell('B5').numFmt = 'dd/mm/yyyy hh:mm'

  // Parâmetro editável
  ws.getCell('A6').value = 'Meta de conclusão'
  ws.getCell('A6').font = { bold: true }
  ws.getCell('B6').value = 1
  ws.getCell('B6').numFmt = '0%'
  ws.getCell('B6').font = { bold: true, color: { argb: 'FF0000FF' } }
  ws.getCell('B6').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COR.entrada } }
  ws.getCell('B6').border = BORDAS
  ws.getCell('B6').alignment = { horizontal: 'center' }
  ws.mergeCells('C6:F6')
  ws.getCell('C6').value = '← parâmetro: altere este valor e a coluna "Situação" se atualiza'
  ws.getCell('C6').font = { italic: true, size: 9, color: { argb: 'FF7F7F7F' } }

  // Quadro principal
  ws.getRow(8).values = ['Tipo', 'Equipamentos', 'Feitos', 'Pendentes', '% Concluído', 'Situação']
  estilizarCabecalho(ws.getRow(8))

  const total = (l) => l.length
  const feitos = (l) => l.filter(p => p.preventiva).length
  const linhas = [
    { r: 9, nome: 'Interna', aba: 'Interna', ult: ultimaInterna, n: total(interna), f: feitos(interna) },
    { r: 10, nome: 'Externa', aba: 'Externa', ult: ultimaExterna, n: total(externa), f: feitos(externa) }
  ]
  linhas.forEach(({ r, nome, aba, ult, n, f }) => {
    ws.getCell(`A${r}`).value = nome
    ws.getCell(`B${r}`).value = { formula: `COUNTA(${aba}!A5:A${ult})`, result: n }
    ws.getCell(`C${r}`).value = { formula: `COUNTIF(${aba}!D5:D${ult},"Feito")`, result: f }
    ws.getCell(`D${r}`).value = { formula: `B${r}-C${r}`, result: n - f }
    ws.getCell(`E${r}`).value = { formula: `IF(B${r}=0,0,C${r}/B${r})`, result: n ? f / n : 0 }
    ws.getCell(`F${r}`).value = { formula: `IF(B${r}=0,"—",IF(E${r}>=$B$6,"Meta atingida","Abaixo da meta"))`, result: !n ? '—' : (f / n >= 1 ? 'Meta atingida' : 'Abaixo da meta') }
  })
  const nT = total(interna) + total(externa), fT = feitos(interna) + feitos(externa)
  ws.getCell('A11').value = 'Total'
  ws.getCell('B11').value = { formula: 'B9+B10', result: nT }
  ws.getCell('C11').value = { formula: 'C9+C10', result: fT }
  ws.getCell('D11').value = { formula: 'B11-C11', result: nT - fT }
  ws.getCell('E11').value = { formula: 'IF(B11=0,0,C11/B11)', result: nT ? fT / nT : 0 }
  ws.getCell('F11').value = { formula: 'IF(B11=0,"—",IF(E11>=$B$6,"Meta atingida","Abaixo da meta"))', result: !nT ? '—' : (fT / nT >= 1 ? 'Meta atingida' : 'Abaixo da meta') }

  for (let r = 9; r <= 11; r++) {
    for (let c = 1; c <= 6; c++) {
      const cell = ws.getCell(r, c)
      cell.border = BORDAS
      cell.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'center' }
      if (r === 11) { cell.font = { bold: true }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COR.azulClaro } } }
    }
    ws.getCell(r, 5).numFmt = '0%'
  }
  ws.addConditionalFormatting({
    ref: 'F9:F11',
    rules: [
      { type: 'cellIs', operator: 'equal', formulae: ['"Meta atingida"'], style: { font: { bold: true, color: { argb: COR.verdeTexto } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: COR.verdeFundo } } } },
      { type: 'cellIs', operator: 'equal', formulae: ['"Abaixo da meta"'], style: { font: { bold: true, color: { argb: COR.vermelhoTexto } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: COR.vermelhoFundo } } } }
    ]
  })
  ws.addConditionalFormatting({
    ref: 'E9:E11',
    rules: [{ type: 'dataBar', cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 1 }], color: { argb: 'FF63BE7B' } }]
  })

  // Serviços (Interna)
  ws.getRow(13).values = ['Serviços realizados (Interna)', 'Quantidade', '% dos feitos']
  estilizarCabecalho(ws.getRow(13))
  ws.getCell('A13').alignment = { vertical: 'middle', horizontal: 'left' }
  const colServ = ['E', 'F', 'G']
  SERVICOS.forEach((s, i) => {
    const r = 14 + i
    const q = interna.filter(p => (p.preventiva?.servicos_realizados || []).includes(s.chave)).length
    ws.getCell(`A${r}`).value = s.rotulo
    ws.getCell(`B${r}`).value = { formula: `COUNTIF(Interna!${colServ[i]}5:${colServ[i]}${ultimaInterna},"Sim")`, result: q }
    ws.getCell(`C${r}`).value = { formula: `IF($C$9=0,0,B${r}/$C$9)`, result: feitos(interna) ? q / feitos(interna) : 0 }
    ws.getCell(`C${r}`).numFmt = '0%'
    for (let c = 1; c <= 3; c++) { ws.getCell(r, c).border = BORDAS; ws.getCell(r, c).alignment = { horizontal: c === 1 ? 'left' : 'center' } }
  })

  // Fotos (Externa)
  ws.getRow(18).values = ['Registro fotográfico (Externa)', 'Quantidade', '% dos feitos']
  estilizarCabecalho(ws.getRow(18))
  ws.getCell('A18').alignment = { vertical: 'middle', horizontal: 'left' }
  const fotos = externa.filter(p => p.preventiva?.foto_url).length
  ws.getCell('A19').value = 'Com foto'
  ws.getCell('B19').value = { formula: `COUNTIF(Externa!E5:E${ultimaExterna},"Sim")`, result: fotos }
  ws.getCell('C19').value = { formula: 'IF($C$10=0,0,B19/$C$10)', result: feitos(externa) ? fotos / feitos(externa) : 0 }
  ws.getCell('C19').numFmt = '0%'
  for (let c = 1; c <= 3; c++) { ws.getCell(19, c).border = BORDAS; ws.getCell(19, c).alignment = { horizontal: c === 1 ? 'left' : 'center' } }

  configurarImpressao(ws)
  return ws
}

// ---------- Principal ----------
export function construirWorkbook(ExcelJS, dados) {
  const { cidadeNome, semana, mes, ano, interna, externa } = dados
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Painel de Manutenção'
  wb.created = new Date()

  const subtitulo = `${cidadeNome} · Semana ${semana} · ${nomeDoMes(mes)}/${ano}`
  const ultimaI = Math.max(5, 4 + interna.length)
  const ultimaE = Math.max(5, 4 + externa.length)
  abaResumo(wb, dados, ultimaI, ultimaE) // criada primeiro para ser a 1ª aba
  abaInterna(wb, interna, subtitulo)
  abaExterna(wb, externa, subtitulo)
  wb.views = [{ activeTab: 0 }]
  return wb
}

export function nomeDoArquivo({ cidadeNome, semana, mes, ano }) {
  const limpo = (cidadeNome || 'Cidade').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '')
  return `Preventiva_${limpo}_${ano}-${String(mes).padStart(2, '0')}_Sem${semana}.xlsx`
}
