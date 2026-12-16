const QUIZ_CHALLENGES = [
  {
    id: 'pharma_intel',
    domain: 'INNOVATION · PHARMAINTEL',
    question: 'In PharmaIntel, how fast did Akshat’s 5-agent Google ADK + Monte Carlo pipeline compress biotech M&A due-diligence screening?',
    options: [
      'From 4–6 weeks down to 2–3 minutes',
      'From 6 months down to 2 days',
      'From 2 days down to 4 hours',
      'Single-day batch script only',
    ],
    answer: 0,
    fact: 'PharmaIntel chains 5 sequential Google ADK + Gemini agents with 10,000-iteration Monte Carlo simulation (VaR/CVaR), cutting screening from 4–6 weeks to 2–3 minutes.',
  },
  {
    id: 'niper_research',
    domain: 'RESEARCH LAB · NIPER MOHALI',
    question: 'Which analytical suite confirmed the Pyridopyrimidine-based Phospha-Flavone antibacterial analogs in Akshat’s M.S. thesis?',
    options: [
      'UV-Vis spectrophotometry only',
      '1H NMR, 13C NMR, 31P NMR, IR & HRMS',
      'Titrimetric ash analysis only',
      'ELISA bioassay alone',
    ],
    answer: 1,
    fact: 'Synthetic scaffolds were elucidated via 1H, 13C & 31P NMR, IR, and High-Resolution MS, paired with in-silico ADMET and MIC study design.',
  },
  {
    id: 'hcis_agents',
    domain: 'PROJECTS · HCIS PLATFORM',
    question: 'How many specialized agents and external clinical/regulatory/patent APIs power Akshat’s HCIS system on AWS Bedrock?',
    options: [
      '2 agents across 5 APIs',
      '4 agents across 10 APIs',
      '8 agents gathering data from 27 APIs',
      '12 agents on 3 local CSVs',
    ],
    answer: 2,
    fact: 'HCIS orchestrates 8 Python/Flask agents backed by AWS Bedrock, unifying biomedical, FDA regulatory, clinical trial, and patent feeds from 27 external APIs.',
  },
  {
    id: 'clinical_data_ops',
    domain: 'EXPERIENCE · CLINICAL DATA SOLUTIONS',
    question: 'Which core stack does Akshat use as Associate Solution Architect to automate validated clinical data pipelines & audit trails?',
    options: [
      'Python, Oracle SQL & metadata-driven processing',
      'PHP & flat Excel macros only',
      'Manual paper CRF transcription',
      'Ruby on Rails & SQLite',
    ],
    answer: 0,
    fact: 'Builds metadata-driven ETL workflows, edit-check reconciliation, query-aging telemetry, and executive BI dashboards in Python and Oracle SQL.',
  },
  {
    id: 'national_ranks',
    domain: 'CREDENTIALS · NATIONAL EXAMS',
    question: 'What All-India Rank in NIPER JEE 2024 and M.S. CGPA did Akshat achieve at NIPER Mohali?',
    options: [
      'AIR 120 · 8.4 CGPA',
      'AIR 08 NIPER JEE 2024 · 9.9 CGPA (2nd Dept Rank)',
      'AIR 45 · 9.1 CGPA',
      'AIR 300 · 8.9 CGPA',
    ],
    answer: 1,
    fact: 'Akshat secured AIR 08 in NIPER JEE 2024, AIR 158 in GPAT 2024, 99.8%ile Chemistry in NEET 2024, and holds a 9.9 CGPA at NIPER Mohali.',
  },
  {
    id: 'pharmaos_workflows',
    domain: 'PROJECTS · PHARMAOS',
    question: 'What infrastructure powers PharmaOS’s 4 automated intelligence & impact-scoring workflows?',
    options: [
      'n8n, PostgreSQL, FastAPI, GPT-4.1, Docker & Google Cloud',
      'WordPress & Zapier webhooks',
      'MATLAB standalone desktop GUI',
      'Static GitHub Pages Markdown',
    ],
    answer: 0,
    fact: 'PharmaOS turns daily trial, publication, regulatory, and competitor signals into audited executive briefings via 4 n8n + FastAPI workflows on GCP.',
  },
  {
    id: 'teaching_impact',
    domain: 'LEADERSHIP · TEACHING',
    question: 'How many teaching hours and students mentored reflect Akshat’s leadership across Pharmaminds & VIBRAINO?',
    options: [
      '20 hours with 15 students',
      '200+ teaching hours & 200+ students mentored across a 9-member team',
      '40 hours in a single semester',
      'Peer tutoring for 5 classmates',
    ],
    answer: 1,
    fact: 'Senior Faculty at Pharmaminds (200+ hours, mentoring multiple AIR < 100 rankers) and Co-Founder of VIBRAINO (leading 9 educators for 200+ students).',
  },
  {
    id: 'publications_review',
    domain: 'ACHIEVEMENTS · PEER REVIEW',
    question: 'Which entrepreneurship showcases and scientific peer-review roles are featured in Akshat’s dossier?',
    options: [
      'SRCC Startup Conclave, IIT Bombay Eureka Fest, PRL Finalist & reviewer for BP Intl / JOCAMR',
      'Local college poster fair only',
      'Unpublished lab notebook drafts',
      'Marketing internship blog posts',
    ],
    answer: 0,
    fact: 'Author of 3 book chapters & 2 review articles, invited reviewer for BP International & JOCAMR, SRCC/IIT Bombay startup showcase, and PRL Ahmedabad national finalist.',
  },
];

