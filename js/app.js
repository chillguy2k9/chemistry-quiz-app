/**
 * app.js — Alcohol Master | Game Logic
 * Features:
 *   - Loads questions from data/questions.json (fetch)
 *   - Chemical formula rendering via formula.js
 *   - Smart Question Pool: tracks seen questions per category in
 *     localStorage → no repeat until entire pool is exhausted
 *   - Shows QUIZ_SIZE random questions per round (subset of full bank)
 *   - 20-second countdown timer per question
 *   - Leaderboard stored in localStorage
 */

'use strict';

// ─── CONFIGURATION ────────────────────────────────────────────
const QUESTIONS_URL = 'data/questions.json';  // swap to any URL for remote updates
const QUIZ_SIZE     = 10;   // questions shown per round
const TIME_PER_Q    = 20;   // seconds per question

// ─── CONSTANTS ────────────────────────────────────────────────
const LB_KEY     = 'alcoholMasterLB_v2';
const POOL_PREFIX = 'alcoholPool_';
const CAT_NAMES  = { khainiem:'Khái niệm', vatly:'Vật lý', hoahoc:'Hóa học', thucte:'Ứng dụng' };
const LABELS     = ['A', 'B', 'C', 'D'];
const MOL_COLORS = ['#6c63ff','#00e5ff','#00e676','#ffd740','#ff5252'];

// ─── STATE ────────────────────────────────────────────────────
let questionBank      = null;
let currentCategory   = '';
let currentQuestions  = [];
let currentIdx        = 0;
let score             = 0;
let timerHandle       = null;
let timeLeft          = 0;
let startTime         = 0;
let totalElapsed      = 0;

// ─── DOM ──────────────────────────────────────────────────────
const $  = id => document.getElementById(id);
const screens = {
    home: $('home-screen'), quiz: $('quiz-screen'),
    result: $('result-screen'), loading: $('loading-screen'), error: $('error-screen'),
};

// ─── INIT ─────────────────────────────────────────────────────
(async function init() {
    spawnMolecules();
    try {
        const res = await fetch(QUESTIONS_URL);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        questionBank = await res.json();
        showScreen('home');
        renderCounts();
        renderLeaderboard();
    } catch (err) {
        console.error('[AlcoholMaster] Failed to load questions:', err);
        showScreen('error');
    }
})();

// ─── SCREEN ───────────────────────────────────────────────────
function showScreen(name) {
    Object.values(screens).forEach(s => s.classList.add('hidden'));
    screens[name].classList.remove('hidden');
}

// ─── HOME ─────────────────────────────────────────────────────
function renderCounts() {
    Object.keys(CAT_NAMES).forEach(cat => {
        const el = $('count-' + cat);
        if (el && questionBank[cat]) {
            const seen  = getPoolSeen(cat).size;
            const total = questionBank[cat].length;
            el.textContent = `${total - seen}/${total} chưa học`;
        }
    });
}

// ─── QUESTION POOL ────────────────────────────────────────────
// Persists which question indices have been shown, per category.
// Resets automatically when pool is exhausted.

function poolKey(cat) { return POOL_PREFIX + cat; }

function getPoolSeen(cat) {
    const raw = localStorage.getItem(poolKey(cat));
    return raw ? new Set(raw.split(',').map(Number)) : new Set();
}

function savePoolSeen(cat, seen) {
    localStorage.setItem(poolKey(cat), [...seen].join(','));
}

function clearPool(cat) {
    localStorage.removeItem(poolKey(cat));
}

/**
 * Returns QUIZ_SIZE questions for `cat`, prioritising unseen ones.
 * When pool empties it resets automatically.
 */
function pickQuestions(cat) {
    const all    = questionBank[cat];
    let   seen   = getPoolSeen(cat);
    let   unseen = all.map((q, i) => ({ q, i })).filter(({ i }) => !seen.has(i));

    // Not enough unseen → reset pool
    if (unseen.length < QUIZ_SIZE) {
        clearPool(cat);
        seen   = new Set();
        unseen = all.map((q, i) => ({ q, i }));
    }

    const picked = shuffle(unseen).slice(0, QUIZ_SIZE);
    picked.forEach(({ i }) => seen.add(i));
    savePoolSeen(cat, seen);

    return picked.map(({ q }) => q);
}

// ─── QUIZ FLOW ────────────────────────────────────────────────
function startQuiz(cat) {
    currentCategory  = cat;
    currentQuestions = pickQuestions(cat);
    currentIdx       = 0;
    score            = 0;
    startTime        = Date.now();
    showScreen('quiz');
    loadQuestion();
}

function retryQuiz() { startQuiz(currentCategory); }

function loadQuestion() {
    clearTimer();
    $('explanation-box').classList.add('hidden');
    $('options-container').innerHTML = '';

    const q   = currentQuestions[currentIdx];
    const tot = currentQuestions.length;

    // Use renderChem from formula.js
    $('question-text').innerHTML        = renderChem(q.q);
    $('question-count').textContent     = `Câu ${currentIdx + 1}/${tot}`;
    $('score-live').textContent         = `⭐ ${score}`;
    $('progress-fill').style.width      = `${(currentIdx / tot) * 100}%`;

    q.options.forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = 'option-btn';
        btn.id        = 'opt-' + i;
        btn.innerHTML = `<span class="option-label">${LABELS[i]}</span>
                         <span class="option-text">${renderChem(opt)}</span>`;
        btn.addEventListener('click', () => checkAnswer(i));
        $('options-container').appendChild(btn);
    });

    startTimer();
}

