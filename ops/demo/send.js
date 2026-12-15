const { readFileSync } = require('node:fs');
const { createTransport } = require(require('node:path').join(__dirname, '..', '..', 'backend', 'node_modules', 'nodemailer'));
const env = {};
for (const line of readFileSync(process.argv[2], 'utf8').split('\n')) {
  const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
  if (m) env[m[1]] = m[2].trim();
}
const t = createTransport({
  host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 587), secure: false,
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
  connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
});
(async () => {
  for (const subject of process.argv.slice(3)) {
    const info = await t.sendMail({ from: env.MAIL_FROM, to: env.SMTP_USER, subject, text: 'M28 demo trigger.\n' });
    console.log('sent:', JSON.stringify(subject), '->', info.response.trim());
  }
  t.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
