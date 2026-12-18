import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';

const OUT_DIR = 'C:\\Users\\gakim\\DivulgacaoExperimento\\qrcodes';
const BASE_URL = 'https://garciaguilherme.github.io/experimento/';

const TARGETS = [
  { name: 'qr-geral', url: BASE_URL, label: 'Link geral (sem instituição pré-selecionada)' },
  { name: 'qr-esdi', url: `${BASE_URL}?inst=esdi`, label: 'Cartaz ESDI / UERJ (pré-seleciona ESDI)' },
  { name: 'qr-ence', url: `${BASE_URL}?inst=ence`, label: 'Cartaz ENCE / IBGE (pré-seleciona ENCE)' }
];

fs.mkdirSync(OUT_DIR, { recursive: true });

for (const item of TARGETS) {
  const svgPath = path.join(OUT_DIR, `${item.name}.svg`);
  const pngPath = path.join(OUT_DIR, `${item.name}.png`);

  const svg = await QRCode.toString(item.url, {
    type: 'svg',
    errorCorrectionLevel: 'Q',
    margin: 4,
    color: { dark: '#0D0D0D', light: '#FFFFFF' }
  });
  fs.writeFileSync(svgPath, svg, 'utf8');

  await QRCode.toFile(pngPath, item.url, {
    width: 1200,
    errorCorrectionLevel: 'Q',
    margin: 4,
    color: { dark: '#0D0D0D', light: '#FFFFFF' }
  });

  console.log(`Gerado: ${item.name}.svg e ${item.name}.png -> ${item.url}`);
}

const readme = [
  '# QR Codes de Divulgação — Experimento de Doutorado',
  '',
  'Arquivos vetoriais (`.svg`) e em alta resolução (`1200×1200 px`, `.png`) com correção de erro nível `Q`:',
  '',
  ...TARGETS.map((t) => `- **${t.name}.svg / ${t.name}.png** — ${t.label} (\`${t.url}\`)`)
].join('\n');

fs.writeFileSync(path.join(OUT_DIR, 'README.md'), readme + '\n', 'utf8');
