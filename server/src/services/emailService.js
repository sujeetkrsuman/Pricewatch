import nodemailer from 'nodemailer';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getEmailConfig(env = process.env) {
  const port = parseInt(env.EMAIL_PORT || '587', 10);
  return {
    enabled: env.EMAIL_ENABLED === 'true',
    host: env.EMAIL_HOST?.trim() || '',
    port: Number.isFinite(port) ? port : 587,
    secure: env.EMAIL_SECURE === 'true' || port === 465,
    user: env.EMAIL_USER?.trim() || '',
    pass: env.EMAIL_PASS || '',
    from: env.EMAIL_FROM?.trim() || (env.EMAIL_USER ? `PriceWatch <${env.EMAIL_USER.trim()}>` : 'PriceWatch <noreply@pricewatch.app>'),
  };
}

export function isEmailConfigured(env = process.env) {
  const cfg = getEmailConfig(env);
  return Boolean(cfg.host && cfg.user && cfg.pass);
}

export function getEmailStatus(env = process.env) {
  const cfg = getEmailConfig(env);
  return {
    enabled: cfg.enabled,
    configured: isEmailConfigured(env),
    ready: cfg.enabled && isEmailConfigured(env),
    host: cfg.host || null,
    port: cfg.port,
    from: cfg.from,
  };
}

let cachedTransporter = null;
let cachedKey = '';

function getTransporter(env = process.env) {
  const cfg = getEmailConfig(env);
  const key = `${cfg.host}:${cfg.port}:${cfg.secure}:${cfg.user}:${cfg.pass}`;
  if (cachedTransporter && cachedKey === key) {
    return cachedTransporter;
  }

  cachedTransporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
  });
  cachedKey = key;
  return cachedTransporter;
}

export async function sendEmail(
  { to, subject, text, html },
  { env = process.env, transporter = null } = {}
) {
  const cfg = getEmailConfig(env);
  if (!cfg.enabled) {
    return { sent: false, reason: 'email_disabled' };
  }
  if (!isEmailConfigured(env)) {
    return { sent: false, reason: 'email_not_configured' };
  }
  if (!to) {
    return { sent: false, reason: 'missing_recipient' };
  }

  try {
    const tx = transporter || getTransporter(env);
    const info = await tx.sendMail({
      from: cfg.from,
      to,
      subject,
      text,
      html,
    });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.error('[EmailService] Failed to send email:', err.message);
    return { sent: false, reason: 'send_failed', error: err.message };
  }
}

export function buildPriceAlertEmail({
  userName,
  productName,
  currentPrice,
  targetPrice,
  productUrl,
  storeName,
}) {
  const formattedCurrent = `₹${Number(currentPrice).toLocaleString('en-IN')}`;
  const formattedTarget = `₹${Number(targetPrice).toLocaleString('en-IN')}`;
  const greeting = userName ? `Hi ${userName},` : 'Hi,';
  const storeLine = storeName ? ` on ${storeName}` : '';

  const subject = `Price Drop Alert: ${productName} is now ${formattedCurrent}`;
  const text = [
    greeting,
    '',
    `Good news! ${productName}${storeLine} has dropped to ${formattedCurrent}, which meets your target price of ${formattedTarget}.`,
    productUrl ? `\nView product: ${productUrl}` : '',
    '',
    '— PriceWatch',
  ].join('\n');

  const safeUrl = productUrl && /^https?:\/\//i.test(productUrl) ? escapeHtml(productUrl) : '';
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
      <h2 style="margin: 0 0 12px; color: #1d4ed8; font-size: 20px;">Price Alert Triggered</h2>
      <p style="margin: 0 0 16px; color: #334155;">${escapeHtml(greeting)}</p>
      <p style="margin: 0 0 16px; color: #334155;">
        <strong>${escapeHtml(productName)}</strong>${escapeHtml(storeLine)} is now
        <strong style="color: #059669;">${escapeHtml(formattedCurrent)}</strong>
        (your target price: ${escapeHtml(formattedTarget)}).
      </p>
      ${safeUrl ? `<p style="margin: 20px 0;"><a href="${safeUrl}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 8px; font-weight: 600;">View Product</a></p>` : ''}
      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
      <p style="margin: 0; font-size: 12px; color: #64748b;">Sent by PriceWatch price monitoring.</p>
    </div>
  `.trim();

  return { subject, text, html };
}

export async function sendPriceAlertEmail(params, options = {}) {
  const emailContent = buildPriceAlertEmail(params);
  return sendEmail({ to: params.to, ...emailContent }, options);
}
