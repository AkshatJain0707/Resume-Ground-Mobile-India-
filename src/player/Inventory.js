import { WEAPONS_CONFIG } from '../combat/Weapons.config.js';

export class Inventory {
  constructor(events) {
    this.events = events;
    this.reset();
  }

  reset() {
    this.activeSlot = 0; // 0 = QS-7, 1 = PP-3
    this.slots = [
      {
        cfg: WEAPONS_CONFIG.rifle,
        mag: WEAPONS_CONFIG.rifle.magSize,
        reserve: WEAPONS_CONFIG.rifle.reserveInit,
      },
      {
        cfg: WEAPONS_CONFIG.pistol,
        mag: WEAPONS_CONFIG.pistol.magSize,
        reserve: WEAPONS_CONFIG.pistol.reserveInit,
      },
    ];
    this.consumables = {
      medkit: 1,
      shield: 1,
    };
    this.empCount = 2;
    this.reloadBonus = 0; // +0.1 per Scanner Upgrade
  }

  getActive() {
    return this.slots[this.activeSlot];
  }

  addAmmo(rifleAmount, pistolAmount) {
    this.slots[0].reserve += rifleAmount;
    this.slots[1].reserve += pistolAmount;
  }

  addConsumable(type, count = 1) {
    this.consumables[type] = (this.consumables[type] || 0) + count;
  }

  consumeItem(type) {
    if ((this.consumables[type] || 0) > 0) {
      this.consumables[type]--;
      return true;
    }
    return false;
  }

  addReloadUpgrade(bonus) {
    this.reloadBonus = Math.min(0.5, this.reloadBonus + bonus);
  }
}
