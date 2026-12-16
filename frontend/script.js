const API_BASE = '/api';

const state = {
  urls: [],
  analytics: null,
  currentResult: null
};

const dom = {
  navToggle: document.getElementById('navToggle'),
  navLinks: document.getElementById('navLinks'),
  shortenForm: document.getElementById('shortenForm'),
  longUrlInput: document.getElementById('longUrlInput'),
  customCodeInput: document.getElementById('customCodeInput'),
  generateBtn: document.getElementById('generateBtn'),
  formError: document.getElementById('formError'),
  resultPanel: document.getElementById('resultPanel'),
  generatedShortUrl: document.getElementById('generatedShortUrl'),
  generatedOriginalUrl: document.getElementById('generatedOriginalUrl'),
  generatedQrImg: document.getElementById('generatedQrImg'),
  copyResultBtn: document.getElementById('copyResultBtn'),
  openResultBtn: document.getElementById('openResultBtn'),
  downloadQrBtn: document.getElementById('downloadQrBtn'),
  totalUrlsStat: document.getElementById('totalUrlsStat'),
  totalClicksStat: document.getElementById('totalClicksStat'),
  activeLinksStat: document.getElementById('activeLinksStat'),
  avgClicksStat: document.getElementById('avgClicksStat'),
  analyticsChart: document.getElementById('analyticsChart'),
  recentUrlsList: document.getElementById('recentUrlsList'),
  recentCountBadge: document.getElementById('recentCountBadge'),
  historySearch: document.getElementById('historySearch'),
  historyTableBody: document.getElementById('historyTableBody'),
  refreshDashboardBtn: document.getElementById('refreshDashboardBtn'),
  apiHealthBadge: document.getElementById('apiHealthBadge'),
  detailsModal: document.getElementById('detailsModal'),
  modalBody: document.getElementById('modalBody'),
  closeModalBtn: document.getElementById('closeModalBtn'),
  toastContainer: document.getElementById('toastContainer')
};

function showToast(message, isError = false) {
  const toast = document.createElement('div');
  toast.className = `toast${isError ? ' error' : ''}`;
  toast.textContent = message;
  dom.toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3200);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatDate(dateString) {
  if (!dateString) return 'Never';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

async function copyText(text, label = 'Short URL copied to clipboard!') {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const temp = document.createElement('textarea');
      temp.value = text;
      temp.style.position = 'fixed';
      temp.style.opacity = '0';
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      temp.remove();
    }
    showToast(label);
  } catch {
    showToast('Unable to copy automatically. Please copy manually.', true);
  }
}

function downloadDataUrl(dataUrl, filename) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function renderResult(urlData) {
  state.currentResult = urlData;
  dom.generatedShortUrl.href = urlData.shortUrl;
  dom.generatedShortUrl.textContent = urlData.shortUrl;
  dom.generatedOriginalUrl.textContent = `Destination: ${urlData.originalUrl}`;
  dom.openResultBtn.href = urlData.shortUrl;
  dom.generatedQrImg.src = urlData.qrCode || '';
  dom.resultPanel.hidden = false;
}

function renderStats(analytics) {
  dom.totalUrlsStat.textContent = analytics.totalUrls ?? 0;
  dom.totalClicksStat.textContent = analytics.totalClicks ?? 0;
  dom.activeLinksStat.textContent = analytics.activeLinks ?? 0;
  dom.avgClicksStat.textContent = analytics.averageClicks ?? 0;
}

