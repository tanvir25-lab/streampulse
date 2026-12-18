import type { PagesContext } from '../../types.ts';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env, params } = context;
  const filename = typeof params.file === 'string' ? params.file : '';

  if (!/^[a-f0-9-]+\.(png|jpg|webp)$/i.test(filename)) {
    return new Response('Invalid filename', { status: 400 });
  }
  if (!env.DB) {
    return new Response('Not found', { status: 404 });
  }

  const row = await env.DB.prepare(
    'SELECT mime_type, data_base64 FROM uploaded_logos WHERE filename = ? LIMIT 1',
  )
    .bind(filename)
    .first<{ mime_type: string; data_base64: string }>();

  if (!row) {
    return new Response('Not found', { status: 404 });
  }

  const binary = atob(row.data_base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return new Response(bytes, {
    headers: {
      'Content-Type': row.mime_type,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
