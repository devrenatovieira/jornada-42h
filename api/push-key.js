/** GET /api/push-key — chave pública VAPID para o navegador assinar o push (não é segredo). */
export function GET() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  if (!publicKey) return Response.json({ error: 'Push não configurado.' }, { status: 503 });
  return Response.json({ publicKey }, { headers: { 'Cache-Control': 'public, max-age=3600' } });
}
