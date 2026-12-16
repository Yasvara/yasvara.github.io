import {
  DEFAULT_DOC_SLUG,
  DOC_CATEGORIES,
  DOC_PAGES,
  DocBlock,
  DocCategoryId,
  DocPage,
} from './docsContent';

export interface DocCategoryGroup {
  readonly id: DocCategoryId;
  readonly label: string;
  readonly pages: readonly DocPage[];
}

export interface DocSearchHit {
  readonly slug: string;
  readonly pageTitle: string;
  readonly categoryLabel: string;
  readonly sectionId: string;
  readonly sectionHeading: string;
  readonly snippet: string;
  readonly score: number;
}

const SITE_ORIGIN = 'https://yasvara.github.io';

export function getDocCategoryLabel(categoryId: DocCategoryId): string {
  return DOC_CATEGORIES.find((c) => c.id === categoryId)?.label ?? 'Documentation';
}

export function getDocCategories(): readonly DocCategoryGroup[] {
  return DOC_CATEGORIES.map((cat) => ({
    id: cat.id,
    label: cat.label,
    pages: DOC_PAGES.filter((p) => p.category === cat.id),
  })).filter((g) => g.pages.length > 0);
}

export function getDocPath(slug: string): string {
  const page = getDocPageBySlug(slug);
  return `/docs/${page.slug}/`;
}

export function parseDocsSlugFromPathname(pathname: string): string {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  const match = clean.match(/\/docs(?:\/([^/]+))?$/);
  if (!match || !match[1]) return DEFAULT_DOC_SLUG;
  const candidate = match[1];
  const exists = DOC_PAGES.some((p) => p.slug === candidate);
  return exists ? candidate : DEFAULT_DOC_SLUG;
}

export function getDocPageBySlug(slug: string | null | undefined): DocPage {
  if (slug) {
    const clean = slug.trim().toLowerCase();
    const found = DOC_PAGES.find((p) => p.slug === clean);
    if (found) return found;
  }
  return DOC_PAGES[0];
}

export function getDocAdjacentPages(slug: string): {
  readonly prev: DocPage | null;
  readonly next: DocPage | null;
} {
  const idx = DOC_PAGES.findIndex((p) => p.slug === slug);
  if (idx < 0) return { prev: null, next: DOC_PAGES[1] ?? null };
  return {
    prev: idx > 0 ? DOC_PAGES[idx - 1] : null,
    next: idx + 1 < DOC_PAGES.length ? DOC_PAGES[idx + 1] : null,
  };
}

function blockToPlainText(block: DocBlock): string {
  switch (block.type) {
    case 'paragraph':
      return block.text.replace(/`/g, '');
    case 'callout':
      return `${block.title} ${block.text}`.replace(/`/g, '');
    case 'code':
      return `${block.label ?? ''} ${block.code}`;
    case 'list':
      return block.items
        .map((item) => `${item.lead ?? ''} ${item.text}`.replace(/`/g, ''))
        .join(' ');
    case 'table':
      return [
        block.headers.join(' '),
        ...block.rows.map((row) => row.join(' ').replace(/`/g, '')),
      ].join(' ');
    case 'portal':
      return block.fallbackText;
  }
}

