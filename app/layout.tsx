import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'DeluluMumu — AI Novel Translation & Reading Platform',
  description: 'Soft-pastel Burmese novel translation workspace powered by Gemini AI',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
