import './globals.css';

export const metadata = {
  title: 'Interview Mirror',
  description: 'Hasil latihan interview dari Interview Mirror',
};

export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#000000' };

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