const ACTION_MISSIONS = [
  {
    id: 'm_query',
    title: 'Data Center Audit',
    desc: 'Resolve 1 Resume Station ([E] or Shoot)',
    target: 1,
    xp: 60,
    rewardText: '+60 XP · Shield Restored!',
  },
  {
    id: 'm_crit',
    title: 'Precision Edit-Check',
    desc: 'Land 2 Weak-Point Critical Hits',
    target: 2,
    xp: 80,
    rewardText: '+80 XP · Integrity Boost!',
  },
  {
    id: 'm_bots',
    title: 'HCIS Agent Sweep',
    desc: 'Neutralize 3 Campus Interceptors',
    target: 3,
    xp: 95,
    rewardText: '+95 XP · Audit Pack Granted!',
  },
  {
    id: 'm_bike',
    title: 'Cyber-Moto Velocity',
    desc: 'Hit 25+ KM/H or Stunt on Cyber-Moto X9',
    target: 1,
    xp: 85,
    rewardText: '+85 XP · Overdrive Unlocked!',
  },
  {
    id: 'm_quiz',
    title: 'Architect Verification',
    desc: 'Verify 2 Challenges in Terminal [J]',
    target: 2,
    xp: 120,
    rewardText: '+120 XP · Lead Architect Badge!',
  },
];

