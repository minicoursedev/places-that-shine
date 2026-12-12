import { element } from './store-dom.js';
const compareText = new Intl.Collator('zh-Hant-TW').compare;
export function normalize(text) {
  return text.normalize('NFKC').replaceAll('台', '臺').toLowerCase().trim();
}

export function labelField(label, field) {
  const wrapper = element('label', 'store-field');
  wrapper.append(element('span', 'store-label', label), field);
  return wrapper;
}

export function setOptions(select, allLabel, values, destinationFor) {
  const options = ['', ...[...new Set(values)].filter(Boolean).sort(compareText)].map(value => {
    const option = new Option(value || allLabel, value);
    option.dataset.clickItem = value || allLabel;
    if (destinationFor) option.dataset.clickDestination = destinationFor(value);
    return option;
  });
  select.replaceChildren(...options);
}


export function searchStores(stores, query, city, category, eventFilter) {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  return stores.filter(shop => eventFilter.includes(shop.id)
    && (!city || shop.city === city)
    && (!category || shop.category === category)
    && terms.every(term => shop.searchText.includes(term)));
}
