import { readStores } from '../lib/oshen-store-data';
import { storePath } from '../lib/oshen-store-links.mjs';

const requests = new Map();
async function loadProfile(id) {
  const response = await fetch(storePath(id));
  if (!response.ok) throw new Error(String(response.status));
  const template = document.createElement('template');
  template.innerHTML = await response.text();
  const data = JSON.parse(template.content.querySelector('script[data-store-details]').textContent);
  const [shop] = readStores({ stores: [data] }, location.origin);
  if (!shop || shop.id !== id) throw new Error('店家資料不符');
  return shop;
}

export function onCardVisible(card, id, display) {
  async function load() {
    if (!card.isConnected) return;
    card.setAttribute('aria-busy', 'true');
    try {
      if (!requests.has(id)) {
        if (requests.size >= 60) requests.delete(requests.keys().next().value);
        requests.set(id, loadProfile(id).catch(error => {
          requests.delete(id);
          throw error;
        }));
      }
      const details = await requests.get(id);
      if (card.isConnected) display(details);
    } catch {
      if (!card.isConnected) return;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'store-action';
      retry.textContent = '重新載入店家詳細資料';
      retry.onclick = () => { retry.remove(); void load(); };
      card.append(retry);
    } finally {
      card.removeAttribute('aria-busy');
    }
  }
  if (!window.IntersectionObserver || card.tagName === 'ARTICLE') {
    queueMicrotask(load);
    return;
  }
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      observer.disconnect();
      void load();
    }
  }, { rootMargin: '120px' });
  observer.observe(card);
}
