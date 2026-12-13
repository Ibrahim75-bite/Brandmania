import { ImageResponse } from 'next/og';
import { resolveSiteOrigin } from '@/infrastructure/config/site-origin';

export const runtime = 'nodejs';
export const alt = 'BRANDMANIA — Branded for the Best';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

export default async function Image() {
  const host = new URL(resolveSiteOrigin()).host;
  const displayHost = host === 'brandmania.co' ? 'Brandmania.co' : host;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '60px 80px',
          backgroundColor: '#0D011A',
          backgroundImage:
            'radial-gradient(circle at 82% 18%, rgba(200, 130, 255, 0.24) 0%, rgba(22, 4, 41, 0.72) 45%, rgba(13, 1, 26, 1) 100%)',
          color: '#FAF7FF',
          border: '2px solid rgba(200, 130, 255, 0.35)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                backgroundColor: '#FAF7FF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <div
                style={{
                  width: '14px',
                  height: '14px',
                  borderRadius: '50%',
                  backgroundColor: '#0D011A',
                }}
              />
            </div>
            <span
              style={{
                fontSize: 24,
                fontWeight: 700,
                letterSpacing: '0.12em',
                color: '#FAF7FF',
              }}
            >
              BRANDMANIA
            </span>
          </div>
          <div
            style={{
              fontSize: 14,
              letterSpacing: '0.06em',
              color: '#C882FF',
              border: '1px solid rgba(200, 130, 255, 0.42)',
              backgroundColor: 'rgba(26, 0, 51, 0.85)',
              padding: '8px 18px',
            }}
          >
            UK &bull; US &bull; UAE &bull; $700,000+ ANNUAL REVENUE &bull; MUTUAL NDA
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div
            style={{
              fontSize: 74,
              fontWeight: 400,
              lineHeight: 1.04,
              letterSpacing: '-0.02em',
              color: '#FAF7FF',
            }}
          >
            Branded for the Best
          </div>
          <div
            style={{
              fontSize: 24,
              color: '#C4B8D8',
              lineHeight: 1.4,
              maxWidth: '920px',
            }}
          >
            Brand Direction &bull; Margin Recovery &bull; Consumer Scope
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid rgba(200, 130, 255, 0.28)',
            paddingTop: '24px',
            fontSize: 16,
            color: '#C4B8D8',
          }}
        >
          <span style={{ color: '#C882FF', letterSpacing: '0.06em' }}>{displayHost}</span>
          <span style={{ color: '#FAF7FF' }}>Track I Rebuild &bull; Track II Strategic Consultancy</span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
