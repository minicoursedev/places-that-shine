import { threadsPostPermalink } from '../lib/threads-post.mjs';
import '../styles/threads-visit-embed.css';

let sdk;
let observer;
let nextId = 0;

function loadSDK() {
  if (!sdk) {
    sdk = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://www.threads.com/embed.js';
      script.onload = resolve;
      script.onerror = () => { script.remove(); reject(new Error('Threads embed script unavailable')); };
      document.head.append(script);
    }).catch(error => { sdk = undefined; throw error; });
  }
  return sdk;
}

async function showPost(host) {
  const permalink = threadsPostPermalink(host.dataset.permalink);
  if (!permalink || host.querySelector('blockquote, iframe')) return;
  const quote = document.createElement('blockquote');
  quote.className = 'text-post-media';
  quote.id = `threads-visit-${++nextId}`;
  quote.dataset.textPostPermalink = permalink;
  quote.dataset.textPostVersion = '0';
  quote.dataset.theme = 'light';
  host.prepend(quote);
  try {
    await loadSDK();
    if (host.isConnected) window.instgrm?.Embeds?.process?.();
  } catch {
    quote.remove(); // The permanent link remains available if Threads is blocked.
  }
}

// Hidden list cards and the five-link overview must not load third-party embeds.
if (!customElements.get('store-threads-visit')) {
  customElements.define('store-threads-visit', class extends HTMLElement {
    connectedCallback() {
      if (!('IntersectionObserver' in window)) { void showPost(this); return; }
      observer ??= new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.unobserve(entry.target);
          void showPost(entry.target);
        }
      }, { rootMargin: '120px 0px' });
      observer.observe(this);
    }

    disconnectedCallback() { observer?.unobserve(this); }
  });
}
