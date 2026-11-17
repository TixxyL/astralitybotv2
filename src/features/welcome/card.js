// Tarjeta de bienvenida (imagen PNG) con el estilo espacial de Astrality:
// fondo de nebulosa, estrellas, planeta con anillo, avatar con aro
// degradado lila/rosa, nombre del usuario y numero de miembro.
const path = require('path');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');

const FONT = 'Outfit';
let fontsReady = false;

function registerFonts() {
  if (fontsReady) return;
  fontsReady = true;
  try {
    const dir = path.dirname(require.resolve('@fontsource/outfit/package.json'));
    for (const weight of ['400', '600', '700', '800']) {
      for (const subset of ['latin', 'latin-ext']) {
        GlobalFonts.registerFromPath(path.join(dir, 'files', `outfit-${subset}-${weight}-normal.woff2`), FONT);
      }
    }
  } catch (error) {
    console.error('[BIENVENIDA] No se pudo cargar la fuente Outfit, se usará la del sistema:', error.message);
  }
}

// Generador pseudoaleatorio con semilla: cada usuario tiene su propio cielo.
function seeded(seedText) {
  let seed = 0;
  for (const char of String(seedText)) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cleanName(name) {
  const cleaned = String(name || '')
    .normalize('NFC')
    .replace(/[^ -ɏ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'Nuevo miembro';
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function sparkle(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = size * 2;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const radius = i % 2 === 0 ? size : size * 0.22;
    const angle = (Math.PI / 4) * i - Math.PI / 2;
    ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function spacedText(ctx, text, x, y, spacing) {
  let cursor = x;
  for (const char of text) {
    ctx.fillText(char, cursor, y);
    cursor += ctx.measureText(char).width + spacing;
  }
  return cursor - x;
}

function fitFont(ctx, text, weight, maxSize, minSize, maxWidth) {
  let size = maxSize;
  do {
    ctx.font = `${weight} ${size}px ${FONT}`;
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 2;
  } while (size > minSize);
  return size;
}

async function loadAvatar(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await loadImage(Buffer.from(await response.arrayBuffer()));
  } catch {
    return null;
  }
}

async function renderWelcomeCard({ username, avatarUrl, memberCount, serverName, address, seed, title = '¡BIENVENID@ A' }) {
  registerFonts();
  const width = 1100;
  const height = 400;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const random = seeded(seed || username);

  // Fondo y nebulosas
  const background = ctx.createLinearGradient(0, 0, width, height);
  background.addColorStop(0, '#0f0a22');
  background.addColorStop(0.55, '#1b1035');
  background.addColorStop(1, '#2b1140');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  const nebulas = [
    [860, 70, 420, 'rgba(195,166,255,0.32)'],
    [1040, 400, 320, 'rgba(255,139,230,0.26)'],
    [120, 420, 300, 'rgba(143,179,255,0.16)'],
  ];
  for (const [x, y, radius, color] of nebulas) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }

  // Estrellas
  for (let i = 0; i < 170; i++) {
    const x = random() * width;
    const y = random() * height;
    const radius = 0.4 + random() * 1.5;
    ctx.fillStyle = `rgba(255,255,255,${(0.25 + random() * 0.7).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Planeta con anillo (esquina inferior derecha)
  ctx.save();
  const planet = ctx.createLinearGradient(900, 250, 1100, 420);
  planet.addColorStop(0, '#9b7ce6');
  planet.addColorStop(1, '#3a1d63');
  ctx.fillStyle = planet;
  ctx.beginPath();
  ctx.arc(1010, 360, 105, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,139,230,0.55)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(1010, 360, 180, 34, -0.25, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  sparkle(ctx, 905, 70, 13, '#ffffff');
  sparkle(ctx, 760, 345, 8, '#ffd6f7');
  sparkle(ctx, 1060, 150, 9, '#e3d6ff');
  sparkle(ctx, 330, 60, 7, '#ffffff');

  // Panel de vidrio
  roundRect(ctx, 36, 36, width - 72, height - 72, 34);
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(195,166,255,0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Avatar con aro degradado
  const cx = 205;
  const cy = 200;
  const radius = 112;
  ctx.save();
  ctx.shadowColor = 'rgba(255,139,230,0.65)';
  ctx.shadowBlur = 38;
  const ring = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  ring.addColorStop(0, '#c3a6ff');
  ring.addColorStop(1, '#ff8be6');
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  const avatar = avatarUrl ? await loadAvatar(avatarUrl) : null;
  if (avatar) {
    ctx.drawImage(avatar, cx - radius, cy - radius, radius * 2, radius * 2);
  } else {
    ctx.fillStyle = '#2a1d4a';
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.fillStyle = '#c3a6ff';
    ctx.font = `800 96px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cleanName(username).charAt(0).toUpperCase(), cx, cy + 4);
  }
  ctx.restore();

  // Textos
  const left = 375;
  const maxWidth = width - left - 90;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#c3a6ff';
  ctx.font = `700 24px ${FONT}`;
  spacedText(ctx, `${title} ${String(serverName || 'ASTRALITY').toUpperCase()}`.slice(0, 48), left, 132, 3);

  const name = cleanName(username);
  const nameSize = fitFont(ctx, name, 800, 70, 34, maxWidth);
  const nameGradient = ctx.createLinearGradient(left, 160, left + Math.min(maxWidth, ctx.measureText(name).width), 230);
  nameGradient.addColorStop(0, '#ffffff');
  nameGradient.addColorStop(1, '#f3d9ff');
  ctx.fillStyle = nameGradient;
  ctx.font = `800 ${nameSize}px ${FONT}`;
  ctx.fillText(name, left, 205);

  ctx.fillStyle = 'rgba(233,221,255,0.82)';
  ctx.font = `400 26px ${FONT}`;
  ctx.fillText('Ya eres parte de la comunidad. ¡Que lo disfrutes!', left, 250, maxWidth);

  // Pastilla con el numero de miembro
  const pillText = `Miembro #${Number(memberCount || 0).toLocaleString('es-MX')}`;
  ctx.font = `700 24px ${FONT}`;
  const pillWidth = ctx.measureText(pillText).width + 44;
  const pillGradient = ctx.createLinearGradient(left, 285, left + pillWidth, 335);
  pillGradient.addColorStop(0, '#c3a6ff');
  pillGradient.addColorStop(1, '#ff8be6');
  roundRect(ctx, left, 285, pillWidth, 48, 24);
  ctx.fillStyle = pillGradient;
  ctx.fill();
  ctx.fillStyle = '#1a1030';
  ctx.fillText(pillText, left + 22, 318);

  if (address) {
    ctx.fillStyle = 'rgba(214,200,250,0.9)';
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText(address, left + pillWidth + 22, 317);
  }

  return canvas.toBuffer('image/png');
}

module.exports = { renderWelcomeCard, cleanName };