export class Challenges {
  constructor(rootEl, state, stats, inventory, events, onClose = null) {
    this.state = state;
    this.stats = stats;
    this.inventory = inventory;
    this.events = events;
    this.onClose = onClose;

    this.missionIdx = 0;
    this.missionProgress = 0;
    this.solvedQuizIds = new Set();
    this.currentQuizIdx = 0;
    this.answeredThisQ = false;

    this.backdrop = document.createElement('div');
    this.backdrop.className = 'cdc-modal-backdrop';
    this.backdrop.innerHTML = `
      <div class="cdc-card" role="dialog" aria-modal="true">
        <div class="cdc-card-kicker" data-ch-kicker>ARCHITECT CHALLENGE TERMINAL [J]</div>
        <div class="cdc-card-header">
          <div>
            <h2 class="cdc-card-title">Verify the Resume · Bonus XP & Gear</h2>
            <p class="cdc-card-sub" data-ch-sub>Test domain telemetry from Akshat Sunil Jain’s profile</p>
          </div>
          <button type="button" class="cdc-btn" data-close>Close [Esc]</button>
        </div>
        <div class="cdc-card-body">
          <div class="rgmi-ch-stats">
            <span data-ch-score>Verified: 0 / ${QUIZ_CHALLENGES.length}</span>
            <span data-ch-mission>Live Mission: Data Center Audit</span>
          </div>
          <div class="cdc-entry" style="margin-top:8px;">
            <div class="cdc-entry-head">
              <span data-ch-domain>DOMAIN</span>
              <span class="cdc-entry-meta" data-ch-num>CHALLENGE 1 / ${QUIZ_CHALLENGES.length}</span>
            </div>
            <p class="cdc-entry-desc" data-ch-q style="font-size:14px;color:#f8fafc;font-weight:700;margin-top:8px;"></p>
            <div class="rgmi-ch-opts" data-ch-opts></div>
            <div class="rgmi-ch-fact" data-ch-fact style="display:none;"></div>
          </div>
        </div>
        <div class="cdc-card-footer">
          <span class="cdc-card-foot-note">Correct answers award +60 XP & Shield/Integrity Charge</span>
          <div style="display:flex;gap:8px;">
            <button type="button" class="cdc-btn" data-ch-prev>Prev</button>
            <button type="button" class="cdc-btn cdc-btn-gold" data-ch-next>Next Challenge →</button>
          </div>
        </div>
      </div>
    `;
    rootEl.appendChild(this.backdrop);

    this.kickerEl = this.backdrop.querySelector('[data-ch-kicker]');
    this.subEl = this.backdrop.querySelector('[data-ch-sub]');
    this.scoreEl = this.backdrop.querySelector('[data-ch-score]');
    this.missionEl = this.backdrop.querySelector('[data-ch-mission]');
    this.domainEl = this.backdrop.querySelector('[data-ch-domain]');
    this.numEl = this.backdrop.querySelector('[data-ch-num]');
    this.qEl = this.backdrop.querySelector('[data-ch-q]');
    this.optsEl = this.backdrop.querySelector('[data-ch-opts]');
    this.factEl = this.backdrop.querySelector('[data-ch-fact]');

    this.backdrop.querySelector('[data-close]').addEventListener('click', () => this.close());
    this.backdrop.querySelector('[data-ch-prev]').addEventListener('click', () => {
      this.currentQuizIdx = (this.currentQuizIdx - 1 + QUIZ_CHALLENGES.length) % QUIZ_CHALLENGES.length;
      this.answeredThisQ = false;
      this._renderQuestion();
    });
    this.backdrop.querySelector('[data-ch-next]').addEventListener('click', () => {
      this.currentQuizIdx = (this.currentQuizIdx + 1) % QUIZ_CHALLENGES.length;
      this.answeredThisQ = false;
      this._renderQuestion();
    });
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });

    this._emitHudUpdate();
  }

  reset() {
    this.missionIdx = 0;
    this.missionProgress = 0;
    this.solvedQuizIds.clear();
    this.currentQuizIdx = 0;
    this.answeredThisQ = false;
    this._emitHudUpdate();
  }

  getActiveMission() {
    if (this.missionIdx >= ACTION_MISSIONS.length) return null;
    const m = ACTION_MISSIONS[this.missionIdx];
    return {
      ...m,
      progress: this.missionProgress,
      completedAll: false,
    };
  }

  _emitHudUpdate() {
    this.events.emit('challenge:updated', {
      mission: this.getActiveMission(),
      quizSolved: this.solvedQuizIds.size,
      quizTotal: QUIZ_CHALLENGES.length,
    });
  }

  _advanceMissionProgress(expectedId, amount = 1) {
    const m = ACTION_MISSIONS[this.missionIdx];
    if (!m || m.id !== expectedId) return;
    this.missionProgress = Math.min(m.target, this.missionProgress + amount);
    if (this.missionProgress >= m.target) {
      this.stats.addXp(m.xp, m.title);
      if (expectedId === 'm_query') {
        this.stats.shield = Math.min(this.stats.maxShield, this.stats.shield + 25);
      } else if (expectedId === 'm_crit') {
        this.stats.health = Math.min(this.stats.maxHealth, this.stats.health + 25);
      } else if (expectedId === 'm_bots') {
        this.inventory.consumables.medkit = Math.min(3, this.inventory.consumables.medkit + 1);
      } else if (expectedId === 'm_bike') {
        this.stats.shield = this.stats.maxShield;
      }
      this.events.emit('sfx:unlock');
      this.events.emit('ui:toast', { text: `MISSION COMPLETE · ${m.title} (${m.rewardText})`, type: 'gold' });
      this.missionIdx++;
      this.missionProgress = 0;
    }
    this._emitHudUpdate();
  }

  recordStationResolved() {
    this._advanceMissionProgress('m_query', 1);
  }

  recordCriticalHit() {
    this._advanceMissionProgress('m_crit', 1);
  }

  recordBotKill() {
    this._advanceMissionProgress('m_bots', 1);
  }

  recordBikeHighSpeed(kmh) {
    if (kmh >= 25) this._advanceMissionProgress('m_bike', 1);
  }

  _renderQuestion() {
    const q = QUIZ_CHALLENGES[this.currentQuizIdx];
    const solved = this.solvedQuizIds.has(q.id);
    const activeM = this.getActiveMission();
    this.scoreEl.textContent = `Verified: ${this.solvedQuizIds.size} / ${QUIZ_CHALLENGES.length}`;
    this.missionEl.textContent = activeM ? `Live Mission: ${activeM.title} (${activeM.progress}/${activeM.target})` : 'All Live Missions Completed ✓';
    this.domainEl.textContent = q.domain + (solved ? ' · VERIFIED ✓' : '');
    this.numEl.textContent = `CHALLENGE ${this.currentQuizIdx + 1} / ${QUIZ_CHALLENGES.length}`;
    this.qEl.textContent = q.question;

    this.optsEl.innerHTML = '';
    q.options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cdc-btn rgmi-ch-opt';
      if (solved && idx === q.answer) btn.classList.add('is-correct');
      btn.textContent = `${String.fromCharCode(65 + idx)}. ${opt}`;
      btn.addEventListener('click', () => this._handleAnswer(idx, btn));
      this.optsEl.appendChild(btn);
    });

    if (solved) {
      this.factEl.style.display = 'block';
      this.factEl.textContent = `VERIFIED FACT: ${q.fact}`;
    } else {
      this.factEl.style.display = 'none';
      this.factEl.textContent = '';
    }
  }

  _handleAnswer(idx, clickedBtn) {
    const q = QUIZ_CHALLENGES[this.currentQuizIdx];
    const allBtns = Array.from(this.optsEl.querySelectorAll('button'));
    if (idx === q.answer) {
      clickedBtn.classList.add('is-correct');
      this.factEl.style.display = 'block';
      this.factEl.textContent = `VERIFIED FACT: ${q.fact}`;
      if (!this.solvedQuizIds.has(q.id)) {
        this.solvedQuizIds.add(q.id);
        this.stats.addXp(60, `Verified: ${q.domain.split('·')[1]?.trim() || 'Resume'}`);
        this.stats.shield = Math.min(this.stats.maxShield, this.stats.shield + 20);
        this.stats.health = Math.min(this.stats.maxHealth, this.stats.health + 15);
        this.events.emit('sfx:unlock');
        this.events.emit('ui:toast', { text: 'Resume Fact Verified! (+60 XP · +20 Shield)', type: 'gold' });
        this._advanceMissionProgress('m_quiz', 1);
      }
      this._renderQuestion();
    } else {
      clickedBtn.classList.add('is-wrong');
      allBtns[q.answer]?.classList.add('is-correct');
      this.factEl.style.display = 'block';
      this.factEl.textContent = `DOSSIER NOTE: ${q.fact}`;
      this.events.emit('ui:toast', { text: 'Check highlighted Resume Fact!', type: 'cyan' });
    }
  }

  open() {
    this.state.activeModal = 'challenge';
    this.answeredThisQ = false;
    this._renderQuestion();
    this.backdrop.classList.add('is-open');
  }

  close() {
    if (this.state.activeModal !== 'challenge') return;
    this.state.activeModal = null;
    this.backdrop.classList.remove('is-open');
    this.onClose?.();
  }

  dispose() {
    this.backdrop.remove();
  }
}
