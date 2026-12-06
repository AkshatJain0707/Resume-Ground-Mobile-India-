import { getRankForXp, RANKS, MATCH_PHASES } from '../core/State.js';

export class Stats {
  constructor(state, events) {
    this.state = state;
    this.events = events;
    this.maxHealth = 100;
    this.maxShield = 50;
    this.health = 100;
    this.shield = 50;
    this.activeUse = null; // { type, timer, duration }
  }

  reset() {
    this.health = this.maxHealth;
    this.shield = this.maxShield;
    this.activeUse = null;
  }

  takeDamage(amount, sourcePos = null) {
    if (this.state.phase !== MATCH_PHASES.PLAY) return;
    let rem = amount;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, rem);
      this.shield -= absorbed;
      rem -= absorbed;
    }
    if (rem > 0) {
      this.health = Math.max(0, this.health - rem);
    }

    this.events.emit('player:damaged', { amount, sourcePos });
    if (this.health <= 0) {
      this.events.emit('player:defeated');
    }
  }

  startConsumable(type, inventory) {
    if (this.activeUse) return false;
    if (type === 'medkit') {
      if (inventory.consumables.medkit <= 0 || this.health >= this.maxHealth) return false;
      this.activeUse = { type: 'medkit', timer: 3.0, duration: 3.0 };
      return true;
    }
    if (type === 'shield') {
      if (inventory.consumables.shield <= 0 || this.shield >= this.maxShield) return false;
      this.activeUse = { type: 'shield', timer: 2.0, duration: 2.0 };
      return true;
    }
    return false;
  }

  update(dt, inventory) {
    if (!this.activeUse) return;
    this.activeUse.timer -= dt;
    if (this.activeUse.timer <= 0) {
      const t = this.activeUse.type;
      this.activeUse = null;
      if (t === 'medkit' && inventory.consumeItem('medkit')) {
        this.health = Math.min(this.maxHealth, this.health + 40);
        this.events.emit('ui:toast', { text: 'Audit Pack applied (+40 HP)', type: 'green' });
      } else if (t === 'shield' && inventory.consumeItem('shield')) {
        this.shield = Math.min(this.maxShield, this.shield + 25);
        this.events.emit('ui:toast', { text: 'Shield Cell applied (+25 Shield)', type: 'cyan' });
      }
    }
  }

  addXp(amount, reason = '') {
    this.state.xp += amount;
    const newIdx = getRankForXp(this.state.xp);
    if (newIdx > this.state.rankIndex) {
      this.state.rankIndex = newIdx;
      const rankName = RANKS[newIdx].name;
      this.events.emit('ui:toast', { text: `RANK UP: ${rankName}`, type: 'gold' });
      this.events.emit('feed:push', `PROMOTED TO ${rankName.toUpperCase()}`);
    } else if (reason) {
      this.events.emit('feed:push', `+${amount} XP (${reason})`);
    }
  }
}
