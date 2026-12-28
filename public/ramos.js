// Classificação por ramo: usada na coleta (Node) e no navegador (consulta de CNPJ)
(function (raiz) {
'use strict';
const normaliza = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const RAMOS = [
  ['alimentacao', 'Alimentação', /aliment|merenda|refeic|marmit|lanche|\bpao\b|\bpaes\b|panific|padaria|\bbolos?\b|salgad|\bcarnes?\b|hortifr|bebida|agua mineral|coffee|buffet|\bcafe\b|cesta basica/],
  ['limpeza', 'Limpeza', /limpeza|higien|saneante|lavanderia|dedetiz|desinset|controle de pragas|\bfaxina/],
  ['construcao', 'Construção e pintura', /\bobras?\b|constru|reforma|pintura|pedreiro|alvenaria|paviment|material eletrico|materiais eletricos|\bhidraulic[ao]s?\b(?!.{0,20}estabiliz)|\bcimento|serralher|marcenar|esquadria|vidrac/],
  ['manutencao', 'Manutenção e reparos', /manutenc|reparo|conserto|ar.condicionado|refrigerac|eletricista|encanador|chaveiro/],
  ['informatica', 'Informática', /informatic|computador|notebook|software|impressora|toner|cartucho|\bsite\b|\binternet\b|sistema de gestao|\brede logica|cftv|camera/],
  ['grafica', 'Gráfica e comunicação', /grafic|impresso|banner|\bfaixas\b|adesiv|comunicacao visual|publicidade|fotograf|filmagem|carimbo|\bplacas\b/],
  ['transporte', 'Transporte e frete', /transporte|\bfretes?\b|fretamento|motorista|locacao de veiculo|\bonibus\b|mudanca|entregas?\b.*moto/],
  ['veiculos', 'Oficina e autopeças', /pneu|autopec|pecas automotivas|mecanic|lavagem de veiculo|lava.jato|borrachar|oleo lubrificante|funilaria|pecas.{0,40}veiculo/],
  ['eventos', 'Eventos e cultura', /evento|sonoriza|\bpalco|\btendas?\b|artistic|musical|\bshow|decorac|\bfestiv|festa|\bcultura(l|is)?\b|oficineir|arbitragem/],
  ['vestuario', 'Roupas e costura', /uniforme|vestuario|costura|confecc|camiset|\btecidos?\b|calcado|enxoval|cama, mesa|bordad/],
  ['jardinagem', 'Jardinagem e campo', /jardin|\bpoda|rocagem|paisagis|\bmudas\b|\bgrama|sementes|adubo|agricultura familiar|insumos agricolas/],
  ['escritorio', 'Papelaria e móveis', /papelaria|expediente|material escolar|materiais escolares|mobiliario|\bmoveis\b|cadeiras?\b|didatic/],
  ['saude', 'Saúde e bem-estar', /saude|medic(?!ao|oes)|hospital|odontolog|laborator|enferm|fisioterap|psicolog|exames|farmac|veterinar/],
  ['ensino', 'Aulas e cursos', /\bcursos?\b|treinament|capacitac|instrutor|palestr|professor|\baulas?\b/],
];
const NOMES_RAMOS = RAMOS.map(([id, nome]) => ({ id, nome }));

// Trechos que citam o órgão ou a finalidade, e não o que está sendo comprado
const RUIDO = /(secretarias?|fundo|departamento|superintendencia|ministerio|conselho)( municipal| municipais| estadual| de estado)*( d[aeo]s?)? [^,.;()\-]{0,60}|mao de obra|bens moveis|(para |a |na )+manutencao d[aeo]s? (\w+ )?(atividades|necessidades|demandas|acoes|servicos)/g;
// Atividades que o MEI não pode exercer (profissões regulamentadas, financeiras etc.)
const VEDADO = /leiloeir|realizacao de leilo|instituic\w+ (financeir|bancari)|seguradora|companhia de seguro|\bmedic[oa]s?\b.{0,30}(especiali|plantao|plantonist)|\bmedic[oa]s?\b(?!.{0,3}hospitalar)|\bseguro (total|veicular|do veiculo|de vida|patrimonial|predial|contra)|seguros privados|nutricionista|area de nutricao|radiologia|tecnicos em (gesso|imobiliza)|assisten(cia|te) social, com recurso|asistente social|veterinari|pediatra|acolhimento institucional|profissiona\w+ d[ae] (area d[ae] )?saude|servicos (d[ae] )?saude|exames|cirurgi|odontolog|psicolog|fisioterap|enfermag|laboratori\w+ de|servicos? (de )?(engenharia|advoca|contab|juridic)|empresa de engenharia|telefonia movel|servico movel pessoal|concessao de|instituicoes de ensino/;

// Vender produtos dessas áreas é permitido; a restrição é para prestar o serviço
const COMPRA = /aquisic(ao|oes)|para (o )?fornecimento de|^\W*fornecimento/;
const ehVedado = objeto => { const o = normaliza(objeto); return VEDADO.test(o) && !COMPRA.test(o); };

function ramosDe(objeto, itens) {
  const obj = normaliza(objeto).replace(RUIDO, ' ');
  const descr = (itens || []).map(i => normaliza(i.d));
  return RAMOS.filter(([, , re]) =>
    re.test(obj) || (descr.length > 0 && descr.filter(d => re.test(d)).length / descr.length >= 0.3)
  ).map(([id]) => id);
}

function cnpjValido(c) {
  if (!/^\d{14}$/.test(c) || /^(\d)\1+$/.test(c)) return false;
  const dig = n => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += c[i] * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return dig(12) === +c[12] && dig(13) === +c[13];
}

const api = { normaliza, NOMES_RAMOS, ramosDe, ehVedado, cnpjValido };
if (typeof module === 'object' && module.exports) module.exports = api; else raiz.Ramos = api;
})(typeof self === 'undefined' ? this : self);
