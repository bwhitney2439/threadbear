// How many test files run-test-files.mjs runs at once, with no
// --test-concurrency: node's one fewer than the cores, except on a machine
// with 12 or more, where half as many again as it has. Most files spend
// their time waiting on processes they start, not working: the cloud box's
// 16 ran at a load of 9 with node's 15, and with 24 the whole run took 138 s
// rather than 200, with nothing failing that hadn't (24 Nov 2026). A machine
// with fewer is left as it was: Tinker Desk's 8 also run other threads'
// builds.
//
// Both need the memory: with under 2 GB a core, never more files than one
// for each 2 GB. A MacBook with 12 cores and 16 GB ran 18 at once with its
// swap nearly full, the landing tests went past their five minutes, and the
// runner stayed off main (23 Dec 2026).
// `asked`, THREADBEAR_TEST_CONCURRENCY, sets it whatever the machine, as for
// scripts/test-windows.mjs.
const GB = 1024 ** 3;
export function filesAtOnce(cores, memory, asked) {
  const n = Number(asked);
  if (Number.isInteger(n) && n > 0) return n;
  const pairs = Math.max(Math.round(memory / GB / 2), 1);
  if (pairs < cores) return Math.max(Math.min(cores - 1, pairs), 1);
  return cores >= 12 ? Math.floor(cores * 1.5) : Math.max(cores - 1, 1);
}
