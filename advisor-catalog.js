const formatMoney = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format;
const normalized = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');
const searchable = text => normalized(text).replace(/[^a-z0-9]+/g, ' ').trim();

const profiles = [
  { id: 'game', label: 'chơi game', pattern: /\b(game|gaming|lien quan|pubg|genshin)\b/ },
  { id: 'school', label: 'học tập', pattern: /\b(hoc|sinh vien|online)\b/ },
  { id: 'work', label: 'làm việc', pattern: /\b(lam viec|van phong|cong viec|da nhiem)\b/ },
  { id: 'photo', label: 'chụp ảnh', pattern: /\b(chup|camera|quay phim|quay video|nhiep anh)\b/ },
  { id: 'battery', label: 'pin lâu', pattern: /\b(pin|battery|mah|trau)\b/ }
];

function amount(text, unit = 'd') {
  const numeric = /[.,]\d{3}(?:[.,]\d{3})*$/.test(text)
    ? Number(text.replace(/[.,]/g, ''))
    : Number(text.replace(',', '.'));
  const scale = unit === 'k' ? 1_000 : /^(tr|trieu|m)$/.test(unit) ? 1_000_000 : 1;
  const value = Math.round(numeric * scale);
  return Number.isSafeInteger(value) && value >= 100_000 && value <= 1_000_000_000 ? value : null;
}

function budget(text) {
  const range = text.match(/(?:^|\s)(\d+(?:[.,]\d+)*)\s*(trieu|tr|m|k|vnd|d)?\s*(?:-|–|den|toi)\s*(\d+(?:[.,]\d+)*)\s*(trieu|tr|m|k|vnd|d)\b/);
  if (range) {
    const start = amount(range[1], range[2] || range[4]), end = amount(range[3], range[4]);
    if (start && end) return { min: Math.min(start, end), max: Math.max(start, end) };
  }
  const short = text.match(/\b(\d{1,2})tr(\d{1,2})\b/);
  const stated = text.match(/\b(\d+(?:[.,]\d+)*)\s*(trieu|tr|m|k|vnd|d)\b/) ||
    text.match(/\b(\d{1,3}(?:[.,]\d{3}){2,}|\d{6,9})\b/);
  const value = short ? amount(short[1] + '.' + short[2], 'tr') : stated && amount(stated[1], stated[2]);
  if (!value) return null;
  return /\b(tren|hon|tu)\s+\d/.test(text)
    ? { min: value, max: Infinity } : { min: 0, max: value };
}

function matchingProducts(question, catalog) {
  let remaining = ' ' + searchable(question) + ' ';
  const matches = [];
  const aliases = catalog.flatMap(product => {
    const key = searchable(product.name);
    const short = key.replace(/^galaxy /, '');
    return [key, short, short.replace(/ (4g|5g)$/, '')].map(label => ({ product, label }));
  }).sort((a, b) => b.label.length - a.label.length);
  for (const { product, label } of aliases) {
    if (!label || !remaining.includes(' ' + label + ' ')) continue;
    remaining = remaining.replaceAll(' ' + label + ' ', ' ');
    if (!matches.some(match => match.id === product.id)) matches.push(product);
  }
  return matches;
}

function bestVariant(product, limits, preferStorage) {
  return product.variants.filter(variant => !limits ||
    (variant.stock > 0 && variant.price >= limits.min && variant.price <= limits.max))
    .sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0) ||
      (preferStorage ? storageGB(b.storage) - storageGB(a.storage) : 0) || a.price - b.price)[0];
}

function storageGB(storage = '') {
  const number = Number.parseFloat(storage);
  return (number || 0) * (/tb/i.test(storage) ? 1024 : 1);
}

function score(product, variant, needs) {
  const battery = Number(product.battery?.replace(/[^0-9]/g, '')) || 0;
  const mp = Number(product.camera?.match(/\d+/)?.[0]) || 0;
  const chip = normalized(product.chip || '');
  const performance = /snapdragon 8|dimensity 9|\ba1[6789]\b|exynos 2/.test(chip) ? 5
    : /snapdragon 7|dimensity 8|\ba1[456]\b/.test(chip) ? 3 : 1;
  let rank = 0;
  if (needs.includes('game')) rank += performance * 4 + battery / 1400;
  if (needs.includes('school')) rank += battery / 1300 - variant.price / 3_500_000;
  if (needs.includes('work')) rank += performance + battery / 1200 + Math.min(storageGB(variant.storage), 512) / 128;
  if (needs.includes('photo')) rank += Math.min(mp, 200) / 33 + (product.camera?.split('+').length || 1);
  if (needs.includes('battery')) rank += battery / 550;
  return rank;
}

function publicCard(product, variant) {
  const { id, name, chip, screen, battery, camera } = product;
  const { price, stock, storage, color } = variant;
  return { id, name, price, stock, storage, color, chip, screen, battery, camera };
}

