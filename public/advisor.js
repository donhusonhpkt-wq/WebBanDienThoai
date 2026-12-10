const glyphs = {
  robot: '<rect x="4" y="7" width="16" height="13" rx="4"/><path d="M12 4v3m-9 5v4m18-4v4m-12-4h.01m6 0h.01M10 16h4"/><circle cx="12" cy="3" r="1"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  minimize: '<path d="M5 12h14"/>',
  clear: '<path d="M4 7h16m-10 4v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  send: '<path d="m4 4 17 8-17 8 3-8-3-8Zm3 8h14"/>'
};
const icon = name => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyphs[name]}</svg>`;
const prompts = ['Chơi game dưới 10 triệu', 'Điện thoại pin lâu', 'Máy chụp ảnh tốt', 'Mã ưu đãi hiện có'];
const linkLabels = { deals: 'Xem ưu đãi', support: 'Trung tâm hỗ trợ', contact: 'Liên hệ PhoneHub', shop: 'Xem danh mục' };
const price = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const historyLimit = 30;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function mountAdvisor({ request, identity, productImage }) {
  if (document.querySelector('#phonehub-advisor')) return;
  const root = element('aside', 'advisor');
  root.id = 'phonehub-advisor';
  root.innerHTML = `
    <div class="advisor-panel" id="advisor-panel" role="dialog" aria-modal="false" aria-labelledby="advisor-title" hidden>
      <div class="advisor-header">
        <span class="advisor-avatar">${icon('robot')}</span>
        <div class="advisor-heading">
          <h2 id="advisor-title">Tư vấn AI PhoneHub</h2>
          <span class="advisor-online"><i></i><span id="advisor-status">Đang kết nối</span></span>
        </div>
        <button type="button" class="advisor-icon" data-advisor-clear aria-label="Xóa lịch sử" title="Xóa lịch sử">${icon('clear')}</button>
        <button type="button" class="advisor-icon" data-advisor-minimize aria-label="Thu nhỏ" title="Thu nhỏ">${icon('minimize')}</button>
        <button type="button" class="advisor-icon" data-advisor-close aria-label="Đóng tư vấn" title="Đóng">${icon('close')}</button>
      </div>
      <div class="advisor-mode" id="advisor-mode" role="status">Đang kiểm tra chế độ tư vấn…</div>
      <div class="advisor-messages" role="log" aria-live="polite" aria-label="Lịch sử hội thoại"></div>
      <div class="advisor-prompts" aria-label="Câu hỏi gợi ý"></div>
      <form class="advisor-form">
        <textarea rows="1" required maxlength="600" aria-label="Câu hỏi của bạn" placeholder="Bạn đang tìm điện thoại nào?"></textarea>
        <button type="submit" class="advisor-send" aria-label="Gửi câu hỏi" title="Gửi câu hỏi">${icon('send')}</button>
      </form>
    </div>
    <button type="button" class="advisor-launcher" aria-expanded="false" aria-controls="advisor-panel">${icon('robot')}<span>Tư vấn AI</span></button>
  `;
  document.body.append(root);
  const panel = root.querySelector('.advisor-panel');
  const launcher = root.querySelector('.advisor-launcher');
  const messages = root.querySelector('.advisor-messages');
  const promptsRow = root.querySelector('.advisor-prompts');
  const status = root.querySelector('#advisor-status');
  const mode = root.querySelector('#advisor-mode');
  const form = root.querySelector('.advisor-form');
  const input = form.querySelector('textarea');
  const sendButton = form.querySelector('button');
  let history = [];
  let scope;
  let currentMode = 'catalog';
  let pending = false;
  let generation = 0;

  function persist() {
    try { localStorage.setItem('ph_advisor_' + scope, JSON.stringify(history)); } catch {}
  }

  function sync() {
    const next = identity();
    if (scope === next) return;
    scope = next;
    generation++;
    pending = false;
    sendButton.disabled = false;
    input.value = '';
    try {
      const saved = JSON.parse(localStorage.getItem('ph_advisor_' + scope));
      history = Array.isArray(saved) ? saved.slice(-historyLimit) : [];
    } catch {
      history = [];
    }
    paint();
    if (!panel.hidden) void checkMode();
  }

  function showMode(result) {
    currentMode = result.mode;
    status.textContent = 'Trực tuyến';
    mode.textContent = result.mode === 'ai' ? 'Chế độ AI • Dữ liệu từ danh mục PhoneHub'
      : result.fallback ? 'Chế độ danh mục • AI tạm không khả dụng'
        : 'Chế độ danh mục • Dữ liệu từ PhoneHub';
  }

  async function checkMode() {
    const revision = generation;
    try {
      const result = await request('advisor/status');
      if (revision === generation && !pending && scope === identity()) showMode(result);
    } catch {
      if (revision === generation && scope === identity()) {
        status.textContent = 'Chưa kết nối';
        mode.textContent = 'Chưa tải được trạng thái tư vấn.';
      }
    }
  }

  function productCard(item) {
    if (!Number.isSafeInteger(item.id) || item.id <= 0) return null;
    const card = element('article', 'advisor-product');
    const media = element('div', 'advisor-product-image');
    const artwork = productImage(item);
    if (artwork) media.append(artwork);
    const facts = element('div', 'advisor-product-facts');
    facts.append(
      element('strong', '', item.name),
      element('small', '', [item.storage, item.color].filter(Boolean).join(' · ')),
      element('b', '', Number.isSafeInteger(item.price) ? price.format(item.price) : 'Liên hệ'),
      element('small', item.stock > 0 ? 'advisor-in-stock' : '', item.stock > 0 ? 'Còn ' + item.stock + ' máy' : 'Tạm hết hàng')
    );
    const detail = element('a', 'advisor-product-link', 'Xem chi tiết');
    detail.href = '#product/' + item.id;
    detail.setAttribute('aria-label', 'Xem chi tiết ' + item.name);
    detail.addEventListener('click', () => toggle(false));
    facts.append(detail);
    card.append(media, facts);
    return card;
  }

  function addMessage(entry) {
    if (!entry || typeof entry.text !== 'string') return;
    const user = entry.role === 'user';
    const row = element('div', user ? 'advisor-message advisor-message--user' : 'advisor-message');
    row.append(element('div', 'advisor-bubble', entry.text));
    if (!user && Array.isArray(entry.products) && entry.products.length) {
      const cards = element('div', 'advisor-product-list');
      for (const item of entry.products.slice(0, 3)) {
        const card = item && productCard(item);
        if (card) cards.append(card);
      }
      if (cards.children.length) row.append(cards, element('small', 'advisor-snapshot', 'Giá và tồn kho tại thời điểm trả lời.'));
    }
    if (!user && Array.isArray(entry.links) && entry.links.length) {
      const links = element('div', 'advisor-links');
      for (const label of entry.links) {
        if (!Object.hasOwn(linkLabels, label)) continue;
        const link = element('a', '', linkLabels[label]);
        link.href = '#' + label;
        link.addEventListener('click', () => toggle(false));
        links.append(link);
      }
      if (links.children.length) row.append(links);
    }
    messages.append(row);
  }

  function paint() {
    messages.replaceChildren();
    if (!history.length) addMessage({
      role: 'assistant',
      text: 'Chào bạn! Hãy cho mình biết ngân sách và nhu cầu, hoặc gửi tên hai mẫu điện thoại để so sánh.'
    });
    for (const entry of history) addMessage(entry);
    if (pending) messages.append(element('p', 'advisor-typing',
      currentMode === 'ai' ? 'AI đang trả lời…' : 'Đang tra danh mục…'));
    promptsRow.hidden = history.length > 0;
    messages.scrollTop = messages.scrollHeight;
  }

  function remember(entry) {
    history = [...history, entry].slice(-historyLimit);
    persist();
  }

  async function send(text) {
    sync();
    const message = text.trim();
    if (pending || !message || message.length > 600) return;
    const recent = history.filter(entry => entry.role === 'user').slice(-3).map(entry => entry.text);
    const previousIds = history.findLast(entry => entry.products?.length)?.products.map(item => item.id) || [];
    const revision = ++generation;
    pending = true;
    sendButton.disabled = true;
    input.value = '';
    remember({ role: 'user', text: message });
    paint();
    try {
      const answer = await request('advisor', 'POST', { message, recent, previousIds });
      if (revision !== generation || scope !== identity()) return;
      showMode(answer);
      remember({ role: 'assistant', text: answer.text, products: answer.products, links: answer.links });
    } catch (error) {
      if (revision === generation && scope === identity()) {
        remember({ role: 'assistant', text: error.message || 'Chưa nhận được phản hồi. Bạn thử lại nhé.' });
      }
    } finally {
      if (revision === generation && scope === identity()) {
        pending = false;
        sendButton.disabled = false;
        paint();
      }
    }
  }

  function toggle(open, clearDraft = false) {
    if (clearDraft) input.value = '';
    panel.hidden = !open;
    launcher.setAttribute('aria-expanded', String(open));
    if (open) {
      sync();
      void checkMode();
      paint();
      if (matchMedia('(pointer: fine)').matches) input.focus();
      else panel.querySelector('[data-advisor-close]').focus({ preventScroll: true });
    } else launcher.focus({ preventScroll: true });
  }

  for (const question of prompts) {
    const button = element('button', '', question);
    button.type = 'button';
    button.addEventListener('click', () => void send(question));
    promptsRow.append(button);
  }
  launcher.addEventListener('click', () => toggle(panel.hidden));
  panel.querySelector('[data-advisor-minimize]').addEventListener('click', () => toggle(false));
  panel.querySelector('[data-advisor-close]').addEventListener('click', () => toggle(false, true));
  panel.querySelector('[data-advisor-clear]').addEventListener('click', () => {
    generation++;
    history = [];
    pending = false;
    sendButton.disabled = false;
    persist();
    paint();
    void checkMode();
  });
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      toggle(false);
    }
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    event.stopPropagation();
    void send(input.value);
  });
  sync();
  return {
    sync,
    refresh() {
      if (!panel.hidden) paint();
    }
  };
}
