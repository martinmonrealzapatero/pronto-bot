// Kitchen quick-check rounds (Martin, 15 Dec 2026): answers less than
// GAP_MIN minutes apart belong to the same round. After MAX_CHECK_ROUNDS
// rounds in a day, the quick check stays away until tomorrow.
export const MAX_CHECK_ROUNDS = 2;
const GAP_MIN = 10;

export function checkRounds(times: Date[]): number {
  const t = times.map((d) => d.getTime()).sort((a, b) => a - b);
  let rounds = 0;
  for (let i = 0; i < t.length; i++) if (i === 0 || t[i] - t[i - 1] > GAP_MIN * 60000) rounds++;
  return rounds;
}
