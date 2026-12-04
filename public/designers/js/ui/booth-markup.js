import { thumbnailUrl } from '../images.js';
import { designerSharePath } from '../routes.js?v=20261125-hall-routes';
import { designerWorkSharePath } from '../work-links.js?v=20261114-share-channels';
import { browserOrigin } from '../config.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ESC[c]);
// only http(s) links from the data go into href/src
function safeUrl(u) {
  if (!u) return '';
  try {
    const origin = browserOrigin();
    const url = new URL(u, origin);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
    return url.origin === origin ? url.pathname + url.search + url.hash : url.href;
  } catch { return ''; }
}

const closeBtn = '<button type="button" class="dlg-close" aria-label="關閉">×</button>';

export function loadingHtml(boothId) {
  return `
    <div class="dlg-head"><h2 id="booth-title">${esc(boothId)}</h2>${closeBtn}</div>
    <div class="dlg-body"><p class="bo-note">設計師資料載入中。</p></div>`;
}

export function failHtml(boothId, text) {
  return `
    <div class="dlg-head"><h2 id="booth-title">${esc(boothId)}</h2>${closeBtn}</div>
    <div class="dlg-body"><p class="bo-note">${esc(text)}</p></div>`;
}

function coverHtml(src, label, width, height, { eager, thumbnail } = {}) {
  const url = safeUrl(src);
  if (!url) return `<span class="bo-cover bo-cover-none" aria-hidden="true"></span>`;
  const dimensions = width > 0 && height > 0 ? ` width="${Number(width)}" height="${Number(height)}"` : '';
  const rotated = [90, -90].includes(thumbnail?.rotation)
    && Number.isSafeInteger(thumbnail.width) && thumbnail.width > 0
    && Number.isSafeInteger(thumbnail.height) && thumbnail.height > 0;
  const frame = rotated
    ? `class="bo-cover bo-cover-rotated" style="--thumbnail-ratio:${thumbnail.width}/${thumbnail.height};--thumbnail-rotation:${thumbnail.rotation}deg"`
    : 'class="bo-cover"';
  return `<span ${frame}><img src="${esc(thumbnailUrl(url))}" data-original="${esc(url)}" alt="${esc(label)}"${dimensions} loading="${eager ? 'eager' : 'lazy'}"${eager ? ' fetchpriority="high"' : ''} decoding="async" data-label="${esc(label)}"></span>`;
}

function workHtml(w, index, name, profile, booth) {
  const label = w.name?.trim() || w.caption?.trim() || `${name}作品圖片 ${index + 1}`;
  const video = safeUrl(w.video);
  const description = w.caption ? `<span class="bo-caption">${esc(w.caption)}</span>` : '';
  const path = designerWorkSharePath(booth.store, w.id, booth.id[0]);
  const actions = `<div class="bo-work-actions"><a class="bo-work-detail" href="${esc(path)}" data-click-label="查看作品" data-click-item="${esc(label)}" data-click-placement="設計師攤位">查看作品</a><button type="button" class="btn" data-click-label="分享作品" data-click-item="${esc(label)}" data-click-placement="設計師攤位" data-share-work="${esc(path)}" data-work-designer="${esc(name)}" data-work-image="${esc(safeUrl(w.cover))}" data-work-label="${esc(label)}" aria-label="分享${esc(label)}" aria-haspopup="dialog" aria-controls="work-share-dialog">分享作品</button></div>`;
  if (video) return `<li><div class="bo-work"><video controls playsinline preload="metadata" poster="${esc(safeUrl(w.cover))}" aria-label="${esc(label)}" style="display:block;width:100%;max-height:400px" src="${esc(video)}"></video>${description}</div>${actions}</li>`;
  const url = safeUrl(w.url);
  // Image alternative text is not a display title; only explicit captions appear below works.
  const cover = coverHtml(w.cover, label, w.width, w.height, { eager: profile && index === 0, thumbnail: w.thumbnail });
  const inner = `${cover}${description}`;
  return url
    ? `<li><a class="bo-work" href="${esc(url)}" target="_blank" rel="noopener" data-click-label="查看作品原始連結" data-click-item="${esc(label)}" data-click-placement="設計師攤位">${inner}</a>${actions}</li>`
    : `<li><span class="bo-work">${inner}</span>${actions}</li>`;
}

function socialButton(source, icon, label, title = label) {
  const url = safeUrl(source);
  return url ? `<a class="btn bo-social-button" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)}" title="${esc(title)}"><img src="/designers/assets/buttons/${icon}" width="32" height="32" alt="" decoding="async"></a>` : '';
}