function extractSnippet(text: string, tokens: readonly string[], maxLen = 148): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  const lower = normalized.toLowerCase();
  let bestPos = -1;
  for (const tok of tokens) {
    const pos = lower.indexOf(tok);
    if (pos >= 0 && (bestPos < 0 || pos < bestPos)) {
      bestPos = pos;
    }
  }
  if (bestPos < 0 || normalized.length <= maxLen) {
    return normalized.length <= maxLen ? normalized : `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
  }
  const start = Math.max(0, bestPos - 36);
  const end = Math.min(normalized.length, start + maxLen);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < normalized.length ? '…' : '';
  return `${prefix}${normalized.slice(start, end).trim()}${suffix}`;
}

export function searchDocs(query: string, limit = 12): readonly DocSearchHit[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return DOC_PAGES.slice(0, Math.min(limit, 8)).map((page) => ({
      slug: page.slug,
      pageTitle: page.title,
      categoryLabel: getDocCategoryLabel(page.category),
      sectionId: page.sections[0]?.id ?? '',
      sectionHeading: stripInlineFormatting(page.sections[0]?.heading ?? page.navLabel),
      snippet: page.summary.replace(/`/g, ''),
      score: 1,
    }));
  }

  const tokens = trimmed.split(/\s+/).filter((t) => t.length > 0);
  const hits: DocSearchHit[] = [];

  for (const page of DOC_PAGES) {
    const catLabel = getDocCategoryLabel(page.category);
    const titleLower = page.title.toLowerCase();
    const navLower = page.navLabel.toLowerCase();
    const summaryLower = page.summary.toLowerCase();
    const keywordsJoined = page.keywords.join(' ').toLowerCase();

    let pageBaseScore = 0;
    for (const tok of tokens) {
      if (titleLower.includes(tok)) pageBaseScore += titleLower.startsWith(tok) ? 18 : 12;
      if (navLower.includes(tok)) pageBaseScore += 10;
      if (keywordsJoined.includes(tok)) pageBaseScore += 9;
      if (summaryLower.includes(tok)) pageBaseScore += 5;
      if (catLabel.toLowerCase().includes(tok)) pageBaseScore += 4;
    }

    let bestSection: { id: string; heading: string; text: string; score: number } | null = null;
    for (const section of page.sections) {
      const headingLower = section.heading.toLowerCase();
      const bodyText = section.blocks.map(blockToPlainText).join(' ');
      const bodyLower = bodyText.toLowerCase();
      let secScore = 0;
      for (const tok of tokens) {
        if (headingLower.includes(tok)) secScore += 11;
        if (bodyLower.includes(tok)) secScore += 4;
      }
      if (secScore > 0 && (!bestSection || secScore > bestSection.score)) {
        bestSection = {
          id: section.id,
          heading: section.heading,
          text: bodyText,
          score: secScore,
        };
      }
    }

    // Require every token to match somewhere in the page (title, keywords, summary, or sections)
    const fullHaystack = `${titleLower} ${navLower} ${catLabel.toLowerCase()} ${summaryLower} ${keywordsJoined} ${page.sections
      .map((s) => `${s.heading} ${s.blocks.map(blockToPlainText).join(' ')}`)
      .join(' ')
      .toLowerCase()}`;

    const allMatched = tokens.every((tok) => fullHaystack.includes(tok));
    if (!allMatched) continue;

    const totalScore = pageBaseScore + (bestSection?.score ?? 0);
    if (totalScore <= 0) continue;

    const fallbackSec = page.sections[0];
    hits.push({
      slug: page.slug,
      pageTitle: page.title,
      categoryLabel: catLabel,
      sectionId: bestSection?.id ?? fallbackSec?.id ?? '',
      sectionHeading: stripInlineFormatting(
        bestSection?.heading ?? fallbackSec?.heading ?? page.navLabel,
      ),
      snippet: extractSnippet(bestSection?.text ?? page.summary.replace(/`/g, ''), tokens),
      score: totalScore,
    });
  }

  hits.sort((a, b) => b.score - a.score || a.pageTitle.localeCompare(b.pageTitle));
  return hits.slice(0, limit);
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function stripInlineFormatting(raw: string): string {
  return raw.replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1');
}

/**
 * Formats inline backtick code spans (`code`) and bold spans (**bold**) safely,
 * tagging inline code with `translate="no" class="notranslate"` so Google Translate
 * preserves exact commands, filenames, and system properties.
 */
export function formatInlineRichText(raw: string): string {
  const escaped = escapeHtml(raw);
  const withCode = escaped.replace(
    /`([^`]+)`/g,
    '<code class="yv-inline-code notranslate" translate="no">$1</code>',
  );
  return withCode.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

function renderBlockHtml(block: DocBlock, codeIndexRef: { n: number }): string {
  switch (block.type) {
    case 'paragraph':
      return `<p class="yv-doc-p">${formatInlineRichText(block.text)}</p>`;
    case 'callout':
      return `<aside class="yv-doc-callout yv-doc-callout-${block.tone}" role="note">
  <div class="yv-doc-callout-title">${escapeHtml(block.title)}</div>
  <p class="yv-doc-callout-body">${formatInlineRichText(block.text)}</p>
</aside>`;
    case 'code': {
      const idx = codeIndexRef.n++;
      const labelHtml = block.label
        ? `<span class="yv-code-label notranslate" translate="no">${escapeHtml(block.label)}</span>`
        : `<span class="yv-code-label notranslate" translate="no">${escapeHtml(block.language)}</span>`;
      return `<div class="yv-code-block" data-code-index="${idx}">
  <div class="yv-code-head">
    ${labelHtml}
    <button type="button" class="yv-copy-btn" data-copy-code="${idx}" aria-label="Copy code block">Copy</button>
  </div>
  <pre class="yv-code-pre notranslate" translate="no"><code class="language-${escapeHtml(block.language)} notranslate" translate="no">${escapeHtml(block.code)}</code></pre>
</div>`;
    }
    case 'list': {
      const tag = block.ordered ? 'ol' : 'ul';
      const items = block.items
        .map((item) => {
          const lead = item.lead ? `<strong>${formatInlineRichText(item.lead)}</strong> ` : '';
          return `<li>${lead}${formatInlineRichText(item.text)}</li>`;
        })
        .join('\n');
      return `<${tag} class="yv-doc-list ${block.ordered ? 'yv-doc-ol' : 'yv-doc-ul'}">\n${items}\n</${tag}>`;
    }
    case 'table': {
      const ths = block.headers.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join('');
      const trs = block.rows
        .map(
          (row) =>
            `<tr>${row.map((cell) => `<td>${formatInlineRichText(cell)}</td>`).join('')}</tr>`,
        )
        .join('\n');
      return `<div class="yv-table-wrap">
  <table class="yv-doc-table">
    <thead><tr>${ths}</tr></thead>
    <tbody>\n${trs}\n</tbody>
  </table>
</div>`;
    }
    case 'portal':
      return `<div class="yv-portal-mount" data-portal="${escapeHtml(block.widget)}"><p class="yv-doc-p">${escapeHtml(block.fallbackText)}</p></div>`;
  }
}

export function renderDocArticleInnerHtml(page: DocPage): string {
  const categoryLabel = getDocCategoryLabel(page.category);
  const adjacent = getDocAdjacentPages(page.slug);
  const codeIndexRef = { n: 0 };

  const sectionsHtml = page.sections
    .map((sec) => {
      const blocksHtml = sec.blocks.map((b) => renderBlockHtml(b, codeIndexRef)).join('\n');
      const plainHeading = stripInlineFormatting(sec.heading);
      return `<section class="yv-doc-section" id="${escapeHtml(sec.id)}" aria-labelledby="h-${escapeHtml(sec.id)}">
  <h2 id="h-${escapeHtml(sec.id)}" class="yv-doc-h2">
    <a class="yv-doc-anchor" href="#${escapeHtml(sec.id)}" data-doc-anchor="${escapeHtml(sec.id)}" aria-label="Link to ${escapeHtml(plainHeading)}">${formatInlineRichText(sec.heading)}</a>
  </h2>
  ${blocksHtml}
</section>`;
    })
    .join('\n');

  const prevHtml = adjacent.prev
    ? `<a class="yv-pager-card yv-pager-prev" href="/docs/${escapeHtml(adjacent.prev.slug)}/" data-doc-slug="${escapeHtml(adjacent.prev.slug)}">
  <span class="yv-pager-dir">Previous</span>
  <span class="yv-pager-title">${escapeHtml(adjacent.prev.navLabel)}</span>
</a>`
    : `<div class="yv-pager-spacer" aria-hidden="true"></div>`;

  const nextHtml = adjacent.next
    ? `<a class="yv-pager-card yv-pager-next" href="/docs/${escapeHtml(adjacent.next.slug)}/" data-doc-slug="${escapeHtml(adjacent.next.slug)}">
  <span class="yv-pager-dir">Next</span>
  <span class="yv-pager-title">${escapeHtml(adjacent.next.navLabel)}</span>
</a>`
    : `<div class="yv-pager-spacer" aria-hidden="true"></div>`;

  return `<article class="yv-doc-article" itemscope itemtype="https://schema.org/TechArticle">
  <nav class="yv-doc-breadcrumb" aria-label="Breadcrumb">
    <a href="/docs/overview/" data-doc-slug="overview">Docs</a>
    <span aria-hidden="true">/</span>
    <span>${escapeHtml(categoryLabel)}</span>
    <span aria-hidden="true">/</span>
    <span class="yv-doc-crumb-current">${escapeHtml(page.navLabel)}</span>
  </nav>
  <header class="yv-doc-header">
    <h1 class="yv-doc-h1" itemprop="headline">${escapeHtml(page.title)}</h1>
    <p class="yv-doc-lead" itemprop="description">${formatInlineRichText(page.summary)}</p>
    <div class="yv-doc-meta">
      <span>${escapeHtml(categoryLabel)}</span>
      <span class="yv-doc-meta-sep" aria-hidden="true">·</span>
      <span>${escapeHtml(page.readTime)}</span>
      <span class="yv-doc-meta-sep" aria-hidden="true">·</span>
      <span>Updated <time datetime="${escapeHtml(page.updatedAt)}">${escapeHtml(page.updatedAt)}</time></span>
      <span class="yv-doc-meta-sep" aria-hidden="true">·</span>
      <a class="yv-doc-source-link notranslate" translate="no" href="${escapeHtml(page.sourceRepo.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(page.sourceRepo.label)}</a>
    </div>
  </header>
  <div class="yv-doc-body" itemprop="articleBody">
    ${sectionsHtml}
  </div>
  <nav class="yv-doc-pager" aria-label="Documentation pagination">
    ${prevHtml}
    ${nextHtml}
  </nav>
</article>`;
}

export function buildDocSeoJsonLd(page: DocPage): Record<string, unknown> {
  const url = `${SITE_ORIGIN}/docs/${page.slug}/`;
  const categoryLabel = getDocCategoryLabel(page.category);
  const ogImage = `${SITE_ORIGIN}/assets/framefx/lapis-gbuffer.jpg`;
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'TechArticle',
      headline: page.title,
      description: page.description,
      url,
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': url,
      },
      image: {
        '@type': 'ImageObject',
        url: ogImage,
        width: 1280,
        height: 576,
      },
      datePublished: page.updatedAt,
      dateModified: page.updatedAt,
      inLanguage: 'en',
      author: {
        '@type': 'Person',
        '@id': `${SITE_ORIGIN}/#founder`,
        name: 'Mohammad Farid Hendianto',
        alternateName: 'IRedDragonICY',
        url: 'https://github.com/IRedDragonICY',
      },
      publisher: {
        '@type': 'Organization',
        '@id': `${SITE_ORIGIN}/#organization`,
        name: 'Yasvara AOSP',
        url: `${SITE_ORIGIN}/`,
      },
      keywords: page.keywords.join(', '),
      proficiencyLevel: 'Expert',
      about: {
        '@type': 'SoftwareApplication',
        '@id': `${SITE_ORIGIN}/#software`,
        name: 'Yasvara AOSP',
        operatingSystem: 'Android 17 (CodeLinaro QSSI 17.0)',
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
        { '@type': 'ListItem', position: 2, name: 'Docs', item: `${SITE_ORIGIN}/docs/` },
        { '@type': 'ListItem', position: 3, name: categoryLabel, item: url },
        { '@type': 'ListItem', position: 4, name: page.navLabel, item: url },
      ],
    },
  ];

  if (page.slug === 'webusb-flasher') {
    graph.push({
      '@type': 'WebApplication',
      name: 'Yasvara AOSP Browser WebUSB Fastboot Flasher',
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Windows, macOS, Linux, ChromeOS, Android',
      browserRequirements: 'Requires WebUSB (Chrome, Edge, Brave) and WebAssembly SIMD128',
      url,
      description: page.description,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
    });
  }

  if (page.schemaKind === 'HowTo') {
    graph.push({
      '@type': 'HowTo',
      name: page.title,
      description: page.description,
      step: page.sections.map((sec, idx) => ({
        '@type': 'HowToStep',
        position: idx + 1,
        name: stripInlineFormatting(sec.heading),
        url: `${url}#${sec.id}`,
      })),
    });
  } else if (page.schemaKind === 'FAQPage' && page.faqItems && page.faqItems.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: page.faqItems.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}
