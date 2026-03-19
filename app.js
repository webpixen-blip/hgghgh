// Supabase Configuration
const SUPABASE_URL = 'https://fdkhzkkqgorzqhccbppc.supabase.co';
const SUPABASE_KEY = 'sb_publishable_s3-sUBtnQEhIZ24m5ILXeA_aOjDXEEr';

// Initialize Supabase from the globally loaded CDN script
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// View Management
function showView(viewId) {
  // Hide all views
  document.querySelectorAll('section').forEach(el => {
    el.classList.add('hidden');
    el.classList.remove('active-view');
  });
  
  // Show target view
  const target = document.getElementById('view-' + viewId);
  if(target) {
    target.classList.remove('hidden');
    target.classList.add('active-view');
  }

  // Handle specific initializations
  if (viewId === 'home') fetchLeaderboard();
  if (viewId === 'memory-match') initMemoryMatch();
  if (viewId === 'elephant-eye') startEEWait();
}

// -------------------------------------------------------------
// LEADERBOARD
// -------------------------------------------------------------
async function fetchLeaderboard() {
  const tbody = document.getElementById('leaderboard-body');
  try {
    const { data, error } = await supabase
      .from('global_leaderboard')
      .select('*')
      .order('score', { ascending: false })
      .limit(10);
      
    if (error) throw error;
    
    if (data.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="text-center p-4">No scores yet. Be the first!</td></tr>';
      return;
    }

    tbody.innerHTML = data.map((score, index) => `
      <tr class="hover:bg-gray-50 transition-colors border-b">
        <td class="p-4 font-bold text-gray-500">#${index + 1}</td>
        <td class="p-4 font-medium flex items-center gap-2">
          <div class="w-8 h-8 rounded-full bg-gradient-to-tr from-orange-400 to-red-500 text-white flex items-center justify-center font-bold text-xs">
            ${score.player_name.charAt(0).toUpperCase()}
          </div>
          ${score.player_name}
        </td>
        <td class="p-4"><span class="px-3 py-1 bg-gray-100 rounded-full text-xs font-semibold">${score.game_name}</span></td>
        <td class="p-4 text-right font-bold text-avurudu-red">${score.score}</td>
      </tr>
    `).join('');
    
  } catch (err) {
    console.error('Error fetching leaderboard:', err);
    tbody.innerHTML = '<tr><td colspan="4" class="text-center p-4 text-red-500">Failed to load scores.</td></tr>';
  }
}

// Subscribe to real-time changes
supabase.channel('public:global_leaderboard')
  .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'global_leaderboard' }, payload => {
    console.log('New score received!', payload);
    if(document.getElementById('view-home').classList.contains('active-view')) {
      fetchLeaderboard(); // Refresh if on home
    }
  })
  .subscribe();

// Initial Fetch
fetchLeaderboard();

// -------------------------------------------------------------
// KOTTA PORA (PILLOW FIGHT)
// -------------------------------------------------------------
let pfScore = 0;
let pfTimeLeft = 10;
let pfInterval = null;
let pfPlaying = false;
let pfUsername = "";

function startPillowFight(isRetry = false) {
  const userInp = document.getElementById('pf-username').value;
  if (!isRetry && !userInp.trim()) {
    alert("Please enter a username!");
    return;
  }
  if (!isRetry) pfUsername = userInp.trim();

  document.getElementById('pf-start-screen').classList.add('hidden');
  document.getElementById('pf-end-screen').classList.add('hidden');
  document.getElementById('pf-game-screen').classList.remove('hidden');
  document.getElementById('pf-game-screen').classList.add('active-view');

  // Reset states
  pfScore = 0;
  pfTimeLeft = isRetry ? 5 : 10;
  pfPlaying = true;
  document.getElementById('pf-score').innerText = pfScore;
  document.getElementById('pf-time').innerText = pfTimeLeft + "s";
  document.getElementById('pf-power-bar').style.width = '0%';
  document.getElementById('pf-player').classList.add('wobble');
  document.getElementById('pf-bot').classList.add('wobble');
  document.getElementById('pf-bot').classList.remove('fall-off');

  clearInterval(pfInterval);
  pfInterval = setInterval(() => {
    pfTimeLeft--;
    document.getElementById('pf-time').innerText = pfTimeLeft + "s";
    if (pfTimeLeft <= 0) {
      endPillowFight();
    }
  }, 1000);
}

