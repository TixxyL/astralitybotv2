// Transcripcion de tickets en HTML: se ve como el chat de Discord (modo
// oscuro), con avatares, horas, adjuntos, embeds y mensajes con componentes.
const fs = require('fs');
const path = require('path');
const { ComponentType } = require('discord.js');

const DIRECTORY = path.join(__dirname, '..', '..', '..', 'data', 'transcripciones');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function fetchAllMessages(channel, limit = 5000) {
  const messages = [];
  let before;
  while (messages.length < limit) {
    const batch = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
    if (!batch.size) break;
    messages.push(...batch.values());
    before = batch.last().id;
    if (batch.size < 100) break;
  }
  return messages.reverse();
}

// Texto de los mensajes con componentes V2 (los del propio bot).
function componentText(components) {
  const parts = [];
  const visit = (list) => {
    for (const component of list || []) {
      if (component.type === ComponentType.TextDisplay && component.content) parts.push(component.content);
      if (component.components) visit(component.components);
      if (component.accessory?.type === ComponentType.TextDisplay && component.accessory.content) parts.push(component.accessory.content);
    }
  };
  visit(components);
  return parts.join('\n');
}

// Markdown basico de Discord -> HTML (el texto ya viene escapado).
function renderMarkdown(raw, guild) {
  let text = escapeHtml(raw);
  const codeBlocks = [];
  text = text.replace(/```(?:[a-z0-9]+\n)?([\s\S]*?)```/gi, (match, code) => {
    codeBlocks.push(`<pre>${code}</pre>`);
    return `\u0000${codeBlocks.length - 1}\u0000`;
  });
  text = text
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<u>$1</u>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/~~([^~]+)~~/g, '<s>$1</s>')
    .replace(/^#{1,3} (.+)$/gm, '<span class="heading">$1</span>')
    .replace(/^-# (.+)$/gm, '<span class="subtext">$1</span>')
    .replace(/^&gt; (.+)$/gm, '<span class="quote">$1</span>')
    .replace(/&lt;t:(\d+)(?::[a-zA-Z])?&gt;/g, (match, seconds) => new Date(Number(seconds) * 1000).toLocaleString('es-MX'))
    .replace(/&lt;@!?(\d+)&gt;/g, (match, id) => {
      const member = guild?.members.cache.get(id);
      return `<span class="mention">@${escapeHtml(member?.displayName || member?.user.username || id)}</span>`;
    })
    .replace(/&lt;@&amp;(\d+)&gt;/g, (match, id) => `<span class="mention">@${escapeHtml(guild?.roles.cache.get(id)?.name || id)}</span>`)
    .replace(/&lt;#(\d+)&gt;/g, (match, id) => `<span class="mention">#${escapeHtml(guild?.channels.cache.get(id)?.name || id)}</span>`)
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
    .replace(/\n/g, '<br>');
  return text.replace(/\u0000(\d+)\u0000/g, (match, index) => codeBlocks[Number(index)]);
}

function renderMessage(message, guild) {
  const author = message.author;
  const member = message.member || guild.members.cache.get(author.id);
  const name = member?.displayName || author.globalName || author.username;
  const color = member?.displayHexColor && member.displayHexColor !== '#000000' ? member.displayHexColor : '#f2f3f5';
  const time = new Date(message.createdTimestamp).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' });
  const body = [];

  if (message.content) body.push(`<div class="content">${renderMarkdown(message.content, guild)}</div>`);
  const v2 = componentText(message.components);
  if (v2) body.push(`<div class="card">${renderMarkdown(v2, guild)}</div>`);

  for (const embed of message.embeds) {
    const parts = [];
    if (embed.title) parts.push(`<div class="embed-title">${escapeHtml(embed.title)}</div>`);
    if (embed.description) parts.push(`<div>${renderMarkdown(embed.description, guild)}</div>`);
    for (const field of embed.fields || []) {
      parts.push(`<div class="field"><b>${escapeHtml(field.name)}</b><br>${renderMarkdown(field.value, guild)}</div>`);
    }
    if (parts.length) {
      const border = embed.hexColor || '#c3a6ff';
      body.push(`<div class="card" style="border-left-color:${escapeHtml(border)}">${parts.join('')}</div>`);
    }
  }

  for (const attachment of message.attachments.values()) {
    if (attachment.contentType?.startsWith('image/')) {
      body.push(`<a href="${escapeHtml(attachment.url)}" target="_blank" rel="noopener"><img class="attachment" src="${escapeHtml(attachment.url)}" alt="${escapeHtml(attachment.name)}"></a>`);
    } else {
      body.push(`<div class="file">📎 <a href="${escapeHtml(attachment.url)}" target="_blank" rel="noopener">${escapeHtml(attachment.name)}</a></div>`);
    }
  }
  if (!body.length) body.push('<div class="content muted">[mensaje sin texto]</div>');

  return `
    <div class="message">
      <img class="avatar" src="${escapeHtml(author.displayAvatarURL({ size: 64, extension: 'png' }))}" alt="">
      <div class="body">
        <div class="meta"><span class="name" style="color:${escapeHtml(color)}">${escapeHtml(name)}</span>${author.bot ? '<span class="bot">BOT</span>' : ''}<span class="time">${escapeHtml(time)}</span></div>
        ${body.join('\n')}
      </div>
    </div>`;
}

const STYLE = `
  *{box-sizing:border-box} body{margin:0;background:#1e1f22;color:#dbdee1;font:15px/1.45 "gg sans","Segoe UI",Roboto,Helvetica,Arial,sans-serif}
  header{background:linear-gradient(135deg,#2a1d4a,#3b1f45);padding:28px 32px;border-bottom:3px solid #c3a6ff}
  header h1{margin:0 0 6px;font-size:22px;color:#fff} header .grid{display:flex;flex-wrap:wrap;gap:8px 28px;font-size:13px;color:#cfc4ee}
  header b{color:#fff;font-weight:600} main{max-width:1000px;margin:0 auto;padding:12px 16px 40px}
  .message{display:flex;gap:14px;padding:8px 10px;border-radius:6px} .message:hover{background:#2b2d31}
  .avatar{width:40px;height:40px;border-radius:50%;flex:none;margin-top:2px} .body{min-width:0;flex:1}
  .meta{display:flex;align-items:center;gap:8px} .name{font-weight:600} .time{color:#949ba4;font-size:12px}
  .bot{background:#c3a6ff;color:#1e1f22;font-size:10px;font-weight:700;border-radius:4px;padding:1px 5px}
  .content{white-space:normal;word-wrap:break-word} .muted{color:#80848e;font-style:italic}
  .card{margin-top:6px;background:#2b2d31;border-left:4px solid #c3a6ff;border-radius:6px;padding:10px 12px;word-wrap:break-word}
  .embed-title{font-weight:700;color:#fff;margin-bottom:4px} .field{margin-top:6px}
  .heading{display:block;font-weight:700;font-size:16px;color:#fff;margin:2px 0} .subtext{display:block;font-size:12px;color:#949ba4}
  .quote{display:block;border-left:3px solid #4e5058;padding-left:8px}
  .mention{background:rgba(195,166,255,.18);color:#d9c9ff;border-radius:3px;padding:0 2px}
  code{background:#2b2d31;border-radius:4px;padding:1px 4px;font-family:Consolas,monospace;font-size:13px}
  pre{background:#2b2d31;border:1px solid #1e1f22;border-radius:6px;padding:10px;overflow-x:auto;font-family:Consolas,monospace;font-size:13px}
  a{color:#00a8fc} .attachment{max-width:420px;max-height:320px;border-radius:8px;margin-top:6px;display:block}
  .file{margin-top:6px;background:#2b2d31;border-radius:6px;padding:8px 12px;display:inline-block}
  footer{text-align:center;color:#80848e;font-size:12px;padding:20px}
`;

async function buildTranscript(channel, { ticket, typeLabel, closedBy, reason }) {
  const messages = await fetchAllMessages(channel);
  const guild = channel.guild;
  const owner = ticket?.ownerId ? await guild.client.users.fetch(ticket.ownerId).catch(() => null) : null;
  const info = [
    ['Ticket', `#${String(ticket?.id || '?').padStart(4, '0')} · ${typeLabel || 'Soporte'}`],
    ['Usuario', owner ? `${owner.username} (${owner.id})` : ticket?.ownerId || 'desconocido'],
    ['Cerrado por', closedBy ? `${closedBy.username || closedBy.tag} (${closedBy.id})` : '—'],
    ['Motivo', reason || 'Sin motivo'],
    ['Mensajes', String(messages.length)],
    ['Fecha', new Date().toLocaleString('es-MX')],
  ];

  const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Transcripción · ${escapeHtml(channel.name)}</title><style>${STYLE}</style></head>
<body>
<header><h1>✦ ${escapeHtml(guild.name)} · ${escapeHtml(channel.name)}</h1>
<div class="grid">${info.map(([label, value]) => `<span><b>${escapeHtml(label)}:</b> ${escapeHtml(value)}</span>`).join('')}</div></header>
<main>${messages.map((message) => renderMessage(message, guild)).join('\n')}</main>
<footer>Las imágenes adjuntas se cargan desde Discord y pueden dejar de verse con el tiempo.</footer>
</body></html>`;

  fs.mkdirSync(DIRECTORY, { recursive: true });
  const fileName = `${channel.name}-${Date.now()}.html`;
  const filePath = path.join(DIRECTORY, fileName);
  fs.writeFileSync(filePath, html, 'utf8');
  return { fileName, filePath, messageCount: messages.length };
}

module.exports = { buildTranscript, renderMarkdown, escapeHtml };
