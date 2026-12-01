/**
 * Robust quiz harness: answers every question kind the way a user would,
 * then verifies the palette count, results, and immediate feedback.
 */
const BASE = 'http://127.0.0.1:9222';

async function connect() {
  const targets = await (await fetch(`${BASE}/json/list`)).json();
  const target = targets.find((t) => t.type === 'page');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    socket.addEventListener('open', res, { once: true });
    socket.addEventListener('error', rej, { once: true });
  });
  let id = 0;
  const pending = new Map();
  socket.addEventListener('message', (e) => {
    try {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) {
        const p = pending.get(m.id);
        pending.delete(m.id);
        if (m.error) p.reject(new Error(m.error.message));
        else p.resolve(m.result);
      }
    } catch {}
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const i = ++id;
      pending.set(i, { resolve, reject });
      socket.send(JSON.stringify({ id: i, method, params }));
    });
  return { socket, send };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const { socket, send } = await connect();
  await send('Page.enable');
  await send('Runtime.enable');

  const ev = async (expression) => {
    const res = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    return res.result?.value;
  };

  const go = async (route) => {
    await send('Page.navigate', { url: `http://localhost:4173/?n=${Date.now()}#${route}` });
    await wait(1400);
  };

  const answeredCount = () =>
    ev(`[...document.querySelectorAll('.palette-cell.is-answered')].length`);

  /** Answer the question currently on screen, whatever kind it is. */
  const answerCurrent = () =>
    ev(`(() => {
      const choice = document.querySelector('.choice-list .choice input[type="radio"]');
      if (choice) {
        choice.closest('label').click();
        return 'mcq';
      }
      const tf = document.querySelector('.tf-button');
      if (tf) {
        tf.click();
        return 'tf';
      }
      const text = document.querySelector('.answer-field input');
      if (text) {
        const setter = Object.getOwnPropertyDescriptor(
          text.type === 'number' ? HTMLInputElement.prototype : HTMLInputElement.prototype,
          'value',
        ).set;
        setter.call(text, text.type === 'number' ? '30' : 'Response Time');
        text.dispatchEvent(new Event('input', { bubbles: true }));
        return text.type;
      }
      const selects = [...document.querySelectorAll('.matching-input select')];
      if (selects.length) {
        for (const sel of selects) {
          const opt = [...sel.options].find((o) => o.value && o.value !== sel.value);
          const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
          setter.call(sel, opt.value);
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return 'matching';
      }
      if (document.querySelector('.ordering-input')) return 'ordering';
      return 'unknown';
    })()`);

  const currentIsLast = () =>
    ev(`document.querySelector('.question-counter')?.textContent?.includes('20') ?? false`);

  // ── End-feedback mode ────────────────────────────────────────────────
  await go('/quiz');
  await ev(`document.querySelector('.scope-option').click()`);
  await wait(200);
  await ev(`document.querySelector('.btn-primary').click()`);
  await wait(800);

  const kinds = [];
  let failures = [];
  for (let i = 0; i < 20; i++) {
    const before = await answeredCount();
    const kind = await answerCurrent();
    kinds.push(kind);
    await wait(250);
    const after = await answeredCount();
    if (after <= before && kind !== 'unknown') {
      const prompt = await ev(`document.querySelector('.quiz-prompt')?.textContent?.slice(0, 60)`);
      failures.push(`Q${i + 1} (${kind}) not recorded: "${prompt}"`);
    }
    const btn = await ev(
      `[...document.querySelectorAll('.quiz-actions-right button')].map(b=>b.textContent.trim())[0]`,
    );
    if (btn === 'Finish quiz') break;
    await ev(`document.querySelector('.quiz-actions-right .btn-primary')?.click()`);
    await wait(250);
  }

  const finalAnswered = await answeredCount();
  console.log('kinds:', kinds.join(', '));
  console.log(`palette answered: ${finalAnswered}/20`);
  console.log('failures:', failures.length ? failures : 'none');

  await ev(`document.querySelector('.quiz-finish-button')?.click()`);
  await wait(500);
  const confirmShown = await ev(`document.querySelector('.quiz-finish-prompt') ? 1 : 0`);
  if (confirmShown) {
    await ev(
      `[...document.querySelectorAll('.quiz-finish-prompt button')].find(b=>b.textContent.includes('Finish anyway'))?.click()`,
    );
    await wait(600);
  }
  const results = await ev(`document.querySelector('.quiz-results-page') ? 1 : 0`);
  const score = await ev(`document.querySelector('.score-ring span')?.textContent`);
  console.log('results page:', results, 'score:', score);

  // ── Immediate feedback mode ─────────────────────────────────────────
  await go('/quiz');
  await ev(`document.querySelector('.scope-option').click()`);
  await wait(200);
  await ev(`document.querySelector('input[value="immediate"]')?.click()`);
  await wait(200);
  const fbValue = await ev(`document.querySelector('input[name="feedback"]:checked')?.value`);
  console.log('immediate mode selected:', fbValue === 'immediate');

  await ev(`document.querySelector('.btn-primary')?.click()`);
  await wait(800);

  const submitBtn = await ev(
    `[...document.querySelectorAll('.quiz-actions-right button')].map(b=>b.textContent.trim())[0]`,
  );
  console.log('first button:', JSON.stringify(submitBtn));

  await answerCurrent();
  await wait(250);
  const afterSelect = await ev(
    `[...document.querySelectorAll('.quiz-actions-right button')].map(b=>b.textContent.trim())[0]`,
  );
  console.log('button after answering:', JSON.stringify(afterSelect));

  await ev(`document.querySelector('.quiz-actions-right .btn-primary')?.click()`);
  await wait(400);
  const feedbackShown = await ev(`document.querySelector('.quiz-feedback') ? 1 : 0`);
  const feedbackHead = await ev(
    `document.querySelector('.quiz-feedback strong')?.textContent ?? ''`,
  );
  console.log('feedback shown:', feedbackShown, '|', feedbackHead);

  const nextBtn = await ev(
    `[...document.querySelectorAll('.quiz-actions-right button')].map(b=>b.textContent.trim())[0]`,
  );
  console.log('button after submit:', JSON.stringify(nextBtn));

  const answeredAfterSubmit = await answeredCount();
  console.log('palette answered after submit:', answeredAfterSubmit);

  await ev(`document.querySelector('.quiz-actions-right .btn-primary')?.click()`);
  await wait(300);
  const q2 = await ev(`document.querySelector('.question-counter')?.textContent`);
  const answeredQ2 = await answeredCount();
  console.log('after next:', q2, '| palette answered:', answeredQ2);

  const errors = await ev(`window.__errors?.length || 0`);
  console.log('console errors:', errors);

  socket.close();
  process.exit(0);
})();
