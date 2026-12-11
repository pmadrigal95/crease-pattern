import { VisualDirection } from './src/config/visual-direction';

/**
 * Site behaviour only. Personal data (name, role, contact) lives in
 * src/content/profile.json and is read through src/lib/profile.ts.
 */
export interface SiteConfig {
  /**
   * Canonical origin: canonical links, the sitemap and absolute URLs. astro.config.ts reads it
   * too, and worker/canonical.ts sends the former workers.dev host here.
   */
  url: string;
  /** Identity rendered by default; visitors can switch it from the inspector. */
  visualDirection: VisualDirection;
  /** The identity switcher is a public feature of the inspector, not a dev flag. */
  showDirectionSwitcher: boolean;
  /**
   * Cloudflare Web Analytics (cookieless). The token is public by design: it ships in every
   * page. The beacon loads only on `hosts`, so local runs and CI never report visits, and
   * never when the browser sends Global Privacy Control or Do Not Track. The Web Analytics site
   * in Cloudflare still carries the workers.dev name; its token counts visits on any host.
   */
  webAnalytics: { token: string; hosts: string[] };
  /** The public source repository: footer links, the home page and each post's change history. */
  repository: string;
  /**
   * Comments on Precrease posts, through giscus (GitHub Discussions), loaded only when a reader
   * asks for them. null keeps comments off. The ids come from https://giscus.app after
   * Discussions is enabled on the repository; they are public by design.
   */
  comments: { repo: string; repoId: string; category: string; categoryId: string } | null;
  /**
   * Precrease by email (ADR 0010). While `open` is false the sheet is nowhere on the site; the
   * pages each step lands on are built either way. Open since confirmation emails are sent
   * (worker/mail.ts).
   */
  newsletter: { open: boolean };
  /**
   * Precrease's own accounts, where a short video of each essay goes out the day it does. Shown
   * on the subscribe page; they are Precrease's, not the owner's (those live in profile.json).
   */
  precreaseSocial: { name: string; href: string }[];
}

const siteConfig: SiteConfig = {
  url: 'https://pablomadrigal.dev',
  visualDirection: VisualDirection.ContourLines,
  showDirectionSwitcher: true,
  webAnalytics: {
    token: 'a9ae426006c346c190a3e268f0de224b',
    hosts: ['pablomadrigal.dev'],
  },
  repository: 'https://github.com/pmadrigal95/crease-pattern',
  comments: {
    repo: 'pmadrigal95/crease-pattern',
    repoId: 'R_kgDOVVicpg',
    category: 'Precrease',
    categoryId: 'DIC_kwDOVVicps4DLAZ6',
  },
  newsletter: { open: true },
  precreaseSocial: [
    { name: 'Instagram', href: 'https://www.instagram.com/readprecrease/' },
    { name: 'Facebook', href: 'https://www.facebook.com/readprecrease/' },
    { name: 'TikTok', href: 'https://www.tiktok.com/@precrease.by.pablo' },
  ],
};

export default siteConfig;
