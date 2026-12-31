import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', true);
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const CANONICAL_BASE = 'https://hphan01.github.io/ai-shadowkeep';

app.use('/assets', express.static(path.join(__dirname, 'assets'), {
  dotfiles: 'ignore',
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.webp') || filePath.endsWith('.json') || filePath.endsWith('.png')) {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=3600');
    }
  }
}));
app.use('/js', express.static(path.join(__dirname, 'js'), { dotfiles: 'ignore' }));

app.get('/favicon.ico', (req, res) => {
  res.type('image/x-icon').sendFile(path.join(__dirname, 'assets', 'favicon.ico'));
});

app.get(['/apple-touch-icon.png', '/apple-touch-icon-precomposed.png'], (req, res) => {
  res.type('image/png').sendFile(path.join(__dirname, 'assets', 'apple-touch-icon.png'));
});

app.get('/hero_sprite_sheet.png', (req, res) => {
  res.sendFile(path.join(__dirname, 'hero_sprite_sheet.png'));
});

const rawHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');

function sendHtml(req, res) {
  const host = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
  const baseUrl = process.env.APP_URL ? process.env.APP_URL.replace(/\/+$/, '') : (host ? `${proto}://${host}` : CANONICAL_BASE);
  const html = host && !host.includes('github.io')
    ? rawHtml.replaceAll(CANONICAL_BASE, baseUrl)
    : rawHtml;
  res.type('html').send(html);
}

app.get(['/atlas', '/atlas.html'], (req, res) => {
  res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  res.sendFile(path.join(__dirname, 'atlas.html'));
});

app.get('/', sendHtml);

app.use((req, res) => {
  sendHtml(req, res);
});

app.listen(PORT, HOST, () => {
  console.log(`Shadow Keep server listening on http://${HOST}:${PORT}`);
});
