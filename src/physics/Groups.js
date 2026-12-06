export const GROUPS = {
  WORLD: 1 << 0,
  PLAYER: 1 << 1,
  BOT: 1 << 2,
  PROP: 1 << 3,
  CAMERA_BLOCK: 1 << 4,
};

export function packGroups(membership, filter) {
  return ((membership & 0xffff) << 16) | (filter & 0xffff);
}
