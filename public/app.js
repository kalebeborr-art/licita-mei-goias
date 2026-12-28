'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reais = v => v == null ? null : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = n => n.toLocaleString('pt-BR');
const TZ = 'America/Sao_Paulo';
const data = s => new Date(s + '-03:00'); // o PNCP informa horário de Brasília
const quando = s => data(s).toLocaleString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const diaNum = d => Date.parse(d.toLocaleDateString('sv-SE', { timeZone: TZ })) / 864e5;
const diasAte = s => diaNum(data(s)) - diaNum(new Date());
const plural = (n, um, varios) => `${num(n)} ${n === 1 ? um : varios}`;
const linkPncp = l => `https://pncp.gov.br/app/editais/${l.cnpj}/${l.ano}/${l.seq}`;

const guarda = { le(k, p) { try { return JSON.parse(localStorage.getItem(k)) ?? p; } catch { return p; } }, poe(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } } };
let dados = { lista: [], ramos: [], limiteMei: 81000 };
let salvas = new Set(guarda.le('salvas', []));
let aba = 'mei', visiveis = 30, achados = null, buscaSeq = 0;
const ramosSel = new Set(guarda.le('ramos', []));

const naAba = l => aba === 'salvas' ? salvas.has(l.id) : !l.encerrada && (aba === 'todas' || l.mei);

function filtra(ignoraRamo) {
  const cidade = $('#cidade').value, prazo = $('#prazo').value, mod = $('#modalidade').value, exc = $('#exclusiva').checked;
  return dados.lista.filter(l => naAba(l) && data(l.fim) > new Date()
    && (!cidade || l.cidade === cidade) && (!mod || l.modalidade === mod) && (!exc || l.exclusivos)
    && (!prazo || diasAte(l.fim) <= +prazo) && (!achados || achados.has(l.id))
    && (ignoraRamo || !ramosSel.size || (l.ramos.length ? l.ramos : ['outros']).some(r => ramosSel.has(r))));
}
const ORDENS = {
  fim: (a, b) => a.fim.localeCompare(b.fim),
  novas: (a, b) => (b.publicado || '').localeCompare(a.publicado || ''),
  menor: (a, b) => (a.valor ?? Infinity) - (b.valor ?? Infinity) || 0,
  maior: (a, b) => (b.valor ?? -1) - (a.valor ?? -1),
};

function selos(l) {
  const s = [];
  if (l.encerrada) s.push('<span class="selo alerta">Já tem resultado</span>');
  if (l.exclusivos) s.push(`<span class="selo bom">${l.exclusivos === l.abertos ? 'Exclusiva para ME/EPP' : plural(l.exclusivos, 'item exclusivo', 'itens exclusivos') + ' para ME/EPP'}</span>`);
  if (l.cotas) s.push('<span class="selo bom">Cota para ME/EPP</span>');
  if (l.cabe) s.push('<span class="selo bom">Dentro do teto do MEI</span>');
  if (l.vedado) s.push('<span class="selo alerta">Atividade pode ser vedada ao MEI</span>');
  s.push(`<span class="selo">${esc(l.modalidade.replace(' - ', ' '))}</span>`);
  return `<div class="selos">${s.join('')}</div>`;
}
function prazo(l) {
  const d = diasAte(l.fim), hora = data(l.fim).toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
  if (d <= 0) return `<div class="prazo logo">fecha<strong>hoje</strong>às ${hora}</div>`;
  if (d === 1) return `<div class="prazo logo">fecha<strong>amanhã</strong>às ${hora}</div>`;
  return `<div class="prazo">fecha em<strong>${num(d)}</strong>dias</div>`;
}
const valor = l => l.valor ? `<span class="valor">${reais(l.valor)}</span>` : '<span class="valor sem">Valor no edital</span>';
const botaoSalvar = l => `<button class="salvar" data-salvar="${esc(l.id)}" aria-pressed="${salvas.has(l.id)}">${salvas.has(l.id) ? '✓ Salva' : 'Salvar'}</button>`;

