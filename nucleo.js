// Coleta as licitações no PNCP e monta os dados que o site lê
const fs = require('fs');
const path = require('path');
const { normaliza, NOMES_RAMOS, ramosDe, ehVedado } = require('./public/ramos.js');

const UF = 'GO';
const TAM_PAGINA = 50;
const PASTA_DADOS = path.join(__dirname, 'dados');
const ARQUIVO = path.join(PASTA_DADOS, 'licitacoes.json');
const LEILOES = new Set([1, 13]);

const espera = ms => new Promise(r => setTimeout(r, ms));


// ---------- estado ----------
let base = { atualizadoEm: null, completo: false, lista: [], itens: {} };
let progresso = { rodando: false, etapa: '', feito: 0, total: 0, erro: null };
try { base = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8')); } catch { /* primeira execução */ }

function salva() {
  fs.mkdirSync(PASTA_DADOS, { recursive: true });
  const tmp = ARQUIVO + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(base));
  fs.renameSync(tmp, ARQUIVO);
}

// ---------- coleta no PNCP ----------
let pausaAte = 0; // pausa geral quando o PNCP responde 429
async function pega(url, tentativas = 7) {
  let ultimo;
  for (let t = 0; t < tentativas; t++) {
    while (Date.now() < pausaAte) await espera(Math.min(1000, pausaAte - Date.now()) + 10);
    try {
      const r = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
      if (r.status === 429) {
        const pedido = Number(r.headers.get('retry-after')) * 1000;
        pausaAte = Math.max(pausaAte, Date.now() + (pedido || Math.min(60000, 8000 * (t + 1))));
        ultimo = new Error('O PNCP limitou as consultas (429)');
        continue;
      }
      if (r.status === 204) return null;
      if (r.status === 404) return null;
      if (!r.ok) throw new Error('PNCP respondeu ' + r.status);
      return await r.json();
    } catch (e) {
      ultimo = e;
      await espera(1500 * (t + 1));
    }
  }
  throw ultimo;
}

async function emParalelo(fila, n, fn) {
  const pendentes = [...fila];
  await Promise.all(Array.from({ length: n }, async () => {
    while (pendentes.length) await fn(pendentes.shift());
  }));
}

function resume(x) {
  const o = x.orgaoEntidade || {}, u = x.unidadeOrgao || {};
  return {
    id: x.numeroControlePNCP, cnpj: o.cnpj, ano: x.anoCompra, seq: x.sequencialCompra,
    objeto: (x.objetoCompra || '').trim(), info: (x.informacaoComplementar || '').trim(),
    orgao: o.razaoSocial || '', unidade: u.nomeUnidade || '', cidade: u.municipioNome || '',
    modalidadeId: x.modalidadeId, modalidade: x.modalidadeNome || '',
    valor: x.valorTotalEstimado || null, inicio: x.dataAberturaProposta, fim: x.dataEncerramentoProposta,
    publicado: x.dataPublicacaoPncp, versao: x.dataAtualizacaoGlobal || x.dataAtualizacao,
    numero: x.numeroCompra, processo: x.processo, situacao: x.situacaoCompraId,
    link: /^https?:\/\//i.test(x.linkSistemaOrigem || '') ? x.linkSistemaOrigem : null,
  };
}

async function buscaItens(l) {
  const itens = [];
  for (let p = 1; p <= 10; p++) {
    const r = await pega(`https://pncp.gov.br/api/pncp/v1/orgaos/${l.cnpj}/compras/${l.ano}/${l.seq}/itens?pagina=${p}&tamanhoPagina=500`, 5);
    if (!Array.isArray(r) || !r.length) break;
    for (const i of r) itens.push({
      n: i.numeroItem, d: i.descricao || '', q: i.quantidade, u: (i.unidadeMedida || '').trim(),
      vu: i.valorUnitarioEstimado || null, vt: i.valorTotal || null, b: i.tipoBeneficio, s: i.situacaoCompraItem,
    });
    if (r.length < 500) break;
  }
  return itens;
}

