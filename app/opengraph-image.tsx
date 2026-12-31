import { ImageResponse } from 'next/og';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'CarToon Racing';

// Desenho só com blocos: céu, sol, gramado e pista.
const box = (left: number, top: number, width: number, height: number, background: string, borderRadius = 0) => ({ position: 'absolute' as const, display: 'flex', left, top, width, height, background, borderRadius });

export default function Image() {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: '#2a9bf5' }}>
      <div style={box(980, 60, 130, 130, '#ffe25a', 65)} />
      <div style={box(0, 360, 1200, 270, '#4cb82e')} />
      <div style={box(0, 410, 1200, 170, '#5a5a72')} />
      <div style={box(0, 400, 1200, 14, '#e8304a')} />
      <div style={box(0, 576, 1200, 14, '#e8304a')} />
      {[40, 280, 520, 760, 1000].map(x => <div key={x} style={box(x, 488, 140, 14, '#ffffff')} />)}
      <div style={{ position: 'absolute', left: 70, top: 90, display: 'flex', fontSize: 120, color: '#fff', padding: '4px 40px 14px', background: '#4a1220', borderRadius: 20 }}>CarToon Racing</div>
    </div>, size);
}