function tapPillowFight() {
  if (!pfPlaying) return;
  pfScore++;
  document.getElementById('pf-score').innerText = pfScore;
  let pct = Math.min((pfScore / 100) * 100, 100);
  document.getElementById('pf-power-bar').style.width = pct + '%';
  document.getElementById('pf-power-bar').className = `h-full transition-all duration-100 ${pfScore > 50 ? 'bg-green-500' : 'bg-avurudu-gold'}`;
}

async function endPillowFight() {
  pfPlaying = false;
  clearInterval(pfInterval);
  
  document.getElementById('pf-player').classList.remove('wobble');
  document.getElementById('pf-bot').classList.remove('wobble');
  
  if(pfScore > 50) {
    document.getElementById('pf-bot').classList.add('fall-off');
  }

  document.getElementById('pf-game-screen').classList.remove('active-view');
  document.getElementById('pf-game-screen').classList.add('hidden');
  document.getElementById('pf-end-screen').classList.remove('hidden');
  document.getElementById('pf-end-screen').classList.add('flex');

  document.getElementById('pf-save-status').innerText = "Saving score to leaderboard...";
  
  // Save Score
  try {
    await supabase.from('global_leaderboard').insert({
      game_name: 'Pillow Fight',
      player_name: pfUsername,
      score: pfScore
    });
    document.getElementById('pf-save-status').innerText = "Score Saved Successfully!";
  } catch (err) {
    console.error(err);
    document.getElementById('pf-save-status').innerText = "Failed to save score.";
  }
}

function resetPillowFight() {
  document.getElementById('pf-end-screen').classList.add('hidden');
  document.getElementById('pf-end-screen').classList.remove('flex');
  document.getElementById('pf-start-screen').classList.remove('hidden');
}

// -------------------------------------------------------------
// MEMORY MATCH
// -------------------------------------------------------------
const mmIcons = ["🥥", "🥞", "🥣", "🥨", "🍪", "🍯", "🥥", "🥞", "🥣", "🥨", "🍪", "🍯"];
let mmCards = [];
let mmFlipped = [];
let mmMatched = [];
let mmMoves = 0;

function initMemoryMatch() {
  const grid = document.getElementById('mm-grid');
  grid.innerHTML = '';
  mmFlipped = [];
  mmMatched = [];
  mmMoves = 0;
  document.getElementById('mm-moves').innerText = '0';
  document.getElementById('mm-matched').innerText = '0';
  document.getElementById('mm-win-msg').classList.add('hidden');
  document.getElementById('mm-restart').classList.add('hidden');

  // Shuffle
  mmCards = [...mmIcons].sort(() => Math.random() - 0.5);

  mmCards.forEach((icon, index) => {
    const card = document.createElement('div');
    card.className = 'h-24 md:h-32 mm-card';
    card.innerHTML = `
      <div class="mm-card-inner" id="mm-inner-${index}">
        <div class="mm-card-front">❓</div>
        <div class="mm-card-back">${icon}</div>
      </div>
    `;
    card.onclick = () => flipCard(index);
    grid.appendChild(card);
  });
}

function flipCard(idx) {
  if (mmFlipped.length >= 2 || mmFlipped.includes(idx) || mmMatched.includes(idx)) return;
  
  document.getElementById(`mm-inner-${idx}`).parentElement.classList.add('flipped');
  mmFlipped.push(idx);

  if (mmFlipped.length === 2) {
    mmMoves++;
    document.getElementById('mm-moves').innerText = mmMoves;
    const [first, second] = mmFlipped;
    
    if (mmCards[first] === mmCards[second]) {
      mmMatched.push(first, second);
      document.getElementById('mm-matched').innerText = mmMatched.length / 2;
      mmFlipped = [];
      checkMmWin();
    } else {
      setTimeout(() => {
        document.getElementById(`mm-inner-${first}`).parentElement.classList.remove('flipped');
        document.getElementById(`mm-inner-${second}`).parentElement.classList.remove('flipped');
        mmFlipped = [];
      }, 1000);
    }
  }
}