function desenha() {
  const r = filtra().sort(ORDENS[$('#ordem').value]);
  $('#contagem').textContent = plural(r.length, 'licitação', 'licitações');
  $('#lista').innerHTML = r.slice(0, visiveis).map(l => `<li class="item">${prazo(l)}
    <div><button class="titulo" data-abrir="${esc(l.id)}">${esc(l.objeto)}</button>
    <p class="meta">${esc(l.cidade)} · ${esc(l.orgao)}</p>${selos(l)}</div>
    <div class="lado">${valor(l)}${botaoSalvar(l)}</div></li>`).join('')
    || `<li class="vazio">${dados.lista.length ? (aba === 'salvas' && !salvas.size ? 'Você ainda não salvou nenhuma licitação. Toque em “Salvar” nas que interessam.' : 'Nenhuma licitação com esses filtros.<br><button class="botao claro" data-limpar>Limpar filtros</button>') : 'As licitações aparecem aqui assim que o PNCP responder.'}</li>`;
  $('#mais').hidden = r.length <= visiveis;

  const semRamo = filtra(true), n = {};
  semRamo.forEach(l => (l.ramos.length ? l.ramos : ['outros']).forEach(x => n[x] = (n[x] || 0) + 1));
  const foco = document.activeElement?.dataset?.ramo;
  $('#ramos').innerHTML = [...dados.ramos, { id: 'outros', nome: 'Outros' }].map(x => `<label class="marcar"><input type="checkbox" data-ramo="${x.id}" ${ramosSel.has(x.id) ? 'checked' : ''}>${esc(x.nome)}<span>${n[x.id] || 0}</span></label>`).join('');
  if (foco) $(`[data-ramo="${foco}"]`)?.focus();

  const vivas = dados.lista.filter(l => !l.encerrada);
  const cont = { mei: vivas.filter(l => l.mei).length, todas: vivas.length, salvas: dados.lista.filter(l => salvas.has(l.id)).length };
  $$('.abas button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.aba === aba); b.querySelector('b').textContent = num(cont[b.dataset.aba]); });
  $('#explica').textContent = {
    mei: `Licitações com itens exclusivos ou cota para micro e pequenas empresas (o MEI entra nesse grupo), ou com valor total de até ${reais(dados.limiteMei).replace(',00', '')}, o teto anual do MEI. Atividades que parecem vedadas ao MEI ficam só em “Todas”.`,
    todas: 'Todas as licitações de Goiás com proposta aberta no PNCP, menos leilões e as que já têm resultado.',
    salvas: 'As licitações que você salvou neste navegador. Elas saem da lista quando o prazo termina.',
  }[aba];
  const semana = vivas.filter(l => l.mei && diasAte(l.fim) <= 7).length;
  if (dados.lista.length) $('#resumo').textContent = `${plural(cont.mei, 'oportunidade', 'oportunidades')} para MEI hoje, e ${plural(semana, 'fecha', 'fecham')} nos próximos 7 dias.` + (dados.atualizadoEm ? ` Atualizado em ${new Date(dados.atualizadoEm).toLocaleString('pt-BR', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' })}.` : '');
}

function opcoes(sel, valores) {
  const atual = sel.value;
  sel.length = 1;
  valores.forEach(v => sel.add(new Option(v, v)));
  sel.value = valores.includes(atual) ? atual : '';
}
let relogio;
async function carrega() {
  clearTimeout(relogio);
  const av = $('#aviso');
  let p = null;
  try {
    const r = await fetch('dados/licitacoes.json', { cache: 'no-cache' });
    if (!r.ok) throw 0;
    dados = await r.json(); p = dados.progresso;
    const ordena = f => [...new Set(dados.lista.map(f).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    opcoes($('#cidade'), ordena(l => l.cidade)); opcoes($('#modalidade'), ordena(l => l.modalidade));
    av.hidden = !p.rodando && !p.erro;
    av.textContent = p.rodando
      ? (p.etapa === 'itens' ? `Lendo os itens de cada licitação: ${num(p.feito)} de ${num(p.total)}.` : `Buscando licitações no PNCP: página ${p.feito} de ${p.total || '…'}.`) + (dados.completo ? '' : ' A primeira busca leva alguns minutos, e a lista cresce sozinha.')
      : p.erro || '';
    const horas = (Date.now() - Date.parse(dados.atualizadoEm)) / 36e5;
    if (!p.rodando && horas > 24) { av.hidden = false; av.textContent = `A lista não é atualizada há ${Math.floor(horas / 24) || 1} dia(s). Confira no PNCP se há licitações mais novas.`; }
    $('#atualizar').hidden = !dados.local;
    desenha();
  } catch {
    av.hidden = false; av.textContent = 'Não foi possível carregar as licitações. Verifique sua conexão e recarregue a página.';
  }
  $('#atualizar').disabled = !!p?.rodando;
  relogio = setTimeout(carrega, p?.rodando ? 6000 : 300000);
}

let itensSeq = 0;
async function abre(id) {
  const l = dados.lista.find(x => x.id === id); if (!l) return;
  const seq = ++itensSeq;
  const texto = `Licitação em ${l.cidade}/GO: ${l.objeto.slice(0, 300)}\nPropostas até ${quando(l.fim)}\n${linkPncp(l)}`;
  $('#d-corpo').innerHTML = `<div class="d-topo"><h2 id="d-titulo">${esc(l.objeto)}</h2><button class="botao claro" data-fechar>Fechar</button></div>${selos(l)}
    <dl><div><dt>Propostas até</dt><dd>${quando(l.fim)}</dd></div><div><dt>Valor estimado</dt><dd>${l.valor ? reais(l.valor) : 'Consulte o edital'}</dd></div>
    <div><dt>Órgão</dt><dd>${esc(l.orgao)}</dd></div><div><dt>Cidade</dt><dd>${esc(l.cidade)}</dd></div>
    <div><dt>Unidade compradora</dt><dd>${esc(l.unidade)}</dd></div><div><dt>Número e processo</dt><dd>${esc(l.numero)} · ${esc(l.processo)}</dd></div></dl>
    ${l.info && l.info !== l.objeto ? `<p class="meta">${esc(l.info)}</p>` : ''}
    <div class="acoes"><a class="botao" href="${linkPncp(l)}" target="_blank" rel="noopener">Ver edital no PNCP</a>
    ${l.link ? `<a class="botao claro" href="${esc(l.link)}" target="_blank" rel="noopener noreferrer">Sistema da disputa</a>` : ''}
    <a class="botao claro" href="https://wa.me/?text=${encodeURIComponent(texto)}" target="_blank" rel="noopener">Enviar por WhatsApp</a></div>
    <h3>Itens</h3><div id="d-itens"><p class="meta">Carregando itens…</p></div>`;
  $('#detalhe').showModal(); $('#detalhe').scrollTop = 0;
  let html;
  try {
    const r = await fetch(`dados/itens/${l.cnpj}-${l.ano}-${l.seq}.json`);
    if (!r.ok) throw 0;
    const it = await r.json();
    const BEN = { 1: 'Exclusivo ME/EPP', 2: 'Subcontratação ME/EPP', 3: 'Cota ME/EPP' }, SIT = { 2: 'Homologado', 3: 'Cancelado', 4: 'Deserto', 5: 'Fracassado' };
    html = it.length ? `<div class="rola"><table><thead><tr><th>Item</th><th>Descrição</th><th class="num">Quantidade</th><th class="num">Preço unitário</th><th class="num">Total</th></tr></thead><tbody>${it.slice(0, 200).map(i => `<tr><td>${i.n}</td><td>${esc(i.d)}${BEN[i.b] ? ` <span class="selo bom">${BEN[i.b]}</span>` : ''}${SIT[i.s] ? ` <span class="selo">${SIT[i.s]}</span>` : ''}</td><td class="num">${num(i.q ?? 0)} ${esc(i.u)}</td><td class="num">${reais(i.vu) ?? 'Não informado'}</td><td class="num">${reais(i.vt) ?? 'Não informado'}</td></tr>`).join('')}</tbody></table></div>${it.length > 200 ? `<p class="meta">Mostrando 200 de ${num(it.length)} itens. A lista completa está no PNCP.</p>` : ''}` : '<p class="meta">O órgão não informou os itens no PNCP. Consulte o edital.</p>';
  } catch { html = '<p class="meta">Não foi possível carregar os itens. Veja a lista no PNCP.</p>'; }
  if (seq === itensSeq) $('#d-itens').innerHTML = html;
}

function limpa() {
  $('#filtros').reset();
}
const refaz = () => { visiveis = 30; desenha(); };

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.aba) { aba = b.dataset.aba; refaz(); }
  else if (b.dataset.abrir) abre(b.dataset.abrir);
  else if ('fechar' in b.dataset) $('#detalhe').close();
  else if ('limpar' in b.dataset) limpa();
  else if (b.dataset.salvar) {
    const id = b.dataset.salvar; salvas.has(id) ? salvas.delete(id) : salvas.add(id);
    guarda.poe('salvas', [...salvas]); desenha();
    $(`[data-salvar="${CSS.escape(id)}"]`)?.focus();
  }
});
$('#detalhe').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
$('#mais').onclick = () => { visiveis += 30; desenha(); };
$('#ordem').onchange = refaz;
$('#filtros').addEventListener('submit', e => e.preventDefault());
$('#filtros').addEventListener('change', e => {
  const r = e.target.dataset.ramo;
  if (r) { e.target.checked ? ramosSel.add(r) : ramosSel.delete(r); guarda.poe('ramos', [...ramosSel]); }
  if (e.target.id !== 'q') refaz();
});
$('#filtros').addEventListener('reset', () => setTimeout(() => { buscaSeq++; achados = null; ramosSel.clear(); guarda.poe('ramos', []); refaz(); }));
let espera, indice = null, indiceDe = null;
async function carregaIndice() {
  if (!indice || indiceDe !== dados.atualizadoEm) {
    const r = await fetch('dados/busca.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('busca');
    indice = await r.json(); indiceDe = dados.atualizadoEm;
  }
  return indice;
}
async function consultaCnpj(c) {
  if (!Ramos.cnpjValido(c)) throw new Error('Esse CNPJ não é válido. Confira os 14 números.');
  const r = await fetch('https://brasilapi.com.br/api/cnpj/v1/' + c, { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (r?.status === 404) throw new Error('CNPJ não encontrado na Receita.');
  if (!r?.ok) throw new Error('A consulta de CNPJ está fora do ar. Escolha seu ramo na lista.');
  const d = await r.json();
  const cnaes = [d.cnae_fiscal_descricao, ...(d.cnaes_secundarios || []).map(x => x.descricao)].filter(Boolean);
  return { nome: d.nome_fantasia || d.razao_social, mei: d.opcao_pelo_mei === true, atividade: d.cnae_fiscal_descricao, ramos: [...new Set(cnaes.flatMap(x => Ramos.ramosDe(x)))] };
}
$('#q').addEventListener('input', () => {
  clearTimeout(espera);
  espera = setTimeout(async () => {
    const q = $('#q').value.trim(), seq = ++buscaSeq;
    if (!q) { achados = null; return refaz(); }
    try {
      const idx = await carregaIndice(), termos = Ramos.normaliza(q).split(/[^a-z0-9]+/).filter(p => p.length > 1);
      if (seq === buscaSeq) { achados = new Set(Object.keys(idx).filter(id => termos.every(t => idx[id].includes(t)))); refaz(); }
    } catch { $('#contagem').textContent = 'A busca falhou. Tente de novo.'; }
  }, 250);
});
$('#cnpj').addEventListener('input', e => {
  const d = e.target.value.replace(/\D/g, '').slice(0, 14);
  e.target.value = d.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2}\.\d{3})(\d)/, '$1.$2').replace(/^(\d{2}\.\d{3}\.\d{3})(\d)/, '$1/$2').replace(/(\/\d{4})(\d)/, '$1-$2');
});
$('#form-cnpj').addEventListener('submit', async e => {
  e.preventDefault();
  const m = $('#cnpj-msg'), b = e.target.querySelector('button');
  m.classList.remove('erro'); m.textContent = 'Consultando sua atividade…'; b.disabled = true;
  try {
    const d = await consultaCnpj($('#cnpj').value.replace(/\D/g, ''));
    if (!d.ramos.length) { m.textContent = `${d.nome}: não ligamos “${d.atividade}” a um ramo da lista. Use a busca ou marque o ramo nos filtros.`; return; }
    ramosSel.clear(); d.ramos.forEach(x => ramosSel.add(x)); guarda.poe('ramos', [...ramosSel]);
    const nomes = dados.ramos.filter(x => ramosSel.has(x.id)).map(x => x.nome).join(', ');
    m.textContent = `${d.nome}: filtramos por ${nomes}.` + (d.mei ? '' : ' Na Receita, este CNPJ não aparece como MEI.');
    refaz(); $('#licitacoes').scrollIntoView();
  } catch (x) { m.classList.add('erro'); m.textContent = x.message || 'Não foi possível consultar agora.'; }
  finally { b.disabled = false; }
});
$('#atualizar').onclick = async () => { $('#atualizar').disabled = true; await fetch('api/atualizar', { method: 'POST' }).catch(() => {}); scrollTo(0, 0); setTimeout(carrega, 500); };
if (matchMedia('(max-width:900px)').matches) $('.filtros').open = false;
carrega();