export function boothHtml(booth, store, { profile = false, staticProfile = false } = {}) {
  const storeUrl = safeUrl(store?.url);
  const links = store?.links || [];
  const socialLinks = [
    ...[['fb', 'Facebook', 'facebook.webp'], ['threads', 'Threads', 'threads.svg'], ['ig', 'Instagram', 'instagram.svg'], ['web', '官網', 'website.svg']]
      .map(([key, label, icon]) => socialButton(store?.social?.[key], icon, `${store?.name}的${label}`, label)),
    ...links.filter(link => link.platform === 'ig')
      .map(link => socialButton(link.url, 'instagram.svg', link.label)),
  ].join('');
  const genericLinks = links.filter(link => link.platform !== 'ig').map(link => {
    const url = safeUrl(link.url);
    return url ? `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer" title="${esc(url)}">${esc(link.label)} ↗</a>` : '';
  }).join('');
  const avatar = safeUrl(store?.avatar);
  const name = store?.name || '設計師';
  const category = store?.category || '設計師';
  const heading = profile ? 'h1' : 'h2';
  const subheading = profile ? 'h2' : 'h3';
  const titleId = staticProfile ? 'static-designer-title' : 'booth-title';
  const introduction = store?.description?.trim() || '';
  const where = [booth.zoneName].filter(Boolean);
  const works = booth.works || [];
  const more = booth.randomSelection ? 0 : Math.max(0, (booth.total || 0) - works.length);

  const hallBooths = booth.hallBooths || [];
  const hallsHtml = hallBooths.length > 1 ? `
    <section class="bo-also" aria-label="參展館別">
      <${subheading}>參展館別</${subheading}>
      <div class="bo-also-list">${hallBooths.map(entry => `<a class="bo-also-item" href="${esc(designerSharePath(booth.store, entry.aisle[0]))}">
        <span class="bo-also-where">${esc(entry.hall)}</span><span class="mono">${esc(entry.id)}</span></a>`).join('')}</div>
    </section>` : '';

  return `
    ${profile ? `<nav class="bo-breadcrumbs" aria-label="麵包屑導覽"><a href="/">發光的地方</a><span aria-hidden="true"> › </span><a href="/designers/">發光的設計師</a></nav>` : ''}
    <div class="dlg-head bo-head">
      <div class="bo-identity">
      <span class="bo-avatar${store?.avatarFit === 'contain' ? ' bo-avatar-contain' : ''}${avatar ? '' : ' bo-avatar-none'}" aria-hidden="true">${avatar ? `<img src="${esc(thumbnailUrl(avatar))}" data-original="${esc(avatar)}" alt="" loading="lazy" decoding="async">` : ''}</span>
      <div class="bo-title">
        <${heading} id="${titleId}">${esc(name)}</${heading}>
        ${profile ? '' : `<p class="bo-owner">${store?.owner ? `${esc(category)} ${esc(store.owner)}` : ''}</p>`}
        <p class="bo-meta">
          <span class="tag mono">${esc(booth.id)}</span>
          ${where.map((t, i) => `<span class="tag${i === 0 ? ' tag-zone' : ''}">${esc(t)}</span>`).join('')}
          ${store?.corp ? '<span class="tag bo-corp">法人</span>' : ''}
        </p>
      </div>
      </div>
      ${staticProfile ? '' : closeBtn}
    </div>
    <div class="dlg-body bo-body">
      ${introduction ? `<section class="bo-intro" aria-label="${esc(name)}介紹">
        <${subheading}>簡介</${subheading}>
        <p>${esc(introduction)}</p>
      </section>` : ''}
      ${hallsHtml}
      <${subheading} class="bo-section-title">作品選集</${subheading}>
      ${booth.productsError ? '<p class="bo-note" role="status">產品清單暫時無法載入，目前顯示預覽圖片，請稍後重新開啟。</p>' : ''}
      ${works.length ? `<ul class="bo-works">
        ${works.map((work, index) => workHtml(work, index, name, profile, booth)).join('')}
        ${more > 0 ? `<li>${storeUrl
          ? `<a class="bo-work bo-more" href="${esc(storeUrl)}" target="_blank" rel="noopener"><span class="bo-more-n">還有 ${more} 部</span><span>看設計師</span></a>`
          : `<span class="bo-work bo-more"><span class="bo-more-n">還有 ${more} 部</span></span>`}</li>` : ''}
      </ul>` : '<p class="bo-note">這攤還沒擺上作品。</p>'}
    </div>
    <div class="bo-foot">
      ${socialLinks}
      ${genericLinks ? `<div class="bo-share bo-links" aria-label="通用連結">${genericLinks}</div>` : ''}
      <div class="bo-share">
        ${storeUrl ? `<a class="btn btn-primary" href="${esc(storeUrl)}" target="_blank" rel="noopener">看設計師</a>` : ''}
        <button type="button" class="btn" data-click-label="分享設計師" data-click-item="${esc(name)}" data-click-placement="設計師攤位" data-share-designer="${esc(designerSharePath(booth.store, booth.id[0]))}" aria-haspopup="dialog" aria-controls="designer-share-dialog">分享設計師</button>
      </div>
    </div>`;
}

