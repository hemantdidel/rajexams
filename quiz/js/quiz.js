// यहाँ चरण 1 से प्राप्त अपना Google Apps Script Web App URL पेस्ट करें
const GOOGLE_SHEET_WEBHOOK_URL = "https://script.google.com/macros/s/AKfycby-T-zT9vD7cBv9UdiWhxwhtyjCsLhLbBbZJ0wD-tMCSenBQBduFIFhjlqrAJ17Ebqb/exec";

const params = new URLSearchParams(window.location.search);
const courseId = params.get("course") || "blii-011";
const jsonFile = params.get("file") || "blii-011/u1-pyq.json";
const lessonTitle = params.get("title") || "समाज में पुस्तकालयों की भूमिका";
const testType = params.get("type") === "MOST" ? "अति महत्त्वपूर्ण प्रश्न" : "विगत वर्षों के प्रश्न (PYQ)";

let allQuestions = [];
let activeQuestions = [];
let currentIndex = 0;
let userAnswers = {};
let bookmarks = new Set();
let selectedCount = "all";
let soundEnabled = true;
let elapsedSeconds = 0;
let timerInterval = null;
let isRetryMode = false;

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playTone(type) {
  if (!soundEnabled) return;
  if (audioCtx.state === "suspended") audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);

  if (type === "correct") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(523.25, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.25);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.25);
  } else {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(220, audioCtx.currentTime);
    osc.frequency.linearRampToValueAtTime(140, audioCtx.currentTime + 0.2);
    gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.22);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.22);
  }
}

function triggerFlowerBurst() {
  if (typeof confetti !== "function") return;
  const colors = ["#ff4d6d", "#ffb703", "#06d6a0", "#3a86ff", "#ff85a1", "#ffd166"];
  confetti({
    particleCount: 55,
    spread: 70,
    origin: { y: 0.65 },
    colors: colors,
    scalar: 1.15
  });
  setTimeout(() => {
    confetti({ particleCount: 30, angle: 60, spread: 55, origin: { x: 0 }, colors });
    confetti({ particleCount: 30, angle: 120, spread: 55, origin: { x: 1 }, colors });
  }, 150);
}

function formatTime(sec) {
  const m = Math.floor(sec / 60).toString().padStart(2, "0");
  const s = (sec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function startStopwatch() {
  clearInterval(timerInterval);
  elapsedSeconds = 0;
  document.getElementById("liveTimer").textContent = "⏱ 00:00";
  timerInterval = setInterval(() => {
    elapsedSeconds++;
    document.getElementById("liveTimer").textContent = `⏱ ${formatTime(elapsedSeconds)}`;
  }, 1000);
}

function stopStopwatch() {
  clearInterval(timerInterval);
}

async function initQuiz() {
  if (localStorage.getItem("rajexams_theme") === "dark") {
    document.body.classList.add("dark");
  }

  // पहले से सेव किया गया नाम व शहर भरें
  const savedName = localStorage.getItem("rajexams_student_name") || "";
  const savedCity = localStorage.getItem("rajexams_student_city") || "";
  document.getElementById("studentName").value = savedName;
  document.getElementById("studentCity").value = savedCity;

  const backUrl = `index.html?course=${encodeURIComponent(courseId)}`;
  document.getElementById("backDashLink").href = backUrl;
  document.getElementById("finishDashBtn").href = backUrl;

  document.getElementById("testHeading").textContent = lessonTitle;
  document.getElementById("testSubheading").textContent = `${courseId.toUpperCase()} • ${testType}`;
  document.getElementById("courseBadge").textContent = `${courseId.toUpperCase()} • ${testType}`;
  document.getElementById("lessonTitleStart").textContent = lessonTitle;

  const res = await fetch(`data/${jsonFile}`);
  allQuestions = await res.json();

  document.getElementById("lessonDescStart").innerHTML =
    `इस अध्याय में कुल <strong>${allQuestions.length} प्रश्न</strong> उपलब्ध हैं।`;
  document.querySelector('.mode-btn[data-count="all"]').textContent =
    `सभी ${allQuestions.length} प्रश्न`;
}

document.querySelectorAll(".mode-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".mode-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    selectedCount = btn.dataset.count;
  });
});

document.getElementById("themeToggle").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  localStorage.setItem(
    "rajexams_theme",
    document.body.classList.contains("dark") ? "dark" : "light"
  );
});

document.getElementById("soundToggle").addEventListener("click", (e) => {
  soundEnabled = !soundEnabled;
  e.target.textContent = soundEnabled ? "🔊" : "🔇";
});

