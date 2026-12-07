const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

function layout(title: string, rows: [string, string][], intro: string): { html: string; text: string } {
  const html = `<!doctype html><html><body style="margin:0;background:#f5f5f0;font-family:Arial,sans-serif;color:#0a0a0a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:16px;padding:28px;max-width:600px">
<tr><td><div style="display:inline-block;background:#ffea00;border-radius:8px;padding:4px 10px;font-weight:700">Cerfern</div>
<h1 style="font-size:20px;margin:18px 0 8px">${esc(title)}</h1><p style="color:#4a4a4a;line-height:1.5">${esc(intro)}</p>
<table role="presentation" width="100%" style="border-collapse:collapse;margin-top:12px">${rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:8px 0;color:#737373;width:160px;vertical-align:top">${esc(k)}</td><td style="padding:8px 0;white-space:pre-wrap">${esc(v)}</td></tr>`,
    )
    .join('')}</table></td></tr></table></td></tr></table></body></html>`;
  const text = `${title}\n\n${intro}\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n`;
  return { html, text };
}

export interface LeadMailData {
  name: string;
  email: string;
  company: string;
  need: string;
  preferredDate: string;
  preferredTime: string;
  project: string;
}
export function leadTeamMail(l: LeadMailData, adminUrl: string) {
  return {
    subject: `New enquiry from ${l.name.slice(0, 60)}`,
    ...layout(
      'New website enquiry',
      [
        ['Name', l.name],
        ['Email', l.email],
        ['Company', l.company || '-'],
        ['Need', l.need],
        ['Preferred call', [l.preferredDate, l.preferredTime].filter(Boolean).join(' at ') || '-'],
        ['Project', l.project],
        ['Open in admin', adminUrl],
      ],
      'Someone submitted the contact form.',
    ),
  };
}
export function leadAutoReply(name: string, siteName: string) {
  return {
    subject: `Thanks for getting in touch with ${siteName}`,
    ...layout(
      `Thanks, ${name.split(' ')[0] ?? name}!`,
      [],
      `Your message is with our founders. We reply within 24 hours to confirm a time. - The ${siteName} team`,
    ),
  };
}
export function applicationTeamMail(
  a: { name: string; email: string; jobTitle: string; linkedin: string; portfolio: string },
  adminUrl: string,
) {
  return {
    subject: `New application: ${a.jobTitle.slice(0, 80)}`,
    ...layout(
      'New job application',
      [
        ['Role', a.jobTitle],
        ['Name', a.name],
        ['Email', a.email],
        ['LinkedIn', a.linkedin || '-'],
        ['Portfolio', a.portfolio || '-'],
        ['Open in admin', adminUrl],
      ],
      'A candidate applied through the careers page. The CV is available in the admin dashboard.',
    ),
  };
}
export function applicationAutoReply(name: string, jobTitle: string, siteName: string) {
  return {
    subject: `We received your application - ${jobTitle.slice(0, 80)}`,
    ...layout(
      `Thanks for applying, ${name.split(' ')[0] ?? name}`,
      [['Role', jobTitle]],
      `We have received your application and our team will review it. - The ${siteName} team`,
    ),
  };
}
export function passwordResetMail(link: string) {
  return {
    subject: 'Reset your Cerfern admin password',
    ...layout(
      'Password reset',
      [['Reset link (valid 30 minutes)', link]],
      'Someone asked to reset the password for this account. If it was not you, ignore this email.',
    ),
  };
}
