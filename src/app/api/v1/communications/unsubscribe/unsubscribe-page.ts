import { escapeHtml } from '@/infrastructure/security/vibeShield';

export function renderUnsubscribeResultPage(email: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Unsubscribe — BRANDMANIA</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex" />
  <style>
    body { background: #0D011A; color: #FAF7FF; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; box-sizing: border-box; }
    .card { border: 1px solid rgba(200, 130, 255, 0.16); background: #1A0033; max-width: 500px; padding: 40px; text-align: center; }
    h1 { font-size: 24px; margin: 0 0 16px; font-weight: 500; }
    p { color: #C4B8D8; font-size: 14px; line-height: 1.6; margin: 0 0 24px; overflow-wrap: anywhere; }
    a { color: #C882FF; text-decoration: underline; font-size: 13px; }
  </style>
</head>
<body>
  <main class="card">
    <h1>Unsubscribe Request Processed</h1>
    <p>If this link was valid, the address <strong>${escapeHtml(email)}</strong> has been removed from BRANDMANIA executive briefings and communications.</p>
    <a href="/">Return to BRANDMANIA</a>
  </main>
</body>
</html>`;
}