document.getElementById("startBtn").addEventListener("click", () => {
  const nameVal = document.getElementById("studentName").value.trim();
  const cityVal = document.getElementById("studentCity").value.trim();

  if (!nameVal) {
    alert("कृपया टेस्ट शुरू करने से पहले अपना नाम लिखें।");
    document.getElementById("studentName").focus();
    return;
  }

  localStorage.setItem("rajexams_student_name", nameVal);
  localStorage.setItem("rajexams_student_city", cityVal);

  let pool = [...allQuestions];
  if (document.getElementById("shuffleCheck").checked) {
    pool.sort(() => Math.random() - 0.5);
  }
  const limit = selectedCount === "all" ? pool.length : parseInt(selectedCount, 10);
  activeQuestions = pool.slice(0, limit);
  isRetryMode = false;
  beginQuiz();
});

function beginQuiz() {
  currentIndex = 0;
  userAnswers = {};
  document.getElementById("startScreen").classList.add("hidden");
  document.getElementById("resultScreen").classList.add("hidden");
  document.getElementById("quizScreen").classList.remove("hidden");
  startStopwatch();
  renderQuestion();
}

function renderQuestion() {
  const q = activeQuestions[currentIndex];
  const total = activeQuestions.length;

  document.getElementById("qCounter").textContent = `प्रश्न ${currentIndex + 1} / ${total}`;
  document.getElementById("progressFill").style.width = `${((currentIndex + 1) / total) * 100}%`;
  document.getElementById("examBadge").textContent = q.exam || "IGNOU PYQ";
  document.getElementById("questionText").textContent = `${currentIndex + 1}. ${q.question}`;

  const bmBtn = document.getElementById("bookmarkBtn");
  bmBtn.textContent = bookmarks.has(q.id) ? "⭐ बुकमार्क किया गया" : "☆ बुकमार्क";
  bmBtn.classList.toggle("saved", bookmarks.has(q.id));

  const optionsList = document.getElementById("optionsList");
  optionsList.innerHTML = "";

  const answeredIdx = userAnswers[q.id];
  const letters = ["(अ)", "(ब)", "(स)", "(द)"];

  q.options.forEach((optText, idx) => {
    const btn = document.createElement("button");
    btn.className = "option-btn";
    btn.innerHTML = `<span><strong>${letters[idx]}</strong> ${optText}</span><span class="status-icon"></span>`;

    if (answeredIdx !== undefined) {
      btn.disabled = true;
      if (idx === q.answer) {
        btn.classList.add("correct");
        btn.querySelector(".status-icon").textContent = "✅";
      } else if (idx === answeredIdx) {
        btn.classList.add("wrong");
        btn.querySelector(".status-icon").textContent = "❌";
      }
    } else {
      btn.addEventListener("click", () => handleAnswer(idx));
    }
    optionsList.appendChild(btn);
  });

  const expBox = document.getElementById("explanationBox");
  if (answeredIdx !== undefined) {
    document.getElementById("explanationText").textContent = q.explanation;
    expBox.classList.remove("hidden");
  } else {
    expBox.classList.add("hidden");
  }

  document.getElementById("prevBtn").disabled = currentIndex === 0;
  document.getElementById("nextBtn").textContent =
    currentIndex === total - 1 ? "🏁 परिणाम देखें" : "अगला ➡";

  updateLiveScore();
}

function handleAnswer(selectedIdx) {
  const q = activeQuestions[currentIndex];
  if (userAnswers[q.id] !== undefined) return;

  userAnswers[q.id] = selectedIdx;
  if (selectedIdx === q.answer) {
    playTone("correct");
    triggerFlowerBurst();
  } else {
    playTone("wrong");
  }
  renderQuestion();
}

function updateLiveScore() {
  let correct = 0;
  let wrong = 0;
  activeQuestions.forEach((q) => {
    if (userAnswers[q.id] !== undefined) {
      if (userAnswers[q.id] === q.answer) correct++;
      else wrong++;
    }
  });
  document.getElementById("scoreLive").textContent = `सही: ${correct} | गलत: ${wrong}`;
}

document.getElementById("bookmarkBtn").addEventListener("click", () => {
  const q = activeQuestions[currentIndex];
  if (bookmarks.has(q.id)) bookmarks.delete(q.id);
  else bookmarks.add(q.id);
  renderQuestion();
});

document.getElementById("prevBtn").addEventListener("click", () => {
  if (currentIndex > 0) {
    currentIndex--;
    renderQuestion();
  }
});

document.getElementById("nextBtn").addEventListener("click", () => {
  if (currentIndex < activeQuestions.length - 1) {
    currentIndex++;
    renderQuestion();
  } else {
    showResults();
  }
});

document.getElementById("paletteToggleBtn").addEventListener("click", () => {
  const box = document.getElementById("paletteBox");
  box.classList.toggle("hidden");
  renderPalette();
});

document.getElementById("closePalette").addEventListener("click", () => {
  document.getElementById("paletteBox").classList.add("hidden");
});

