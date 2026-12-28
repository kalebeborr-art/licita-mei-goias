// Licita MEI Goiás: servidor para usar no próprio computador. Rode com: node server.js
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const nucleo = require('./nucleo.js');

const PORTA = Number(process.env.PORT) || 4180;
const VALIDADE_MS = 3 * 60 * 60 * 1000; // atualiza a cada 3 horas
const PUBLICO = path.join(__dirname, 'public');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };

function responde(req, res, codigo, corpo, tipo = 'application/json; charset=utf-8') {
  let dados = Buffer.isBuffer(corpo) ? corpo : Buffer.from(typeof corpo === 'string' ? corpo : JSON.stringify(corpo));
  const cab = { 'content-type': tipo, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' };
  if (dados.length > 1500 && /gzip/.test(req.headers['accept-encoding'] || '')) { dados = zlib.gzipSync(dados); cab['content-encoding'] = 'gzip'; }
  res.writeHead(codigo, cab); res.end(dados);
}

http.createServer((req, res) => {
  try {
    const rota = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (rota === '/dados/licitacoes.json') return responde(req, res, 200, { ...nucleo.principal(), local: true });
    if (rota === '/dados/busca.json') return responde(req, res, 200, nucleo.indiceBusca());
    if (rota === '/api/atualizar' && req.method === 'POST') { nucleo.atualiza(); return responde(req, res, 202, { ok: true }); }
    const m = rota.match(/^\/dados\/itens\/([\d-]+)\.json$/);
    if (m) {
      const l = nucleo.base().lista.find(x => nucleo.chave(x) === m[1]);
      return l ? responde(req, res, 200, nucleo.itensDe(l)) : responde(req, res, 404, { erro: 'Licitação não encontrada.' });
    }
    const arq = path.normalize(path.join(PUBLICO, rota === '/' ? 'index.html' : rota));
    if (!arq.startsWith(PUBLICO + path.sep) || !fs.existsSync(arq) || !fs.statSync(arq).isFile()) return responde(req, res, 404, 'Página não encontrada', 'text/plain; charset=utf-8');
    responde(req, res, 200, fs.readFileSync(arq), TIPOS[path.extname(arq)] || 'application/octet-stream');
  } catch (e) {
    console.error(e);
    if (!res.headersSent) responde(req, res, 500, { erro: 'Não foi possível concluir. Tente de novo em instantes.' });
  }
}).listen(PORTA, '127.0.0.1', () => {
  console.log(`Licita MEI Goiás: http://localhost:${PORTA}`);
  const vencido = () => { const d = nucleo.base().atualizadoEm; return !d || Date.now() - Date.parse(d) > VALIDADE_MS; };
  if (vencido()) nucleo.atualiza();
  setInterval(() => { if (vencido()) nucleo.atualiza(); }, 10 * 60 * 1000);
});
