# Licita MEI Goiás

Licitações abertas em Goiás para microempreendedores individuais, com dados do [PNCP](https://pncp.gov.br). Não é um site oficial.

- **Internet:** o GitHub Actions roda `node gerar.js` cinco vezes por dia e publica a pasta `site/` no GitHub Pages. Se a coleta falhar, o site continua com a última versão boa.
- **No computador:** `iniciar.bat` ou `node server.js`, em http://localhost:4180.

Precisa de Node 20 ou mais novo. Não há dependências para instalar.

| Arquivo | Função |
| --- | --- |
| `nucleo.js` | Coleta no PNCP e regra do que serve para MEI |
| `public/ramos.js` | Palavras-chave de cada ramo e atividades vedadas |
| `gerar.js` | Gera o site estático |
| `server.js` | Versão local |
