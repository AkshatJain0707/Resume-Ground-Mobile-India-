const STORAGE_KEY = 'cdc_settings_v2';

export const DEFAULT_SETTINGS = {
  quality: 'auto', // 'auto' | 'ultra' | 'high' | 'medium' | 'low'
  sensitivity: 1.0,
  fov: 68,
  masterVolume: 0.7,
  sfxVolume: 0.85,
  musicVolume: 0.45,
  gyroEnabled: false,
  invertY: false,
  skyPreset: 'golden_dusk',
  coatColor: '#f1f5f9',
  visorColor: '#22e6ff',
  antennaColor: '#ff3df0',
  bootColor: '#ff3df0',
};

export const Save = {
  loadSettings() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_SETTINGS, ...parsed };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  },

  saveSettings(settings) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      return true;
    } catch {
      return false;
    }
  },
};