function renderAnalyticsChart(topUrls) {
  if (!topUrls || topUrls.length === 0) {
    dom.analyticsChart.innerHTML =
      '<p class="empty-state">Create and visit short links to view click analytics.</p>';
    return;
  }

  const maxClicks = Math.max(...topUrls.map((item) => item.clicks || 0), 1);

  dom.analyticsChart.innerHTML = topUrls
    .map((item) => {
      const clicks = item.clicks || 0;
      const pct = Math.max(Math.round((clicks / maxClicks) * 100), clicks > 0 ? 8 : 2);
      return `
        <div class="bar-row">
          <div class="bar-meta">
            <span class="bar-code">/${escapeHtml(item.shortCode)} &mdash; ${escapeHtml(item.originalUrl.slice(0, 42))}${item.originalUrl.length > 42 ? '...' : ''}</span>
            <span class="bar-clicks">${clicks} ${clicks === 1 ? 'click' : 'clicks'}</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderRecentUrls(recentUrls) {
  dom.recentCountBadge.textContent = `${state.urls.length} ${state.urls.length === 1 ? 'link' : 'links'}`;

  if (!recentUrls || recentUrls.length === 0) {
    dom.recentUrlsList.innerHTML =
      '<p class="empty-state">No URLs created yet. Shorten your first link above!</p>';
    return;
  }

  dom.recentUrlsList.innerHTML = recentUrls
    .map(
      (item) => `
      <div class="recent-item">
        <div class="recent-meta">
          <a href="${escapeHtml(item.shortUrl)}" target="_blank" rel="noopener noreferrer" class="recent-short">${escapeHtml(item.shortUrl)}</a>
          <p class="recent-orig" title="${escapeHtml(item.originalUrl)}">${escapeHtml(item.originalUrl)}</p>
        </div>
        <span class="click-badge">${item.clicks} clicks</span>
      </div>
    `
    )
    .join('');
}

function renderHistoryTable(urls) {
  const query = (dom.historySearch.value || '').trim().toLowerCase();
  const filtered = query
    ? urls.filter(
        (u) =>
          u.originalUrl.toLowerCase().includes(query) ||
          u.shortCode.toLowerCase().includes(query) ||
          u.shortUrl.toLowerCase().includes(query)
      )
    : urls;

  if (filtered.length === 0) {
    dom.historyTableBody.innerHTML =
      '<tr><td colspan="6" class="empty-cell">No matching URLs found.</td></tr>';
    return;
  }

  dom.historyTableBody.innerHTML = filtered
    .map(
      (item) => `
      <tr data-id="${escapeHtml(item._id)}">
        <td>
          <a href="${escapeHtml(item.shortUrl)}" target="_blank" rel="noopener noreferrer" class="table-short-link">
            /${escapeHtml(item.shortCode)}
          </a>
        </td>
        <td>
          <a href="${escapeHtml(item.originalUrl)}" target="_blank" rel="noopener noreferrer" class="table-orig-link" title="${escapeHtml(item.originalUrl)}">
            ${escapeHtml(item.originalUrl)}
          </a>
        </td>
        <td><span class="click-badge">${item.clicks}</span></td>
        <td>${formatDate(item.createdAt)}</td>
        <td>${formatDate(item.lastAccessedAt)}</td>
        <td class="actions-col">
          <div class="row-actions">
            <button type="button" class="icon-btn" data-action="copy" data-url="${escapeHtml(item.shortUrl)}" title="Copy Short URL">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
              </svg>
            </button>
            <button type="button" class="icon-btn" data-action="details" data-id="${escapeHtml(item._id)}" title="QR Code &amp; Details">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="7" height="7"></rect>
                <rect x="14" y="3" width="7" height="7"></rect>
                <rect x="3" y="14" width="7" height="7"></rect>
                <path d="M14 14h3v3h-3zM18 18h3v3h-3z"></path>
              </svg>
            </button>
            <a href="${escapeHtml(item.shortUrl)}" target="_blank" rel="noopener noreferrer" class="icon-btn" title="Open Short URL">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                <polyline points="15 3 21 3 21 9"></polyline>
                <line x1="10" y1="14" x2="21" y2="3"></line>
              </svg>
            </a>
            <button type="button" class="icon-btn danger" data-action="delete" data-id="${escapeHtml(item._id)}" title="Delete URL">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
                <path d="M10 11v6M14 11v6"></path>
              </svg>
            </button>
          </div>
        </td>
      </tr>
    `
    )
    .join('');
}

async function fetchDashboardData() {
  try {
    const [urlsRes, analyticsRes, healthRes] = await Promise.all([
      fetch(`${API_BASE}/urls`),
      fetch(`${API_BASE}/analytics`),
      fetch(`${API_BASE}/health`)
    ]);

    if (urlsRes.ok) {
      const urlsPayload = await urlsRes.json();
      state.urls = urlsPayload.data || [];
      renderHistoryTable(state.urls);
    }

    if (analyticsRes.ok) {
      const analyticsPayload = await analyticsRes.json();
      state.analytics = analyticsPayload.data;
      renderStats(state.analytics);
      renderAnalyticsChart(state.analytics.topUrls);
      renderRecentUrls(state.analytics.recentUrls);
    }

    if (healthRes.ok) {
      const healthPayload = await healthRes.json();
      dom.apiHealthBadge.textContent = `API: ${healthPayload.status.toUpperCase()} | DB: ${healthPayload.database}`;
    } else {
      dom.apiHealthBadge.textContent = 'API status unavailable';
    }
  } catch {
    dom.apiHealthBadge.textContent = 'Unable to reach backend API';
  }
}

async function handleShortenSubmit(event) {
  event.preventDefault();
  dom.formError.hidden = true;

  const originalUrl = dom.longUrlInput.value.trim();
  const customCode = dom.customCodeInput.value.trim();

  if (!originalUrl) {
    dom.formError.textContent = 'Please enter a valid URL to shorten.';
    dom.formError.hidden = false;
    return;
  }

  dom.generateBtn.disabled = true;

  try {
    const payload = { originalUrl };
    if (customCode) {
      payload.customCode = customCode;
    }

    const res = await fetch(`${API_BASE}/shorten`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const body = await res.json();
    if (!res.ok) {
      throw new Error(body.error || 'Failed to shorten URL.');
    }

    renderResult(body.data);
    dom.longUrlInput.value = '';
    dom.customCodeInput.value = '';
    showToast('Short URL generated successfully!');
    await fetchDashboardData();
  } catch (err) {
    dom.formError.textContent = err.message;
    dom.formError.hidden = false;
  } finally {
    dom.generateBtn.disabled = false;
  }
}

async function openDetailsModal(id) {
  try {
    const res = await fetch(`${API_BASE}/urls/${encodeURIComponent(id)}`);
    const body = await res.json();
    if (!res.ok) {
      throw new Error(body.error || 'Unable to load URL details.');
    }

    const item = body.data;
    dom.modalBody.innerHTML = `
      <div class="modal-detail-grid">
        <div class="modal-qr">
          <img src="${escapeHtml(item.qrCode)}" alt="QR Code for ${escapeHtml(item.shortCode)}" />
        </div>
        <div class="detail-kv">
          <span>Short URL</span>
          <a href="${escapeHtml(item.shortUrl)}" target="_blank" rel="noopener noreferrer" class="table-short-link">${escapeHtml(item.shortUrl)}</a>
        </div>
        <div class="detail-kv">
          <span>Original URL</span>
          ${escapeHtml(item.originalUrl)}
        </div>
        <div class="detail-kv">
          <span>Total Clicks &bull; Last Accessed</span>
          ${item.clicks} clicks &bull; ${formatDate(item.lastAccessedAt)}
        </div>
        <div class="result-actions" style="justify-content:center; margin-top:4px;">
          <button type="button" class="btn btn-secondary btn-sm" id="modalCopyBtn">Copy Short URL</button>
          <button type="button" class="btn btn-outline btn-sm" id="modalDownloadQrBtn">Download QR</button>
        </div>
      </div>
    `;

    document.getElementById('modalCopyBtn').addEventListener('click', () => {
      copyText(item.shortUrl);
    });
    document.getElementById('modalDownloadQrBtn').addEventListener('click', () => {
      downloadDataUrl(item.qrCode, `shortlink-${item.shortCode}.png`);
    });

    dom.detailsModal.hidden = false;
  } catch (err) {
    showToast(err.message, true);
  }
}

async function handleDeleteUrl(id) {
  try {
    const res = await fetch(`${API_BASE}/urls/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    const body = await res.json();
    if (!res.ok) {
      throw new Error(body.error || 'Failed to delete URL.');
    }

    showToast('Short URL deleted.');
    if (state.currentResult && state.currentResult._id === id) {
      dom.resultPanel.hidden = true;
      state.currentResult = null;
    }
    await fetchDashboardData();
  } catch (err) {
    showToast(err.message, true);
  }
}

// Event Listeners
dom.navToggle.addEventListener('click', () => {
  const expanded = dom.navLinks.classList.toggle('open');
  dom.navToggle.setAttribute('aria-expanded', String(expanded));
});

dom.navLinks.addEventListener('click', (event) => {
  if (event.target.classList.contains('nav-link')) {
    dom.navLinks.classList.remove('open');
    dom.navToggle.setAttribute('aria-expanded', 'false');
  }
});

dom.shortenForm.addEventListener('submit', handleShortenSubmit);

dom.copyResultBtn.addEventListener('click', () => {
  if (state.currentResult) {
    copyText(state.currentResult.shortUrl);
  }
});

dom.downloadQrBtn.addEventListener('click', () => {
  if (state.currentResult && state.currentResult.qrCode) {
    downloadDataUrl(
      state.currentResult.qrCode,
      `shortlink-${state.currentResult.shortCode}.png`
    );
  }
});

dom.historySearch.addEventListener('input', () => {
  renderHistoryTable(state.urls);
});

dom.refreshDashboardBtn.addEventListener('click', async () => {
  await fetchDashboardData();
  showToast('Dashboard refreshed.');
});

dom.historyTableBody.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;

  const { action, id, url } = button.dataset;
  if (action === 'copy' && url) {
    copyText(url);
  } else if (action === 'details' && id) {
    openDetailsModal(id);
  } else if (action === 'delete' && id) {
    handleDeleteUrl(id);
  }
});

// Refresh stats automatically when user returns after opening a short link
window.addEventListener('focus', () => {
  fetchDashboardData();
});

dom.closeModalBtn.addEventListener('click', () => {
  dom.detailsModal.hidden = true;
});

dom.detailsModal.addEventListener('click', (event) => {
  if (event.target === dom.detailsModal) {
    dom.detailsModal.hidden = true;
  }
});

document.addEventListener('DOMContentLoaded', () => {
  fetchDashboardData();
});
