(function (global) {
  const DW = (global.DW = global.DW || {});

  const LETTERS = ['A', 'B', 'C', 'D'];

  function stripMarkdownWrapper(text) {
    return text
      .replace(/^#{1,6}\s*/, '')
      .replace(/\*\*/g, '')
      .replace(/__/g, '')
      .trim();
  }

  function letterToIndex(letter) {
    const upper = letter.trim().toUpperCase();
    const idx = LETTERS.indexOf(upper);
    return idx >= 0 ? idx : -1;
  }

  function cleanOptionText(raw) {
    let text = raw.trim();
    let markedCorrect = false;

    if (
      /^(?:✓|✔|✅|\[x\]|\(x\)|\*)\s+/i.test(text) ||
      /\s*(?:✓|✔|✅|\(correct(?:\s+answer)?\)|\[correct(?:\s+answer)?\]|\(answer\)|\*)$/i.test(
        text
      )
    ) {
      markedCorrect = true;
      text = text
        .replace(/^(?:✓|✔|✅|\[x\]|\(x\)|\*)\s+/i, '')
        .replace(
          /\s*(?:✓|✔|✅|\(correct(?:\s+answer)?\)|\[correct(?:\s+answer)?\]|\(answer\)|\*)+$/i,
          ''
        )
        .trim();
    }

    return { text: text, markedCorrect: markedCorrect };
  }

  function splitInlineOptions(line) {
    const cleaned = stripMarkdownWrapper(line);
    const pattern = /(?:^|\s)\(?([A-Da-d])\)?[.)]\s+/g;
    const matches = [];
    let m;
    while ((m = pattern.exec(cleaned)) !== null) {
      const idx = letterToIndex(m[1]);
      if (idx !== -1) {
        matches.push({
          idx: idx,
          start: m.index,
          contentStart: m.index + m[0].length,
        });
      }
    }
    if (matches.length < 2) return null;

    return matches.map(function (item, i) {
      const end = i + 1 < matches.length ? matches[i + 1].start : cleaned.length;
      return {
        idx: item.idx,
        text: cleaned.slice(item.contentStart, end).trim(),
      };
    });
  }

  function resolveAnswerValue(rawAnswer, options) {
    const cleaned = stripMarkdownWrapper(rawAnswer).trim();
    if (!cleaned) return null;

    const letterMatch = cleaned.match(
      /^(?:option\s+)?\(?([A-Da-d])\)?(?:\s*[:.)\-–—]\s*.*|\s+\(.*\))?$/i
    );
    if (letterMatch) {
      const idx = letterToIndex(letterMatch[1]);
      if (idx !== -1) return idx;
    }

    const prefixLetter = cleaned.match(/^(?:option\s+)?\(?([A-Da-d])\)?\s*[:.)\-–—]\s+/i);
    if (prefixLetter) {
      const idx = letterToIndex(prefixLetter[1]);
      if (idx !== -1) return idx;
    }

    const numMatch = cleaned.match(/^(?:option\s+)?([1-4])$/i);
    if (numMatch) {
      return Number(numMatch[1]) - 1;
    }

    const normalizedAns = cleaned.toLowerCase();
    const exactIdx = options.findIndex(function (opt) {
      return opt.trim().toLowerCase() === normalizedAns;
    });
    if (exactIdx !== -1) return exactIdx;

    const partialIdx = options.findIndex(function (opt) {
      const o = opt.trim().toLowerCase();
      return o && (normalizedAns.includes(o) || o.includes(normalizedAns));
    });
    if (partialIdx !== -1) return partialIdx;

    return null;
  }

  function tryParseJsonQuiz(raw, defaultReference) {
    const trimmed = raw.trim();
    if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) return null;
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed && parsed.questions)
          ? parsed.questions
          : null;
      if (!arr || !arr.length) return null;

      let detectedAnswersCount = 0;
      const questions = arr.slice(0, 20).map(function (item) {
        const rawOpts = Array.isArray(item && item.options) ? item.options : [];
        const opts = [
          String(rawOpts[0] || '').trim(),
          String(rawOpts[1] || '').trim(),
          String(rawOpts[2] || '').trim(),
          String(rawOpts[3] || '').trim(),
        ];

        let correct = 0;
        if (
          item &&
          item.correct !== undefined &&
          [0, 1, 2, 3].includes(Number(item.correct))
        ) {
          correct = Number(item.correct);
          detectedAnswersCount++;
        } else if (
          (item && typeof item.answer === 'string') ||
          (item && typeof item.correct === 'string')
        ) {
          const resolved = resolveAnswerValue(
            String(item.answer !== undefined ? item.answer : item.correct),
            opts
          );
          if (resolved !== null) {
            correct = resolved;
            detectedAnswersCount++;
          }
        }

        return {
          question: String((item && (item.question || item.prompt)) || '').trim(),
          options: opts,
          correct: correct,
          explanation: String((item && item.explanation) || '').trim(),
          reference: String((item && item.reference) || defaultReference).trim(),
        };
      });

      const incompleteCount = questions.filter(function (q) {
        return !q.question || q.options.some(function (o) { return !o; }) || new Set(q.options).size !== 4;
      }).length;

      return {
        questions: questions,
        parsedCount: questions.length,
        detectedAnswersCount: detectedAnswersCount,
        incompleteCount: incompleteCount,
      };
    } catch {
      return null;
    }
  }

  DW.parsePastedQuizQuestions = function parsePastedQuizQuestions(raw, defaultReference) {
    const jsonResult = tryParseJsonQuiz(raw, defaultReference);
    if (jsonResult) return jsonResult;

    const lines = String(raw || '').replace(/\r/g, '').split('\n');

    function makeDraft(num) {
      return {
        number: num,
        questionLines: [],
        options: ['', '', '', ''],
        hasAnyOption: false,
        rawAnswer: '',
        correct: null,
        reference: '',
        explanationLines: [],
        mode: 'prompt',
      };
    }

    const drafts = [];
    const answerKeyMap = new Map();
    let current = null;
    let inAnswerKeySection = false;

    function commitCurrent() {
      if (!current) return;
      if (current.questionLines.length > 0 || current.hasAnyOption) {
        drafts.push(current);
      }
      current = null;
    }

    for (let i = 0; i < lines.length; i++) {
      const original = lines[i];
      const trimmed = original.trim();
      if (!trimmed) {
        if (current && current.mode === 'explanation' && current.explanationLines.length) {
          current.mode = 'options';
        }
        continue;
      }

      const normalized = stripMarkdownWrapper(trimmed);

      if (/^(?:answer\s*key|answers|correct\s*answers|solutions)\s*:?$/i.test(normalized)) {
        commitCurrent();
        inAnswerKeySection = true;
        continue;
      }

      if (inAnswerKeySection) {
        const pairRegex =
          /(?:^|[,;|\s])(?:Q(?:uestion)?\s*)?(\d{1,2})\s*[.):\-–—]\s*(?:option\s+)?\(?([A-Da-d])\)?\b/gi;
        let pairMatch;
        let matchedAny = false;
        while ((pairMatch = pairRegex.exec(normalized)) !== null) {
          answerKeyMap.set(Number(pairMatch[1]), pairMatch[2].toUpperCase());
          matchedAny = true;
        }
        if (matchedAny) continue;
      }

      const answerLine = normalized.match(
        /^(?:correct\s*answer|correct\s*option|answer|correct|ans|key)\s*[:：\-–—]\s*(.+)$/i
      );
      if (answerLine && current) {
        current.rawAnswer = answerLine[1].trim();
        current.mode = 'options';
        continue;
      }

      const refLine = normalized.match(
        /^(?:bible\s*reference|scripture\s*reference|reference|scripture|verse|ref)\s*[:：\-–—]\s*(.+)$/i
      );
      if (refLine && current) {
        current.reference = refLine[1].trim();
        current.mode = 'options';
        continue;
      }

      const expLine = normalized.match(
        /^(?:explanation|reason|note)\s*[:：\-–—]\s*(.+)$/i
      );
      if (expLine && current) {
        current.explanationLines.push(expLine[1].trim());
        current.mode = 'explanation';
        continue;
      }

      const inlineOpts = splitInlineOptions(trimmed);
      if (inlineOpts) {
        if (!current) current = makeDraft(drafts.length + 1);
        for (let j = 0; j < inlineOpts.length; j++) {
          const item = inlineOpts[j];
          const cleaned = cleanOptionText(item.text);
          current.options[item.idx] = cleaned.text;
          current.hasAnyOption = true;
          if (cleaned.markedCorrect) current.correct = item.idx;
        }
        current.mode = 'options';
        continue;
      }

      const singleOpt = normalized.match(
        /^(?:[-•*]\s*)?(?:option\s+)?\(?([A-Da-d])\)?\s*[.):\-–—]\s+(.+)$/i
      );
      if (singleOpt) {
        const optIdx = letterToIndex(singleOpt[1]);
        if (optIdx !== -1) {
          if (!current) current = makeDraft(drafts.length + 1);
          const cleaned = cleanOptionText(singleOpt[2]);
          current.options[optIdx] = cleaned.text;
          current.hasAnyOption = true;
          if (cleaned.markedCorrect) current.correct = optIdx;
          current.mode = 'options';
          continue;
        }
      }

      const qHeaderWithPrefix = normalized.match(
        /^(?:question|q)\s*#?\s*(\d{1,2})\s*(?:[.):\-–—]\s*(.*)|$)/i
      );
      const qHeaderNumeric = normalized.match(/^(\d{1,2})\s*[.)]\s+(.+)$/);

      if (qHeaderWithPrefix) {
        commitCurrent();
        inAnswerKeySection = false;
        current = makeDraft(Number(qHeaderWithPrefix[1]));
        const text = (qHeaderWithPrefix[2] || '').trim();
        if (text) current.questionLines.push(text);
        continue;
      }

      if (qHeaderNumeric) {
        commitCurrent();
        inAnswerKeySection = false;
        current = makeDraft(Number(qHeaderNumeric[1]));
        current.questionLines.push(qHeaderNumeric[2].trim());
        continue;
      }

      if (
        current &&
        current.hasAnyOption &&
        (current.rawAnswer ||
          current.correct !== null ||
          current.options.every(function (o) { return Boolean(o); })) &&
        current.mode !== 'explanation'
      ) {
        commitCurrent();
        current = makeDraft(drafts.length + 1);
        current.questionLines.push(normalized);
        continue;
      }

      if (!current) {
        current = makeDraft(drafts.length + 1);
      }

      if (current.mode === 'explanation') {
        current.explanationLines.push(normalized);
      } else if (current.mode === 'prompt') {
        current.questionLines.push(normalized);
      }
    }

    commitCurrent();

    let detectedAnswersCount = 0;

    const questions = drafts.slice(0, 20).map(function (draft, idx) {
      const qNum = draft.number || idx + 1;
      let resolvedCorrect = draft.correct;

      if (resolvedCorrect === null && draft.rawAnswer) {
        resolvedCorrect = resolveAnswerValue(draft.rawAnswer, draft.options);
      }
      if (resolvedCorrect === null && answerKeyMap.has(qNum)) {
        resolvedCorrect = letterToIndex(answerKeyMap.get(qNum));
      }
      if (resolvedCorrect === null && answerKeyMap.has(idx + 1)) {
        resolvedCorrect = letterToIndex(answerKeyMap.get(idx + 1));
      }

      if (resolvedCorrect !== null && resolvedCorrect >= 0 && resolvedCorrect <= 3) {
        detectedAnswersCount++;
      }

      return {
        question: draft.questionLines.join(' ').trim(),
        options: draft.options,
        correct:
          resolvedCorrect !== null && resolvedCorrect >= 0 && resolvedCorrect <= 3
            ? resolvedCorrect
            : 0,
        explanation: draft.explanationLines.join(' ').trim(),
        reference: draft.reference || defaultReference,
      };
    });

    const incompleteCount = questions.filter(function (q) {
      return !q.question || q.options.some(function (o) { return !o; }) || new Set(q.options).size !== 4;
    }).length;

    return {
      questions: questions,
      parsedCount: questions.length,
      detectedAnswersCount: detectedAnswersCount,
      incompleteCount: incompleteCount,
    };
  };
})(window);
