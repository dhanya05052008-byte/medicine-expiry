async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    credentials: 'same-origin',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });
  const data = await response.json();
  if (response.status === 401) {
    window.location.href = 'index.html';
    throw new Error(data.error || 'Please sign in again.');
  }
  if (!response.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

async function requireUser(role) {
  const result = await api('/session');
  if (!result.user || result.user.role !== role) {
    window.location.href = 'index.html';
    throw new Error('You are not signed in to this dashboard.');
  }
  document.querySelector('#user-name').textContent = result.user.name;
  return result.user;
}

function showMessage(elementId, message) {
  const box = document.querySelector(`#${elementId}`);
  box.textContent = message;
  box.classList.remove('d-none');
  window.setTimeout(() => box.classList.add('d-none'), 5000);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function medicineStatus(expiryDate) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(`${expiryDate}T00:00:00`);
  const daysUntilExpiry = Math.ceil((expiry - today) / 86400000);
  if (daysUntilExpiry < 0) return 'expired';
  if (daysUntilExpiry <= 30) return 'soon';
  return 'safe';
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(`${value}T00:00:00`));
}

function localDateValue() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

document.querySelectorAll('[data-logout]').forEach((button) => {
  button.addEventListener('click', async () => {
    try {
      await api('/logout', { method: 'POST' });
    } finally {
      window.location.href = 'index.html';
    }
  });
});