function renderPalette() {
  const grid = document.getElementById("paletteGrid");
  grid.innerHTML = "";
  activeQuestions.forEach((q, idx) => {
    const btn = document.createElement("button");
    btn.className = "pal-item";
    btn.textContent = idx + 1;
    if (idx === currentIndex) btn.classList.add("current");
    if (userAnswers[q.id] !== undefined) {
      btn.classList.add(userAnswers[q.id] === q.answer ? "done-correct" : "done-wrong");
    }
    btn.addEventListener("click", () => {
      currentIndex = idx;
      renderQuestion();
      document.getElementById("paletteBox").classList.add("hidden");
    });
    grid.appendChild(btn);
  });
}

async function sendResultToGoogleSheet(payload) {
  const statusEl = document.getElementById("saveStatus");
  if (!GOOGLE_SHEET_WEBHOOK_URL || GOOGLE_SHEET_WEBHOOK_URL.includes("YOUR_GOOGLE")) {
    statusEl.textContent = "";
    return;
  }

  statusEl.textContent = "परिणाम रिकॉर्ड किया जा रहा है...";
  try {
    await fetch(GOOGLE_SHEET_WEBHOOK_URL, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    statusEl.textContent = "✓ आपका परिणाम सफलतापूर्वक दर्ज कर लिया गया है।";
  } catch {
    statusEl.textContent = "";
  }
}

function showResults() {
  stopStopwatch();
  document.getElementById("quizScreen").classList.add("hidden");
  document.getElementById("resultScreen").classList.remove("hidden");

  let correct = 0;
  let wrongList = [];
  activeQuestions.forEach((q) => {
    if (userAnswers[q.id] === q.answer) correct++;
    else if (userAnswers[q.id] !== undefined) wrongList.push(q);
  });

  const total = activeQuestions.length;
  const accuracy = Math.round((correct / total) * 100);
  const mins = Math.floor(elapsedSeconds / 60);
  const secs = elapsedSeconds % 60;
  const avgSec = Math.round(elapsedSeconds / total);
  const timeFormatted = `${mins} मि ${secs} से`;

  const studentName = localStorage.getItem("rajexams_student_name") || "अभ्यर्थी";
  const studentCity = localStorage.getItem("rajexams_student_city") || "-";

  document.getElementById("resultHeading").textContent = `${studentName} — परीक्षण परिणाम`;

  try {
    const progress = JSON.parse(localStorage.getItem("rajexams_clis_progress") || "{}");
    progress[jsonFile] = { score: correct, total, accuracy };
    localStorage.setItem("rajexams_clis_progress", JSON.stringify(progress));
  } catch {}

  document.getElementById("resScore").textContent = `${correct} / ${total}`;
  document.getElementById("resAccuracy").textContent = `${accuracy}%`;
  document.getElementById("resTotalTime").textContent = timeFormatted;
  document.getElementById("resAvgTime").textContent = `${avgSec} सेकंड`;

  if (!isRetryMode) {
    sendResultToGoogleSheet({
      name: studentName,
      city: studentCity,
      course: courseId.toUpperCase(),
      lesson: lessonTitle,
      type: testType,
      score: correct,
      total: total,
      accuracy: accuracy,
      time: timeFormatted
    });
  }

  if (accuracy >= 75) {
    document.getElementById("resultEmoji").textContent = "🏆";
    document.getElementById("resultRemark").textContent = "उत्कृष्ट प्रदर्शन!";
    triggerFlowerBurst();
  } else if (accuracy >= 50) {
    document.getElementById("resultEmoji").textContent = "🎯";
    document.getElementById("resultRemark").textContent = "अच्छा प्रयास! गलत प्रश्नों को पुनः देखें।";
  } else {
    document.getElementById("resultEmoji").textContent = "📖";
    document.getElementById("resultRemark").textContent = "अभ्यास जारी रखें — विवरण पढ़कर पुनः प्रयास करें।";
  }

  document.getElementById("retryWrongBtn").onclick = () => {
    if (wrongList.length === 0) {
      alert("कोई गलत उत्तर नहीं है।");
      return;
    }
    isRetryMode = true;
    activeQuestions = wrongList;
    beginQuiz();
  };

  document.getElementById("retryBookmarkedBtn").onclick = () => {
    const bmList = allQuestions.filter((q) => bookmarks.has(q.id));
    if (bmList.length === 0) {
      alert("कोई प्रश्न बुकमार्क नहीं किया गया है।");
      return;
    }
    isRetryMode = true;
    activeQuestions = bmList;
    beginQuiz();
  };
}

document.getElementById("restartBtn").addEventListener("click", () => {
  stopStopwatch();
  document.getElementById("resultScreen").classList.add("hidden");
  document.getElementById("startScreen").classList.remove("hidden");
});

initQuiz();
