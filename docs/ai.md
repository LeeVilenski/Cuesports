# AI opponents

`packages/ai`. Headless: it uses the same physics and rules as the game, runs in a Web Worker in the game
(`apps/web/src/game/ai.worker.ts`) and in Node for tests, and gives the same choice for the same seed.

## How it chooses a shot

1. **Candidates.**
   - Pots: for every ball the player may hit and every pocket, a ghost-ball aim, skipped if the cue
     ball's or the object ball's path is blocked or the cut is thinner than 78°. Each pot is tried at
     several paces (from an estimate of the speed needed) and with stun, follow and draw.
   - Plants (Amateur and up): the cue ball sends a ball on into another ball that drops, when the
     second ball is within 0.9 m and both cuts are under 60°. Caroms come out of the normal pots.
   - Kicks: when no ball on can be hit directly, one-cushion shots off each rail, aimed by mirroring
     the target and searched across a ±5° fan (the cushion doesn't reflect like a mirror). Semi-pro and
     Pro also consider kicks when a ball is hittable.
   - Safeties: soft contacts across the nearest balls on, from thin to full.
   - Breaks: firm shots at the apex ball. Snooker break-off: from three spots in the D on either
     side, down the outside of the pack on that side with running side, a thin contact (0.85, 0.92
     and 0.97 of a half-ball width) on the end red of each of the back three rows, at soft paces
     (3.5 to 5 m/s). A line that would pass within a whisker of a colour is left out (the colour
     first is a foul). Straight pool and one-pocket open with a safe break: from behind the head
     string, a thin cut on the end ball of the back row or the second ball down the side of the
     rack, at three paces, with and without outside side. Break-offs cost up to 1200 points for a
     cue ball left up the table, so the one that returns to the baulk (head) cushion wins, and a
     snooker break-off costs 120 for each red knocked out of the pack beyond two, so it stays
     closed. Through the pack the result swings a lot with small errors, so even the best players
     leave a loose break-off now and then.
   - Ball in hand: cue-ball positions behind the ghost ball on a straight or slightly angled line
     ("anywhere"), or a grid inside the zone (behind the head string, in baulk, in the D).
2. **Evaluation.** Each candidate is simulated with the real physics and judged by the real ruleset.
   Scores: winning or losing the frame dominates; fouls cost a lot; snooker points count; keeping the
   table is worth more with an easy next pot (straighter, shorter, unobstructed), and more again when
   playing that pot can send the cue ball somewhere with a pot after it (two balls ahead, worked out
   geometrically from the stop, follow, draw and tangent-line spots, without simulating); being at the
   table with nothing to pot is worth little more than handing it over. In any-ball games (straight
   pool, one-pocket, pyramid) every object ball counts as on. Handing over the table
   costs according to how easy the opponent's best pot is. A cue ball frozen to (or near) a cushion
   counts as harder to play from. Hard shots (over 3.5 m/s) are penalised because errors grow with
   pace and fast balls rattle in the jaws.

   Every pot has a **difficulty**, a multiple of the player's errors: 0.8 for a short straight pot,
   rising with the cut (cubically, so a thin cut near the 78° limit adds 0.75), with the total
   distance past 1.2 m, with a cue ball on or near a cushion (+0.35 / +0.15) and for a ball cut down
   the rail into the pocket (+0.3). It ranks pots in the search, scales the errors in the robustness
   re-runs and the shot actually played, and costs a pot its difficulty above 1 × 260 points (more for
   stronger position players, who are the ones tempted into the hard pot). So a straightforward pot
   is taken over a thin or rail cut that only looks better for position.

   The budget is time, so the order matters: from Club up, the likeliest pots are simulated first
   (each pot's plain version before its spin and pace variants), with every fourth slot for the best
   of the rest (safeties, kicks, plants). Weaker players search in a mixed order.
3. **Spin refinement** (Club and up). The best three (Semi-pro and Pro: four) pots are retried with a
   range of follow and draw (from firm draw to firm follow) at three paces; Semi-pro and Pro then try the best of those with left
   and right side. Every variant is simulated and scored on where the cue ball ends up, so the AI
   chooses stun, follow, draw or side for position (and avoids following in-off).
4. **Robustness.** Stronger players re-run their best five (Semi-pro and up: eight) shots with errors
   applied and average, so they prefer shots that still work when slightly mis-hit. The re-runs use at
   least a Semi-pro's errors: the best players' own are too small to tell a pot with room to spare
   from one that only drops when hit perfectly. If the best few all turn out fragile, testing carries
   on down the list until the best shot is one that has been tested: an untested shot never wins on
   its error-free score alone.
   Position is worth less than making the pot, so a pot with good position never beats a safer pot by
   much when the risk is real.
5. **Execution.** The chosen shot is played with the player's aim, power and spin errors, the aim
   error scaled by the pot's difficulty and the pace error by its square root. Errors are normal but
   cut off at 2.2 standard deviations: players miss, and miss the hard ones more, but rarely wildly.

The AI calls 10-ball shots, nominates snooker colours and free balls, and answers decisions: push-out
replies and 10-ball options (play if there is a reasonable pot), snooker after a foul (play on with a
free ball or a chance, otherwise make the opponent play again, or replace the balls after a miss), the
English pool colour choice (the colour with fewer balls left) and illegal-break re-racks (break).

## Skill levels

| Level | Aim error | Power error | Position play | Robustness | Safeties |
|---|---|---|---|---|---|
| 1 Beginner | 1.0° | 14% | none | – | no |
| 2 Amateur | 0.6° | 10% | a little | – | no |
| 3 Club | 0.4° | 8% | some | 2 re-runs | yes |
| 4 Semi-pro | 0.2° | 5% | good | 4 re-runs | yes |
| 5 Pro | 0.1° | 3% | strong | 6 re-runs | yes |
| 6 Elite | 0.065° | 2.2% | very strong | 7 re-runs | yes |
| 7 World-class | 0.04° | 1.6% | best | 8 re-runs | yes |

Weaker levels also sometimes pick a lesser shot (never one they can see is a foul). Thinking time is
1.5 s up to Pro, 2.25 s for Elite and 3 s for World-class.

**Traits.** Career players shape their level with traits (`skillWith`): pot (aim error ±30%),
position (position weight ±40%, pace error ±25%), safety (plays safe sooner and minds the leave
more) and nerve (on a pressure ball errors grow by up to 30%; strong nerve keeps it out, weak nerve
doubles it).

Straight pool, 20 fixed layouts of seven balls, shooting until a miss (average run, tables
cleared): Club 0.5 (0/20), Pro 3.25 (5/20), Elite 3.75 (9/20), World-class 5.5 (11/20). Before the
search and position changes the Pro managed 3.35 (4/20).

The search simulates with a physics step three times the game's (`SEARCH_DT`): about 3.5 times
faster, with the balls ending within a millimetre or two of the game's result, so three times as
many shots are looked at in the same time.

In the game, the next shot starts half a second after the last ball drops, so a pot is seen to settle
in the pocket before the camera moves on.

## Snooker: snookers, concessions and escapes

- **Needing snookers.** When the points left can't make up the deficit, the AI counts the snookers it
  needs (4 a snooker while reds are up, else the ball on's value). It still pots balls that keep that
  number the same, avoids ones that raise it, and lays snookers: a finer spread of soft contacts on
  the ball on, each scored by how much of the ball on it leaves hidden (nine lines across it, edge to
  edge, for the most visible ball on), so a full snooker scores best and one that still mostly hides
  the ball when mis-hit beats one that only works perfectly. Every snooker-laying turn gets at least
  four robustness re-runs over the best ten shots.
- **Conceding.** On its turn it concedes the frame when it needs more snookers than it will play on
  for: Beginner and Amateur none, Club 1, Semi-pro 1 (2 in ranking events and majors), Pro 2 (3 in
  majors and the tour finals). Nobody plays on needing more than three.
- **Escapes.** Snookered (no ball on hittable on both edges), every level looks at one-cushion
  escapes on a fine fan, refines the best, and re-runs the candidates with its own errors to pick the
  one that hits the ball on most reliably. If an escape misses and the balls are replaced, the game
  tells the AI what it tried from that position: it doesn't play that stroke again, and plays the
  next attempt with more care (smaller errors each time).

## Not yet

Two-cushion kicks, banks (object ball off a cushion), safety play that plans two shots ahead, and snooker shot
selection that plans a break several balls ahead. Push outs are never played by the AI.
