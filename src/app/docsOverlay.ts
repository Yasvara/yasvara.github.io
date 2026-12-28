import './docsStyles.css';
import { hydrateDocsPortals } from './aospPortalViews';
import { DOC_PAGES, DocPage } from '../data/docsContent';
import {
  buildDocSeoJsonLd,
  DocSearchHit,
  escapeHtml,
  getDocCategories,
  getDocPageBySlug,
  getDocPath,
  parseDocsSlugFromPathname,
  renderDocArticleInnerHtml,
  searchDocs,
  stripInlineFormatting,
} from '../data/docsEngine';

export interface DocsOverlayOptions {
  readonly onCopyText: (text: string) => void;
  readonly onSlugChange?: (page: DocPage, pushHistory: boolean) => void;
}

const SEARCH_SUGGESTIONS = [
  'POCO F7',
  'Pentas',
  'Laras',
  'Lepas 120 FPS',
  'Tempel NFC',
  'yv install',
] as const;

const SEARCH_ICON_SVG =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const MENU_ICON_SVG =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h12"/></svg>';

export class DocsOverlayController {
  private readonly root: HTMLDivElement;
  private readonly progressBarEl: HTMLDivElement;
  private readonly sidebarNavEl: HTMLElement;
  private readonly mainEl: HTMLElement;
  private readonly tocListEl: HTMLUListElement;
  private readonly tocSourceLink: HTMLAnchorElement;
  private readonly searchBackdrop: HTMLDivElement;
  private readonly searchInput: HTMLInputElement;
  private readonly searchResultsEl: HTMLDivElement;

  private readonly options: DocsOverlayOptions;
  private open = false;
  private searchOpen = false;
  private drawerOpen = false;
  private currentPage: DocPage;
  private currentHits: readonly DocSearchHit[] = [];
  private selectedHitIndex = 0;
  private activeSectionId = '';
  private disposed = false;

  private readonly onScrollBound: () => void;
  private readonly onWindowKeyDownBound: (e: KeyboardEvent) => void;

