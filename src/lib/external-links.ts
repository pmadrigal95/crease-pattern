/**
 * Links that leave the site open in a new tab, so the visitor keeps their place here. One rule for
 * every page, applied to the rendered HTML (src/middleware.ts): components, Markdown and data all
 * get it without each link remembering. A link is external when it's http(s) and points to another
 * host; the site's own absolute URLs, mailto: and relative links keep the same tab.
 *
 * Each one gets target="_blank", rel="noopener noreferrer" and, for screen readers, a hidden note
 * that it opens a new tab (WCAG technique G201). A link named by aria-label gets the note there,
 * since the label replaces its content.
 */

const ANCHOR = /<a\b([^>]*)>([\s\S]*?)<\/a>/g;
const HREF = /\bhref="(https?:\/\/[^"]+)"/;
const ARIA_LABEL = /\baria-label="([^"]*)"/;

/** True for an http(s) URL on a host other than `siteHost`. */
export const isExternal = (href: string, siteHost: string): boolean => {
  if (!/^https?:\/\//.test(href)) return false;
  try {
    return new URL(href).host !== siteHost;
  } catch {
    return false;
  }
};

/** `attrs` (the inside of an <a> tag) with target and rel set, and the note in aria-label if any. */
const openingTag = (attrs: string, note: string): string => {
  let out = attrs;
  if (!/\btarget=/.test(out)) out += ' target="_blank"';
  if (!/\brel=/.test(out)) out += ' rel="noopener noreferrer"';
  return out.replace(ARIA_LABEL, (_, label: string) =>
    label.includes(note) ? `aria-label="${label}"` : `aria-label="${label} (${note})"`,
  );
};

/**
 * `html` with every external link opening a new tab. `note` is "opens in a new tab" in the page's
 * language; `siteHost` is the site's own host. Running it twice changes nothing.
 */
export const markExternalLinks = (html: string, siteHost: string, note: string): string => {
  const hidden = `<span class="sr-only"> (${note})</span>`;
  return html.replace(ANCHOR, (whole, attrs: string, content: string) => {
    const href = HREF.exec(attrs)?.[1];
    if (!href || !isExternal(href, siteHost)) return whole;
    const labelled = ARIA_LABEL.test(attrs);
    const body = labelled || content.includes(hidden) ? content : content + hidden;
    return `<a${openingTag(attrs, note)}>${body}</a>`;
  });
};
