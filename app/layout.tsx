import type { Metadata, Viewport } from 'next';
import '@fontsource/saira-condensed/500.css';
import '@fontsource/saira-condensed/600.css';
import '@fontsource/saira-condensed/800.css';
import './globals.css';

const url = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000';
const description = 'Corrida de resistência no navegador, com cara de fliperama: ultrapasse a cota de carros antes de o dia acabar e entre no ranking.';
export const metadata: Metadata = {
  metadataBase: new URL(url), title: 'CarToon Race', description,
  openGraph: { title: 'CarToon Race', description, locale: 'pt_BR', type: 'website' },
  twitter: { card: 'summary_large_image' },
  appleWebApp: { capable: true, title: 'CarToon Race', statusBarStyle: 'black' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#4a1220' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
