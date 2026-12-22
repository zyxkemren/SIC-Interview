import { useId } from 'react';
import { LOGO } from '@/lib/ui/logo';

// plain = hanya hiasan (bukan link), dipakai di contoh tampilan HP dan footer
export function Brand({ plain = false }) {
  const cut = `kkcut${useId().replace(/[^\w-]/g, '')}`;
  const Tag = plain ? 'span' : 'a';
  return (
    <Tag {...(plain ? {} : { href: '/' })} className="kk-brand">
      <svg viewBox="0 0 380 380" width="32" height="32" aria-hidden="true" className="kk-logo">
        <mask id={cut}><rect width="380" height="380" fill="#fff" /><path d={LOGO.glint} fill="none" stroke="#000" strokeWidth="40" strokeLinecap="round" /></mask>
        <g mask={`url(#${cut})`}><path className="m3logo" d={LOGO.bubble} /></g>
      </svg>
      <span>kata kaca</span>
    </Tag>
  );
}

export const Footer = () => <footer className="kk-footer">© alba membantai</footer>;
