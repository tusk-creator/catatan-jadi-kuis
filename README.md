# CatatanJadiKuis

**Anki for your own notes — with proof.** Turn any study material into a tutor
that checks real understanding, built for Edvinci AI Hackathon 2026,
PS-01 (AI for Learning): *"Turn any study material into a tutor that checks
real understanding."*

Reading feels like knowing. Being tested proves it. Paste your notes or
upload a PDF (10–20 pages is fine); the tutor extracts the topics, hides the
material, and asks closed-book questions — *why*, *what-if*, *explain it in
your own words*, *find the error* — never plain recall. Every free-text
answer is graded with a score, what you got, what is missing, and the exact
quote from your material it was graded against. No source, no question.
Wrong answers come back later in the session, and a weak-topic map moves
with every answer, queueing weak topics for review in 1, 3 and 7 days.
Ask the material anything: if it is not covered, the tutor says so instead
of inventing. Questions and feedback work in English and Bahasa Indonesia.

## Run it

Open the live link, or serve this folder with any static server:

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```

No build step, no backend, no account. Your material never leaves the
browser, and one button deletes it.

## How AI is used (honestly labelled in the UI)

- **Local engine (always on, offline):** chunking with page/section refs,
  topic extraction, grounded question templates, concept-coverage grading
  against the quoted source, retrieval for ask-your-material with an
  explicit "not covered" refusal, weak-topic tracking.
- **Model layer (optional):** if you add your own free Gemini API key in
  *AI settings* (stored only in your browser's localStorage, sent only to
  Google), questions are written by `gemini-3-flash-preview` from your
  material in one batch call. Without a key the app tries the free
  Pollinations endpoint once per session and falls back to the local
  engine if rate-limited. The active mode is always shown on the page —
  the app never pretends a template was a model.
- **Guardrails:** grading uses only concepts from the quoted source;
  out-of-material questions are refused, not answered; material can be
  deleted at any time.

## Libraries

- [pdf.js](https://mozilla.github.io/pdf.js/) (CDN) for PDF text extraction
  with page references. Everything else is hand-written vanilla JS/CSS.

## AI coding assistants

This project was built with an AI coding assistant (Muse) during the
hackathon window, 11–13 Dec 2026, as allowed by the rules. Design
decisions, the closed-book/evidence loop, and all verification were
directed and checked by the author; commit history shows the build.

## Tests

`python3 evaluate.py` runs the core engine checks (question types,
good-vs-bad answer grading, covered vs not-covered asks, both languages).
