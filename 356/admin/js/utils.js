(function (global) {
  const DW = (global.DW = global.DW || {});

  DW.DEFAULT_HERO_IMAGE = 'assets/images/default_homepage_hero_1797261462694.jpg';

  DW.escapeHtml = function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, function (char) {
      const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      };
      return map[char] || char;
    });
  };

  DW.icon = function icon(name, className) {
    return `<i data-lucide="${DW.escapeHtml(name)}" class="${DW.escapeHtml(className || 'h-4 w-4')}" aria-hidden="true"></i>`;
  };

  DW.renderIcons = function renderIcons() {
    if (global.lucide && typeof global.lucide.createIcons === 'function') {
      global.lucide.createIcons();
    }
  };

  DW.formatShortDate = function formatShortDate(value) {
    if (!value) return '—';
    return new Date(value).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  DW.formatAttemptTime = function formatAttemptTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('en-NG', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  DW.downloadCsv = function downloadCsv(filename, headers, rows) {
    function escapeCell(value) {
      const str = String(value ?? '').replace(/\r?\n/g, ' ');
      if (/[",]/.test(str)) {
        return '"' + str.replace(/"/g, '""') + '"';
      }
      return str;
    }

    const lines = [];
    if (Array.isArray(headers) && headers.length > 0) {
      lines.push(headers.map(escapeCell).join(','));
    }
    (Array.isArray(rows) ? rows : []).forEach(function (row) {
      lines.push((Array.isArray(row) ? row : []).map(escapeCell).join(','));
    });

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || 'daily-word-export.csv';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    window.setTimeout(function () {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 100);
  };
})(window);
