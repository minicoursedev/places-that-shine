// 設計師列表模式 <main id="stage-list">: filter the search rows in memory, render 60 cards at a time,
// Fill each card’s logo and works gallery as it scrolls into view.
import { state, toast, findBoothIn } from '../state.js';
import { loadSearch, loadAisle, aisleOfBooth } from '../data.js?v=20261126-booth-order';
import { goToBooth } from '../nav.js?v=20261127-hall-og';
import { openBooth } from './booth.js?v=20261204-clicks';
import { thumbnailUrl, retryOriginal } from '../images.js';
import { loadProducts } from '../products.js?v=20261126-vote-hall';
import { designerPath, designerSharePath, designerWalkPath } from '../routes.js?v=20261126-vote-hall';

const PAGE = 60;
const TYPES = ['漫畫', '插圖', '小說', '攝影', '有聲'];

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n || 0).toLocaleString('zh-TW');
const norm = s => String(s || '').toLowerCase().normalize('NFKC');

export function mountList(container) {
  const f = { hall: '', zone: '', types: new Set(), q: '' };
  let rows = null;      // Search rows from designer.json
  let results = [];
  let shown = 0;
  let loading = null;
  let entryHall = '';
  let scrollTop = 0;
  const cardRows = new WeakMap();

  const halls = () => state.index?.halls || [];
  const hallName = code => halls().find(h => h.code === code)?.name || code;

  container.innerHTML = `
    <div class="ls-wrap">
      <h1 class="ls-title">設計師列表</h1>
      <p class="ls-intro" hidden></p>
      <form class="ls-filters" role="search">
        <label class="ls-search"><span class="ls-sr">搜尋</span>
          <input type="search" name="q" placeholder="搜尋設計師名稱、攤位編號" autocomplete="off" enterkeyhint="search"></label>
        <div class="ls-line">
          <div class="ls-chips" role="group" aria-label="館">
            <button type="button" class="chip" data-hall="" aria-pressed="true">全部館</button>
            ${halls().map(h => `<button type="button" class="chip" data-hall="${h.code}" aria-pressed="false">${esc(h.name)}</button>`).join('')}
          </div>
          <label class="ls-zone"><span>區</span><select name="zone" disabled><option value="">全部區</option></select></label>
        </div>
        <div class="ls-line">
          <div class="ls-chips" role="group" aria-label="作品類型">
            ${TYPES.map(t => `<button type="button" class="chip" data-type="${t}" aria-pressed="false">${t}</button>`).join('')}
          </div>
        </div>
      </form>
      <div class="ls-toolbar">
        <div class="ls-summary" aria-live="polite">
          <b class="ls-count">讀取中</b><span class="ls-cond"></span>
          <button type="button" class="link-btn ls-clear" hidden>清除篩選</button>
        </div>
        <button type="button" class="btn ls-view" aria-controls="designer-list-grid">只看代表作</button>
      </div>
      <div class="ls-grid ls-grid-designer" id="designer-list-grid"></div>
      <p class="ls-empty" hidden><span></span> <a class="link-btn ls-empty-aisle" hidden></a></p>
      <div class="ls-more"><button type="button" class="btn" hidden>再多 60 攤</button></div>
    </div>`;

  const $ = sel => container.querySelector(sel);
  const grid = $('.ls-grid');
  const input = $('input[name="q"]');
  const zoneSel = $('select[name="zone"]');
  const moreBtn = $('.ls-more .btn');
  const sentinel = $('.ls-more');

  // ---------- rows
  const toRow = r => ({
    id: r[0], store: r[1] || '', owner: r[2] || '', zone: r[3] || '', hall: r[4] || r[0][0], type: r[5] || '',
    hay: norm([r[0], r[1], r[2], r[3]].join(' ')),
  });

  async function ensureRows() {
    if (!rows) rows = await Promise.all((await loadSearch()).map(async r => {
      const aisle = await loadAisle(aisleOfBooth(r[0]));
      const booth = findBoothIn(aisle, r[0]);
      const store = aisle.stores[booth.store];
      return { ...toRow(r), designerId: booth.store, booth, designer: store };
    }));
  }

  function filterRows() {
    const q = norm(input.value.trim());
    const words = q ? q.split(/\s+/) : [];
    results = rows.filter(r =>
      (!f.hall || r.hall === f.hall) &&
      (!f.zone || r.zone === f.zone) &&
      (!f.types.size || f.types.has(r.type)) &&
      words.every(w => r.hay.includes(w)));
  }

  // ---------- filters UI
  function fillZones() {
    const hall = halls().find(h => h.code === f.hall);
    const names = [];
    if (hall) {
      for (const row of (rows || []).filter(row => row.hall === hall.code)) {
        if (!names.includes(row.zone)) names.push(row.zone);
      }
    }
    if (!names.includes(f.zone)) f.zone = '';
    zoneSel.disabled = names.length === 0;
    zoneSel.innerHTML = `<option value="">全部區</option>` + names.map(n => `<option value="${esc(n)}"${n === f.zone ? ' selected' : ''}>${esc(n)}</option>`).join('');
  }

  function selectHall(code) {
    f.hall = code;
    for (const button of container.querySelectorAll('[data-hall]')) {
      button.setAttribute('aria-pressed', String(button.dataset.hall === code));
    }
    fillZones();
  }

  function summary() {
    $('.ls-count').textContent = `共 ${fmt(results.length)} 攤`;
    const parts = [];
    parts.push(f.hall ? hallName(f.hall) : '全部館');
    if (f.zone) parts.push(f.zone);
    if (f.types.size) parts.push(TYPES.filter(t => f.types.has(t)).join('、'));
    const q = input.value.trim();
    if (q) parts.push(`搜尋「${q}」`);
    $('.ls-cond').textContent = parts.join('・');
    $('.ls-clear').hidden = !(f.hall || f.zone || f.types.size || q);
  }

  function showEmptyState() {
    const empty = $('.ls-empty');
    empty.hidden = results.length > 0;
    if (empty.hidden) return;
    const hall = halls().find(item => item.code === f.hall);
    const emptyHall = hall && !rows.some(row => row.hall === hall.code);
    empty.querySelector('span').textContent = emptyHall
      ? `${hall.name}目前尚無設計師攤位。`
      : rows.length ? '沒有符合的設計師。換個關鍵字，或少選一點條件。' : '目前尚無設計師資料。';
    const aisle = emptyHall ? hall.aisles[0] : null;
    const link = $('.ls-empty-aisle');
    link.hidden = !aisle;
    if (aisle) {
      link.textContent = `進入 ${aisle.code} 走道`;
      link.href = designerWalkPath(aisle.code);
    }
  }

  // ---------- cards
  const coverIO = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      coverIO.unobserve(e.target);
      fillCardImages(e.target);
    }
  }, { rootMargin: '400px 0px' });

  const moreIO = new IntersectionObserver(entries => {
    if (entries.some(e => e.isIntersecting) && !container.hidden) renderMore();
  }, { rootMargin: '600px 0px' });
  moreIO.observe(sentinel);

  function cardHtml(r) {
    const path = esc(r.designer.primaryHall === r.hall
      ? designerPath(r.designerId) : designerSharePath(r.designerId, r.hall));
    const name = esc(r.store);
    const workCount = r.designer?.productsUrl ? 0 : r.booth.works.length;
    const hasWorks = Boolean(r.booth.works.length || r.designer?.productsUrl);
    const profileLabel = hasWorks ? '看作品' : '看介紹';
    return `<article class="lc lc-designer" data-id="${esc(r.id)}" data-click-label="查看設計師" data-click-item="${name}" data-click-placement="設計師列表" data-click-destination="${path}">
      <div class="lc-heading"><span class="lc-logo lc-cv" aria-hidden="true"${r.designer?.avatar ? '' : ' hidden'}></span><h3 class="lc-name"><a class="lc-open" href="${path}" data-click-label="查看設計師" data-click-item="${name}" data-click-placement="設計師列表">${name}</a></h3></div>
      <div class="lc-meta">
        <span class="lc-id mono">${esc(r.id)}</span>
        <span class="lc-work-count"${workCount ? '' : ' hidden'}>${fmt(workCount)} 件作品</span>
        ${r.type ? `<span class="lc-type">${esc(r.type)}</span>` : ''}
      </div>
      <p class="lc-zone">${esc(hallName(r.hall))}・${esc(r.zone)}</p>
      ${r.designer?.description ? `<p class="lc-intro">${esc(r.designer.description)}</p>` : ''}
      <div class="lc-actions">
        <a class="btn btn-primary lc-profile" href="${path}" aria-label="${profileLabel} ${name}" data-click-label="查看設計師" data-click-item="${name}" data-click-placement="設計師列表">${profileLabel}</a>
        <button type="button" class="btn lc-walk" aria-label="去攤位 ${name}" data-click-label="去攤位" data-click-item="${name}" data-click-placement="設計師列表" data-click-destination="${esc(designerWalkPath(r.id.split('-')[0], r.id))}">去攤位</button>
      </div>
      <div class="lc-covers" hidden></div>
    </article>`;
  }

  function renderMore(count = PAGE) {
    if (shown >= results.length) return;
    const first = shown;
    const next = results.slice(first, first + count);
    shown += next.length;
    grid.insertAdjacentHTML('beforeend', next.map(cardHtml).join(''));
    for (const [index, row] of next.entries()) {
      const card = grid.children[first + index];
      cardRows.set(card, row);
      coverIO.observe(card);
    }
    moreBtn.hidden = shown >= results.length;
    moreBtn.textContent = `再多 ${Math.min(PAGE, results.length - shown)} 攤`;
  }

  function slotFill(slot, cover, alt = '') {
    const img = new Image();
    img.alt = alt;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer-when-downgrade';
    img.onload = () => slot.classList.add('is-loaded');
    img.onerror = () => { if (retryOriginal(img)) return; img.remove(); slot.classList.add('is-blank'); };
    img.dataset.original = cover;
    img.src = thumbnailUrl(cover);
    slot.append(img);
  }

  async function fillCardImages(card) {
    if (!card.isConnected) return;
    const { booth, designer, store: name } = cardRows.get(card);
    const avatar = designer?.avatar;
    if (avatar) slotFill(card.querySelector('.lc-logo'), avatar);

    let works = booth.works;
    let productCount;
    if (designer?.productsUrl) {
      try {
        const products = await loadProducts(designer.productsUrl, booth.store, booth.id[0]);
        works = products.filter(work => !work.pinned || work.cover !== avatar);
        productCount = works.length;
      } catch {
        // The catalogue’s inline previews remain usable when the full gallery cannot load.
      }
    }
    if (!card.isConnected) return;
    if (productCount !== undefined) {
      const count = card.querySelector('.lc-work-count');
      count.textContent = `${fmt(productCount)} 件作品`;
      count.hidden = !productCount;
    }
    const gallery = card.querySelector('.lc-covers');
    const representative = works.find(work => work.cover && work.cover !== avatar) || works[0];
    for (const work of works) {
      const slot = document.createElement('span');
      slot.className = 'lc-cv';
      if (work === representative) slot.classList.add('lc-representative');
      slotFill(slot, work.cover, work.name);
      gallery.append(slot);
    }
    gallery.hidden = !works.length;
    if (designer?.productsUrl && !works.length) {
      const link = card.querySelector('.lc-profile');
      link.textContent = '看介紹';
      link.setAttribute('aria-label', `看介紹 ${name}`);
    }
  }

  // ---------- refresh
  async function refresh(savedScroll) {
    const p = (loading = (async () => { await ensureRows(); })());
    try { await p; } catch {
      $('.ls-count').textContent = '讀取失敗';
      toast('設計師資料讀取失敗，請重新整理再試一次');
      return;
    }
    if (p !== loading) return;
    fillZones();
    filterRows();
    container.querySelector('[aria-label="作品類型"]').hidden = !rows.some(row => row.type);
    summary();
    for (const c of grid.children) coverIO.unobserve(c);
    grid.textContent = '';
    shown = 0;
    showEmptyState();
    moreBtn.hidden = true;
    renderMore(savedScroll?.shown || PAGE);
    const anchor = savedScroll?.anchorId && grid.querySelector(`[data-id="${CSS.escape(savedScroll.anchorId)}"]`);
    if (anchor) {
      // Restore after the galleries that affect the saved card's position are laid out.
      const end = anchor.getBoundingClientRect().top + window.innerHeight;
      const cards = [...grid.children].filter(card => card.getBoundingClientRect().top <= end);
      await Promise.all(cards.map(card => {
        coverIO.unobserve(card);
        return fillCardImages(card);
      }));
      if (p !== loading) return;
    }
    scrollTop = anchor
      ? Math.max(0, anchor.getBoundingClientRect().top + window.scrollY - savedScroll.anchorTop)
      : savedScroll?.top ?? 0;
    if (!container.hidden) window.scrollTo(0, scrollTop);
  }

  // ---------- events
  $('.ls-filters').addEventListener('submit', e => e.preventDefault());
  const viewButton = $('.ls-view');
  viewButton.addEventListener('click', () => {
    const compact = grid.classList.toggle('ls-grid-compact');
    viewButton.textContent = compact ? '展開全部作品' : '只看代表作';
  });
  let timer = 0;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => refresh(), 140); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(timer); refresh(); input.blur(); } });

  container.addEventListener('click', e => {
    const t = e.target;
    const hallChip = t.closest('[data-hall]');
    if (hallChip && container.contains(hallChip)) {
      selectHall(hallChip.dataset.hall);
      return refresh();
    }
    const typeChip = t.closest('[data-type]');
    if (typeChip) {
      const ty = typeChip.dataset.type;
      if (f.types.has(ty)) f.types.delete(ty); else f.types.add(ty);
      typeChip.setAttribute('aria-pressed', String(f.types.has(ty)));
      return refresh();
    }
    if (t.closest('.ls-clear')) {
      f.hall = ''; f.zone = ''; f.types.clear(); input.value = '';
      for (const b of container.querySelectorAll('[data-hall],[data-type]')) b.setAttribute('aria-pressed', String(b.dataset.hall === ''));
      fillZones();
      return refresh();
    }
    if (t.closest('.ls-more .btn')) return renderMore();
    const card = t.closest('.lc');
    if (!card) return;
    const id = card.dataset.id;
    if (t.closest('.lc-walk')) {
      goToBooth(id);
      return;
    }
    if (t.closest('.lc-open, .lc-profile')) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      openBooth(id);
      return;
    }
    if (!t.closest('button, a')) openBooth(id);
  });

  zoneSel.addEventListener('change', () => { f.zone = zoneSel.value; refresh(); });
  return {
    show({ hall, page, restoreScroll, savedScroll } = {}) {
      $('.ls-title').textContent = page?.heading || page?.name || '設計師列表';
      const intro = $('.ls-intro');
      intro.textContent = page?.description || '';
      intro.hidden = !intro.textContent;
      const nextHall = halls().some(item => item.code === hall) ? hall : '';
      const filterChanged = nextHall !== entryHall && (nextHall !== '' || f.hall === entryHall);
      if (filterChanged) selectHall(nextHall);
      entryHall = nextHall;
      if (!rows || filterChanged) refresh(savedScroll);
      else if (restoreScroll) window.scrollTo(0, scrollTop);
    },
    hide() {
      clearTimeout(timer);
      scrollTop = window.scrollY;
    },
    getScroll() {
      const top = window.scrollY;
      const visible = top > 0 && [...grid.children].filter(card => {
        const rect = card.getBoundingClientRect();
        return rect.top < window.innerHeight && rect.bottom > 0;
      });
      const anchor = visible && (visible.find(card => card.getBoundingClientRect().top >= 0) || visible[0]);
      return { top, shown, anchorId: anchor?.dataset.id, anchorTop: anchor?.getBoundingClientRect().top };
    },
  };
}
