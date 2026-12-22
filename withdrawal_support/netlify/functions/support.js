// JavaScript, support.js, Netlify Functions (Node.js 18+), BDG withdrawal support endpoint.
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Method not allowed' });
  let body;
  try { body = JSON.parse(event.body || '{}'); }
  catch { return reply(400, { error: 'Invalid request body.' }); }

  const { action, orderId, gameName, gameVerificationCode, imageBase64, imageMime, imageName } = body;
  const cleanOrder = typeof orderId === 'string' ? orderId.trim().slice(0, 80) : '';
  const cleanGame = typeof gameName === 'string' && gameName.trim() ? gameName.trim().slice(0, 80) : 'BDG Game';
  if (!cleanOrder) return reply(400, { error: 'Please provide a valid Order ID.' });
  if (action === 'submit' && (typeof gameVerificationCode !== 'string' || !gameVerificationCode.trim() || gameVerificationCode.trim().length > 80)) {
    return reply(400, { error: 'Please provide a valid Game Verification Code.' });
  }
  if (action !== 'started' && action !== 'submit') return reply(400, { error: 'Invalid request action.' });

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return reply(500, { error: 'Telegram notification is not configured.' });
  const api = `https://api.telegram.org/bot${token}`;

  try {
    if (action === 'started') {
      if (typeof imageBase64 !== 'string' || imageBase64.length > 4_200_000 || !['image/jpeg', 'image/png', 'image/webp'].includes(imageMime)) {
        return reply(400, { error: 'Please upload a supported image smaller than 3 MB.' });
      }
      const bytes = Buffer.from(imageBase64, 'base64');
      if (!bytes.length || bytes.length > 3 * 1024 * 1024) return reply(400, { error: 'Image must be smaller than 3 MB.' });
      const caption = `Withdrawal support request started\nGame: ${cleanGame}\nOrder ID: ${cleanOrder}\nStatus: Awaiting Game Verification Code`;
      const form = new FormData();
      form.append('chat_id', chatId);
      form.append('caption', caption);
      form.append('photo', new Blob([bytes], { type: imageMime }), (typeof imageName === 'string' ? imageName : 'withdrawal.jpg').slice(0, 100));
      const tg = await fetch(`${api}/sendPhoto`, { method: 'POST', body: form });
      const result = await tg.json().catch(() => ({}));
      if (!tg.ok || !result.ok) return reply(502, { error: 'Telegram notification failed. Please try again later.' });
      return reply(200, { ok: true });
    }

    const message = `Withdrawal support reference submitted\nGame: ${cleanGame}\nOrder ID: ${cleanOrder}\nGame Verification Code: ${gameVerificationCode.trim().slice(0, 80)}\nStatus: Submitted`;
    const tg = await fetch(`${api}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: message })
    });
    const result = await tg.json().catch(() => ({}));
    if (!tg.ok || !result.ok) return reply(502, { error: 'Telegram notification failed. Please try again.' });
    return reply(200, { ok: true });
  } catch {
    return reply(502, { error: 'Could not contact Telegram. Please try again later.' });
  }
};

function reply(statusCode, body) {
  return { statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}
