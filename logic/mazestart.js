// The title's Maze start (the owner, 2026-12-01: "a cta at the title of the game on the maze-tree branch to
// start at the beginning of the maze right after the rose court gate opens. all rose court foes should be
// dead."). It seats the Rose Court at band 1's checkpoint, just inside the court's arch, through the game's
// own start door: trail.js checkpointAt(cfg, 1) and restoreCheckpoint (the snapshot a run that has solved
// the roses and walked under the arch would be seated at after a death there). That gives:
//   - the arch open (done.roses: the roses red, the briar gone, the valves, beds and rills as solved);
//   - no court figure alive (restore seats only band 1's friendlies and its gate creature, the White Rabbit;
//     the guards and the gardeners are seated at stage 0 only, which a run past the arch never sees again);
//   - the court's beats before the maze done: the bloom scene seen, Renfield's court lines past (he speaks
//     only while the stage is 0), every court figure counted as called;
//   - the kit for that point: full health, the salt gun, the crossbow off the throne with four stakes and
//     the lid's stake taken.
// Then it writes the log entries every run that reached this point has written, by the same function the
// real path calls (journal.js addEntry, through roses.js and trail.js): the first valve turn and the
// fountain (any solve), then the arch's two (trail.js enterStage at band 1). Optional ones (a slammed
// valve, a figure at the water, Renfield's clue, the court's notes) are left for the player, as a run that
// went the shortest way would have left them.
// Pure: no DOM, no three.js. The prototype's wood switch is the caller's (main.js), set before the room is built.

import { checkpointAt, restoreCheckpoint } from './trail.js';
import { addEntry } from './journal.js';

/** The log entries a run has written by the time it stands just inside the arch, in the order it wrote them. */
export const MAZE_START_LOG = Object.freeze(['firstTurn', 'fountain', 'toForest', 'wood']);

/** The checkpoint the Maze start seats: band 1's, just inside the Rose Court's arch. */
export const MAZE_START_INDEX = 1;

/**
 * Seats a Rose Court sim (freshly entered: main.js enterRoom('court')) at the start of the maze, the arch
 * open and every court figure dead. The log entries' events go into sim.pending with restore's own, so the
 * views hear them on the next step as they would on a walk under the arch. Returns false (and changes
 * nothing) outside the Rose Court.
 */
export function seatMazeStart(sim) {
  if (!sim || !sim.cfg || sim.cfg.encounter !== 'trail' || !sim.waves) return false;
  const snap = checkpointAt(sim.cfg, MAZE_START_INDEX);
  if (!snap || !restoreCheckpoint(sim, snap)) return false;
  for (const key of MAZE_START_LOG) addEntry(sim, key, sim.pending);
  return true;
}
