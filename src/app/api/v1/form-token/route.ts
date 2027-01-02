import { NextResponse } from 'next/server';
import { generateFormToken } from '@/infrastructure/security/form-token';

export const dynamic = 'force-dynamic';

export async function GET() {
  const token = await generateFormToken();
  const response = NextResponse.json(
    { success: true },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
  response.cookies.set('bm_form_init', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 3600,
  });
  return response;
}
