// Coleta as licitações e gera o site pronto para publicar na pasta site/
// Uso: node gerar.js            (coleta e gera)
//      node gerar.js --sem-coleta (gera com os dados já salvos)
const fs = require('fs');
const path = require('path');
const nucleo = require('./nucleo.js');

(async () => {
  if (!process.argv.includes('--sem-coleta')) {
    const aviso = setInterval(() => { const p = nucleo.progresso(); console.log(`${p.etapa}: ${p.feito}/${p.total}`); }, 15000);
    const antes = nucleo.base().atualizadoEm;
    await nucleo.atualiza();
    clearInterval(aviso);
    // Sem coleta nova, não publica: o site no ar continua com a última versão boa
    if (nucleo.base().atualizadoEm === antes) throw new Error(nucleo.progresso().erro || 'A coleta falhou.');
  }
  const lista = nucleo.base().lista;
  if (lista.length < 50) throw new Error(`Só ${lista.length} licitações: parece uma falha do PNCP, então nada foi gerado.`);
  const destino = path.join(__dirname, 'site');
  fs.rmSync(destino, { recursive: true, force: true });
  fs.cpSync(path.join(__dirname, 'public'), destino, { recursive: true });
  fs.mkdirSync(path.join(destino, 'dados', 'itens'), { recursive: true });
  const grava = (nome, v) => fs.writeFileSync(path.join(destino, 'dados', nome), JSON.stringify(v));
  grava('licitacoes.json', nucleo.principal());
  grava('busca.json', nucleo.indiceBusca());
  for (const l of lista) grava(`itens/${nucleo.chave(l)}.json`, nucleo.itensDe(l));
  console.log(`Site gerado em site/ com ${lista.length} licitações.`);
})().catch(e => { console.error(e.message); process.exit(1); });
