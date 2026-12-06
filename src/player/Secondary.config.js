export const SECONDARY_CONFIG = {
  fixedStep: 1 / 60,
  damping: 0.9,
  gravity: -14.0,
  coat: {
    segLen: 0.16,
    stiffness: 0.85,
    windScale: 0.45,
  },
  antenna: {
    segLen: 0.16,
    stiffness: 0.92,
    returnSpring: 26.0,
  },
  drone: {
    stiffness: 58.0,
    offsetLocal: [0.58, 1.72, -0.08],
    bobAmp: 0.08,
    bobFreq: 2.9,
  },
};