function policyAnswer(text, offers) {
  const replies = [];
  const links = [];
  if (/\b(khuyen mai|uu dai|voucher|coupon|giam gia|flash sale|ma giam)\b|\b(phone5|flash3)\b/.test(text)) {
    replies.push(offers.length
      ? 'Các mã ưu đãi dưới đây đang hoạt động.\n' + offers.map(offer => `• ${offer.code} giảm ${offer.percent}% cho đơn từ ${formatMoney(offer.min_total)}.`).join('\n')
      : 'Hiện chưa có mã ưu đãi đang hoạt động trong hệ thống.');
    links.push('deals');
  }
  if (/\b(bao hanh|doi tra|hoan tien|hoan hang)\b/.test(text)) {
    replies.push('Bạn có thể gửi yêu cầu bảo hành hoặc đổi trả trong Trung tâm hỗ trợ. Thời hạn và điều kiện cần được xác nhận theo sản phẩm và đơn hàng.');
    links.push('support', 'contact');
  }
  if (/\b(tra gop|tra truoc|lai suat)\b/.test(text)) {
    replies.push('Trang chi tiết sản phẩm có công cụ tham khảo khoản trả góp theo mức trả trước và kỳ hạn. Đây là phép tính mô phỏng. Hãy liên hệ PhoneHub để xác nhận phương án thực tế.');
    links.push('contact');
  }
  return { text: replies.join('\n\n'), links: [...new Set(links)] };
}

export function adviseFromCatalog(catalog, { message, recent = [], previousIds = [] }, offers = []) {
  const text = normalized(message);
  const named = matchingProducts(message, catalog);
  const previous = recent.slice().reverse().map(normalized);
  const intent = profiles.filter(profile => profile.pattern.test(text));
  const compare = /\b(so sanh|khac nhau|chon may nao|hay hon|tot hon)\b/.test(text);
  const explicitBudget = budget(text);
  const policies = policyAnswer(text, offers);
  const words = ' ' + searchable(text) + ' ';
  const brand = catalog.find(product => {
    const key = searchable(product.brand);
    return key && words.includes(' ' + key + ' ');
  })?.brand;
  const shopping = named.length || compare || explicitBudget || brand || intent.length ||
    /\b(tu van|dien thoai|goi y|can may|con hang|gia bao nhieu|may nao)\b/.test(text);
  if (!shopping && policies.text) return { ...policies, products: [], shopping: false };
  if (!shopping) return {
    text: 'Mình có thể gợi ý điện thoại theo ngân sách, so sánh mẫu máy hoặc tra ưu đãi. Bạn muốn chi khoảng bao nhiêu và thường dùng điện thoại để làm gì?',
    products: [], links: [], shopping: false
  };

  const limits = explicitBudget || previous.map(budget).find(Boolean);
  const needs = (intent.length ? intent : profiles.filter(profile => previous.some(entry => profile.pattern.test(entry)))).map(profile => profile.id);
  const references = previousIds.map(id => catalog.find(product => product.id === id)).filter(Boolean);
  const followUp = /\b(con hang|mau nao|may nay|may do|hai may)\b/.test(text);
  const selected = named.length ? named : compare || (followUp && !explicitBudget) ? references : [];
  if (compare && selected.length < 2) return {
    text: 'Bạn muốn so sánh hai mẫu nào? Hãy gửi tên hai điện thoại để mình đối chiếu giá, tồn kho và thông số.',
    products: [], links: ['shop'], shopping: false
  };
  const matches = selected.length
    ? selected.map(product => ({ product, variant: bestVariant(product) })).filter(item => item.variant).slice(0, 3)
    : catalog.filter(product => !brand || product.brand === brand)
      .map(product => ({ product, variant: bestVariant(product, limits || { min: 0, max: Infinity }, needs.includes('work')) }))
      .filter(item => item.variant)
      .sort((a, b) => score(b.product, b.variant, needs) - score(a.product, a.variant, needs) || a.variant.price - b.variant.price)
      .slice(0, 3);
  if (!matches.length) return {
    text: 'Hiện chưa có phiên bản còn hàng phù hợp với mức giá hoặc thương hiệu bạn chọn. Bạn muốn đổi thương hiệu hay điều chỉnh ngân sách?',
    links: ['shop'], products: [], shopping: false
  };
  const cards = matches.map(({ product, variant }) => publicCard(product, variant));
  const purpose = profiles.filter(profile => needs.includes(profile.id)).map(profile => profile.label).join(', ');
  const scope = (limits?.min ? ' từ ' + formatMoney(limits.min) : '') +
    (limits?.max < Infinity ? ' đến ' + formatMoney(limits.max) : '');
  const intro = compare ? 'So sánh các phiên bản trong danh mục PhoneHub.'
    : selected.length ? 'Thông tin phiên bản trong danh mục PhoneHub.'
    : 'Gợi ý còn hàng' + (scope ? ' trong tầm giá' + scope : '') + (purpose ? ' cho nhu cầu ' + purpose : '') + '.';
  const lines = cards.map(item =>
    `• ${item.name} ${item.storage || ''} — ${formatMoney(item.price)}. ${[item.chip, item.battery, compare || needs.includes('photo') ? item.camera : null].filter(Boolean).join(' · ')}`
  );
  return {
    text: [intro + '\n' + lines.join('\n'), policies.text].filter(Boolean).join('\n\n'),
    products: cards, links: policies.links, shopping: true
  };
}
