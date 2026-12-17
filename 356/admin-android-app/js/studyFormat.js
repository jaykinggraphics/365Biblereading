(function (global) {
  const DW = (global.DW = global.DW || {});

  DW.formatStudyInlineHtml = function formatStudyInlineHtml(value) {
    let html = DW.escapeHtml(value ?? '');
    html = html.replace(
      /\[\[color:(#[0-9a-fA-F]{6})\]\]([\s\S]*?)\[\[\/color\]\]/g,
      '<span style="color:$1">$2</span>'
    );
    html = html.replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');
    return html.replace(/\n/g, '<br>');
  };

  DW.formatStudyListItems = function formatStudyListItems(value) {
    return String(value || '')
      .split('\n')
      .map(function (x) {
        return x.trim().replace(/^\d+[.)]\s*/, '');
      })
      .filter(Boolean);
  };

  const SECTION_ALIASES = {
    INTRODUCTION: 'introduction',
    'BIBLICAL BACKGROUND': 'background',
    BACKGROUND: 'background',
    'KEY VERSE': 'keyVerse',
    'KEY VERSES': 'keyVerse',
    'STUDY REFLECTION': 'reflection',
    'QUESTIONS FOR REFLECTION': 'questions',
    'QUESTION FOR REFLECTION': 'questions',
    'REFLECTION QUESTIONS': 'questions',
    'PRACTICAL APPLICATION': 'application',
    APPLICATION: 'application',
    'PRAYER POINT': 'prayer',
    'PRAYER POINTS': 'prayer',
  };

  function normaliseHeading(value) {
    return String(value || '')
      .replace(/^#{1,6}\s*/, '')
      .replace(/^\s*(?:\d+[).:-]\s*)/, '')
      .replace(/\*\*/g, '')
      .replace(/__/g, '')
      .replace(/^\*|\*$/g, '')
      .replace(/[:：]$/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();
  }

  DW.parsePastedStudy = function parsePastedStudy(raw) {
    const sections = {};
    const lines = String(raw || '').replace(/\r/g, '').split('\n');
    let current = null;
    const headings = Object.keys(SECTION_ALIASES).sort(function (a, b) {
      return b.length - a.length;
    });

    for (let i = 0; i < lines.length; i++) {
      const original = lines[i];
      const line = original.trim();
      if (!line) {
        if (current) sections[current].push('');
        continue;
      }
      let key = SECTION_ALIASES[normaliseHeading(line)];
      let remainder = '';
      if (!key) {
        const candidate = line
          .replace(/^#{1,6}\s*/, '')
          .replace(/^\s*(?:\d+[).:-]\s*)/, '')
          .replace(/^\*\*?/, '')
          .replace(/\*\*?$/, '')
          .trim();
        for (let h = 0; h < headings.length; h++) {
          const heading = headings[h];
          const match = candidate.match(
            new RegExp(`^${heading}(?:\\s*[:：—–-]\\s*|\\s{2,})(.*)$`, 'i')
          );
          if (match) {
            key = SECTION_ALIASES[heading];
            remainder = match[1] || '';
            break;
          }
        }
      }
      if (key) {
        current = key;
        if (!sections[current]) sections[current] = [];
        if (remainder) sections[current].push(remainder);
        continue;
      }
      if (current) sections[current].push(original);
    }

    const result = {};
    Object.keys(sections).forEach(function (k) {
      result[k] = sections[k].join('\n').trim();
    });
    return result;
  };

  DW.cleanPastedList = function cleanPastedList(value) {
    return String(value || '')
      .replace(/\r/g, '')
      .split('\n')
      .map(function (line) {
        const trimmed = line.trim();
        if (!trimmed) return '';
        return trimmed
          .replace(/^(?:[-•▪◦]|(?:\*(?!\*)))\s+/, '')
          .replace(/^(\d+)\)\s+/, '$1. ');
      })
      .filter(Boolean)
      .join('\n');
  };

  DW.parseStudyBlocks = function parseStudyBlocks(value, opts) {
    const defaultNumbered = Boolean(opts && opts.defaultNumbered);
    const lines = String(value || '')
      .replace(/\r/g, '')
      .split('\n')
      .map(function (x) { return x.trim(); })
      .filter(Boolean);

    if (!lines.length) return [];

    const hasExplicitMarkers = lines.some(function (line) {
      return /^#{1,4}\s+/.test(line) || /^\d+[.)]\s+/.test(line) || /^::\s*/.test(line);
    });

    let legacyNum = 1;
    return lines
      .map(function (line) {
        const hMatch = line.match(/^#{1,4}\s+(.+)$/);
        if (hMatch) {
          return { type: 'heading', text: hMatch[1].trim() };
        }
        const nMatch = line.match(/^(\d+)[.)]\s+(.+)$/);
        if (nMatch) {
          return {
            type: 'numbered',
            num: Math.max(1, Number(nMatch[1]) || 1),
            text: nMatch[2].trim(),
          };
        }
        const uMatch = line.match(/^::\s*(.*)$/);
        if (uMatch) {
          return { type: 'paragraph', text: uMatch[1].trim() };
        }
        if (defaultNumbered && !hasExplicitMarkers) {
          return { type: 'numbered', num: legacyNum++, text: line };
        }
        return { type: 'paragraph', text: line };
      })
      .filter(function (b) { return Boolean(b.text); });
  };

  DW.formatStudyBlocksHtml = function formatStudyBlocksHtml(value, opts) {
    const blocks = DW.parseStudyBlocks(value, opts);
    if (!blocks.length) return '';

    const htmlParts = [];
    let listItems = [];

    function flushList() {
      if (!listItems.length) return;
      htmlParts.push(
        `<ol class="mt-2.5 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-[#23150E] dark:text-[#E2E4E9]">${listItems
          .map(function (item) {
            return `<li value="${item.num}">${DW.formatStudyInlineHtml(item.text)}</li>`;
          })
          .join('')}</ol>`
      );
      listItems = [];
    }

    blocks.forEach(function (block) {
      if (block.type === 'numbered') {
        listItems.push(block);
        return;
      }
      flushList();
      if (block.type === 'heading') {
        htmlParts.push(
          `<h4 class="mt-3.5 first:mt-0 font-display text-[15px] font-bold text-[#542407] dark:text-[#F4F5F7]">${DW.formatStudyInlineHtml(block.text)}</h4>`
        );
      } else {
        htmlParts.push(
          `<p class="mt-2 first:mt-0 text-[15px] leading-relaxed text-[#23150E] dark:text-[#E2E4E9]">${DW.formatStudyInlineHtml(block.text)}</p>`
        );
      }
    });
    flushList();
    return htmlParts.join('');
  };
})(window);