async function atualiza() {
  if (progresso.rodando) return;
  progresso = { rodando: true, etapa: 'licitacoes', feito: 0, total: 0, erro: null };
  try {
    const limite = new Date(); limite.setFullYear(limite.getFullYear() + 5);
    const dataFinal = limite.toISOString().slice(0, 10).replace(/-/g, '');
    const url = p => `https://pncp.gov.br/api/consulta/v1/contratacoes/proposta?dataFinal=${dataFinal}&uf=${UF}&pagina=${p}&tamanhoPagina=${TAM_PAGINA}`;
    const novas = new Map();
    const primeiraCarga = !base.completo;
    const guarda = r => {
      for (const x of (r && r.data) || []) {
        if (x.situacaoCompraId !== 1 || LEILOES.has(x.modalidadeId)) continue;
        const l = resume(x);
        novas.set(l.id, l);
      }
      progresso.feito++;
      if (primeiraCarga) base.lista = [...novas.values()]; // mostra resultados parciais
    };
    const p1 = await pega(url(1));
    if (!p1) throw new Error('O PNCP não devolveu licitações');
    progresso.total = p1.totalPaginas || 1;
    guarda(p1);
    const paginas = Array.from({ length: progresso.total - 1 }, (_, i) => i + 2);
    await emParalelo(paginas, 2, async p => { guarda(await pega(url(p))); await espera(400); });
    base.lista = [...novas.values()];

    progresso.etapa = 'itens'; progresso.feito = 0;
    const faltam = base.lista.filter(l => !base.itens[l.id] || base.itens[l.id].versao !== l.versao);
    progresso.total = faltam.length;
    let falhas = 0;
    await emParalelo(faltam, 3, async l => {
      try { base.itens[l.id] = { versao: l.versao, itens: await buscaItens(l) }; }
      catch { falhas++; }
      progresso.feito++;
    });
    for (const id of Object.keys(base.itens)) if (!novas.has(id)) delete base.itens[id];
    base.completo = true;
    base.atualizadoEm = new Date().toISOString();
    if (falhas > faltam.length * 0.1 && falhas > 5) throw new Error(`o PNCP não devolveu os itens de ${falhas} licitações`);
    if (falhas) progresso.erro = `Não foi possível ler os itens de ${falhas} licitações. A próxima atualização tenta de novo.`;
    salva();
  } catch (e) {
    progresso.erro = 'A atualização parou: ' + e.message + '.';
    console.error(e);
  } finally {
    progresso.rodando = false;
  }
}

// ---------- visão para o site ----------
// Teto anual de faturamento do MEI: LC 123/2006, com a LC 238/2026
function limiteMei() {
  const ano = Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'America/Sao_Paulo' }).format(new Date()));
  return ano <= 2026 ? 81000 : ano === 2027 ? 110000 : 140000;
}

function visao() {
  const agora = Date.now(), limite = limiteMei();
  return base.lista.filter(l => l.fim && Date.parse(l.fim + '-03:00') > agora).map(l => {
    const itens = base.itens[l.id] ? base.itens[l.id].itens : null;
    const abertos = itens && itens.filter(i => i.s === 1);
    const cred = l.modalidadeId === 12; // credenciamento segue aberto mesmo com itens homologados
    const exclusivos = abertos ? abertos.filter(i => i.b === 1).length : 0;
    const cotas = abertos ? abertos.filter(i => i.b === 3).length : 0;
    const simbolico = l.valor !== null && l.valor < (cred ? 1000 : 100);
    const cabe = !!l.valor && !simbolico && l.valor <= limite;
    const vedado = ehVedado(l.objeto);
    return {
      ...l, valor: simbolico ? null : l.valor, versao: undefined, situacao: undefined,
      nItens: itens ? itens.length : null,
      // todos os itens já têm resultado ou foram cancelados
      encerrada: !!(itens && itens.length && !itens.some(i => i.s === 1 || (cred && i.s === 2))),
      exclusivos, cotas, cabe, vedado, mei: !vedado && (exclusivos > 0 || cotas > 0 || cabe),
      abertos: abertos ? abertos.length : null,
      ramos: ramosDe(l.objeto, itens),
    };
  });
}

// ---------- arquivos que o site lê ----------
const chave = l => `${l.cnpj}-${l.ano}-${l.seq}`;
const principal = () => ({ atualizadoEm: base.atualizadoEm, completo: base.completo, progresso, limiteMei: limiteMei(), ramos: NOMES_RAMOS, lista: visao() });
const itensDe = l => base.itens[l.id] ? base.itens[l.id].itens : [];
// Palavras de cada licitação e de seus itens, sem repetição
const indiceBusca = () => Object.fromEntries(base.lista.map(l => [l.id, [...new Set(
  normaliza([l.objeto, l.info, l.orgao, l.unidade, l.cidade, l.numero, ...itensDe(l).map(i => i.d)].join(' ')).split(/[^a-z0-9]+/).filter(p => p.length > 1)
)].join(' ')]));

module.exports = { atualiza, chave, principal, itensDe, indiceBusca, base: () => base, progresso: () => progresso };
