export const MODES = {
  RECRUITER_FAST: 'recruiter_fast',
  EXPLORER: 'explorer',
  CHALLENGE: 'challenge',
  SHOWDOWN: 'showdown',
};

export const MATCH_PHASES = {
  LOBBY: 'lobby',
  MATCH_SEARCH: 'match_search',
  WAITING_AREA: 'waiting_area',
  AIRCRAFT: 'aircraft',
  FREEFALL: 'freefall',
  PARACHUTE: 'parachute',
  LANDING: 'landing',
  PLAY: 'play',
  PAUSED: 'paused',
  FINALE: 'finale',
  RESULTS: 'results',
  DEFEAT: 'defeat',
};

export const RANKS = [
  { name: 'Intern', xp: 0 },
  { name: 'Analyst', xp: 60 },
  { name: 'Associate', xp: 150 },
  { name: 'Senior Associate', xp: 280 },
  { name: 'Principal', xp: 450 },
  { name: 'Solution Architect', xp: 650 },
];

export function createInitialState() {
  return {
    phase: MATCH_PHASES.LOBBY,
    mode: MODES.RECRUITER_FAST,
    resolvedQueries: 0,
    totalQueries: 7,
    resolvedIds: new Set(),
    vaultUnlocked: false,
    databaseLocked: false,
    xp: 0,
    rankIndex: 0,
    kills: 0,
    headshots: 0,
    chipsCollected: 0,
    shotsFired: 0,
    shotsHit: 0,
    landingAccuracyBonus: 0,
    elapsedPlayTime: 0,
    boss: {
      active: false,
      defeated: false,
      name: 'AUDIT-PRIME',
      hp: 320,
      maxHp: 320,
      shield: 180,
      maxShield: 180,
      phase: 1,
      warning: '',
    },
    zone: {
      active: false,
      phase: 0, // 0=pre-warning, 1..3 active phases
      warningTimer: 60,
      isShrinking: false,
      shrinkTimer: 0,
      currentRadius: 210,
      targetRadius: 210,
      centerX: 0,
      centerZ: 0,
      targetX: 0,
      targetZ: 168,
      damagePerSec: 0,
    },
    ping: null, // { x, y, z, ttl }
    activeModal: null, // null | 'card' | 'classic' | 'map' | 'settings' | 'pause'
  };
}

export function getRankForXp(xp) {
  let idx = 0;
  for (let i = 0; i < RANKS.length; i++) {
    if (xp >= RANKS[i].xp) idx = i;
  }
  return idx;
}
