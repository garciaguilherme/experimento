# Site de Agendamento — Experimento de Doutorado

Página estática (estilo suíço / alto contraste, WCAG AA+) para agendamento presencial de participantes da **ESDI/UERJ** e **ENCE/IBGE**, sincronizada com Google Calendar via Google Apps Script.

## Estrutura
- `index.html`, `tcle.html`, `styles.css`, `app.js`, `config.js` — Site estático zero-build pronto para GitHub Pages (`https://garciaguilherme.github.io/experimento/`).
- `lib/scheduling-core.js` — Lógica pura de disponibilidade, validação e geração de `.ics`.
- `apps-script/Code.gs` + `apps-script/DEPLOY.md` — Backend gratuito no Google Apps Script.
- `tests/scheduling.test.mjs` — Testes automatizados (`npm test`).
- `scripts/generate-qrcodes.mjs` — Gera QR Codes em `C:\Users\gakim\DivulgacaoExperimento\qrcodes\`.

## Comandos locais
- `npm test` — Executa a suíte de testes unitários.
- `npm run generate-qr` — Gera os QR Codes `.svg` e `.png`.
- `npm run preview` — Sobe servidor local temporário para inspeção.