function checkAnswer(selected) {
    clearTimer();
    lockOptions();

    const q       = currentQuestions[currentIdx];
    const correct = q.answer;
    const isRight = selected === correct;

    $('opt-' + selected).classList.add(isRight ? 'correct' : 'wrong');
    if (!isRight) $('opt-' + correct).classList.add('correct');
    if (isRight) { score++; $('score-live').textContent = `⭐ ${score}`; }

    showExplanation(q.explain, isRight);
    setTimeout(advance, 2300);
}

function advance() {
    currentIdx++;
    if (currentIdx < currentQuestions.length) loadQuestion();
    else { totalElapsed = Math.round((Date.now() - startTime) / 1000); showResult(); }
}

function lockOptions() {
    document.querySelectorAll('.option-btn').forEach(b => { b.disabled = true; });
}

function showExplanation(text, isRight) {
    const box = $('explanation-box');
    box.innerHTML = `<strong>${isRight ? '✅ Chính xác!' : '❌ Chưa đúng!'}</strong><br>${renderChem(text)}`;
    box.classList.remove('hidden');
}

// ─── TIMER ────────────────────────────────────────────────────
function startTimer() {
    timeLeft = TIME_PER_Q;
    updateTimerUI();
    timerHandle = setInterval(() => {
        timeLeft--;
        updateTimerUI();
        if (timeLeft <= 0) { clearTimer(); timeUp(); }
    }, 1000);
}

function clearTimer() { clearInterval(timerHandle); timerHandle = null; }

function updateTimerUI() {
    const el = $('timer-display');
    el.textContent = timeLeft;
    el.classList.toggle('urgent', timeLeft <= 5);
}

function timeUp() {
    lockOptions();
    $('opt-' + currentQuestions[currentIdx].answer).classList.add('correct');
    showExplanation(currentQuestions[currentIdx].explain, false);
    setTimeout(advance, 2300);
}

// ─── RESULT ───────────────────────────────────────────────────
function showResult() {
    saveLeaderboard(currentCategory, score, currentQuestions.length);
    showScreen('result');

    const tot = currentQuestions.length;
    const pct = score / tot;
    let emoji, title, msg;
    if (pct === 1)        { emoji='🏆'; title='Bậc thầy Hóa học!';  msg='Tuyệt vời! Trả lời đúng tất cả!'; }
    else if (pct >= 0.8)  { emoji='🌟'; title='Xuất sắc!';           msg='Rất giỏi! Nắm vững kiến thức rồi!'; }
    else if (pct >= 0.5)  { emoji='👍'; title='Khá tốt!';            msg='Ổn đó! Ôn thêm một chút là hoàn hảo!'; }
    else                   { emoji='📚'; title='Cần cố gắng thêm!';  msg='Hãy đọc lại bài Alcohol và thử lại nhé!'; }

    $('result-emoji').textContent  = emoji;
    $('result-title').textContent  = title;
    $('score-display').textContent = `${score}/${tot}`;
    $('feedback-msg').textContent  = msg;
    $('stat-correct').textContent  = score;
    $('stat-wrong').textContent    = tot - score;
    $('stat-time').textContent     = totalElapsed + 's';
}

function goHome() {
    clearTimer();
    showScreen('home');
    renderCounts();   // update "X/15 chưa học" after pool change
    renderLeaderboard();
}

// ─── LEADERBOARD ──────────────────────────────────────────────
function getLB()  { return JSON.parse(localStorage.getItem(LB_KEY) || '{}'); }

function saveLeaderboard(cat, sc, total) {
    const lb = getLB();
    if (!lb[cat] || sc > lb[cat].score) lb[cat] = { score: sc, total };
    localStorage.setItem(LB_KEY, JSON.stringify(lb));
}

function renderLeaderboard() {
    const lb      = getLB();
    const list    = $('lb-list');
    const entries = Object.entries(lb)
        .sort(([, a],[, b]) => (b.score / b.total) - (a.score / a.total));

    if (!entries.length) {
        list.innerHTML = '<li style="color:var(--text-muted);font-size:13px;padding:8px">Chưa có kết quả. Hãy bắt đầu chơi!</li>';
        return;
    }
    const medals = ['🥇','🥈','🥉'];
    list.innerHTML = entries.map(([cat, d], i) => `
        <li class="lb-item">
            <span class="lb-rank">${medals[i] ?? (i + 1)}</span>
            <span>${CAT_NAMES[cat] ?? cat}</span>
            <span class="lb-score">${d.score}/${d.total}</span>
        </li>`).join('');
}

// ─── UTILITY ──────────────────────────────────────────────────
function shuffle(arr) { return arr.sort(() => Math.random() - 0.5); }

function spawnMolecules() {
    const canvas = $('bgCanvas');
    for (let i = 0; i < 18; i++) {
        const d = document.createElement('div');
        d.className = 'molecule';
        const size = Math.random() * 60 + 20;
        Object.assign(d.style, {
            width: size + 'px', height: size + 'px',
            left: Math.random() * 100 + '%',
            background: MOL_COLORS[Math.floor(Math.random() * MOL_COLORS.length)],
            animationDuration: (Math.random() * 20 + 15) + 's',
            animationDelay:    '-' + (Math.random() * 20) + 's',
        });
        canvas.appendChild(d);
    }
}