  constructor(options: DocsOverlayOptions) {
    this.options = options;
    this.currentPage = getDocPageBySlug(parseDocsSlugFromPathname(window.location.pathname));

    // Reuse or create the semantic #yasvara-docs mount (seamlessly hydrating SSR docs)
    const existing = document.getElementById('yasvara-docs');
    if (existing instanceof HTMLDivElement) {
      this.root = existing;
      delete this.root.dataset.ssr;
      this.root.innerHTML = '';
    } else {
      this.root = document.createElement('div');
      this.root.id = 'yasvara-docs';
      document.body.appendChild(this.root);
    }
    document.documentElement.classList.remove('yv-ssr-doc');
    this.root.setAttribute('role', 'region');
    this.root.setAttribute('aria-label', 'Yasvara AOSP Documentation');
    this.root.dataset.open = '0';
    this.root.dataset.drawer = 'closed';

    this.root.innerHTML = `
      <div class="yv-docs-progress-track" aria-hidden="true"><div class="yv-docs-progress-fill"></div></div>
      <div class="yv-drawer-backdrop" data-close-drawer="1" aria-hidden="true"></div>
      <div class="yv-docs-shell">
        <div class="yv-docs-mobile-bar">
          <button type="button" class="yv-mobile-btn" data-toggle-drawer="1" aria-label="Open documentation menu">
            ${MENU_ICON_SVG}<span>Menu</span>
          </button>
          <button type="button" class="yv-mobile-btn" data-open-search="1" aria-label="Search documentation">
            ${SEARCH_ICON_SVG}<span>Search docs</span>
          </button>
        </div>

        <aside class="yv-docs-sidebar" aria-label="Documentation sections">
          <div class="yv-sidebar-release-bar notranslate" translate="no">
            <span class="yv-release-branch">yasvara-17.0</span>
            <span class="yv-sep" aria-hidden="true">·</span>
            <span class="yv-release-asb">ASB 2026-12-05</span>
          </div>
          <button type="button" class="yv-docs-search-trigger" data-open-search="1" aria-label="Search documentation (Ctrl+K)">
            <span class="yv-search-trigger-left">${SEARCH_ICON_SVG}<span>Search docs…</span></span>
            <span class="yv-kbd notranslate" translate="no">Ctrl K</span>
          </button>
          <nav class="yv-sidebar-nav" aria-label="Documentation pages"></nav>
        </aside>

        <main class="yv-docs-main" id="yasvara-docs-main" tabindex="-1"></main>

        <aside class="yv-docs-toc" aria-label="On this page">
          <div class="yv-docs-toc-card">
            <h2 class="yv-toc-title">On this page</h2>
            <ul class="yv-toc-list"></ul>
            <div class="yv-toc-footer">
              <div class="yv-toc-subhead">Release Portal</div>
              <a class="yv-toc-ext-link" href="/docs/builds-downloads/" data-doc-slug="builds-downloads">Signed Builds &amp; SHA-256</a>
              <a class="yv-toc-ext-link" href="/docs/webusb-flasher/" data-doc-slug="webusb-flasher">WebUSB Fastboot Flasher</a>
              <a class="yv-toc-ext-link" href="/docs/changelogs/" data-doc-slug="changelogs">Changelogs &amp; ASB Feed</a>
              <a class="yv-toc-ext-link" href="/docs/device-wiki-onyx/" data-doc-slug="device-wiki-onyx">POCO F7 (onyx) Wiki</a>
            </div>
            <div class="yv-toc-footer">
              <div class="yv-toc-subhead">Source &amp; Project</div>
              <a class="yv-toc-ext-link notranslate" translate="no" data-toc-source="1" href="https://github.com/Yasvara" target="_blank" rel="noopener noreferrer">View source on GitHub&nbsp;↗</a>
              <a class="yv-toc-ext-link" href="https://saweria.co/IRedDragonICY" target="_blank" rel="noopener noreferrer">Support @IRedDragonICY&nbsp;↗</a>
            </div>
          </div>
        </aside>
      </div>

      <div class="yv-search-backdrop" data-search-backdrop="1" data-open="0" role="dialog" aria-modal="true" aria-label="Search documentation">
        <div class="yv-search-dialog">
          <div class="yv-search-input-row">
            ${SEARCH_ICON_SVG}
            <input type="search" class="yv-search-input" placeholder="Search Yasvara AOSP, builds, changelogs, Pentas, Laras, POCO F7…" aria-label="Search documentation" autocomplete="off" spellcheck="false" />
            <button type="button" class="yv-search-close" data-close-search="1" aria-label="Close search">Esc</button>
          </div>
          <div class="yv-search-results" role="listbox" aria-label="Search results"></div>
          <div class="yv-search-footer">
            <span>Enter to open · ↑↓ to navigate</span>
            <span class="notranslate" translate="no">${DOC_PAGES.length} guides indexed</span>
          </div>
        </div>
      </div>
    `;

    this.progressBarEl = this.root.querySelector('.yv-docs-progress-fill') as HTMLDivElement;
    this.sidebarNavEl = this.root.querySelector('.yv-sidebar-nav') as HTMLElement;
    this.mainEl = this.root.querySelector('.yv-docs-main') as HTMLElement;
    this.tocListEl = this.root.querySelector('.yv-toc-list') as HTMLUListElement;
    this.tocSourceLink = this.root.querySelector('[data-toc-source="1"]') as HTMLAnchorElement;
    this.searchBackdrop = this.root.querySelector('.yv-search-backdrop') as HTMLDivElement;
    this.searchInput = this.root.querySelector('.yv-search-input') as HTMLInputElement;
    this.searchResultsEl = this.root.querySelector('.yv-search-results') as HTMLDivElement;

    this.renderSidebar();
    this.renderCurrentArticle();

    this.root.addEventListener('click', (e) => this.onRootClick(e));
    this.searchInput.addEventListener('input', () => {
      this.selectedHitIndex = 0;
      this.renderSearchResults(this.searchInput.value);
    });
    this.searchInput.addEventListener('keydown', (e) => this.onSearchInputKeyDown(e));

    this.onScrollBound = () => this.updateActiveTocOnScroll();
    this.root.addEventListener('scroll', this.onScrollBound, { passive: true });

    this.onWindowKeyDownBound = (e: KeyboardEvent) => {
      if (!this.open) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (this.searchOpen) {
          this.closeSearch();
        } else {
          this.openSearch();
        }
        return;
      }
      if (e.key === 'Escape') {
        if (this.searchOpen) {
          e.preventDefault();
          this.closeSearch();
        } else if (this.drawerOpen) {
          e.preventDefault();
          this.setDrawerOpen(false);
        }
      }
    };
    window.addEventListener('keydown', this.onWindowKeyDownBound);
  }

  public isOpen(): boolean {
    return this.open;
  }

  public isSearchFocused(): boolean {
    return this.open && this.searchOpen;
  }

  public getCurrentSlug(): string {
    return this.currentPage.slug;
  }

  public setGlassMenuOpen(glassMenuOpen: boolean): void {
    this.root.dataset.glassMenuOpen = glassMenuOpen ? '1' : '0';
  }

  public setVisible(visible: boolean, slug?: string, pushHistory = false): void {
    if (this.disposed) return;
    this.open = visible;
    this.root.dataset.open = visible ? '1' : '0';
    if (!visible) {
      this.closeSearch();
      this.setDrawerOpen(false);
      return;
    }
    const targetSlug = slug ?? parseDocsSlugFromPathname(window.location.pathname);
    this.navigateToSlug(targetSlug, '', pushHistory, false);

    // Support Schema.org WebSite SearchAction (?q=search_term)
    try {
      const params = new URLSearchParams(window.location.search);
      const initialQuery = params.get('q')?.trim();
      if (initialQuery) {
        this.openSearch(initialQuery);
      }
    } catch {
      // Ignore malformed URL search strings
    }
  }

  public navigateToSlug(
    slug: string,
    sectionId = '',
    pushHistory = true,
    smoothScroll = false,
  ): void {
    const page = getDocPageBySlug(slug);
    const changed = page.slug !== this.currentPage.slug;
    this.currentPage = page;

    if (changed || !this.mainEl.innerHTML) {
      this.renderSidebar();
      this.renderCurrentArticle();
    }

    this.setDrawerOpen(false);
    this.closeSearch();
    this.applyDocumentSeo(page, pushHistory);
    this.options.onSlugChange?.(page, pushHistory);

    if (sectionId) {
      this.scrollToSection(sectionId, smoothScroll);
    } else {
      this.root.scrollTo({ top: 0, behavior: smoothScroll ? 'smooth' : 'auto' });
      this.setActiveTocId(page.sections[0]?.id ?? '');
    }
  }

  public openSearch(initialQuery?: string): void {
    if (!this.open) return;
    this.searchOpen = true;
    this.searchBackdrop.dataset.open = '1';
    if (typeof initialQuery === 'string') {
      this.searchInput.value = initialQuery;
    }
    this.selectedHitIndex = 0;
    this.renderSearchResults(this.searchInput.value);
    window.requestAnimationFrame(() => {
      this.searchInput.focus();
      this.searchInput.select();
    });
  }

  public closeSearch(): void {
    if (!this.searchOpen) return;
    this.searchOpen = false;
    this.searchBackdrop.dataset.open = '0';
  }

  private setDrawerOpen(open: boolean): void {
    this.drawerOpen = open;
    this.root.dataset.drawer = open ? 'open' : 'closed';
  }

  private renderSidebar(): void {
    const groups = getDocCategories();
    this.sidebarNavEl.innerHTML = groups
      .map((group) => {
        const items = group.pages
          .map((page) => {
            const active = page.slug === this.currentPage.slug;
            return `<li>
  <a class="yv-sidebar-link" href="${escapeHtml(getDocPath(page.slug))}" data-doc-slug="${escapeHtml(page.slug)}"${active ? ' aria-current="page"' : ''}>${escapeHtml(page.navLabel)}</a>
</li>`;
          })
          .join('');
        return `<div class="yv-sidebar-group">
  <div class="yv-sidebar-group-title">${escapeHtml(group.label)}</div>
  <ul class="yv-sidebar-list">${items}</ul>
</div>`;
      })
      .join('');
  }

  private renderCurrentArticle(): void {
    const page = this.currentPage;
    this.mainEl.innerHTML = renderDocArticleInnerHtml(page);
    hydrateDocsPortals(this.mainEl, { onCopyText: this.options.onCopyText });

    this.tocListEl.innerHTML = page.sections
      .map(
        (sec, idx) =>
          `<li><a class="yv-toc-link" href="#${escapeHtml(sec.id)}" data-doc-anchor="${escapeHtml(sec.id)}" data-active="${idx === 0 ? '1' : '0'}">${escapeHtml(stripInlineFormatting(sec.heading))}</a></li>`,
      )
      .join('');
    this.activeSectionId = page.sections[0]?.id ?? '';
    this.tocSourceLink.href = page.sourceRepo.url;
    this.tocSourceLink.textContent = `${page.sourceRepo.label}\u00A0↗`;
    this.progressBarEl.style.transform = 'scaleX(0)';
  }

  private renderSearchResults(query: string): void {
    this.currentHits = searchDocs(query, 10);
    if (this.selectedHitIndex >= this.currentHits.length) {
      this.selectedHitIndex = 0;
    }

    if (this.currentHits.length === 0) {
      const sugHtml = SEARCH_SUGGESTIONS.map(
        (s) =>
          `<button type="button" class="yv-search-sug-btn" data-search-suggest="${escapeHtml(s)}">${escapeHtml(s)}</button>`,
      ).join('');
      this.searchResultsEl.innerHTML = `<div class="yv-search-empty">
  <div>No documentation matches “${escapeHtml(query.trim())}”. Try a topic below:</div>
  <div class="yv-search-suggestions">${sugHtml}</div>
</div>`;
      return;
    }

    this.searchResultsEl.innerHTML = this.currentHits
      .map((hit, idx) => {
        const selected = idx === this.selectedHitIndex;
        return `<button type="button" class="yv-search-item" role="option" aria-selected="${selected ? 'true' : 'false'}" data-selected="${selected ? '1' : '0'}" data-hit-index="${idx}">
  <span class="yv-search-item-head">
    <span class="yv-search-item-title">${escapeHtml(hit.pageTitle)}</span>
    <span class="yv-search-item-cat">${escapeHtml(hit.categoryLabel)}</span>
  </span>
  <span class="yv-search-item-sec">${escapeHtml(hit.sectionHeading)}</span>
  <span class="yv-search-item-snip">${escapeHtml(hit.snippet)}</span>
</button>`;
      })
      .join('');
  }

  private onSearchInputKeyDown(e: KeyboardEvent): void {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (this.currentHits.length > 0) {
        this.selectedHitIndex = (this.selectedHitIndex + 1) % this.currentHits.length;
        this.renderSearchResults(this.searchInput.value);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (this.currentHits.length > 0) {
        this.selectedHitIndex =
          (this.selectedHitIndex - 1 + this.currentHits.length) % this.currentHits.length;
        this.renderSearchResults(this.searchInput.value);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const hit = this.currentHits[this.selectedHitIndex];
      if (hit) {
        this.navigateToSlug(hit.slug, hit.sectionId, true, true);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      this.closeSearch();
    }
  }

  private onRootClick(e: MouseEvent): void {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;

    if (target.closest('[data-open-search="1"]')) {
      e.preventDefault();
      this.openSearch();
      return;
    }
    if (target.closest('[data-close-search="1"]') || target === this.searchBackdrop) {
      e.preventDefault();
      this.closeSearch();
      return;
    }
    if (target.closest('[data-toggle-drawer="1"]')) {
      e.preventDefault();
      this.setDrawerOpen(!this.drawerOpen);
      return;
    }
    if (target.closest('[data-close-drawer="1"]')) {
      e.preventDefault();
      this.setDrawerOpen(false);
      return;
    }

    const sugBtn = target.closest('[data-search-suggest]');
    if (sugBtn instanceof HTMLElement) {
      e.preventDefault();
      const q = sugBtn.dataset.searchSuggest ?? '';
      this.searchInput.value = q;
      this.selectedHitIndex = 0;
      this.renderSearchResults(q);
      this.searchInput.focus();
      return;
    }

    const hitBtn = target.closest('[data-hit-index]');
    if (hitBtn instanceof HTMLElement) {
      e.preventDefault();
      const idx = Number(hitBtn.dataset.hitIndex);
      const hit = this.currentHits[idx];
      if (hit) {
        this.navigateToSlug(hit.slug, hit.sectionId, true, true);
      }
      return;
    }

    const copyBtn = target.closest('[data-copy-code]');
    if (copyBtn instanceof HTMLButtonElement) {
      e.preventDefault();
      const block = copyBtn.closest('.yv-code-block');
      const codeEl = block?.querySelector('code');
      const text = codeEl?.textContent ?? '';
      if (text) {
        this.options.onCopyText(text);
        copyBtn.dataset.copied = '1';
        copyBtn.textContent = 'Copied';
        window.setTimeout(() => {
          copyBtn.dataset.copied = '0';
          copyBtn.textContent = 'Copy';
        }, 1600);
      }
      return;
    }

    const slugLink = target.closest('[data-doc-slug]');
    if (slugLink instanceof HTMLElement) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      const nextSlug = slugLink.dataset.docSlug ?? '';
      if (nextSlug) {
        this.navigateToSlug(nextSlug, '', true, false);
      }
      return;
    }

    const anchorLink = target.closest('[data-doc-anchor]');
    if (anchorLink instanceof HTMLElement) {
      e.preventDefault();
      const secId = anchorLink.dataset.docAnchor ?? '';
      if (secId) {
        this.scrollToSection(secId, true);
      }
    }
  }

  private scrollToSection(sectionId: string, smooth: boolean): void {
    const el = this.mainEl.querySelector(`#${CSS.escape(sectionId)}`);
    if (el instanceof HTMLElement) {
      const rootRect = this.root.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const nextTop = this.root.scrollTop + (elRect.top - rootRect.top) - 20;
      this.root.scrollTo({ top: Math.max(0, nextTop), behavior: smooth ? 'smooth' : 'auto' });
      this.setActiveTocId(sectionId);
    }
  }

  private updateActiveTocOnScroll(): void {
    if (!this.open) return;
    const maxScroll = Math.max(1, this.root.scrollHeight - this.root.clientHeight);
    const pct = Math.max(0, Math.min(1, this.root.scrollTop / maxScroll));
    this.progressBarEl.style.transform = `scaleX(${pct.toFixed(4)})`;

    const rootRect = this.root.getBoundingClientRect();
    let active = this.currentPage.sections[0]?.id ?? '';
    for (const sec of this.currentPage.sections) {
      const el = this.mainEl.querySelector(`#${CSS.escape(sec.id)}`);
      if (el instanceof HTMLElement) {
        const top = el.getBoundingClientRect().top - rootRect.top;
        if (top <= 110) {
          active = sec.id;
        }
      }
    }
    if (active && active !== this.activeSectionId) {
      this.setActiveTocId(active);
    }
  }

  private setActiveTocId(sectionId: string): void {
    this.activeSectionId = sectionId;
    const links = this.tocListEl.querySelectorAll('.yv-toc-link');
    links.forEach((node) => {
      if (node instanceof HTMLElement) {
        node.dataset.active = node.dataset.docAnchor === sectionId ? '1' : '0';
      }
    });
  }

  private applyDocumentSeo(page: DocPage, pushHistory: boolean): void {
    const path = getDocPath(page.slug);
    const fullUrl = `https://yasvara.github.io${path}`;
    document.title = page.seoTitle;

    const setMeta = (selector: string, attr: string, value: string): void => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute(attr, value);
    };
    setMeta('meta[name="description"]', 'content', page.description);
    setMeta('link[rel="canonical"]', 'href', fullUrl);
    setMeta('link[rel="alternate"][hreflang="en"]', 'href', fullUrl);
    setMeta('link[rel="alternate"][hreflang="x-default"]', 'href', fullUrl);
    setMeta('meta[property="og:url"]', 'content', fullUrl);
    setMeta('meta[property="og:title"]', 'content', page.seoTitle);
    setMeta('meta[property="og:description"]', 'content', page.description);
    setMeta('meta[name="twitter:title"]', 'content', page.seoTitle);
    setMeta('meta[name="twitter:description"]', 'content', page.description);

    // Update or inject dynamic per-article JSON-LD
    const existingLd = document.getElementById('yasvara-doc-jsonld');
    let ldScript: HTMLScriptElement;
    if (existingLd instanceof HTMLScriptElement) {
      ldScript = existingLd;
    } else {
      ldScript = document.createElement('script');
      ldScript.id = 'yasvara-doc-jsonld';
      ldScript.type = 'application/ld+json';
      document.head.appendChild(ldScript);
    }
    ldScript.textContent = JSON.stringify(buildDocSeoJsonLd(page));

    if (pushHistory) {
      try {
        const normalizedCurrent = window.location.pathname.replace(/\/+$/, '').toLowerCase();
        const normalizedNext = path.replace(/\/+$/, '').toLowerCase();
        if (normalizedCurrent !== normalizedNext) {
          const search = window.location.search || '';
          window.history.pushState({ tab: 'docs', slug: page.slug }, '', `${path}${search}`);
        }
      } catch {
        // Ignore History API restrictions in sandboxed iframes
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.root.removeEventListener('scroll', this.onScrollBound);
    window.removeEventListener('keydown', this.onWindowKeyDownBound);
    this.root.remove();
  }
}
