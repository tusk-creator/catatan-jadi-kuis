'use strict';
/* CatatanJadiKuis — closed-book tutor with quoted evidence.
   Local engine (always on): chunking, topics, question templates,
   concept-coverage grading. AI layer (labelled): Gemini with the user's
   own key, else one free Pollinations call, else local fallback. */

const STOP = new Set(('the a an and or of to in is are was were be been being it its this that these those with for from by on at as into than then so such can could will would should may might do does did have has had not no yes if but when where which who whom what how why all any each other more most also very just about over under between through during before after because therefore however thus hence ' +
  'yang dan atau di ke dari untuk dengan adalah ini itu pada dalam tidak akan juga dapat lebih karena sehingga maka namun jadi jika ketika sebagai oleh telah sudah ada bagi tentang antara melalui sebelum sesudah sangat hanya saja pun lah kah nya ku mu ia dia mereka kami kita saya anda tersebut berikut seperti agar supaya bila mana apa siapa bagaimana mengapa kapan dimana berapa').split(/\s+/));

const SAMPLE = {
  en: `Photosynthesis
Photosynthesis is how green plants turn sunlight, water and carbon dioxide into glucose and oxygen. Chlorophyll in the leaves absorbs mainly blue and red light, which is why leaves look green. Because the light reactions split water molecules, oxygen is released as a by-product.
The Calvin cycle then uses the energy carriers ATP and NADPH to fix carbon dioxide into sugar. If carbon dioxide levels fall, the Calvin cycle slows down even when sunlight is strong, because there is less raw material to build sugar from. Temperature also matters: enzymes in the Calvin cycle work faster when warm, up to a point, then denature.
Stomata are small pores that let carbon dioxide in and oxygen out, but they also lose water vapour. On a hot dry day a plant closes its stomata to save water, and photosynthesis drops because carbon dioxide cannot enter. This trade-off explains why desert plants often open their stomata only at night.`,
  id: `Fotosintesis
Fotosintesis adalah cara tumbuhan hijau mengubah cahaya matahari, air, dan karbon dioksida menjadi glukosa dan oksigen. Klorofil pada daun menyerap terutama cahaya biru dan merah, sehingga daun tampak hijau. Karena reaksi terang memecah molekul air, oksigen dilepaskan sebagai hasil samping.
Siklus Calvin kemudian memakai pembawa energi ATP dan NADPH untuk mengikat karbon dioksida menjadi gula. Jika kadar karbon dioksida turun, siklus Calvin melambat walaupun cahaya kuat, karena bahan baku untuk membuat gula berkurang. Suhu juga berpengaruh: enzim siklus Calvin bekerja lebih cepat saat hangat sampai batas tertentu, lalu rusak.
Stomata adalah pori kecil yang memasukkan karbon dioksida dan mengeluarkan oksigen, tetapi juga kehilangan uap air. Pada hari panas dan kering tumbuhan menutup stomata untuk menghemat air, dan fotosintesis turun karena karbon dioksida tidak bisa masuk. Pertukaran inilah yang menjelaskan mengapa tumbuhan gurun sering membuka stomata hanya pada malam hari.`
};

const T = {
  en: { why: s => `Why does this happen? Explain the mechanism behind: "${s}"`,
        whatif: (s, k) => `What would change if "${k}" were removed or reversed? Ground your answer in the material's claim: "${s}"`,
        explain: k => `Explain "${k}" in your own words, the way you would teach it to a classmate.`,
        error: s => `A classmate claims: "${s}" Find the error and correct it using the material.`,
        notCovered: 'Not covered: your material does not seem to discuss this, so I will not invent an answer. Try asking about a topic above.',
        covered: 'From your material:' },
  id: { why: s => `Mengapa ini terjadi? Jelaskan mekanismenya: "${s}"`,
        whatif: (s, k) => `Apa yang berubah jika "${k}" dihilangkan atau dibalik? Dasarkan jawabanmu pada materi: "${s}"`,
        explain: k => `Jelaskan "${k}" dengan kata-katamu sendiri, seperti mengajari teman sekelas.`,
        error: s => `Seorang teman mengklaim: "${s}" Temukan kesalahannya dan perbaiki memakai materi.`,
        notCovered: 'Tidak tercakup: materimu tampaknya tidak membahas ini, jadi saya tidak akan mengarang jawaban. Coba tanya topik di atas.',
        covered: 'Dari materimu:' }
};

