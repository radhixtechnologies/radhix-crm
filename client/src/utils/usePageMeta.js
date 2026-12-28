import { useEffect } from 'react';

const DEFAULT_TITLE = 'Radhix CRM — Enterprise Multi-Industry SaaS';
const DEFAULT_DESC =
  'All-in-one multi-industry SaaS CRM for Sales Pipelines, Meta/IndiaMART Lead Automation, WhatsApp Inbox, Field GPS Visits, AI Copilot, GST/Tally Billing, Universal POS, HRM & Freelancer Portals.';

function upsertMeta(attr, key, content) {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/**
 * Lightweight per-route SEO / OpenGraph metadata updater (zero external dependency).
 */
export function usePageMeta({ title, description, path } = {}) {
  useEffect(() => {
    const nextTitle = title ? `${title} | Radhix CRM` : DEFAULT_TITLE;
    const nextDesc = description || DEFAULT_DESC;
    document.title = nextTitle;
    upsertMeta('name', 'description', nextDesc);
    upsertMeta('property', 'og:title', nextTitle);
    upsertMeta('property', 'og:description', nextDesc);
    upsertMeta('name', 'twitter:title', nextTitle);
    upsertMeta('name', 'twitter:description', nextDesc);

    if (path && typeof window !== 'undefined') {
      const canonicalHref = `${window.location.origin}${path.startsWith('/') ? path : `/${path}`}`;
      let link = document.querySelector('link[rel="canonical"]');
      if (!link) {
        link = document.createElement('link');
        link.setAttribute('rel', 'canonical');
        document.head.appendChild(link);
      }
      link.setAttribute('href', canonicalHref);
      upsertMeta('property', 'og:url', canonicalHref);
    }

    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [title, description, path]);
}

export default usePageMeta;
