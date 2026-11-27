let sequence = 0;

/** Generate a collision-resistant client-side id without external state. */
export function createId(prefix: string): string {
  sequence += 1;
  const time = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${time}_${sequence.toString(36)}${random}`;
}