function checkMmWin() {
  if (mmMatched.length === mmCards.length) {
    document.getElementById('mm-win-msg').classList.remove('hidden');
    document.getElementById('mm-restart').classList.remove('hidden');
  }
}

// -------------------------------------------------------------
// AVURUDU QUIZ
// -------------------------------------------------------------
const qData = [
  { q: "What is the traditional sweet made of rice flour and treacle?", options: ["Kevum", "Kokis", "Aluwa", "Aasmi"], a: "Kevum" },
  { q: "Which bird's call marks the New Year?", options: ["Peacock", "Koha", "Parrot", "Crow"], a: "Koha" }
];
let qIdx = 0;
let qScore = 0;
let qTime = 15;
let qInterval = null;

function startQuiz() {
  qIdx = 0;
  qScore = 0;
  document.getElementById('quiz-result').classList.add('hidden');
  document.getElementById('quiz-container').classList.remove('hidden');
  loadQuestion();
}

function loadQuestion() {
  if (qIdx >= qData.length) {
    endQuiz();
    return;
  }
  const q = qData[qIdx];
  document.getElementById('quiz-progress').innerText = `Question ${qIdx + 1} of ${qData.length}`;
  document.getElementById('quiz-question').innerText = q.q;
  
  const optsDiv = document.getElementById('quiz-options');
  optsDiv.innerHTML = '';
  q.options.forEach(opt => {
    const btn = document.createElement('button');
    btn.className = "p-4 rounded-xl border-2 border-avurudu-gold hover:bg-yellow-50 font-bold text-gray-700 transition";
    btn.innerText = opt;
    btn.onclick = () => handleAnswer(opt);
    optsDiv.appendChild(btn);
  });

  qTime = 15;
  document.getElementById('quiz-timer').innerText = qTime + 's';
  clearInterval(qInterval);
  qInterval = setInterval(() => {
    qTime--;
    document.getElementById('quiz-timer').innerText = qTime + 's';
    if (qTime <= 0) handleAnswer(null); // Timeout
  }, 1000);
}

function handleAnswer(selected) {
  clearInterval(qInterval);
  if (selected === qData[qIdx].a) qScore += 10;
  qIdx++;
  loadQuestion();
}

function endQuiz() {
  document.getElementById('quiz-container').classList.add('hidden');
  document.getElementById('quiz-result').classList.remove('hidden');
  document.getElementById('quiz-result').classList.add('flex');
  document.getElementById('quiz-result').classList.add('flex-col');
  document.getElementById('quiz-final-score').innerText = `Score: ${qScore}`;
}

// -------------------------------------------------------------
// BLINDFOLD ELEPHANT
// -------------------------------------------------------------
let eeBlurred = false;
let eeClicked = false;
let eeTimer = null;

function startEEWait() {
  // Reset
  eeBlurred = false;
  eeClicked = false;
  document.getElementById('ee-container').style.filter = 'blur(0px)';
  document.getElementById('ee-overlay').classList.add('hidden');
  document.getElementById('ee-overlay').classList.remove('flex');
  document.getElementById('ee-status').innerText = 'Memorize the elephant...';

  clearTimeout(eeTimer);
  eeTimer = setTimeout(() => {
    eeBlurred = true;
    document.getElementById('ee-container').style.filter = 'blur(20px)';
    document.getElementById('ee-status').innerText = 'Tap where the eye is!';
  }, 5000);
}

function eeTap(e) {
  if (!eeBlurred || eeClicked) return;
  eeClicked = true;
  document.getElementById('ee-container').style.filter = 'blur(0px)';
  
  const rect = e.currentTarget.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  
  const cX = rect.width / 2;
  const cY = rect.height / 2;
  const dist = Math.sqrt(Math.pow(x - cX, 2) + Math.pow(y - cY, 2));
  const accuracy = Math.max(0, 100 - (dist / 2));

  document.getElementById('ee-score').innerText = `Score: ${Math.round(accuracy)}/100`;
  document.getElementById('ee-overlay').classList.remove('hidden');
  document.getElementById('ee-overlay').classList.add('flex');
}

function initElephantEye(e) {
  e.stopPropagation(); // prevent registering tap
  startEEWait();
}