function words(text) {
  return (text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}-]{2,}/gu) || []).filter(w => !STOP.has(w));
}
function sentencesOf(text) {
  return text.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+["')\]]?/g)?.map(s => s.trim()).filter(s => s.length > 40) || [];
}
function keywordFreq(text) {
  const f = new Map();
  for (const w of words(text)) f.set(w, (f.get(w) || 0) + 1);
  return [...f.entries()].sort((a, b) => b[1] - a[1]);
}
/* chunks: [{text, ref}] ref like "p. 3" for PDF pages or "§2" for pasted text */
function buildModel(chunks) {
  const all = chunks.map(c => c.text).join('\n');
  const keys = keywordFreq(all).slice(0, 24).map(([w]) => w);
  const headings = chunks.flatMap(c => c.text.split('\n').map(l => l.trim())
    .filter(l => l.length > 2 && l.length < 60 && !/[.!?]$/.test(l) && /[\p{L}]/u.test(l)));
  const sents = [];
  chunks.forEach(c => {
    let body = c.text;
    for (const h of headings) body = body.replace(new RegExp('^' + h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\n', 'm'), '');
    sentencesOf(body).forEach(s => sents.push({ text: s, ref: c.ref }));
  });
  const big = new Map(), wsAll = words(all);
  for (let i = 0; i + 1 < wsAll.length; i++) { const b = wsAll[i] + ' ' + wsAll[i + 1]; big.set(b, (big.get(b) || 0) + 1); }
  const bigrams = [...big.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([b]) => b);
  const cap = t => t.replace(/\b\p{L}/gu, c => c.toUpperCase());
  const seen = new Set(), topicNames = [];
  for (const t of [...headings.slice(0, 4), ...bigrams.slice(0, 4).map(cap), ...keys.slice(0, 10).map(cap)]) {
    const subsumed = topicNames.some(x => x.toLowerCase().split(' ').includes(t.toLowerCase()));
    if (!seen.has(t.toLowerCase()) && !subsumed) { seen.add(t.toLowerCase()); topicNames.push(t); }
    if (topicNames.length >= 8) break;
  }
  const topics = topicNames.map(name => ({ name, mastery: null, misses: 0, hits: 0 }));
  for (const s of sents) {
    const ws = new Set(words(s.text));
    s.keys = keys.filter(k => ws.has(k));
    s.topic = topicNames.find(t => s.text.toLowerCase().includes(t.toLowerCase())) ||
      topicNames.find(t => ws.has(t.toLowerCase())) || topicNames[0] || 'material';
    s.weight = s.keys.length + (/because|therefore|if |when |karena|sehingga|jika|ketika/i.test(s.text) ? 3 : 0);
  }
  return { chunks, keys, sents: sents.sort((a, b) => b.weight - a.weight), topics };
}
function mutate(sentence, keys) {
  const present = keys.filter(k => sentence.toLowerCase().includes(k));
  const absent = keys.filter(k => !sentence.toLowerCase().includes(k));
  if (!present.length || !absent.length) return sentence;
  return sentence.replace(new RegExp(present[0], 'i'), absent[absent.length - 1]);
}
function makeQuestions(model, lang, count = 6, onlyTopics = null) {
  const t = T[lang] || T.en, types = ['why', 'explain', 'whatif', 'error'];
  const pool = model.sents.filter(s => s.keys.length >= 2 && (!onlyTopics || onlyTopics.includes(s.topic)));
  const picked = [], usedTopics = new Set();
  for (const s of pool) { if (!usedTopics.has(s.topic) || picked.length >= 3) { picked.push(s); usedTopics.add(s.topic); } if (picked.length >= count) break; }
  return picked.map((s, i) => {
    const type = types[i % types.length], key = s.keys[0];
    const short = s.text.length > 180 ? s.text.slice(0, 177) + '…' : s.text;
    const text = type === 'why' ? t.why(short) : type === 'explain' ? t.explain(key)
      : type === 'whatif' ? t.whatif(short, key) : t.error(mutate(short, model.keys));
    return { id: 'q' + i + '-' + s.topic, type, topic: s.topic, text, source: s.text, ref: s.ref,
             concepts: [...new Set(s.keys)].slice(0, 8) };
  });
}
function grade(answer, q) {
  const aw = new Set(words(answer || ''));
  const low = ' ' + (answer || '').toLowerCase() + ' ';
  const got = q.concepts.filter(c => low.includes(c.toLowerCase()) || aw.has(c) ||
    [...aw].some(w => w.startsWith(c.slice(0, 5)) && c.length > 5));
  const missing = q.concepts.filter(c => !got.includes(c));
  const coverage = q.concepts.length ? got.length / q.concepts.length : 0;
  const depth = Math.min(1, (answer || '').trim().split(/\s+/).filter(Boolean).length / 35);
  const score = Math.round(10 * Math.min(1, coverage * 0.85 + depth * 0.15) * 10) / 10;
  return { score, got, missing, quote: q.source, ref: q.ref };
}
function ask(model, question, lang) {
  const qw = new Set(words(question));
  let best = null, bestScore = 0;
  for (const s of model.sents) {
    const overlap = s.keys.filter(k => qw.has(k)).length + [...qw].filter(w => s.text.toLowerCase().includes(w)).length * 0.5;
    if (overlap > bestScore) { bestScore = overlap; best = s; }
  }
  if (!best || bestScore < 1.5) return { covered: false, text: (T[lang] || T.en).notCovered };
  return { covered: true, text: (T[lang] || T.en).covered, quote: best.text, ref: best.ref };
}

if (typeof module !== 'undefined') module.exports = { buildModel, makeQuestions, grade, ask, SAMPLE };

/* ---------------- UI ---------------- */
if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  let lang = 'en', model = null, questions = [], qi = 0, mode = 'local';
  const setMode = m => { mode = m; $('modeStat').textContent = m; };

  $('lang').onchange = e => { lang = e.target.value; document.documentElement.lang = lang; };
  $('settingsBtn').onclick = () => { $('geminiKey').value = localStorage.getItem('geminiKey') || ''; $('settings').showModal(); };
  $('closeSettings').onclick = () => $('settings').close();
  $('saveSettings').onclick = () => { localStorage.setItem('geminiKey', $('geminiKey').value.trim()); $('settings').close(); };
  $('sampleBtn').onclick = () => { $('material').value = SAMPLE[lang]; build([{ text: SAMPLE[lang], ref: 'sample' }]); };
  $('deleteBtn').onclick = () => { model = null; questions = []; $('material').value = '';
    ['topics', 'quizCard', 'mapCard', 'askCard', 'deleteBtn'].forEach(id => $(id).hidden = true); };

  $('file').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.type === 'application/pdf' || f.name.endsWith('.pdf')) {
      $('inputNote').textContent = 'Reading PDF…';
      const pdfjs = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.7.76/build/pdf.min.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.7.76/build/pdf.worker.min.mjs';
      const doc = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise;
      const chunks = [];
      for (let p = 1; p <= doc.numPages; p++) {
        const tc = await (await doc.getPage(p)).getTextContent();
        chunks.push({ text: tc.items.map(i => i.str).join(' '), ref: 'p. ' + p });
      }
      $('material').value = chunks.map(c => c.text).join('\n\n');
      build(chunks);
    } else {
      const text = await f.text(); $('material').value = text;
      build(text.split(/\n\s*\n/).map((t, i) => ({ text: t, ref: '§' + (i + 1) })));
    }
  };

  $('buildBtn').onclick = () => {
    const text = $('material').value.trim();
    if (text.length < 200) { $('inputNote').textContent = 'Add a bit more material first (a few paragraphs) so questions can be grounded in it.'; return; }
    build(text.split(/\n\s*\n/).map((t, i) => ({ text: t, ref: '§' + (i + 1) })));
  };

  async function aiQuestions() {
    const key = localStorage.getItem('geminiKey');
    const excerpt = model.sents.slice(0, 14).map(s => `[${s.ref}] ${s.text}`).join('\n');
    const prompt = `From ONLY this study material, write 6 questions that test real understanding (why, what-if, explain in own words, find the error), in language "${lang}". Return ONLY a JSON array: [{"type":"why|whatif|explain|error","topic":"...","text":"...","source":"exact quote from material","ref":"...","concepts":["key","words"]}]. Material:\n${excerpt}`;
    try {
      let raw;
      if (key) {
        const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=' + encodeURIComponent(key),
          { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }) });
        raw = (await r.json())?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (raw) setMode('Gemini (your key)');
      } else {
        const ctrl = new AbortController(); setTimeout(() => ctrl.abort(), 45000);
        const r = await fetch('https://text.pollinations.ai/openai', { method: 'POST', signal: ctrl.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: [{ role: 'user', content: prompt }] }) });
        raw = (await r.json())?.choices?.[0]?.message?.content;
        if (raw) setMode('Pollinations (free)');
      }
      const arr = JSON.parse(raw.slice(raw.indexOf('['), raw.lastIndexOf(']') + 1));
      const valid = arr.filter(q => q.text && q.source && Array.isArray(q.concepts) && q.concepts.length);
      if (valid.length >= 3) return valid.map((q, i) => {
        if (q.topic && !model.topics.some(t => t.name.toLowerCase() === q.topic.toLowerCase()))
          model.topics.push({ name: q.topic, mastery: null, misses: 0, hits: 0 });
        return { id: 'ai' + i, ...q };
      });
    } catch (e) { /* fall through to local engine, honestly labelled */ }
    setMode('local');
    return null;
  }

  async function build(chunks) {
    model = buildModel(chunks);
    $('topics').hidden = false; $('deleteBtn').hidden = false;
    $('topicChips').innerHTML = model.topics.map(t => `<span class="chip">${t.name}</span>`).join('');
    $('inputNote').textContent = `${model.sents.length} grounded statements found. Building questions…`;
    questions = (await aiQuestions()) || makeQuestions(model, lang);
    qi = 0;
    $('inputNote').textContent = `Engine mode: ${mode}. Material is now hidden for the closed-book check.`;
    $('material').value = ''; $('material').placeholder = '(hidden during the quiz — delete or rebuild to change material)';
    ['quizCard', 'mapCard', 'askCard'].forEach(id => $(id).hidden = false);
    renderMap(); showQuestion();
    $('quizCard').scrollIntoView({ behavior: 'smooth' });
  }

  function showQuestion() {
    const q = questions[qi];
    if (!q) { $('question').textContent = 'Session done. Practice weak topics or rebuild with new material.';
      $('answer').hidden = true; $('gradeBtn').hidden = true; $('skipBtn').hidden = true;
      $('weakBtn').hidden = !model.topics.some(t => t.misses > 0); return; }
    $('answer').hidden = false; $('gradeBtn').hidden = false; $('skipBtn').hidden = false;
    $('feedback').hidden = true; $('nextBtn').hidden = true;
    $('progress').textContent = `${qi + 1} / ${questions.length}`;
    $('qType').textContent = q.type; $('qTopic').textContent = q.topic;
    $('question').textContent = q.text; $('answer').value = ''; $('answer').focus();
  }

  function applyGrade(g, q) {
    const t = model.topics.find(x => x.name === q.topic) || model.topics[0];
    if (t) { t.mastery = t.mastery === null ? g.score : Math.round((t.mastery * 0.6 + g.score * 0.4) * 10) / 10;
      if (g.score < 6) { t.misses++; questions.push({ ...q, id: q.id + '-again' }); } else t.hits++; }
    const fb = $('feedback'); fb.hidden = false;
    fb.className = g.score >= 7 ? 'good' : g.score >= 4 ? '' : 'bad';
    fb.innerHTML = `<span class="score">${g.score}/10</span>
      <p><b>Got:</b> ${g.got.join(', ') || '—'}<br><b>Missing:</b> ${g.missing.join(', ') || 'nothing key'}</p>
      <p>Graded only against your material (${g.ref}):</p><blockquote>“${g.quote}”</blockquote>
      ${g.score < 6 ? '<p>This question will come back later in the session.</p>' : ''}`;
    $('nextBtn').hidden = false; renderMap();
  }
  $('gradeBtn').onclick = () => applyGrade(grade($('answer').value, questions[qi]), questions[qi]);
  $('skipBtn').onclick = () => applyGrade(grade('', questions[qi]), questions[qi]);
  $('nextBtn').onclick = () => { qi++; showQuestion(); };
  $('weakBtn').onclick = () => {
    const weak = model.topics.filter(t => t.misses > 0).map(t => t.name);
    questions = makeQuestions(model, lang, 6, weak); qi = 0; $('weakBtn').hidden = true; showQuestion();
  };

  function renderMap() {
    $('map').innerHTML = model.topics.map(t => {
      const v = t.mastery === null ? 0 : t.mastery * 10;
      const cls = t.mastery === null ? '' : t.mastery < 5 ? 'weak' : t.mastery < 7.5 ? 'mid' : '';
      const label = t.mastery === null ? 'untested' : t.mastery + '/10' + (t.misses >= 2 ? ' · review 1/3/7d' : '');
      return `<div class="mapRow"><span>${t.name}</span><span class="bar"><i class="${cls}" style="width:${v}%"></i></span><span>${label}</span></div>`;
    }).join('');
  }

  $('askBtn').onclick = () => {
    const r = ask(model, $('askInput').value, lang);
    $('askOut').innerHTML = r.covered
      ? `<p>${r.text} (${r.ref})</p><blockquote>“${r.quote}”</blockquote>`
      : `<p><b>${r.text}</b></p>`;
  };
}
