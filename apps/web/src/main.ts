import {
  cloneBall,
  dropOutline,
  tableGeometry,
  cueClearElevation,
  NATURAL_LIFT,
  layout,
  makeBall,
  type BallState,
  type ShotInput,
  type ShotResult,
} from '@cuesports/physics';
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  CanvasTexture,
  CircleGeometry,
  Color,
  Fog,
  HemisphereLight,
  Mesh,
  PCFShadowMap,
  MeshBasicMaterial,
  PMREMGenerator,
  Plane,
  Raycaster,
  RingGeometry,
  Group,
  Scene,
  SpotLight,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { DEFAULT_CUE, type TableSpec } from '@cuesports/shared';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { registerSW } from 'virtual:pwa-register';
import {
  GAMES,
  powerToSpeed,
  strokeSpeed,
  visitWord,
  withClothSpeed,
  withConditions,
  type ClothSpeed,
  type GameDef,
} from './game/games';
import {
  careerShape,
  computeGuide,
  cushionPath,
  launchDirection,
  pocketAhead,
  type GuideShape,
} from './game/guide';
import { SimClient } from './game/sim-client';
import { BallsView } from './render/balls-view';
import { CameraRig, type CameraMode, type Insets } from './render/cameras';
import { physicsGroup, toPhysics, toWorld } from './render/coords';
import { buildRoom, type Room, type RoomMood } from './render/venue/rooms';
import { fontsReady } from './render/venue/brand';
import { isFreePlayRoom, unlockRoom } from './game/room-unlocks';
import { ROOMS } from './game/rooms';
import type { RoomId } from './game/rooms';
import { CueView } from './render/cue-view';
import { Character, chooseTool, type StanceInput, type TableFrame, type Want } from './render/character';
import { lookFor, PRESETS, presetsFor } from './render/figure';
import { ShotCamera, type ShotCameraMode } from './render/shot-camera';
import { GuideView } from './render/guide-view';
import { buildTableView, WELL_DEPTH, type TableView } from './render/table-view';
import { Hud } from './ui/hud';
import { MatchHud, type CallChoice, type RailSegment, type ResultDetail } from './ui/match-hud';
import { Menu } from './ui/menu';
import { appRect, fromApp, initLayout, toApp } from './ui/orient';
import { ReplayBar, type ReplayCam } from './ui/replay-bar';
import { EditorBar } from './ui/editor-bar';
import {
  ballsLabel,
  compactBalls,
  expandBalls,
  firstContact,
  recordId,
  reelOfHighlight,
  reelOfMatch,
  reelOfRack,
  specsOf,
  type Highlight,
  type Reel,
  type ShotRecord,
} from './game/record';
import { openStore } from './game/store';
import { cuesFor, due, hasNets, soundSet, type SoundCue } from './audio/cues';
import { DEFAULT_SOUND, Sound, type SoundSettings } from './audio/sound';
import { addMatch, clearances, emptyStats, percent, visitTotals, whitewashes } from './game/stats';
import { Crowd, endReaction, shotReactions, type CrowdPose, type Reaction } from './game/crowd';
import { pressureKind, situation, stakes, type PressureInput } from './game/pressure';
import { eligibility } from './game/season';
import { isTourEvent } from './game/tour-events';
import { kitBonus } from './game/economy';
import { AGENT, enterEvent, gainsItems, playMatch, shotGains, train, type GainItem } from './game/agent';
import { matchSituation, rackBadge } from './game/rack-story';
import { defaultTarget, shotFeats, snookered, termsFor, type Spot } from './game/feats';
import { layoutSeed, positionRing, type PositionRing } from './game/position-ring';
import {
  applyTuning,
  PRESSURE_BALL,
  runXp,
  shotTuning,
  shotXp,
  sumXp,
  TRAINING,
  type Ratings,
  type ShotSituation,
  type ShotTuning,
  type Training,
} from './game/attributes';
import {
  careerEvent,
  eventConditions,
  eventBreaks,
  venueAt,
  venueOf,
  loadCareer,
  matchLevel,
  nextOpponent,
  opponent,
  REWARDS,
  roundName,
  saveCareer,
  type CareerEvent,
  type CareerState,
} from './game/career';
import { loadProfile, profilePreset, saveProfile, type Profile } from './game/profile';
import { bestLabel, DRILLS, recordBest, type DrillId } from './game/drills';
import {
  CHALLENGES,
  weeklyDrill,
  judgeChallenge,
  loadStars,
  newRun,
  recordStars,
  starText,
  type ChallengeRun,
  type ChallengeSpec,
} from './game/challenges';
import { dailyChallenge, dayKey, loadDaily, recordDaily, streak } from './game/daily';
import { judgeKiller, newKiller, type KillerConfig, type KillerState } from './game/killer';
import { matchLink, mergeRecord, readLink, sendLink, shotCount, shotLink, type LinkTurn } from './game/share';
import { KillerBoard } from './ui/killer-board';
import { toast } from './ui/kit';
import { Loupe } from './render/loupe';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800-italic.css';
import {
  chooseDecision,
  judgeLag,
  lagShot,
  lagSpot,
  lagWinner,
  shouldConcedeSnooker,
  snookerGrit,
  thinkMs,
  type LagOutcome,
} from '@cuesports/ai';
import { coinToss } from './ui/coin-toss';
import { AiClient } from './game/ai-client';
import {
  advance as tutorialAdvance,
  markTutorialSeen,
  newTutorial,
  stepOf,
  type TutorialEvent,
  type TutorialState,
} from './game/tutorial';
import { Coach } from './ui/coach';
import { resolveTier, TIERS, type TierChoice } from './render/quality';
import {
  CAROM_GAMES,
  DEFAULT_MATCH,
  lagWord,
  Match,
  type MatchConfig,
  type MatchGame,
  type MatchSnapshot,
  POINTS_GAMES,
} from './game/match';
import { clearSaved, loadSaved, slotOf, storeSaved, type ResumeSlot } from './game/resume';
import {
  canPlaceCueBall,
  headStringX,
  numberedOnTable,
  theD,
  touchingBalls,
  type ShotDeclaration,
  type OnePocketState,
  type SnookerState,
  type Turn,
} from '@cuesports/rules';

// ---------------------------------------------------------------------------------------------
// Renderer and scene

function loadTierChoice(): TierChoice {
  try {
    const v = (JSON.parse(localStorage.getItem('cuesports.settings') ?? '{}') as { graphics?: TierChoice })
      .graphics;
    return v ?? 'auto';
  } catch {
    return 'auto';
  }
}

const app = document.getElementById('app')!;
// Portrait or landscape as the player chose, not as the phone happens to be tilted.
initLayout(app, () => resize());
const tierChoice = loadTierChoice();
const tier = resolveTier(tierChoice);
const tierParams = TIERS[tier];
document.documentElement.dataset.tier = tier;
const renderer = new WebGLRenderer({ antialias: tierParams.antialias, powerPreference: 'high-performance' });
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
// The canopy lights cast real shadows (balls, cue and player on the cloth) from medium up.
renderer.shadowMap.enabled = tierParams.shadows > 0;
renderer.shadowMap.type = PCFShadowMap;
app.append(renderer.domElement);
const canvas = renderer.domElement;
canvas.setAttribute('aria-label', 'Table');

const scene = new Scene();
scene.background = new Color('#0b0e0c');
scene.fog = new Fog('#0b0e0c', 6, 16);
const pmrem = new PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = tierParams.reflections;
const hemi = new HemisphereLight('#fff6e8', '#20160e', 0.18);
scene.add(hemi);

/**
 * The room around the table: a career match is played in its venue's room, anything else in the
 * room chosen in Settings. Each room sets the mood too: a pub warm and close, a hall cool and
 * bright, an arena black with the light only on the table.
 */
interface RoomWant {
  id: RoomId;
  seed: number;
  name?: string;
  event?: string;
}
let practiceRoomId: RoomId = 'club';
let roomWant: RoomWant | null = null;
let room: Room | null = null;
let roomKey = '';
const DEFAULT_MOOD: RoomMood = {
  bg: '#0b0e0c',
  fog: [6, 16],
  hemi: 0.18,
  light: '#fff3e0',
  power: 2.6,
  orbit: 8,
};
let mood: RoomMood = DEFAULT_MOOD;
const ROOM_DETAIL = { low: 0.5, medium: 0.8, high: 1 } as const;

/** A room outside the career (a new pub each time, if it's the pub). */
function roomFor(id: RoomId): RoomWant {
  return { id, seed: id === 'pub' ? (Math.random() * 1e9) | 0 : 7 };
}

/** Practice and challenges: the practice room, any of them. */
function practiceRoom(): RoomWant {
  return roomFor(practiceRoomId);
}

/** A free-play match: its room if the career has opened it, else the pool club. */
function freePlayRoom(id: RoomId | undefined): RoomWant {
  return roomFor(id && isFreePlayRoom(id) ? id : 'club');
}

/** A career event's room (the tour hall for qualifying): the same every time you go back. */
function venueRoom(e: CareerEvent, round = 0): RoomWant {
  const v = venueAt(e, round);
  const seed = [...v.id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return { id: v.room, seed, name: v.name, event: e.title };
}

function setRoom(want: RoomWant): void {
  roomWant = want;
  refreshRoom();
}

/** Builds the room for the table in play (rooms are sized round the table). */
function refreshRoom(): void {
  if (!tableView) return;
  const want = roomWant ?? practiceRoom();
  roomWant = want;
  const t = { hx: tableView.outer.hx, hy: tableView.outer.hy, top: tableView.railTop - tableView.floorZ };
  const key = JSON.stringify([want, t]);
  if (key === roomKey) return;
  roomKey = key;
  if (room) {
    world.remove(room.group);
    room.dispose();
  }
  room = buildRoom(want.id, t, {
    seed: want.seed,
    detail: ROOM_DETAIL[tier],
    ...(want.name ? { name: want.name } : {}),
    ...(want.event ? { event: want.event } : {}),
  });
  room.group.position.z = tableView.floorZ;
  world.add(room.group);
  mood = room.mood;
  (scene.background as Color).set(mood.bg);
  (scene.fog as Fog).color.set(mood.bg);
  (scene.fog as Fog).near = mood.fog[0];
  (scene.fog as Fog).far = mood.fog[1];
  hemi.intensity = mood.hemi;
  for (const l of canopy) {
    l.color.set(mood.light);
    l.intensity = mood.power;
  }
  rig.orbit.maxDistance = mood.orbit;
  dirty = true;
}

// Room signs are drawn once, onto canvases: if the room went up before the display font arrived,
// build it again with it.
void fontsReady().then(() => {
  if (!room) return;
  roomKey = '';
  refreshRoom();
});

const world = physicsGroup();
scene.add(world);

const canopy: SpotLight[] = [];
function placeCanopy(length: number): void {
  for (const l of canopy) world.remove(l, l.target);
  canopy.length = 0;
  const n = length > 3 ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const x = -length / 3 + ((2 * length) / 3) * (i / (n - 1));
    const l = new SpotLight(mood.light, mood.power, 4, 1.05, 0.9, 1.6);
    if (tierParams.shadows > 0) {
      l.castShadow = true;
      l.shadow.mapSize.set(tierParams.shadows, tierParams.shadows);
      l.shadow.camera.near = 0.4;
      l.shadow.camera.far = 2;
      l.shadow.bias = -0.0003;
      l.shadow.normalBias = 0.0015;
      // Soft-edged, as under a canopy's diffuser.
      l.shadow.radius = 4;
    }
    l.position.set(x, 0, 1.0);
    l.target.position.set(x, 0, 0);
    world.add(l, l.target);
    canopy.push(l);
  }
}

// ---------------------------------------------------------------------------------------------
// Game state

type Phase = 'aim' | 'striking' | 'playing';

const sim = new SimClient();
const ballsView = new BallsView();
ballsView.segments = tierParams.ballSegments;
const cueView = new CueView();
const guideView = new GuideView();
world.add(ballsView.group, cueView.group, guideView.group);

/** A soft glow on a pocket: one-pocket's pocket for the player at the table, or the called pocket. */
const makePocketGlow = () => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  // A ring: clear over the hole itself, brightest round its edge, fading out across the cloth.
  grad.addColorStop(0, 'rgba(255,200,120,0)');
  grad.addColorStop(0.42, 'rgba(255,200,120,0)');
  grad.addColorStop(0.55, 'rgba(255,210,140,0.9)');
  grad.addColorStop(1, 'rgba(255,170,80,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const mat = new MeshBasicMaterial({
    map: new CanvasTexture(c),
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const m = new Mesh(new CircleGeometry(1, 48), mat);
  m.renderOrder = 2;
  m.visible = false;
  return m;
};
const pocketGlow = makePocketGlow();
/** The pocket the shot is called for: lit on the table, so the call tag only names the ball. */
const callGlow = makePocketGlow();
world.add(pocketGlow, callGlow);

/** Lights the called pocket, or hides the glow (null). */
function showCallGlow(pocket: string | null): void {
  const p = pocket ? game.table.pockets.find((q) => q.id === pocket) : undefined;
  callGlow.visible = !!p;
  if (!p) return;
  callGlow.position.set(p.position.x, p.position.y, 0.002);
  callGlow.scale.setScalar(p.mouthWidth * 1.4);
}

function showPocketGlow(): void {
  const st = match?.config.game === 'one-pocket' ? (match.state as OnePocketState) : null;
  const id = st?.pockets && st.phase !== 'over' ? st.pockets[st.shooter] : null;
  const p = id ? game.table.pockets.find((q) => q.id === id) : undefined;
  pocketGlow.visible = !!p;
  if (!p) return;
  pocketGlow.position.set(p.position.x, p.position.y, 0.002);
  pocketGlow.scale.setScalar(p.mouthWidth * 1.4);
}

let game: GameDef = GAMES[0]!;
let tableView: TableView | null = null;
let clothSpeed: ClothSpeed = loadClothSpeed();
/** The player's own look, cue and cloth colours (the customiser). */
let profile: Profile = loadProfile();
/** The customiser is open: player 1 stands on a turntable behind it. */
let previewing = false;
/** Accessibility: vibrate on strikes and pots; reduce camera motion. */
let haptics = true;
let calm = false;
cueView.setStyle(profile.cue);
/** The table the physics runs on: the game's table with the chosen cloth speed. */
let simTable = withClothSpeed(game.table, clothSpeed);

function loadClothSpeed(): ClothSpeed {
  try {
    const v = localStorage.getItem('cuesports.clothSpeed');
    if (v === 'fast' || v === 'medium' || v === 'slow') return v;
  } catch {
    // Storage unavailable: use the default.
  }
  return 'medium';
}
let balls: BallState[] = [];
let cueStart = { x: 0, y: 0 };
let phase: Phase = 'aim';
let shot: ShotInput = { ball: 'cue', aim: 0, elevation: 0, tip: { a: 0, b: 0 }, speed: 3 };
let pull = 0;
/** True while the power bar is held: the table ignores aim input so the line can't drift. */
let stroking = false;
let strikeT = 0;
let pending: { result: ShotResult; ms: number } | null = null;
let playing: ShotResult | null = null;
let playT = 0;
type SavedShot = { before: BallState[]; shot: ShotInput; result: ShotResult; shooter: number };
let last: SavedShot | null = null;
/** The human player's most recent shot in a match, to watch again during the computer's turn. */
let lastMine: SavedShot | null = null;
/** The computer has lined up its shot (from then on the table is its own: no replays). */
let aiLinedUp = false;
/** During a replay, the player who played the shot (they take it again at the table). */
let replayShooter: number | null = null;
/**
 * The lag for the break before a pool match: whose turn it is to lag and how each went. (The
 * match itself starts once it is decided.)
 */
let lagging: {
  config: MatchConfig;
  cloth: ClothSpeed;
  /** The match's room was opened by this event (said once the match starts). */
  opened: boolean;
  lagger: 0 | 1;
  lags: [LagOutcome | null, LagOutcome | null];
} | null = null;
/** Bumped when a toss for the break is abandoned, so its answer is ignored. */
let tossToken = 0;
/** A replay shows the player down on the shot for this long before the stroke. */
const REPLAY_PREROLL = 0.9;
let showGuide = true;
/** The guide follows the cue ball's real launch direction, including squirt from side. */
let guideSquirt = true;
/** 3-cushion: the guide runs on to the first cushion and shows the rebound off it. */
let cushionLine = true;
/** The magnifier over the top view on small screens (Settings). */
let loupeOn = true;
const loupe = new Loupe();
/** The power bar and spin ball on the left, for playing with the left thumb. */
function setLefty(on: boolean): void {
  document.documentElement.classList.toggle('lefty', on);
  resize();
}
let shotCamMode: ShotCameraMode = 'cinematic';
let shotCam: ShotCamera | null = null;
let showPlayer = true;
/** The two players (placeholder characters); [0] plays practice. */
let players: Character[] = [];
/** The stance of the last shot, so the player stays down through the follow-through. */
let lastStance: StanceInput | null = null;
let placing = false;
let dirty = true;
/** The 9-ball match being played, or null in practice. */
let match: Match | null = null;
let decl: ShotDeclaration = {};
const aiClient = new AiClient();
/** The computer is thinking or playing its shot. */
let aiBusy = false;
/** Bumped whenever the table is reset, so a computer turn from before can't act afterwards. */
let aiTurnId = 0;
/** The player at the table is the computer (inputs are ignored). */
const aiTurn = (): boolean => !!match && notMine(match) && !match.rackResult && match.winner === null;
/** The other player's turn, when they aren't holding this device: the computer, or a friend by link. */
const notMine = (m: Match): boolean => m.isAi(m.turn.player) || awayTurn(m);
const awayTurn = (m: Match): boolean => !!m.config.link && m.turn.player !== m.config.link.seat;
/** The player's own call (10-ball); null means call automatically from the aim. */
let manualCall: CallChoice = null;
let autoCall: CallChoice = null;
/** Snooker nomination: the player's own choice, or automatic from the aim. */
let manualNominate: string | null = null;
let autoNominate: string | null = null;
let replaying = false;
/** Saved shots being watched (from the Replays screen or "Watch again"), or null. */
let viewer: { reel: Reel; i: number; auto: boolean } | null = null;
/** Replays play at this speed (1 real time, less for slow motion). */
let replaySpeed = 1;
/** The camera saved shots are watched from (the replay bar's camera button). */
let replayCam: ReplayCam = 'cinematic';
/** Bumped whenever a watched shot is cut short, so its simulation arriving late is dropped. */
let viewToken = 0;
/**
 * The match left to watch its shots again (the Replay button), to go back to exactly as it was:
 * the match itself, the camera, and the career XP earned in it so far.
 */
let pausedMatch: {
  snap: MatchSnapshot;
  camera: CameraMode;
  xp: Partial<Ratings>;
  rackXp: Partial<Ratings>;
  feats: string[];
} | null = null;
/** Saved matches and highlights. */
const store = openStore();
/** Playback frozen at a fixed time (test hook). */
let frozen = false;

const rig = new CameraRig(canvas, game.table);

/** The ball the player at the table strikes ('cue', or in billiards 'spot' for player 2). */
let cueId = 'cue';
/** With ball in hand, where the ball now being placed stood, to put it back if another is chosen. */
let handHome: { id: string; pos: { x: number; y: number } } | null = null;

/** How the HUD names a ball the player may strike (Free pyramid). */
const cueLabel = (id: string): string => (id === 'pcue' ? 'coloured' : id.replace(/^p/, ''));

/** Makes `id` the ball the player strikes (Free pyramid). With ball in hand, it is the one placed. */
function chooseCueBall(id: string): void {
  if (id === cueId) return;
  if (placing && handHome) {
    const moved = balls.find((b) => b.id === handHome!.id);
    if (moved) moved.pos = { ...handHome.pos };
  }
  cueId = id;
  shot.ball = id;
  const b = cueBall();
  handHome = b && b.state !== 'pocketed' ? { id, pos: { ...b.pos } } : null;
  ballsView.showState(balls);
  dirty = true;
}
const cueBall = (): BallState | undefined => balls.find((b) => b.id === cueId);

/**
 * Drops anything left over from the last table: a computer turn still thinking or waiting to
 * strike, a replay, the busy HUD. Without this, leaving a match mid-way through the computer's turn
 * left the controls disabled in the next one.
 */
function resetTurnState(): void {
  aiTurnId++;
  aiBusy = false;
  aiLinedUp = false;
  lastMine = null;
  replaying = false;
  replayShooter = null;
  crowd.clear();
  pending = null;
  playing = null;
  rig.shotView = null;
  shotCam = null;
  hud.setBusy(false);
}

function setGame(def: GameDef): void {
  resetTurnState();
  match = null;
  cueId = 'cue';
  shot.ball = 'cue';
  endChallenge();
  viewer = null;
  pausedMatch = null;
  replayBar.show(null);
  app.classList.remove('viewing');
  matchHud.showBoard(null);
  matchHud.setPushAvailable(false);
  matchHud.showDecision(null);
  matchHud.showResult(null);
  // Practice has no calls or nominations: clear any chip left over from a match.
  matchHud.showCall(null, false, false);
  setTable(def);
  pocketGlow.visible = false;
  rerack();
}

function setTable(def: GameDef): void {
  game = def;
  simTable = withClothSpeed(def.table, clothSpeed);
  if (tableView) {
    world.remove(tableView.group);
    tableView.dispose();
  }
  tableView = buildTableView(def.table, scene.environment, clothFor(def.table), tierParams.fine);
  world.add(tableView.group);
  ballsView.setPockets(
    tableView.pocketRest,
    WELL_DEPTH,
    new Map(def.table.pockets.map((p) => [p.id, dropOutline(tableGeometry(def.table), p.id)])),
    tableView.pocketRunners,
  );
  placeCanopy(def.table.playfield.length);
  rig.setTable(def.table);
  refreshRoom();
  buildPlayers();
}

function buildPlayers(): void {
  if (!tableView) return;
  for (const p of players) {
    world.remove(p.group, p.chair);
    p.dispose();
  }
  const t: TableFrame = {
    hl: game.table.playfield.length / 2,
    hw: game.table.playfield.width / 2,
    hx: tableView.outer.hx,
    hy: tableView.outer.hy,
    railTop: tableView.railTop,
    floorZ: tableView.floorZ,
    // How far past the rail a player stretches by hand: a snooker player can bridge at the centre
    // line playing across the table; up the length, it's the rest.
    restReach: game.table.id.startsWith('snooker') ? 0.85 : 0.8,
  };
  tableFrame = t;
  const names = viewer?.reel.players ?? (match ?? lagging)?.config.players ?? [profile.name, 'Player 2'];
  const picks = presetsFor(names);
  // A career opponent has a look of their own.
  const look = (match ?? lagging ?? pausedMatch?.snap)?.config.aiLook;
  if (look !== undefined && look !== picks[0]) picks[1] = look;
  // Seat 1 is whoever holds the device: their own look and cue (unless watching someone else's).
  const mine = (i: number) => i === (match?.config.link?.seat ?? 0) && (!viewer || names[0] === profile.name);
  players = picks.map((pi, i) => {
    const c = mine(i)
      ? new Character(lookFor(profilePreset(profile), game.table.id), profile.cue)
      : new Character(lookFor(PRESETS[pi]!, game.table.id));
    // Chairs along one long side, facing the table.
    c.setTable(t, { x: (i === 0 ? -1 : 1) * t.hl * 0.55, y: -(t.hy + 1.15) }, Math.PI / 2);
    world.add(c.group, c.chair);
    return c;
  });
  lastStance = null;
}

/** The player at the table now. */
const activePlayer = (): number => replayShooter ?? (match ? match.turn.player : 0);

/** What each player should be doing this frame. */
function playerWants(i: number, cue: BallState | undefined, gap: number): Want {
  if (i !== activePlayer()) return { kind: 'sit' };
  if (!cue || cue.state === 'pocketed') return { kind: 'watch' };
  // Watch from beside the cue ball.
  const near = { kind: 'watch' as const, at: { ...cue.pos } };
  if (phase === 'playing') {
    // Stay down through the follow-through, then stand and watch.
    if (lastStance && playT < 0.8) return { kind: 'shoot', stance: { ...lastStance, gap: -0.06 } };
    return { kind: 'watch' };
  }
  if (placing || (match && (match.turn.decision || match.rackResult))) return near;
  const stance: StanceInput = {
    ball: cue.pos,
    R: cue.radius,
    shot: phase === 'aim' ? withClearance(shot) : shot,
    gap,
    others: balls.filter((b) => b.id !== cue.id && b.state !== 'pocketed').map((b) => b.pos),
  };
  lastStance = stance;
  return { kind: 'shoot', stance };
}

// ---------------------------------------------------------------------------------------------
// Match play

/** Test hook: who wins the lag in matches started from now on (null: a fair lag). */
let forcedLag: 0 | 1 | null = null;

/**
 * Starts a match. Who breaks first is played for afresh each time: a lag on a pool table, a toss of
 * a coin for snooker, billiards, pyramid and the carom games.
 */
function startMatch(config: MatchConfig, cloth: ClothSpeed = clothSpeed): void {
  if (config.link) {
    // Whoever sets a match by link up breaks: there is no lag to play over a link.
    const link = { id: recordId(Date.now()), seat: 0 as const, from: 0 };
    const [a, b] = config.players;
    const names: [string, string] = config.link.seat === 0 ? [a, b] : [b, a];
    openMatch(
      new Match({ ...config, players: names, firstBreak: undefined, link }, (Math.random() * 1e9) | 0, cloth),
    );
    return;
  }
  if (!config.drill && forcedLag === null) {
    if (lagWord(config.game) === 'lag') beginLag(config, cloth);
    else tossForBreak(config, cloth);
    return;
  }
  const firstBreak = config.drill ? 0 : (forcedLag ?? 0);
  openMatch(new Match({ ...config, firstBreak }, (Math.random() * 1e9) | 0, cloth));
}

/**
 * Sets up the table a match is played on: the room, the game's table, its cloth and cushions.
 * Returns whether the room was opened by it (a career venue's room opens for free play).
 */
function stageTable(config: MatchConfig, cloth: ClothSpeed): boolean {
  // A career match is played in its venue's room, and opens that room for free play; a free-play
  // match in the room chosen for it.
  const ce = config.career && careerEvent(config.career.event);
  const opened = ce ? unlockRoom(venueOf(ce).room) : false;
  roomWant = ce
    ? venueRoom(ce, config.career?.round ?? 0)
    : config.drill
      ? practiceRoom()
      : freePlayRoom(config.room);
  resetTurnState();
  endChallenge();
  match = null;
  const def = GAMES.find((g) => g.id === config.game) ?? GAMES[0]!;
  setTable(def);
  // The physics plays on the match's own table: its cloth, and in the career its cushions.
  simTable = withConditions(def.table, cloth, config.cushions);
  viewer = null;
  pausedMatch = null;
  replayBar.show(null);
  app.classList.remove('viewing');
  matchHud.showBoard(null);
  matchHud.showDecision(null);
  matchHud.showResult(null);
  return opened;
}

/** Puts a match (new, or picked up again) on the table. `staged`: the table is already set up. */
function openMatch(m: Match, staged?: { opened: boolean }): void {
  const opened = staged ? staged.opened : stageTable(m.config, m.cloth);
  resetTurnState();
  lagging = null;
  targetRings.visible = false;
  match = m;
  // Each player gets their own look, chosen from their name.
  buildPlayers();
  matchHud.showResult(null);
  loadRack();
  if (opened) {
    const label = ROOMS.find((r) => r.id === roomWant?.id)?.label ?? 'This room';
    matchHud.say(`${label}: you can now choose it for free play.`, 5000, 'Room unlocked');
  }
}

function loadRack(): void {
  if (!match) return;
  balls = match.balls.map(cloneBall);
  ballsView.setBalls(balls);
  last = null;
  phase = 'aim';
  playing = null;
  rig.snap();
  syncTurn();
  placePlayers();
}

/**
 * The scoreboard's ball rail: rotation games show every object ball in order; Blackball and
 * Chinese 8-ball show each player's group on their side, with the 8 between them.
 */
function ballRail(): RailSegment[] | null {
  if (!match) return null;
  const game = match.config.game;
  const ball = (id: string) => {
    const b = balls.find((x) => x.id === id);
    return { id, down: !b || b.state === 'pocketed' };
  };
  const run = (ids: string[]) => ids.map(ball);
  if (game === 'nine-ball' || game === 'ten-ball') {
    const n = game === 'nine-ball' ? 9 : 10;
    return [{ balls: run(Array.from({ length: n }, (_, i) => String(i + 1))) }];
  }
  const groups = match.groups;
  if (!groups) return null;
  const numbers = game === 'chinese-8ball';
  const groupIds = (g: 'red' | 'yellow') =>
    Array.from({ length: 7 }, (_, i) => (numbers ? String(g === 'red' ? i + 1 : i + 9) : `${g[0]}${i + 1}`));
  const [g0, g1] = groups;
  if (!g0 || !g1)
    return [
      { balls: run(groupIds('red')), label: 'open' },
      { balls: run(['8']) },
      { balls: run(groupIds('yellow')) },
    ];
  return [
    { balls: run(groupIds(g0)), seat: 0 },
    { balls: run(['8']) },
    { balls: run(groupIds(g1)), seat: 1 },
  ];
}

/** Updates the HUD and controls for whoever is at the table now. */
function syncTurn(): void {
  if (!match) return;
  const t = match.turn;
  cueId = t.cueBall ?? 'cue';
  shot.ball = cueId;
  const home = cueBall();
  handHome = home && home.state !== 'pocketed' ? { id: home.id, pos: { ...home.pos } } : null;
  manualCall = null;
  manualNominate = null;
  endPick();
  showPocketGlow();
  matchHud.showBoard({
    game: match.config.game,
    players: match.config.players,
    score: match.score,
    raceTo: match.config.raceTo,
    turn: t,
    frame: match.framePoints,
    rail: ballRail(),
  });
  matchHud.setPushAvailable(t.canPushOut && !match.rackResult);
  matchHud.showDecision(
    t.decision && !notMine(match) ? match.names(t.decision.prompt) : null,
    (t.decision?.choices ?? []).map((c) => ({ ...c, label: match!.names(c.label) })),
  );
  // By link: your visit is over, so the table goes to your friend.
  if (match.config.link) {
    const away = aiTurn();
    hud.setBusy(away);
    if (away)
      matchHud.showDecision(`${match.config.players[t.player]} to play. Send them the table.`, [
        { id: SEND_TABLE, label: 'Send link' },
      ]);
  }
  placing = t.ballInHand !== 'none' && !match.rackResult;
  // A ball off the table (billiards: in hand after an in-off, or not yet in play) comes back in the D.
  const inHand = cueBall();
  if (placing && inHand?.state === 'pocketed') {
    const d = theD(match.table);
    cueStart = d ? { x: d.centre.x - 0.02, y: 0 } : { x: headStringX(match.table) - 0.1, y: 0 };
    respawnCue(inHand);
    ballsView.showState(balls);
    aimAtFirstBall();
  }
  hud.setPlacing(placing);
  hud.setPlacingAllowed(placing);
  if (placing && rig.mode === 'aim') {
    rig.setMode('top');
    hud.setCamera('top');
  }
  const target = balls.find((b) => b.id === startingTarget(t.targets));
  const cue = cueBall();
  if (target && cue) shot.aim = Math.atan2(target.pos.y - cue.pos.y, target.pos.x - cue.pos.x);
  // Rulings flash up and fade: the foul and what it gives, not instructions the buttons already show.
  const flash = turnFlash(match, t);
  if (flash) matchHud.flash(flash.title, flash.detail, flash.kind);
  else if (match.config.drill && match.notable && !match.rackResult)
    matchHud.say(match.message, 3500, 'Drill');
  status(`${match.config.players[t.player]} to play`);
  window.setTimeout(maybeAiTurn, 400);
  if (match.rackResult && match.config.drill) showDrillResult(match);
  else if (match.rackResult) {
    const w = match.config.players[match.rackResult.winner]!;
    const score = `${match.config.players[0]} ${match.score[0]} – ${match.score[1]} ${match.config.players[1]}`;
    if (match.winner !== null && match.config.career) careerResult(match, w, score);
    else if (match.winner !== null && match.config.link)
      matchHud.showResult(
        `${w} wins the match`,
        { score, stats: matchStats(match), celebrate: match.winner === match.config.link.seat },
        true,
        'Send the result',
      );
    else if (match.winner !== null)
      matchHud.showResult(
        `${w} wins the match`,
        { score, stats: matchStats(match), celebrate: cheers(match) },
        true,
        'New match',
        'Rematch',
      );
    else rackResult(match, w);
  }
  persistMatch();
  rig.snap();
  dirty = true;
}

// ---------------------------------------------------------------------------------------------
// Picking a match up again

/** Saves the match between shots so it can be resumed from the menu, or forgets it once it's over. */
function persistMatch(): void {
  if (!match || match.config.drill) return;
  const snap = match.snapshot();
  // A match by link is kept until the next one: its result may still have to be sent.
  if (match.winner !== null && !match.config.link) clearSaved(slotOf(snap));
  else
    storeSaved({
      v: 1,
      saved: Date.now(),
      match: snap,
      ...(match.config.career ? { xp: { match: careerXp, rack: rackXpStart } } : {}),
    });
}

/**
 * The saved match in a slot, if it can still be played: a career match only while you're still in
 * that round of that event.
 */
function savedMatch(slot: ResumeSlot) {
  const s = loadSaved(slot);
  const c = s?.match.config.career;
  if (
    !s ||
    (c && (career.run?.status !== 'playing' || career.run.event !== c.event || career.run.round !== c.round))
  ) {
    if (s) clearSaved(slot);
    return null;
  }
  return s;
}

/** Back to the table where the saved match was left. */
function resumeMatch(slot: ResumeSlot): boolean {
  const s = savedMatch(slot);
  if (!s) return false;
  let m: Match;
  try {
    m = Match.restore(s.match);
  } catch {
    clearSaved(slot);
    return false;
  }
  careerXp = s.xp?.match ?? {};
  rackXpStart = s.xp?.rack ?? {};
  // Left on a rack's result sheet: carry on with the next one.
  if (m.rackResult && m.winner === null) m.startRack();
  else {
    m.message = `Welcome back. ${m.notable ? m.message : `${m.config.players[m.turn.player]} to play.`}`;
    m.notable = true;
  }
  openMatch(m);
  return true;
}

function rerack(): void {
  balls = layout(game.table, game.layout, (Math.random() * 1e6) | 0);
  const cue = cueBall()!;
  cueStart = { ...cue.pos };
  ballsView.setBalls(balls);
  phase = 'aim';
  playing = null;
  last = null;
  aimAtFirstBall();
  placePlayers();
  rig.snap();
  status();
  dirty = true;
}

/** Puts both players straight into place (new rack or table), without walking. */
function placePlayers(): void {
  const cue = cueBall();
  players.forEach((p, i) =>
    p.place(i === 0 || match || lagging ? playerWants(i, cue, 0.015) : { kind: 'sit' }),
  );
}

const SNOOKER_VALUE: Record<string, number> = { yellow: 2, green: 3, brown: 4, blue: 5, pink: 6, black: 7 };

/**
 * The ball the cue points at when a shot comes round: one you can hit full ball, the nearest (in
 * snooker, the most valuable colour first), not just the first ball on the list.
 */
function startingTarget(targets: readonly string[]): string | null {
  const r = balls.find((b) => b.id === cueId)?.radius ?? game.table.balls.cue.radius;
  const snooker = match?.config.game === 'snooker';
  const value = (id: string) => (snooker ? (SNOOKER_VALUE[id] ?? 0) : 0);
  const on = balls.filter((b) => b.state !== 'pocketed').map((b) => ({ id: b.id, x: b.pos.x, y: b.pos.y }));
  return defaultTarget(on, cueId, targets, r, value);
}

function aimAtFirstBall(): void {
  const cue = cueBall();
  const target = balls.find((b) => b.id !== cueId && b.state !== 'pocketed');
  if (cue && target) shot.aim = Math.atan2(target.pos.y - cue.pos.y, target.pos.x - cue.pos.x);
}

function status(extra = ''): void {
  hud.setStatus(extra ? `${game.label} · ${extra}` : game.label);
}

// ---------------------------------------------------------------------------------------------
// Shooting

function shoot(p: number): void {
  if (phase !== 'aim' || aiTurn() || viewer || challenge?.sheet) return;
  if (killer && killer.state.winner !== null) return;
  if (match && (match.turn.decision || match.rackResult)) return;
  if (lagging && (aiBusy || lagAi(lagging.lagger))) return;
  const cue = cueBall();
  if (!cue || cue.state === 'pocketed') return;
  decl = {};
  if (match) {
    if (matchHud.pushOut) decl = { pushOut: true };
    else if (match.turn.mustNominate) {
      const n = manualNominate ?? autoNominate;
      if (n) decl = { nominate: n };
    } else if (match.turn.mustCall) {
      const call = manualCall ?? autoCall;
      if (call === 'safety') decl = { safety: true };
      else if (call) decl = { call };
    }
  }
  // In the career your ratings cap the power, the spin and the elevation (all shown on the HUD),
  // and pressure sways the aim where you can see it. Nothing is random: the ball goes where you aim.
  const t = careerTuning();
  strikeFelt = t?.felt ?? 0;
  strikeSituation = t ? shotSituation() : {};
  strikeSnookered =
    !!t && !!match && match.turn.ballInHand === 'none' && snookeredNow(cueId, match.turn.targets);
  if (t) p = Math.min(p, t.maxPower);
  strike(shotInput(cue, p, t), decl, p);
}

/** The shot as it would be struck at power p: the cue's weight, and your career limits. */
function shotInput(cue: BallState, p: number, t: ShotTuning | null): ShotInput {
  let input = {
    ...shot,
    speed: strokeSpeed(powerToSpeed(p, game.maxSpeed), shot.tip, cue.mass, DEFAULT_CUE.mass),
  };
  if (t) input = applyTuning(input, t);
  return input;
}

// ---------------------------------------------------------------------------------------------
// The Position ring (career only): where the cue ball will stop, roughly. The shot as it stands is
// simulated quietly over and over as you aim (a few times a second), and the ring drawn glides towards
// each answer, so it moves smoothly; its size comes from your Position.

/** The balls as they lie, as a key: the ring belongs to this layout. */
const layoutKey = (): string =>
  balls
    .map((b) => (b.state === 'pocketed' ? b.id : `${b.id}${b.pos.x.toFixed(4)},${b.pos.y.toFixed(4)}`))
    .join(';');
/** The shot (and layout) the ring was last asked for, and the answer. */
let ringAsked = '';
let ringBusy = false;
let ringShown: { layout: string; ring: PositionRing } | null = null;
/** The ring as drawn, gliding towards ringShown, and when it was last moved. */
let ringDrawn: PositionRing | null = null;
let ringT = 0;
/** How quickly the ring glides to a new answer: about 63% of the way in this many seconds. */
const RING_GLIDE = 0.2;
/** At most one simulation this often (ms), so the ring doesn't chase every flick of the aim. */
const RING_EVERY = 150;
let ringAskedAt = -Infinity;

function hideRing(): void {
  if (!ringShown && !ringDrawn) return;
  ringShown = null;
  ringDrawn = null;
  guideView.setRing(null);
  dirty = true;
}

/** Moves the drawn ring part of the way to the latest answer. */
function glideRing(now: number): void {
  const dt = Math.min(0.1, Math.max(0, (now - ringT) / 1000));
  ringT = now;
  const target = ringShown?.ring;
  if (!target) return;
  const half = { x: game.table.playfield.length / 2, y: game.table.playfield.width / 2 };
  if (!ringDrawn) ringDrawn = target;
  else {
    const k = 1 - Math.exp(-dt / RING_GLIDE);
    const d = ringDrawn;
    const next = {
      centre: {
        x: d.centre.x + (target.centre.x - d.centre.x) * k,
        y: d.centre.y + (target.centre.y - d.centre.y) * k,
      },
      radius: d.radius + (target.radius - d.radius) * k,
    };
    // Close enough: settle on it (and stop redrawing).
    const done =
      Math.hypot(next.centre.x - target.centre.x, next.centre.y - target.centre.y) < 0.0005 &&
      Math.abs(next.radius - target.radius) < 0.0005;
    if (done && d === target) return;
    ringDrawn = done ? target : next;
  }
  guideView.setRing(ringDrawn, half);
  dirty = true;
}

function updateRing(t: ShotTuning | null, cue: BallState | undefined, now: number): void {
  const live = t && cue && cue.state !== 'pocketed' && phase === 'aim' && !placing && !menu.isOpen && !viewer;
  if (!live) {
    hideRing();
    ringT = now;
    return;
  }
  const layout = layoutKey();
  if (ringShown && ringShown.layout !== layout) hideRing();
  glideRing(now);
  // In bar mode the ring follows the bar as you pull it; otherwise the last power you played.
  const p = Math.min(hud.strokeMode === 'bar' && stroking ? pull : hud.power, t.maxPower);
  const input = withClearance(shotInput(cue, p, t));
  const want = `${layout}|${cueId}|${input.aim.toFixed(4)}|${input.speed.toFixed(2)}|${input.tip.a.toFixed(3)},${input.tip.b.toFixed(3)}|${input.elevation.toFixed(3)}`;
  // One simulation at a time, and no more often than RING_EVERY.
  if (ringBusy || ringAsked === want || now - ringAskedAt < RING_EVERY) return;
  ringAskedAt = now;
  ringBusy = true;
  ringAsked = want;
  const cueBallId = cueId;
  const rating = t.position;
  const pace = input.speed / game.maxSpeed;
  void sim.run(simTable, balls.map(cloneBall), structuredClone(input), true).then(({ result }) => {
    ringBusy = false;
    // The table has moved on (a shot, a new rack): this one is stale.
    if (phase !== 'aim' || layoutKey() !== layout) return;
    const drop = result.events.find((e) => e.type === 'pocket' && e.ball === cueBallId);
    const pocket = drop?.type === 'pocket' ? game.table.pockets.find((k) => k.id === drop.pocket) : undefined;
    const rest = result.final.find((b) => b.id === cueBallId);
    const end = pocket ? pocket.position : rest ? { x: rest.pos.x, y: rest.pos.y } : null;
    if (!end) return;
    const half = { x: game.table.playfield.length / 2, y: game.table.playfield.width / 2 };
    const ring = positionRing({
      rating,
      pace,
      end,
      events: result.events,
      cue: cueBallId,
      seed: layoutSeed(layout),
      half,
    });
    ringShown = { layout, ring };
    dirty = true;
  });
}

/** The quick-play object-ball line (a fixed 35 cm), for a guide drawn as a shape. */
function defaultObject(g: NonNullable<ReturnType<typeof computeGuide>>): { x: number; y: number }[] {
  if (!g.object) return [];
  const { from, dir } = g.object;
  return [from, { x: from.x + dir.x * 0.35, y: from.y + dir.y * 0.35 }];
}

/** Your career ratings for this shot: in a career match on your turn, or a training session. */
function careerTuning(): ShotTuning | null {
  if (challenge?.training)
    return shotTuning(career.player, challenge.spec.table, shotSituation(), kitBonus(career));
  if (!match?.config.career || aiTurn()) return null;
  return shotTuning(career.player, match.config.game, shotSituation(), kitBonus(career));
}

/** The table as the players see it, for choosing the bridge (set in placePlayers). */
let tableFrame: TableFrame | null = null;
/** The bridge the last shot situation found: by hand, the rest or the spider (for the shot tag). */
let restTool: 'hand' | 'rest' | 'spider' = 'hand';

/**
 * What kind of shot this is, for the career guide: a money ball (Composure), the cue ball on the
 * cushion or the cue raised over the rail or a ball (Cushion craft), or the rest or spider (Rest
 * play).
 */
function shotSituation(): ShotSituation {
  const cue = cueBall();
  if (!cue || cue.state === 'pocketed') return {};
  const R = cue.radius;
  const hl = game.table.playfield.length / 2;
  const hw = game.table.playfield.width / 2;
  // Within half a ball of the cushion nose.
  const onCushion = Math.abs(cue.pos.x) > hl - 1.5 * R || Math.abs(cue.pos.y) > hw - 1.5 * R;
  const cleared = withClearance(shot);
  // The butt forced up by the rail or a ball (not a jump or massé you chose).
  const raised =
    cleared.elevation > shot.elevation + (3 * Math.PI) / 180 && cleared.elevation > (8 * Math.PI) / 180;
  const others = balls
    .filter((b) => b !== cue && b.state !== 'pocketed')
    .map((b) => ({ x: b.pos.x, y: b.pos.y }));
  restTool = tableFrame
    ? chooseTool({ ball: { x: cue.pos.x, y: cue.pos.y }, R, shot: cleared, gap: 0.015, others }, tableFrame)
        .tool
    : 'hand';
  const rest = restTool !== 'hand';
  // A training drill sets its own pressure; a career match has the score's.
  const drill = challenge?.training ? challenge.spec.pressure : undefined;
  const pr = drill
    ? { pressure: drill.level, kind: drill.kind }
    : match?.config.career
      ? careerPressure()
      : null;
  return {
    pressure: pr?.pressure ?? 0,
    ...(pr?.kind ? { pressureKind: pr.kind } : {}),
    cushion: onCushion || raised,
    rest,
  };
}

/** The tag for an awkward shot, in a word: "rest", "spider", "cushion" (null for none). */
function shotBadge(sit: ShotSituation): string | null {
  const kinds = [sit.rest ? (restTool === 'spider' ? 'spider' : 'rest') : '', sit.cushion ? 'cushion' : ''];
  return kinds.filter(Boolean).join(' · ') || null;
}

/** The ball and the score as `seat` has them, for how much rides on the shot. */
function pressureInput(m: Match, seat: number): PressureInput {
  const fp = m.framePoints;
  const target = (m.ruleOptions as { target?: number } | null)?.target;
  return {
    game: m.config.game,
    targets: m.turn.targets,
    onTable: balls.filter((b) => b.state !== 'pocketed' && b.id !== 'cue').map((b) => b.id),
    // Yours first: the shooter's, for the computer.
    score: seat ? [m.score[1], m.score[0]] : m.score,
    raceTo: m.config.raceTo,
    points: fp && seat ? [fp.points[1], fp.points[0]] : fp?.points,
    remaining: fp?.remaining,
    target,
  };
}

/**
 * The pressure on your shot in a career match: the ball and the score, times the event's stakes,
 * and why, in words.
 */
function careerPressure(seat = 0): { pressure: number; kind: string } | null {
  const m = match;
  const c = m?.config.career;
  const e = c && careerEvent(c.event);
  if (!m || !c || !e || m.rackResult || m.winner !== null) return null;
  const input = pressureInput(m, seat);
  const p = situation(input);
  // Majors and the Tour Finals add a little of their own.
  const big = isTourEvent(e) && (e.kind === 'major' || e.kind === 'finals') ? 0.15 : 0;
  return {
    pressure: p * Math.min(1, stakes(e.tier, e.raceTo.length - c.round) + big),
    kind: pressureKind(input),
  };
}

/** The kind of shot you just played, for XP. */
let strikeSituation: ShotSituation = {};
/** Pressure (as felt) on the shot just played, for Nerve XP. */
let strikeFelt = 0;
/** You were snookered on the shot just played. */
let strikeSnookered = false;

/** The balls on the table, where they stand. */
const spots = (): Spot[] =>
  balls.filter((b) => b.state !== 'pocketed').map((b) => ({ id: b.id, x: b.pos.x, y: b.pos.y }));

/** Is the cue ball snookered on the balls given (pool and snooker; not carom games)? */
function snookeredNow(cue: string, targets: readonly string[]): boolean {
  if (match && CAROM_GAMES.has(match.config.game)) return false;
  const r = balls.find((b) => b.id === cue)?.radius ?? game.table.balls.cue.radius;
  return snookered(spots(), cue, targets, r);
}

/** Takes a shot exactly as given (used by the player's stroke and by the AI). */
function strike(input: ShotInput, declaration: ShotDeclaration, pullVisual: number): void {
  // The cue can't pass through the rail or a ball: it is raised until it clears them.
  input = withClearance(input);
  decl = declaration;
  hud.setPlacingAllowed(!match && !lagging);
  placing = false;
  hud.setPlacing(false);
  shot = { ...input };
  const before = balls.map(cloneBall);
  phase = 'striking';
  strikeT = 0;
  pull = pullVisual;
  pending = null;
  hud.setBusy(true);
  const s = structuredClone(shot);
  const shooter = activePlayer();
  void sim.run(simTable, before, s).then((r) => {
    pending = r;
    last = { before, shot: s, result: r.result, shooter };
    if (match && !match.isAi(shooter)) lastMine = last;
  });
  dirty = true;
}

/** The shot with the butt raised as far as the cushion, rail and other balls force it. */
function withClearance(s: ShotInput): ShotInput {
  return { ...s, elevation: cueClearElevation(game.table, balls, s) };
}

/** The room's spectators, and what they will do in the shot being played. */
const crowd = new Crowd();
let crowdCues: Reaction[] = [];
const STILL: CrowdPose = { clap: 0, rise: 0, gasp: 0 };
/** Games where the cue ball going in off another ball scores. */
const IN_OFF_GAMES = new Set(['billiards', 'cowboy', 'slosh', 'pyramid']);

/** Works out how the crowd takes the shot about to be played. They don't watch practice. */
function crowdShot(result: ShotResult): Reaction[] {
  if (!last || lagging || tutorial || !(match || viewer || challenge || killer)) return [];
  // A replay is judged already; the match has moved on from it.
  const seen = replaying ? viewer?.reel.shots[viewer.i] : undefined;
  if (seen?.fouls.length) return [];
  const live = match && !replaying ? match : null;
  return shotReactions({
    before: last.before,
    events: result.events,
    cue: last.shot.ball,
    targets: live?.turn.targets ?? [],
    isBreak: seen?.isBreak ?? live?.turn.isBreak ?? false,
    stakes: live ? situation(pressureInput(live, live.turn.player)) : 0,
    pockets: game.table.pockets.map((p) => ({ id: p.id, ...p.position })),
    length: game.table.playfield.length,
    inOffs: IN_OFF_GAMES.has(game.id),
  });
}

/** The crowd once a match shot is judged: the frame, the match, a big break. */
function crowdAfter(m: Match, shooter: number, fouled: boolean): void {
  const run = visitTotals(m.record, shooter).at(-1) ?? 0;
  const scored = m.record.racks.flatMap((r) => r.shots).at(-1)?.scored ?? 0;
  const r = endReaction({
    frameWon: m.rackResult !== null || m.winner !== null,
    matchWon: m.winner !== null,
    foul: fouled,
    ...(POINTS_GAMES.has(m.config.game) ? { run: [run - scored, run] as const } : {}),
  });
  if (r) crowd.react(r);
}

function startPlayback(): void {
  if (!pending) return;
  playing = pending.result;
  playT = 0;
  crowdCues = crowdShot(playing);
  shotCues = cuesFor(playing.events, hasNets(game.table.id));
  sound.useSet(soundSet(game.table.id));
  // Just before the strike (t = 0), so it is due on the first frame and isn't taken for a jump.
  heardTo = -1e-3;
  phase = 'playing';
  cueView.group.visible = false;
  // Reduced motion: the camera stays where it is, replays included.
  const camMode: ShotCameraMode = calm
    ? 'stay'
    : viewer && replayCam !== 'top'
      ? replayCam
      : replaying
        ? 'cinematic'
        : shotCamMode;
  rig.overview = camMode === 'overview' && rig.mode === 'aim';
  shotCam = rig.mode === 'aim' ? new ShotCamera(playing, game.table, camMode, shot.aim) : null;
  if (haptics) navigator.vibrate?.(12);
}

/** A potted ball takes this long to drop and settle in the pocket. */
const POT_SETTLE = 0.8;

/** The shot is over when every ball is at rest, including balls still dropping into a pocket. */
function playbackEnd(result: ShotResult): number {
  let lastPot = -Infinity;
  for (const e of result.events) if (e.type === 'pocket') lastPot = Math.max(lastPot, e.t);
  return Math.max(result.duration, lastPot + POT_SETTLE);
}

/** Every shot starts from a centre-ball hit with a level cue. */
function resetSpin(): void {
  shot = { ...shot, tip: { a: 0, b: 0 }, elevation: 0 };
  hud.showSpin(shot.tip, 0);
}

function endPlayback(): void {
  if (!playing) return;
  const result = playing;
  resetSpin();
  const wasReplay = replaying;
  if (replaying || match) {
    if (match && !replaying && last) {
      const judged = match.judge(decl, last.before, result, last.shot);
      crowdAfter(match, last.shooter, judged.fouls.length > 0);
      if (aiIntended && match.isAi(last.shooter)) {
        // Remember an escape that missed, in case the balls are put back.
        if (judged.fouls.some((f) => f.code === 'no-contact' || f.code === 'wrong-ball-first')) {
          if (failedEscapes.size > 40) failedEscapes.clear();
          const tried = failedEscapes.get(aiIntended.key) ?? [];
          failedEscapes.set(aiIntended.key, [...tried, aiIntended.shot]);
        }
      }
      aiIntended = null;
      if (match.config.career && last.shooter === 0) {
        const rec = match.record.racks.flatMap((r) => r.shots).at(-1);
        if (rec && rec.player === 0) {
          const xpBefore = careerXp;
          careerXp = sumXp(careerXp, shotXp(rec, result.events, strikeSituation));
          // Escapes, combinations, plants, cannons and snookers left: XP on top.
          const t = match.turn;
          const after = result.final.filter((b) => b.state !== 'pocketed');
          const leftSnookered =
            t.player === 1 &&
            t.ballInHand === 'none' &&
            !t.cueBallChoices &&
            !CAROM_GAMES.has(match.config.game) &&
            snookered(
              after.map((b) => ({ id: b.id, x: b.pos.x, y: b.pos.y })),
              t.cueBall ?? 'cue',
              t.targets,
              game.table.balls.cue.radius,
            );
          const feats = shotFeats(rec, result.events, {
            snookeredBefore: strikeSnookered,
            leftSnookered,
            R: game.table.balls.cue.radius,
            terms: termsFor(match.config.game),
            pockets: game.table.pockets.map((p) => ({ id: p.id, ...p.position })),
          });
          careerXp = sumXp(careerXp, feats.xp);
          rackFeats.push(...feats.names);
          // Pots in a row this visit: Position, from the second one on.
          if (rec.potted.length && !rec.fouls.length) {
            const shots = match.record.racks.find((r) => r.shots.includes(rec))?.shots ?? [];
            let run = 0;
            for (let i = shots.length - 1; i >= 0; i--) {
              const s = shots[i]!;
              if (s.player !== 0 || s.isBreak || s.fouls.length || !s.potted.length) break;
              run++;
            }
            const gain = runXp(run);
            if (gain) careerXp = sumXp(careerXp, { position: gain });
          }
          // A hard ball potted, cleanly, trains the skill for that kind of shot.
          if (rec.potted.length && !rec.fouls.length) {
            if (strikeFelt >= PRESSURE_BALL)
              careerXp = sumXp(careerXp, { nerve: Math.round(6 + 20 * strikeFelt) });
            if (strikeSituation.rest) careerXp = sumXp(careerXp, { rest: 6 });
            if (strikeSituation.cushion) careerXp = sumXp(careerXp, { cushion: 5 });
          }
          // Not on the shot that ends a rack: its sheet has the rack's (or the match's) XP.
          if (!match.rackResult)
            matchHud.showXp([...featItems(feats.names), ...shotGains(career, xpBefore, careerXp)]);
        }
      }
      saveMatch();
    }
    replaying = false;
    replayShooter = null;
    balls = match ? match.balls.map(cloneBall) : result.final.map(cloneBall);
    if (match?.reracked) ballsView.setBalls(balls);
    else {
      ballsView.commit(result);
      ballsView.showState(balls);
    }
    playing = null;
    phase = 'aim';
    rig.overview = false;
    rig.shotView = null;
    shotCam = null;
    cueView.group.visible = true;
    hud.setBusy(aiBusy);
    syncCanReplay();
    if (match) syncTurn();
    if (viewer) afterViewedShot();
    // A challenge's result sheet comes back after watching the shot again.
    if (wasReplay && challenge?.sheet) challenge.sheet();
    dirty = true;
    return;
  }
  balls = result.final.map(cloneBall);
  const miscue = result.events.some((e) => e.type === 'strike' && e.miscue);
  const potted = result.events
    .filter((e) => e.type === 'pocket')
    .map((e) => (e.type === 'pocket' ? e.ball : ''));
  const cue = cueBall();
  ballsView.commit(result);
  // In a challenge a scratch ends the attempt; the table is set up again instead.
  if (cue && cue.state === 'pocketed' && !challenge && !tutorial && !lagging) respawnCue(cue);
  ballsView.showState(balls);
  playing = null;
  phase = 'aim';
  rig.overview = false;
  rig.shotView = null;
  shotCam = null;
  cueView.group.visible = true;
  hud.setBusy(false);
  const ms = pending?.ms;
  status(
    [
      miscue ? 'MISCUE' : '',
      potted.length ? `potted ${potted.join(', ')}` : 'no pot',
      ms !== undefined ? `sim ${ms.toFixed(0)} ms` : '',
    ]
      .filter(Boolean)
      .join(' · '),
  );
  if (challenge) challengeShot(result);
  if (killer) killerShot(result);
  if (lagging) afterLag(result);
  teach({ type: 'settled', potted: potted.includes('1') });
  dirty = true;
}

/** Escapes the computer tried and missed with, by position: after "replace the balls" it tries another. */
const failedEscapes = new Map<string, ShotInput[]>();
/** The computer's shot in play: what it meant to play, from which position. */
let aiIntended: { key: string; shot: ShotInput } | null = null;

const positionKey = (bs: readonly BallState[]): string =>
  bs
    .filter((b) => b.state !== 'pocketed')
    .map((b) => `${b.id}:${b.pos.x.toFixed(3)},${b.pos.y.toFixed(3)}`)
    .sort()
    .join('|');

/** How much a career match matters to the computer: 0 small events, 1 ranking events, 2 majors. */
function aiStakes(m: Match): number {
  const id = m.config.career?.event;
  const e = id ? careerEvent(id) : undefined;
  if (!e) return 0;
  const kind = (e as { kind?: string }).kind;
  if (kind === 'major' || kind === 'finals') return 2;
  return kind === 'ranking' || e.tier >= 3 ? 1 : 0;
}

/** A computer snooker player who needs more snookers than it will play on for gives the frame up. */
function aiConcedes(m: Match): boolean {
  if (m.config.game !== 'snooker' || m.config.drill || m.rackResult) return false;
  const level = m.config.ai ?? 3;
  return shouldConcedeSnooker(m.state as SnookerState, balls, m.turn.player, snookerGrit(level, aiStakes(m)));
}

/** Lets the computer take its turn: answer a decision, or think, place the cue ball and play. */
function maybeAiTurn(): void {
  if (!match || aiBusy || phase !== 'aim' || !aiTurn() || awayTurn(match)) return;
  const m = match;
  const t = m.turn;
  const id = ++aiTurnId;
  // The table was reset (new match, practice, home) since this turn began.
  const stale = () => id !== aiTurnId || match !== m;
  aiBusy = true;
  aiLinedUp = false;
  hud.setBusy(true);
  syncCanReplay();
  placing = false;
  hud.setPlacing(false);
  const input = {
    game: m.config.game,
    options: m.ruleOptions,
    state: m.state,
    turn: t,
    balls: balls.map(cloneBall),
    me: t.player,
    level: m.config.ai ?? 3,
    seed: (Math.random() * 2 ** 31) | 0,
    simTable,
    budgetMs: thinkMs(m.config.ai ?? 3),
    attack: m.config.aiAttack ?? 0,
    ...(m.config.aiTraits ? { traits: m.config.aiTraits } : {}),
    pressure: careerPressure(t.player)?.pressure ?? 0,
    failed: failedEscapes.get(positionKey(balls)) ?? [],
  };
  const key = positionKey(balls);
  if (t.decision) {
    const choice = chooseDecision({
      ruleset: m.ruleset,
      options: m.ruleOptions,
      state: m.state,
      turn: t,
      balls,
      me: t.player,
      level: input.level,
      seed: input.seed,
    });
    const label = t.decision.choices.find((c) => c.id === choice)?.label ?? choice;
    const decide = () => {
      if (stale()) return;
      // Wait for the player to finish watching their shot again.
      if (replaying) {
        window.setTimeout(decide, 200);
        return;
      }
      aiBusy = false;
      syncCanReplay();
      m.decide(choice);
      balls = m.balls.map(cloneBall);
      if (m.reracked) ballsView.setBalls(balls);
      else ballsView.showState(balls);
      hud.setBusy(false);
      syncTurn();
    };
    // The ruling that led to the decision (a foul, say) stays up long enough to read first.
    window.setTimeout(() => {
      if (stale()) return;
      matchHud.say(m.config.players[t.player]!, 2600, m.names(label));
      window.setTimeout(decide, 1100);
    }, matchHud.reading);
    return;
  }
  if (aiConcedes(m)) {
    status(`${m.config.players[t.player]} needs too many snookers…`);
    window.setTimeout(() => {
      if (stale()) return;
      aiBusy = false;
      hud.setBusy(false);
      syncCanReplay();
      m.concede();
      saveMatch();
      syncTurn();
    }, 1500);
    return;
  }
  status(`${m.config.players[t.player]} is thinking…`);
  const started = performance.now();
  void aiClient.choose(input).then(({ ai }) => {
    if (stale()) return;
    if (phase !== 'aim' && !replaying) {
      aiBusy = false;
      hud.setBusy(false);
      syncCanReplay();
      return;
    }
    // Show the decision for a moment: place the cue ball, line up, then strike.
    const wait = Math.max(0, 700 - (performance.now() - started));
    const lineUp = () => {
      if (stale()) return;
      // Wait for the player to finish watching their shot again.
      if (replaying || phase !== 'aim') {
        window.setTimeout(lineUp, 200);
        return;
      }
      aiLinedUp = true;
      syncCanReplay();
      aiIntended = { key, shot: ai.intended };
      chooseCueBall(ai.shot.ball);
      if (ai.place) placeCue(ai.place, true);
      shot = { ...ai.shot };
      hud.showSpin(ai.shot.tip, (ai.shot.elevation * 180) / Math.PI);
      rig.followAimInstantly();
      status(`${m.config.players[t.player]}: ${ai.label}`);
      dirty = true;
      // Strike once the player has walked round and got down on the shot.
      const started = performance.now();
      const go = () => {
        if (stale()) return;
        const p = players[t.player];
        if (p && showPlayer && (p.busy || !p.isDown) && performance.now() - started < 4000) {
          window.setTimeout(go, 100);
          return;
        }
        aiBusy = false;
        aiLinedUp = false;
        syncCanReplay();
        strike(ai.shot, ai.decl, 0.5);
      };
      window.setTimeout(go, 900);
    };
    window.setTimeout(lineUp, wait);
  });
}

/** Puts a potted cue ball back at its starting spot (nudged clear of other balls). Rules come in M3. */
function respawnCue(cue: BallState): void {
  cue.state = 'stationary';
  delete cue.pocket;
  cue.vel = { x: 0, y: 0 };
  cue.spin = { x: 0, y: 0, z: 0 };
  for (let k = 0; k < 40; k++) {
    const p = { x: cueStart.x, y: cueStart.y + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * cue.radius * 2.2 };
    if (canPlace(cue, p)) {
      cue.pos = p;
      return;
    }
  }
}

function canPlace(cue: BallState, p: { x: number; y: number }): boolean {
  if (match) return canPlaceCueBall(match.table, balls, match.turn.ballInHand, p, cue.id);
  const hl = game.table.playfield.length / 2 - cue.radius;
  const hw = game.table.playfield.width / 2 - cue.radius;
  if (Math.abs(p.x) > hl || Math.abs(p.y) > hw) return false;
  return balls.every(
    (b) =>
      b === cue ||
      b.state === 'pocketed' ||
      Math.hypot(b.pos.x - p.x, b.pos.y - p.y) >= b.radius + cue.radius,
  );
}

function replay(): void {
  if (viewer) {
    viewShot(viewer.i, true);
    return;
  }
  // During the computer's turn (while it thinks) the player can watch their own last shot.
  const duringAi = aiBusy && aiTurn();
  if (duringAi && (aiLinedUp || replaying)) return;
  // In a match: every shot so far, to step through, starting with the latest.
  if (match && !challenge) {
    watchMatch(match);
    return;
  }
  const src = duringAi ? lastMine : last;
  if (!src || phase !== 'aim') return;
  balls = src.before.map(cloneBall);
  ballsView.showState(balls);
  shot = structuredClone(src.shot);
  pending = { result: src.result, ms: 0 };
  replaying = true;
  syncCanReplay();
  hud.setBusy(true);
  // The shooter takes the shot again: down on it for a moment, then the stroke.
  replayShooter = src.shooter;
  phase = 'striking';
  strikeT = -REPLAY_PREROLL;
  pull = 0.5;
  cueView.group.visible = true;
  placePlayers();
  dirty = true;
}

/** Keeps Replay usable while the computer thinks, when there is a shot of the player's to watch. */
function syncCanReplay(): void {
  hud.setReplayWhileBusy(aiBusy && !aiLinedUp && !replaying && lastMine !== null && aiTurn());
}

/** Undo is offered only where it can be used: practice, with a shot to take back. */
function syncUndo(): void {
  hud.setUndoAvailable(!match && !challenge && !killer && !lagging && !viewer && !tutorial && last !== null);
}

/** Leaves the table to watch the match's shots, from the latest; "Back to game" returns to it. */
function watchMatch(m: Match): void {
  if (phase !== 'aim' || m.rackResult) return;
  const reel = reelOfMatch(m.record);
  if (!reel.shots.length) {
    matchHud.say('No shots to watch yet.', 2600, 'No replay');
    return;
  }
  saveMatch();
  watch(reel, false, reel.shots.length - 1, {
    snap: m.snapshot(),
    camera: rig.mode,
    xp: careerXp,
    rackXp: rackXpStart,
    feats: [...rackFeats],
  });
}

/** Back to the match left to watch its shots, as it was. */
function backToMatch(): void {
  const p = pausedMatch;
  if (!p) return;
  const m = Match.restore(p.snap);
  // The table is as it was: nothing new to announce.
  m.notable = false;
  careerXp = p.xp;
  rackXpStart = p.rackXp;
  rackFeats = p.feats;
  openMatch(m);
  cueView.group.visible = true;
  rig.overview = false;
  if (!placing && p.camera !== rig.mode) {
    rig.setMode(p.camera);
    hud.setCamera(p.camera);
  }
  status(`${m.config.players[m.turn.player]} to play`);
}

function undo(): void {
  if (viewer) return;
  if (challenge) {
    matchHud.say('Not in a challenge: that would be too easy.', 2600, 'No undo');
    return;
  }
  if (match) {
    matchHud.say('Undo is only available in practice.', 2600, 'No undo');
    return;
  }
  if (killer || !last || phase !== 'aim') return;
  balls = last.before.map(cloneBall);
  shot = structuredClone(last.shot);
  ballsView.showState(balls);
  rig.snap();
  status('shot undone');
  dirty = true;
}

// ---------------------------------------------------------------------------------------------
// HUD

const hud = new Hud({
  onCamera: (mode: CameraMode) => {
    teach({ type: 'camera' });
    rig.setMode(mode);
    hud.setCamera(mode);
    dirty = true;
  },
  onPull: (p) => {
    const starting = p !== null && !stroking;
    pull = p ?? 0;
    stroking = p !== null;
    // Whatever the table was doing (a drag, a pending tap) stops when the stroke starts.
    if (stroking) {
      topGesture = null;
      for (const id of pointers.keys()) ignored.add(id);
    }
    if (starting) undoStrayAim();
    dirty = true;
  },
  onShoot: (p) => {
    stroking = false;
    shoot(p);
  },
  onFineStart: () => {
    topGesture = null;
    for (const id of pointers.keys()) ignored.add(id);
    undoStrayAim();
  },
  onFineAim: (dx) => {
    shot.aim -= dx * 0.00012;
    teach({ type: 'aim', amount: dx * 0.00012 });
    rig.followAimInstantly();
    dirty = true;
  },
  onTip: (a, b) => {
    shot.tip = { a, b };
    if (a || b) teach({ type: 'spin' });
    dirty = true;
  },
  onElevation: (deg) => {
    shot.elevation = (deg * Math.PI) / 180;
    dirty = true;
  },
  onPlaceToggle: (on) => {
    if (challenge) {
      hud.setPlacing(false);
      matchHud.say('The balls stay where they are in a challenge.', 2600, 'No moving');
      return;
    }
    if ((match && match.turn.ballInHand === 'none') || (killer && !killer.inHand)) {
      hud.setPlacing(false);
      matchHud.say('You can only move the cue ball when you have ball in hand.', 3000, 'No ball in hand');
      return;
    }
    placing = on;
    if (on && rig.mode === 'aim') {
      rig.setMode('top');
      hud.setCamera('top');
    }
    dirty = true;
  },
  onReplay: replay,
  onUndo: undo,
  onMenu: () => {
    hud.closeSheets();
    menu.open('pause', {
      inMatch: match !== null,
      canSave: last !== null && !viewer,
      career: !!match?.config.career,
    });
  },
});
app.append(loupe.el, hud.root);

const matchHud: MatchHud = new MatchHud({
  onPushOut: () => undefined,
  onCall: (c) => {
    manualCall = c;
    dirty = true;
  },
  onDecision: (choice) => {
    if (!match) return;
    if (choice === SEND_TABLE) {
      sendTable(match);
      return;
    }
    match.decide(choice);
    balls = match.balls.map(cloneBall);
    if (match.reracked) ballsView.setBalls(balls);
    else ballsView.showState(balls);
    syncTurn();
  },
  onNextRack: () => {
    if (!match) return;
    matchHud.showResult(null);
    match.startRack();
    loadRack();
  },
  onNewMatch: () => {
    if (match?.config.career) menu.open('event');
    else if (match?.config.link) sendTable(match);
    else if (killer) startKiller(killer.config);
    else if (challenge?.training) {
      endChallenge();
      quitToHome();
      menu.open('career');
    } else if (challenge) startChallenge(challenge.next ?? challenge.spec, undefined, challenge.daily);
    else if (match?.config.drill) startMatch(match.config);
    else menu.open('play');
  },
  onAlt: () => {
    if (challenge) startChallenge(challenge.spec);
    else if (match) startMatch(match.config);
  },
  onWatch: () => {
    if (challenge || killer) {
      matchHud.showResult(null);
      replay();
      return;
    }
    if (!match) return;
    // The match is kept as it was saved: watching leaves it.
    saveMatch();
    watch(reelOfRack(match.record, match.rack - 1), true);
  },
  onHome: () => {
    quitToHome();
    menu.open('home');
  },
});
app.append(matchHud.root);
const killerBoard = new KillerBoard();

// ---------------------------------------------------------------------------------------------
// Menus

/** Camera mode to go back to when the menu closes. */
let playCamera: CameraMode = 'aim';
const menu: Menu = new Menu(
  {
    onStart: startMatch,
    onPractice: (id) => setGame(GAMES.find((g) => g.id === id) ?? GAMES[0]!),
    onRestart: () =>
      match
        ? startMatch(match.config)
        : lagging
          ? startMatch(lagging.config, lagging.cloth)
          : killer
            ? startKiller(killer.config)
            : rerack(),
    onConcede: () => {
      if (!match || phase !== 'aim') return;
      // Against the computer it's you giving up, whoever is at the table; between two people on
      // one device, the player at the table.
      const human = [0, 1].filter((p) => !match!.isAi(p));
      match.concede(match.config.link?.seat ?? (human.length === 1 ? human[0] : match.turn.player));
      // The computer may be mid-thought: its shot is for a frame that's over.
      aiTurnId++;
      aiBusy = false;
      aiLinedUp = false;
      hud.setBusy(false);
      syncCanReplay();
      saveMatch();
      syncTurn();
    },
    onQuit: quitToHome,
    onRoom: (id) => {
      practiceRoomId = id;
      // The practice room: change it now if it's practice (or a drill) on the table.
      if (!match || match.config.drill) setRoom(practiceRoom());
    },
    onClothSpeed: (speed) => {
      clothSpeed = speed;
      // A match keeps the table it started on (the career's is the venue's, not yours to change).
      if (!match) simTable = withClothSpeed(game.table, speed);
      try {
        localStorage.setItem('cuesports.clothSpeed', speed);
      } catch {
        // Not persisted; fine for this session.
      }
    },
    onOption: (name, on) => {
      if (name === 'guide') showGuide = on;
      else if (name === 'squirt') guideSquirt = on;
      else if (name === 'cushionLine') cushionLine = on;
      else if (name === 'labels') ballsView.setLabels(on);
      else if (name === 'haptics') haptics = on;
      else if (name === 'calm') calm = on;
      else if (name === 'loupe') loupeOn = on;
      else if (name === 'lefty') setLefty(on);
      else showPlayer = on;
      dirty = true;
    },
    onShotCamera: (mode) => (shotCamMode = mode),
    onDrill: (id) => startDrill(id),
    profile: () => profile,
    onProfile: (p) => applyProfile(p),
    onPreview: (on) => setPreview(on),
    sound: () => loadSound(),
    onSound: (s) => {
      sound.set(s);
      try {
        localStorage.setItem(SOUND_KEY, JSON.stringify(s));
      } catch {
        // Not kept; fine for this session.
      }
    },
    career: () => career,
    onCareerEnter: (id, booked) => {
      const e = careerEvent(id);
      if (!e || !eligibility(career, e, booked).ok) return;
      career = enterEvent(career, e, (Math.random() * 1e9) | 0, booked);
      saveCareer(career);
    },
    onCareerUpdate: (s) => {
      career = s;
      saveCareer(career);
    },
    onCareerPlay: () => {
      if (!resumeMatch('career')) startCareerMatch();
    },
    resumable: (slot) => {
      const s = savedMatch(slot);
      if (!s) return null;
      const { config, score, turn } = s.match;
      return { config, score, myTurn: !config.link || turn.player === config.link.seat };
    },
    onResume: (slot) => {
      if (!resumeMatch(slot)) menu.open('home');
    },
    onTutorial: () => startTutorial(),
    onCareerTrain: (id) => {
      const t = TRAINING.find((x) => x.id === id);
      // A new layout each week, harder the better you are at what the drill trains.
      const spec = t && weeklyDrill(t, career);
      if (t && spec && career.trainingReady) startChallenge(spec, t);
    },
    onDaily: () => {
      const day = dayKey();
      startChallenge(dailyChallenge(day).spec, undefined, day);
    },
    onKiller: (c) => startKiller(c),
    onShareHighlight: (hl) => shareShot(hl),
    onChallenge: (id) => {
      const spec = CHALLENGES.find((c) => c.id === id);
      if (spec) startChallenge(spec);
    },
    saved: async () => {
      const st = await store;
      const [matches, highlights] = await Promise.all([st.matches(), st.highlights()]);
      return { matches, highlights };
    },
    onWatch: (reel) => watch(reel),
    onDeleteHighlight: async (id) => (await store).deleteHighlight(id),
    onSaveHighlight: saveHighlight,
    onStroke: (mode) => hud.setStrokeMode(mode),
    onVisible: (open) => {
      app.classList.toggle('menu-open', open);
      if (open) {
        if (rig.mode !== 'free' || !rig.orbit.autoRotate) playCamera = rig.mode;
        // Attract mode: a slow orbit around the table behind the menu.
        const L = game.table.playfield.length;
        rig.setMode('free');
        rig.persp.position.set(L * 0.55, L * 0.42, L * 0.55);
        rig.orbit.target.set(0, 0, 0);
        rig.orbit.enabled = false;
        rig.orbit.autoRotate = !calm;
        rig.orbit.autoRotateSpeed = 0.35;
      } else {
        rig.orbit.autoRotate = false;
        // Watching saved shots: the replay bar's camera, not the one used to play.
        rig.setMode(viewer ? (replayCam === 'top' ? 'top' : 'aim') : playCamera);
        hud.setCamera(playCamera);
        rig.snap();
      }
      dirty = true;
    },
  },
  GAMES.map((g) => ({ id: g.id, label: g.label })),
  clothSpeed,
);
practiceRoomId = menu.settings.room;
showGuide = menu.settings.guide;
guideSquirt = menu.settings.squirt;
cushionLine = menu.settings.cushionLine;
loupeOn = menu.settings.loupe;
setLefty(menu.settings.lefty);
shotCamMode = menu.settings.shotCam;
showPlayer = menu.settings.player;
ballsView.setLabels(menu.settings.labels);
haptics = menu.settings.haptics;
calm = menu.settings.calm;
hud.setStrokeMode(menu.settings.stroke);
app.append(menu.root);

// ---------------------------------------------------------------------------------------------
// The player's profile (customiser)

/** Cloth colour for a table, from the profile. */
function clothFor(t: TableSpec): string {
  // Carom tables: the classic tournament blue.
  if (t.pockets.length === 0) return '#2b5fa6';
  // Russian Pyramid and Chinese 8-ball: green.
  if (t.id.startsWith('pyramid') || t.id.startsWith('chinese')) return '#1f6a3c';
  return t.id.startsWith('snooker')
    ? profile.cloth.snooker
    : t.id.startsWith('english')
      ? profile.cloth.english
      : profile.cloth.pool;
}

/** Where player 1 stands for the customiser: just past the bottom end, under the table lights. */
function previewSpot(): { x: number; y: number } {
  return { x: -(game.table.playfield.length / 2 + 0.5), y: 0 };
}

function aimPreview(): void {
  const s = previewSpot();
  rig.setMode('free');
  rig.orbit.target.copy(toWorld(s.x, s.y, 0.95));
  // Further back on a phone: the whole figure has to fit above the panel.
  const k = app.clientWidth > 520 ? 1 : 1.45;
  rig.persp.position.copy(toWorld(s.x + 3.0 * k, s.y - 1.2 * k, 1.35));
  rig.orbit.enabled = false;
  rig.orbit.autoRotate = !calm;
  rig.orbit.autoRotateSpeed = 1.6;
  framePreview();
}

/**
 * Shifts the picture so the player sits in the space the customiser leaves: to the right of the
 * panel on a wide screen, above it on a phone.
 */
function framePreview(): void {
  const w = app.clientWidth;
  const h = app.clientHeight;
  if (!previewing) {
    rig.persp.clearViewOffset();
    return;
  }
  const sub = menu.root.querySelector('.sub');
  if (!sub) return;
  const panel = appRect(sub);
  if (w > 520) {
    // The middle of the space right of the panel, compared with the middle of the screen.
    const dx = (panel.right + w) / 2 - w / 2;
    rig.persp.setViewOffset(w, h, -dx, 0, w, h);
  } else {
    const dy = panel.top / 2 - h / 2;
    rig.persp.setViewOffset(w, h, 0, -dy, w, h);
  }
}

function setPreview(on: boolean): void {
  if (previewing === on) return;
  previewing = on;
  if (on) {
    players[0]?.place({ kind: 'watch', at: previewSpot() });
    // After the panel is laid out, so the picture can be framed beside it.
    requestAnimationFrame(aimPreview);
  } else {
    framePreview();
    // Back to the slow orbit round the table behind the menus.
    const L = game.table.playfield.length;
    rig.persp.position.set(L * 0.55, L * 0.42, L * 0.55);
    rig.orbit.target.set(0, 0, 0);
    rig.orbit.autoRotateSpeed = 0.35;
    placePlayers();
  }
  dirty = true;
}

/** A change from the customiser: save it and show it straight away. */
function applyProfile(p: Profile): void {
  const before = clothFor(game.table);
  profile = p;
  const clothChanged = clothFor(game.table) !== before;
  saveProfile(p);
  cueView.setStyle(p.cue);
  if (clothChanged) setTable(game);
  else buildPlayers();
  if (previewing) players[0]?.place({ kind: 'watch', at: previewSpot() });
  ballsView.showState(balls);
  dirty = true;
}

// ---------------------------------------------------------------------------------------------
// Sound

const SOUND_KEY = 'cuesports.sound';
const sound = new Sound(loadSound());
/** The shot's sounds, and how far into it they have been played. */
let shotCues: SoundCue[] = [];
let heardTo = 0;

function loadSound(): SoundSettings {
  try {
    return {
      ...DEFAULT_SOUND,
      ...(JSON.parse(localStorage.getItem(SOUND_KEY) ?? '{}') as Partial<SoundSettings>),
    };
  } catch {
    return { ...DEFAULT_SOUND };
  }
}

// Browsers only start audio from a gesture: the first touch, click or key.
for (const type of ['pointerdown', 'keydown'] as const)
  window.addEventListener(type, () => sound.unlock(), { capture: true, passive: true });
// Go quiet when the app is minimised, the screen locks or another tab takes over; mobile
// browsers otherwise keep the music playing in the background.
document.addEventListener('visibilitychange', () => sound.setHidden(document.hidden));
window.addEventListener('pagehide', () => sound.setHidden(true));
window.addEventListener('pageshow', () => sound.setHidden(document.hidden));

// ---------------------------------------------------------------------------------------------
// Career

let career: CareerState = loadCareer();
/** Matches whose result has gone into the career already (a result sheet can be shown twice). */
const careerRecorded = new WeakSet<Match>();

/** XP your shots have earned in the career match being played. */
let careerXp: Partial<Ratings> = {};
/** Career XP so far at the start of this rack, for the rack's sheet. */
let rackXpStart: Partial<Ratings> = {};
/** The rack's fancy shots so far ("Plant!"), for its sheet. */
let rackFeats: string[] = [];

/** Fancy shots as chips, for the XP pop and the rack sheet. */

const featItems = (names: readonly string[]): GainItem[] =>
  names.map((label) => ({ label, value: '', kind: 'feat' }));

/** Racks you won from hill-hill: the deciders. */
function decidersWon(m: Match): number {
  const score = [0, 0];
  let n = 0;
  const need = m.config.raceTo;
  for (const r of m.record.racks) {
    if (r.winner === null) continue;
    if (r.winner === 0 && score[0] === need - 1 && score[1] === need - 1) n++;
    score[r.winner]!++;
  }
  return n;
}

function startCareerMatch(): void {
  careerXp = {};
  rackXpStart = {};
  rackFeats = [];
  const run = career.run;
  const e = run && careerEvent(run.event);
  const opp = run && nextOpponent(run);
  if (!run || !e || !opp) return;
  const o = opponent(opp.id);
  const table = eventConditions(e, career.season);
  startMatch(
    {
      ...DEFAULT_MATCH,
      game: e.game,
      players: [profile.name, o.name],
      raceTo: e.raceTo[run.round] ?? 3,
      breaks: eventBreaks(e),
      snooker: { ...DEFAULT_MATCH.snooker, reds: e.reds ?? 15 },
      ...(e.target
        ? { billiards: { target: e.target }, caromTarget: e.target, straightTarget: e.target }
        : {}),
      ...(e.pyramid ? { pyramid: e.pyramid } : {}),
      ai: matchLevel(career, run, opp).level,
      aiAttack: o.attack,
      aiTraits: o.traits,
      aiLook: o.look,
      career: { event: e.id, round: run.round },
      cushions: table.cushions,
    },
    table.cloth,
  );
}

/** Each player's match: pots, best break (or run) and fouls, from the match record. */
function matchStats(m: Match): NonNullable<ResultDetail['stats']> {
  const word = visitWord(m.config.game);
  const carom = CAROM_GAMES.has(m.config.game);
  const columns = [...(carom ? [] : ['Pots']), `Best ${word}`, 'Fouls'];
  const rows = m.config.players.map((name, seat) => {
    const s = emptyStats();
    addMatch(s, m.record, seat);
    const values = [
      ...(carom ? [] : [percent(s.pots, s.potAttempts)]),
      String(s.highestBreak),
      String(s.fouls),
    ];
    return { name, values };
  });
  return { columns, rows };
}

/** A win worth confetti: anyone's but the computer's. */
function cheers(m: Match): boolean {
  return m.config.ai === null || m.winner === 0;
}

/** Between racks: what kind of rack it was, the race so far, the rack's figures and its XP. */
function rackResult(m: Match, w: string): void {
  const r = m.rackResult!;
  const rack = m.record.racks.at(-1);
  const unit = m.unit;
  const players = m.config.players;
  const word = visitWord(m.config.game);
  const carom = CAROM_GAMES.has(m.config.game);
  const stats = rack
    ? (() => {
        const one = { ...m.record, racks: [rack], winner: null };
        return {
          title: `This ${unit}`,
          columns: [...(carom ? [] : ['Pots']), `Best ${word}`, 'Fouls'],
          rows: players.map((name, seat) => {
            const st = emptyStats();
            addMatch(st, one, seat);
            return {
              name,
              values: [...(carom ? [] : [String(st.pots)]), String(st.highestBreak), String(st.fouls)],
            };
          }),
        };
      })()
    : undefined;
  let gains: ReturnType<typeof gainsItems> = [];
  if (m.config.career) {
    // Each kind of feat once, with a count when it came up more than once.
    const counts = new Map<string, number>();
    for (const f of rackFeats) counts.set(f, (counts.get(f) ?? 0) + 1);
    gains = [
      ...featItems([...counts].map(([f, n]) => (n > 1 ? `${f} ×${n}` : f))),
      ...shotGains(career, rackXpStart, careerXp),
    ];
    rackXpStart = careerXp;
    rackFeats = [];
  }
  const vsComputer = m.config.ai !== null && r.winner === 1;
  matchHud.showResult(`${w} wins ${unit} ${m.rack}`, {
    ...(rack ? { badge: rackBadge(rack, r.winner, m.rack + rack.shots.length) } : {}),
    notes: m.message ? [m.message] : [],
    race: { players, score: m.score, raceTo: m.config.raceTo, won: r.winner },
    situation: matchSituation(players, m.score, m.config.raceTo, unit),
    ...(stats ? { stats } : {}),
    gains,
    gainsTitle: `XP this ${unit}`,
    celebrate: !vsComputer,
  });
}

/** The end of a career match: into the bracket, then on to the next round (or out). */
function careerResult(m: Match, winner: string, score: string): void {
  const c = m.config.career!;
  const e = careerEvent(c.event)!;
  const won = m.winner === 0;
  if (!careerRecorded.has(m) && career.run?.event === c.event && career.run.round === c.round) {
    careerRecorded.add(m);
    const st = emptyStats();
    addMatch(st, m.record, 0);
    const clear = clearances(m.record, 0);
    const figures = {
      potPct:
        st.potAttempts && !CAROM_GAMES.has(m.config.game)
          ? Math.round((100 * st.pots) / st.potAttempts)
          : null,
      best: st.highestBreak,
      word: visitWord(m.config.game),
      fouls: st.fouls,
      game: m.config.game,
      carom: CAROM_GAMES.has(m.config.game),
      breaks: visitTotals(m.record, 0),
      clearances: clear.clearances,
      totalClearances: clear.total,
      whitewashes: whitewashes(m.record, 0),
    };
    career = playMatch(career, won, (Math.random() * 1e9) | 0, figures, {
      xp: careerXp,
      deciders: decidersWon(m),
    });
    saveCareer(career);
  }
  // Joe's first word on it, in the result sheet.
  const joe = (career.run?.status === 'playing' ? career.run.talk : career.run?.debrief)?.[0];
  const champion = won && career.run?.status === 'won';
  // A draw with no final (Q-School) ends at the last few: getting there is the finish.
  const title = champion
    ? e.field
      ? `Through to the ${roundName(e, c.round + 1).toLowerCase()}${isTourEvent(e) && e.kind === 'qschool' ? ': tour card won!' : '!'}`
      : `Champion of the ${e.title}!`
    : won
      ? `Through to the ${roundName(e, c.round + 1).toLowerCase()}`
      : e.field
        ? `${winner} goes through to the ${roundName(e, c.round + 1).toLowerCase()}`
        : `${winner} wins the ${roundName(e, c.round).toLowerCase()}`;
  const notes = champion && REWARDS[e.reward] ? [`Unlocked: ${REWARDS[e.reward]}`] : [];
  matchHud.showResult(
    title,
    {
      score,
      notes,
      ...(joe ? { quote: { who: AGENT.name, text: joe } } : {}),
      stats: matchStats(m),
      gains: gainsItems(career.lastGains),
      celebrate: won,
    },
    true,
    'Continue',
  );
}

// ---------------------------------------------------------------------------------------------
// Challenges

/** The challenge being played: its spec, the run so far, and (once over) its result sheet. */
let challenge: {
  spec: ChallengeSpec;
  /** A career training session. */
  training?: Training;
  /** The daily challenge: which day's. */
  daily?: string;
  run: ChallengeRun;
  next: ChallengeSpec | null;
  sheet: (() => void) | null;
} | null = null;

/** The target for a position challenge: three rings, for three, two and one stars. */
const targetRings = new Group();
targetRings.visible = false;
targetRings.renderOrder = 3;
world.add(targetRings);

function showTarget(t: ChallengeSpec['target']): void {
  targetRings.clear();
  targetRings.visible = !!t;
  if (!t) return;
  const colours = ['#ffd84a', '#ffffff', '#ffffff'];
  t.r.forEach((r, i) => {
    const ring = new Mesh(
      new RingGeometry(Math.max(0, r - 0.006), r, 64),
      new MeshBasicMaterial({
        color: colours[i] ?? '#ffffff',
        transparent: true,
        opacity: i === 0 ? 0.9 : 0.45 - i * 0.1,
        depthWrite: false,
      }),
    );
    targetRings.add(ring);
  });
  targetRings.position.set(t.x, t.y, 0.0015);
}

function startChallenge(spec: ChallengeSpec, training?: Training, daily?: string): void {
  roomWant = practiceRoom();
  setGame(GAMES.find((g) => g.id === spec.table) ?? GAMES[0]!);
  const i = CHALLENGES.indexOf(spec);
  challenge = {
    spec,
    run: newRun(),
    next: training || daily ? null : (CHALLENGES[i + 1] ?? null),
    sheet: null,
  };
  if (daily) challenge.daily = daily;
  if (training) challenge.training = training;
  setupChallengeTable();
  matchHud.say(spec.goal, 5000, training ? 'Training' : daily ? 'Daily challenge' : 'Challenge');
}

/** Pocket games with a touching-ball (or frozen-ball) call: snooker and pool. */
const TOUCH_GAMES = new Set<MatchGame>([
  'snooker',
  'nine-ball',
  'ten-ball',
  'english',
  'chinese-8ball',
  'straight-pool',
  'one-pocket',
]);

/** The referee's call when the cue ball has come to rest touching a ball, or ''. */
/**
 * What flashes up after a shot: a foul and what it gives (ball in hand, a free ball), a re-rack, a
 * new rack, or a touching ball. Null for the rest: a frame's end has its own sheet, and the call,
 * push out and the cue-ball button speak for themselves.
 */
function turnFlash(m: Match, t: Turn): { title: string; detail: string; kind: 'foul' | 'info' } | null {
  if (m.rackResult) return null;
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  if (m.fouls.length) {
    const gives = [
      ...(/Foul and a miss/.test(m.message) ? ['miss'] : []),
      ...(t.ballInHand !== 'none' ? ['ball in hand'] : []),
      ...(t.freeBall ? ['free ball'] : []),
    ];
    return { title: ['Foul', ...gives].join(' · '), detail: `${cap(m.fouls[0]!.message)}.`, kind: 'foul' };
  }
  if (m.reracked) return { title: 'Re-rack', detail: m.message, kind: 'info' };
  if (t.isBreak && !m.config.drill && m.notable) {
    const detail = m.message.replace(/(Rack|Frame|Game) \d+: /, '');
    return { title: `${cap(m.unit)} ${m.rack}`, detail, kind: 'info' };
  }
  const touch = touchingNote(m, t).trim();
  if (touch) {
    const [title, ...rest] = touch.split(': ');
    return rest.length
      ? { title: title!, detail: cap(rest.join(': ')), kind: 'info' }
      : { title: 'Frozen ball', detail: touch, kind: 'info' };
  }
  return null;
}

function touchingNote(m: Match, t: Turn): string {
  if (m.rackResult || t.ballInHand !== 'none' || !TOUCH_GAMES.has(m.config.game)) return '';
  const ids = touchingBalls(balls, t.cueBall ?? 'cue');
  if (!ids.length) return '';
  if (m.config.game === 'snooker') {
    const name = (id: string) => id.replace(/\d+$/, '');
    const on = ids.find((id) => t.targets.includes(id));
    return on
      ? ` Touching ball: the ${name(on)}. Play away from it without moving it; it counts as hit.`
      : ` Touching ball: the ${name(ids[0]!)}. Play away from it without moving it.`;
  }
  return ` The cue ball is frozen to the ${ids[0]}. Shooting away from it doesn't count as hitting it.`;
}

/** Puts the balls back where the challenge starts (a new attempt). */
function setupChallengeTable(): void {
  if (!challenge) return;
  const { spec, run } = challenge;
  const t = game.table;
  const specs = Object.fromEntries(
    spec.balls.map(([id]) => {
      const b = id === 'cue' ? t.balls.cue : t.balls.object;
      return [id, [b.radius, b.mass] as [number, number]];
    }),
  );
  balls = expandBalls(spec.balls, specs);
  cueStart = { ...cueBall()!.pos };
  ballsView.setBalls(balls);
  last = null;
  phase = 'aim';
  aimAtFirstBall();
  placePlayers();
  showTarget(spec.target);
  rig.snap();
  status(challengeStatus(spec, run));
  dirty = true;
}

function challengeStatus(spec: ChallengeSpec, run: ChallengeRun): string {
  return spec.kind === 'clear'
    ? `${spec.title} · shot ${run.shots + 1} of ${spec.limit}`
    : `${spec.title} · attempt ${run.attempt} of ${spec.limit}`;
}

function challengeShot(result: ShotResult): void {
  if (!challenge) return;
  const c = challenge;
  const v = judgeChallenge(c.spec, c.run, result);
  if (v.status === 'continue') {
    status(challengeStatus(c.spec, c.run));
    matchHud.say(v.message, 3000);
    return;
  }
  if (v.status === 'retry') {
    matchHud.say(v.message, 2500, 'Try again');
    window.setTimeout(() => challenge === c && phase === 'aim' && setupChallengeTable(), 1200);
    return;
  }
  const won = v.status === 'won';
  status(`${c.spec.title} · ${won ? starText(v.stars) : 'not this time'}`);
  if (c.training) {
    career = train(career, c.training, won ? v.stars : 0);
    saveCareer(career);
    const gains = gainsItems(career.lastGains);
    c.sheet = () =>
      matchHud.showResult(
        won ? `${starText(v.stars)}  Training: ${c.spec.title}` : `Training: ${c.spec.title}`,
        {
          notes: [v.message],
          quote: {
            who: AGENT.name,
            text: won
              ? v.stars >= 3
                ? 'Perfect. Again tomorrow.'
                : 'Good work. Keep at it.'
              : "That's what practice is for.",
          },
          gains,
        },
        true,
        'Back to Old Joe',
        null,
      );
    c.sheet();
    return;
  }
  const day = c.daily;
  const better = won && (day ? recordDaily(day, v.stars) : recordStars(c.spec.id, v.stars));
  const best = (day ? loadDaily()[day] : loadStars()[c.spec.id]) ?? 0;
  const run = day ? streak(loadDaily(), day) : 0;
  const days = run > 1 ? ` ${run} days in a row.` : '';
  c.sheet = () =>
    matchHud.showResult(
      won ? `${starText(v.stars)}  ${c.spec.title}` : 'Not this time',
      `${v.message}${better ? ' A new best!' : best ? ` Best: ${starText(best)}` : ''}${days}`,
      true,
      won && c.next ? 'Next challenge' : 'Retry',
      won && c.next ? 'Retry' : null,
    );
  c.sheet();
}

// ---------------------------------------------------------------------------------------------
// Killer (killer.ts): any number of players on one table, a shot each

let killer: { config: KillerConfig; state: KillerState; inHand: boolean } | null = null;

function startKiller(config: KillerConfig): void {
  roomWant = practiceRoom();
  setGame(GAMES.find((g) => g.id === config.table) ?? GAMES[0]!);
  killer = { config, state: newKiller(config), inHand: false };
  matchHud.say(`Pot a ball or lose a life. ${config.names[0]} breaks.`, 4000, 'Killer');
  killerTurn();
}

/** The board and the controls for whoever is next. */
function killerTurn(): void {
  if (!killer) return;
  const { state, inHand } = killer;
  killerBoard.show(state);
  placing = inHand;
  hud.setPlacing(inHand);
  hud.setPlacingAllowed(inHand);
  if (inHand && rig.mode === 'aim') {
    rig.setMode('top');
    hud.setCamera('top');
  }
  status(`${state.players[state.turn]!.name} to play`);
}

function killerShot(result: ShotResult): void {
  if (!killer) return;
  const v = judgeKiller(killer.state, result);
  killer.state = v.state;
  killer.inHand = v.inHand && !v.rerack;
  if (v.state.winner !== null) {
    killer.inHand = false;
    killerTurn();
    const { name, lives } = v.state.players[v.state.winner]!;
    matchHud.showResult(
      `${name} wins`,
      {
        notes: [`Last one standing, with ${lives} ${lives === 1 ? 'life' : 'lives'} left.`],
        celebrate: true,
      },
      true,
      'Play again',
    );
    return;
  }
  if (v.rerack) rerack();
  else aimAtFirstBall();
  killerTurn();
  matchHud.flash(v.title, v.detail, v.lost ? 'foul' : 'info');
}

// ---------------------------------------------------------------------------------------------
// Who breaks: the lag (pool) and the toss (snooker, billiards, pyramid, carom)

/** Whether the computer plays the lag for player `i`. */
const lagAi = (i: 0 | 1): boolean => i === 1 && !!lagging && lagging.config.ai !== null;

/** The lag for the break: each player in turn sends a ball up the table and back. */
function beginLag(config: MatchConfig, cloth: ClothSpeed): void {
  const opened = stageTable(config, cloth);
  lagging = { config, cloth, opened, lagger: 0, lags: [null, null] };
  buildPlayers();
  setUpLag();
}

/** Puts the lagging player's ball behind the head string, aimed up the table. */
function setUpLag(): void {
  const L = lagging;
  if (!L) return;
  const t = game.table;
  targetRings.visible = L.lags[0]?.ok === true && L.lagger === 1;
  balls = [makeBall('cue', t.balls.cue, lagSpot(t, L.lagger, headStringX(t)))];
  cueId = 'cue';
  resetSpin();
  shot = { ...shot, ball: 'cue', aim: 0 };
  ballsView.setBalls(balls);
  last = null;
  playing = null;
  phase = 'aim';
  placing = false;
  hud.setPlacing(false);
  hud.setPlacingAllowed(false);
  replayShooter = L.lagger;
  placePlayers();
  rig.snap();
  syncUndo();
  syncCanReplay();
  const name = L.config.players[L.lagger];
  status(`Lag for the break · ${name}`);
  if (!lagAi(L.lagger)) {
    matchHud.say(
      `${name}: send your ball to the far cushion and back. The one that stops nearer this end breaks.`,
      7000,
      'Lag for the break',
    );
    hud.setBusy(false);
    return;
  }
  matchHud.say(`${name} lags.`, 2500, 'Lag');
  aiBusy = true;
  hud.setBusy(true);
  const id = ++aiTurnId;
  window.setTimeout(() => {
    if (lagging !== L || aiTurnId !== id || phase !== 'aim') return;
    const ball = balls[0]!;
    const s = lagShot(simTable, ball, L.config.ai ?? 3, (Math.random() * 1e9) | 0, L.config.aiTraits);
    aiBusy = false;
    strike(s, {}, 0.5);
  }, 1400);
}

/** A lag has stopped: judge it, then the other player lags, or the match starts. */
function afterLag(result: ShotResult): void {
  const L = lagging;
  if (!L) return;
  const o = judgeLag(simTable, result, 'cue');
  L.lags[L.lagger] = o;
  const name = L.config.players[L.lagger];
  matchHud.say(
    o.ok ? `${Math.round(o.distance * 100)} cm off the cushion.` : `The ball ${o.fault}.`,
    3000,
    name,
  );
  const ball = balls.find((b) => b.id === 'cue');
  if (L.lagger === 0) {
    // A ring marks where the first lag stopped, for the second to beat.
    if (o.ok && ball) showTarget({ x: ball.pos.x, y: ball.pos.y, r: [ball.radius + 0.006, 0, 0] });
    L.lagger = 1;
    window.setTimeout(() => lagging === L && phase === 'aim' && setUpLag(), 1800);
    return;
  }
  const first = L.lags[0]!;
  const winner = lagWinner(first, o);
  if (winner === null) {
    matchHud.say('Lag again.', 3500, !first.ok && !o.ok ? 'Neither lag counts' : 'Dead level');
    L.lags = [null, null];
    L.lagger = 0;
    window.setTimeout(() => lagging === L && phase === 'aim' && setUpLag(), 2400);
    return;
  }
  matchHud.say(`${L.config.players[winner]} breaks.`, 3500, `${L.config.players[winner]} wins the lag`);
  window.setTimeout(() => {
    if (lagging !== L) return;
    openMatch(new Match({ ...L.config, firstBreak: winner }, (Math.random() * 1e9) | 0, L.cloth), {
      opened: L.opened,
    });
  }, 2400);
}

/** The toss for the break: the rack is set, a coin is tossed, and the winner chooses who breaks. */
function tossForBreak(config: MatchConfig, cloth: ClothSpeed): void {
  const opened = stageTable(config, cloth);
  balls = layout(game.table, game.layout, (Math.random() * 1e6) | 0);
  ballsView.setBalls(balls);
  buildPlayers();
  placePlayers();
  rig.snap();
  hud.setBusy(true);
  status('Toss for the break');
  const token = ++tossToken;
  void coinToss(app, {
    players: config.players,
    ai: [false, config.ai !== null],
    breakWord: config.game === 'snooker' ? 'break off' : 'break',
  }).then((firstBreak) => {
    if (token !== tossToken) return;
    openMatch(new Match({ ...config, firstBreak }, (Math.random() * 1e9) | 0, cloth), { opened });
  });
}

function endChallenge(): void {
  challenge = null;
  if (killer) {
    killer = null;
    killerBoard.show(null);
    placing = false;
    hud.setPlacing(false);
    hud.setPlacingAllowed(true);
  }
  // A lag or toss for the break left part way is dropped too.
  lagging = null;
  tossToken++;
  for (const t of app.querySelectorAll('.toss')) t.remove();
  targetRings.visible = false;
  if (tutorial) {
    tutorial = null;
    coach.hide();
  }
}

// ---------------------------------------------------------------------------------------------
// The first-run tutorial: a straight-in pot on a pool table, with a card saying what to do next.

let tutorial: TutorialState | null = null;
const coach = new Coach({
  onSkip: () => {
    markTutorialSeen('skipped');
    endChallenge();
    matchHud.say('It is in How to play whenever you want it.', 3000, 'Tutorial skipped');
  },
  onPractice: () => endChallenge(),
  onHome: () => {
    endChallenge();
    quitToHome();
    menu.open('home');
  },
});
app.append(coach.root);

function startTutorial(): void {
  setGame(GAMES.find((g) => g.id === 'nine-ball') ?? GAMES[0]!);
  tutorial = newTutorial();
  setupTutorialTable();
  coach.show(stepOf(tutorial), 0);
}

function setupTutorialTable(): void {
  const t = game.table;
  const specs = { cue: [t.balls.cue.radius, t.balls.cue.mass] as [number, number] };
  const layout = CHALLENGES.find((c) => c.id === 'straight-in')!.balls.filter(([id]) => id !== '2');
  balls = expandBalls(layout, {
    ...specs,
    '1': [t.balls.object.radius, t.balls.object.mass],
  });
  cueStart = { ...cueBall()!.pos };
  ballsView.setBalls(balls);
  last = null;
  phase = 'aim';
  aimAtFirstBall();
  // Start a little off line, so there is something to aim.
  shot.aim += 0.12;
  placePlayers();
  rig.snap();
  status('Tutorial');
  dirty = true;
}

/** Feeds what the player just did to the tutorial. */
function teach(e: TutorialEvent): void {
  if (!tutorial) return;
  const a = tutorialAdvance(tutorial, e);
  tutorial = a.state;
  if (a.say) matchHud.say(a.say, 2500);
  if (a.reset) {
    const t = tutorial;
    window.setTimeout(() => tutorial === t && phase === 'aim' && setupTutorialTable(), 1200);
  }
  if (a.next) {
    const step = stepOf(tutorial);
    if (step.id === 'done') markTutorialSeen('done');
    coach.show(step, tutorial.step);
  }
}

// ---------------------------------------------------------------------------------------------
// Practice drills

function startDrill(id: DrillId): void {
  const d = DRILLS[id];
  const name = menu.lastConfig.players[0] || 'Player 1';
  startMatch({
    ...DEFAULT_MATCH,
    game: d.game,
    raceTo: d.raceTo,
    players: [name, d.opponent],
    ai: null,
    drill: id,
  });
}

/** The end of a line-up, or of a rack or race against the ghost, with the personal best. */
function showDrillResult(m: Match): void {
  const id = m.config.drill!;
  if (id === 'lineup') {
    const pts = m.framePoints?.points[0] ?? 0;
    const cleared = m.rackResult?.winner === 0;
    const best = recordBest(id, pts);
    matchHud.showResult(
      cleared ? `Cleared the line-up: ${pts}` : `Break of ${pts}`,
      best ? 'A new best!' : bestLabel(id),
      true,
      'Go again',
    );
    return;
  }
  const [you, ghost] = m.score;
  if (m.winner === null) {
    const won = m.rackResult!.winner === 0;
    matchHud.showResult(
      won ? `${m.config.players[0]} wins rack ${m.rack}` : `The ghost wins rack ${m.rack}`,
      `${m.message} ${you}–${ghost}, race to ${m.config.raceTo}.`,
    );
    return;
  }
  const best = recordBest(id, you);
  matchHud.showResult(
    m.winner === 0 ? `You beat the ghost ${you}–${ghost}` : `The ghost wins ${ghost}–${you}`,
    best ? 'A new best!' : bestLabel(id),
    true,
    'Go again',
  );
}

// ---------------------------------------------------------------------------------------------
// Saved matches, highlights and watching them

function saveMatch(): void {
  if (!match) return;
  const record = structuredClone(match.record);
  void store.then((st) => st.putMatch(record)).catch(() => undefined);
}

/** The last shot played, as a highlight. */
function lastHighlight(): Highlight | null {
  if (!last) return null;
  const fromMatch = match?.rackRecord?.shots.at(-1);
  const potted = last.result.events.flatMap((e) =>
    e.type === 'pocket' && e.ball !== last!.shot.ball ? [e.ball] : [],
  );
  const rec: ShotRecord = fromMatch ?? {
    player: 0,
    before: compactBalls(last.before),
    shot: structuredClone(last.shot),
    decl: {},
    firstHit: firstContact(last.result, last.shot.ball),
    potted,
    fouls: [],
    scored: potted.length,
    isBreak: false,
  };
  const players: [string, string] = match ? [...match.config.players] : ['Player 1', 'Player 2'];
  const what = rec.potted.length ? `potted ${ballsLabel(rec.potted)}` : 'a shot';
  const date = Date.now();
  return {
    id: recordId(date),
    date,
    title: `${players[rec.player]}: ${what} (${game.label})`,
    game: match ? match.config.game : null,
    table: game.id,
    cloth: match?.cloth ?? clothSpeed,
    ...(match?.config.cushions ? { cushions: match.config.cushions } : {}),
    players,
    specs: specsOf(last.before),
    shot: rec,
  };
}

/** Keeps the last shot played as a highlight. */
function saveHighlight(): void {
  const h = lastHighlight();
  if (!h) return;
  void store
    .then((st) => st.putHighlight(h))
    .then(
      () => (match ? matchHud.say('Shot saved to Replays.', 2600, 'Saved') : status('shot saved to Replays')),
      () => matchHud.say('The shot could not be saved.', 2600, 'Not saved'),
    );
}

/** Where links point: this page, wherever it is hosted. */
const linkBase = (): string => location.origin + location.pathname;

const sent = (r: 'shared' | 'copied' | 'cancelled', what: string): void => {
  if (r === 'copied') toast(app, `Link copied. Paste it to ${what}.`);
};

/** Sends a shot to someone as a link that plays it. */
function shareShot(h: Highlight): void {
  void shotLink(h, linkBase())
    .then((url) => sendLink('Cuesports', `Watch this shot: ${h.title}`, url))
    .then(
      (r) => sent(r, 'share the shot'),
      () => toast(app, 'The link could not be made.'),
    );
}

/** The button that hands the table over in a match by link. */
const SEND_TABLE = 'send-table';

/** Hands a match by link to the other player: the table as it stands and the shots since theirs. */
function sendTable(m: Match): void {
  const [a, b] = m.score;
  const body =
    m.winner !== null
      ? `${m.config.players[m.winner]} won our match ${Math.max(a, b)}–${Math.min(a, b)}. Watch the finish:`
      : `Your turn at the table (${a}–${b}). Watch my visit and play yours:`;
  void matchLink(m.snapshot(), linkBase())
    .then((url) => sendLink('Cuesports', body, url))
    .then(
      (r) => sent(r, 'send the table'),
      () => toast(app, 'The link could not be made.'),
    );
}

/** A match that came in by link: watch the other player's visit, then take over the table. */
function openTurn(turn: LinkTurn): void {
  const { snap } = turn;
  const link = snap.config.link!;
  const mine = loadSaved('link')?.match;
  const known = mine?.config.link?.id === link.id ? mine : null;
  // Your own link, or one already opened: carry on from what is on this device.
  if (known && (known.config.link!.seat !== link.seat || shotCount(known.record) >= turn.shots)) {
    menu.close();
    resumeMatch('link');
    return;
  }
  const fresh = reelOfMatch(snap.record);
  if (known) snap.record = mergeRecord(known.record, snap.record);
  // Made (and so checked) before anything on the table is given up for it.
  const m = Match.restore(snap);
  storeSaved({ v: 1, saved: Date.now(), match: m.snapshot() });
  menu.close();
  if (!fresh.shots.length) {
    openMatch(m);
    return;
  }
  watch(fresh, false, 0, { snap: m.snapshot(), camera: 'aim', xp: {}, rackXp: {}, feats: [] });
  viewer!.auto = true;
  replayBar.setAuto(true);
  viewShot(0, true);
}

/** Opens what the page's address carries: a shared shot, or a turn in a match by link. */
async function openShared(): Promise<void> {
  const { hash } = location;
  if (!/^#(shot|match)=/.test(hash)) return;
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const link = await readLink(hash);
    if (!link) throw new Error('bad link');
    if (link.kind === 'match') openTurn(link.turn);
    else {
      menu.close();
      watch(reelOfHighlight(link.highlight));
      viewShot(0, true);
    }
  } catch {
    if (!menu.isOpen) quitToHome();
    menu.open('home');
    toast(app, 'That link could not be opened. Ask for it to be sent again.');
  }
}

/**
 * Leaves whatever is on the table and shows the saved shots, from the first (or shot `start`,
 * which is played straight away). With a paused match, closing goes back to it.
 */
function watch(reel: Reel, fromMatch = false, start = 0, paused: typeof pausedMatch = null): void {
  if (!reel.shots.length) return;
  const def = GAMES.find((g) => g.id === reel.table) ?? GAMES[0]!;
  setGame(def);
  pausedMatch = paused;
  viewer = { reel, i: 0, auto: false };
  viewerFromMatch = fromMatch;
  simTable = withConditions(def.table, reel.cloth, reel.cushions);
  buildPlayers();
  app.classList.add('viewing');
  replayBar.show(reel.title, paused !== null);
  replayBar.setCamera(replayCam);
  rig.setMode(replayCam === 'top' ? 'top' : 'aim');
  viewShot(Math.min(start, reel.shots.length - 1), start > 0);
}
/** Watching was started from a finished rack, so closing goes home rather than to Replays. */
let viewerFromMatch = false;

function describeShot(s: ShotRecord, players: [string, string], label?: string): string {
  const who = (label ? `${label} · ` : '') + (players[s.player] ?? '');
  if (s.fouls.length) return `${who} · foul`;
  if (s.potted.length) return `${who} · potted ${ballsLabel(s.potted)}`;
  return `${who}${s.isBreak ? ' · break' : ''}`;
}

/** Sets up saved shot i, and plays it if asked. */
function viewShot(i: number, play: boolean): void {
  if (!viewer) return;
  const s = viewer.reel.shots[i];
  if (!s) return;
  // Stepping or playing again doesn't wait for the shot on screen to finish.
  stopViewedShot();
  window.clearTimeout(autoNext);
  viewer.i = i;
  balls = expandBalls(s.before, viewer.reel.specs);
  ballsView.setBalls(balls);
  shot = structuredClone(s.shot);
  replayShooter = s.player;
  last = null;
  placePlayers();
  rig.snap();
  replayBar.setShot(
    i,
    viewer.reel.shots.length,
    describeShot(s, viewer.reel.players, viewer.reel.labels?.[i]),
    play,
  );
  dirty = true;
  if (!play) return;
  const v = viewer;
  const token = viewToken;
  replaying = true;
  pending = null;
  hud.setBusy(true);
  phase = 'striking';
  strikeT = -REPLAY_PREROLL;
  pull = 0.5;
  cueView.group.visible = true;
  void sim.run(simTable, balls.map(cloneBall), structuredClone(s.shot)).then((r) => {
    if (viewer === v && viewToken === token) pending = r;
  });
}

/** Cuts short the saved shot on screen (if one is playing), leaving the table to be set again. */
function stopViewedShot(): void {
  viewToken++;
  if (phase === 'aim') return;
  playing = null;
  pending = null;
  shotCam = null;
  rig.shotView = null;
  rig.overview = false;
  replaying = false;
  phase = 'aim';
  cueView.group.visible = true;
  hud.setBusy(false);
}

/** The next shot of "Play all", waiting its turn. */
let autoNext = 0;

/** Watches from another camera, straight away if a shot is playing. */
function setReplayCam(cam: ReplayCam): void {
  replayCam = cam;
  rig.setMode(cam === 'top' ? 'top' : 'aim');
  rig.shotView = null;
  rig.overview = cam === 'overview' && phase === 'playing';
  shotCam =
    phase === 'playing' && playing && cam !== 'top'
      ? new ShotCamera(playing, game.table, cam, shot.aim)
      : null;
  if (cam !== 'top' && phase !== 'playing') rig.snap();
  dirty = true;
}

function afterViewedShot(): void {
  if (!viewer) return;
  const v = viewer;
  const s = v.reel.shots[v.i]!;
  replayShooter = s.player;
  const more = v.i < v.reel.shots.length - 1;
  replayBar.setShot(v.i, v.reel.shots.length, describeShot(s, v.reel.players, v.reel.labels?.[v.i]), false);
  if (v.auto && more) autoNext = window.setTimeout(() => viewer === v && viewShot(v.i + 1, true), 900);
  else if (v.auto) {
    v.auto = false;
    replayBar.setAuto(false);
  }
}

const replayBar = new ReplayBar({
  onStep: (d) => {
    if (!viewer) return;
    // Stepping by hand stops "Play all".
    viewer.auto = false;
    replayBar.setAuto(false);
    viewShot(viewer.i + d, false);
  },
  onPlay: () => viewer && viewShot(viewer.i, true),
  onAuto: (on) => {
    if (!viewer) return;
    viewer.auto = on;
    // From the last shot, play all starts again at the first.
    if (on && phase === 'aim') viewShot(viewer.i >= viewer.reel.shots.length - 1 ? 0 : viewer.i, true);
  },
  onSpeed: (speed) => {
    replaySpeed = speed;
  },
  onCamera: setReplayCam,
  onShare: () => {
    if (!viewer) return;
    const { reel, i } = viewer;
    const s = reel.shots[i]!;
    const what = s.potted.length ? `potted ${ballsLabel(s.potted)}` : 'a shot';
    shareShot({
      id: 'shared',
      date: Date.now(),
      title: `${reel.players[s.player]}: ${what} (${game.label})`,
      game: null,
      table: reel.table,
      cloth: reel.cloth,
      ...(reel.cushions ? { cushions: reel.cushions } : {}),
      players: reel.players,
      specs: reel.specs,
      shot: s,
    });
  },
  onClose: () => {
    if (pausedMatch) {
      // A shot still rolling stops where it is: the match picks up between shots.
      backToMatch();
      return;
    }
    const home = viewerFromMatch;
    // The replay camera was only for watching.
    rig.setMode('aim');
    quitToHome();
    menu.open(home ? 'home' : 'replays');
  },
});
app.append(replayBar.root);

/** Back to a practice rack behind the home screen. */
function quitToHome(): void {
  // A shot still rolling counts: it's judged now, so the saved match carries on after it.
  if (match && playing && !replaying) endPlayback();
  roomWant = practiceRoom();
  playCamera = 'aim';
  setGame(GAMES[0]!);
  // A new version that waited for the match to finish goes in now.
  maybeUpdate();
}
// The scoreboard lives in the top bar, next to the menu button.
hud.placeInTop(matchHud.boardRow);
matchHud.boardRow.prepend(killerBoard.root);
// ---------------------------------------------------------------------------------------------
// Calling a shot / nominating a ball by tapping the table in the top-down view

interface Pick {
  kind: 'call' | 'nominate' | 'cue';
  /** Balls that may be picked. */
  candidates: string[];
  ball: string | null;
  /** Camera to return to when done. */
  back: CameraMode;
}
let picking: Pick | null = null;

const pickRing = new Mesh(
  new RingGeometry(1.35, 1.75, 40),
  new MeshBasicMaterial({ color: '#ffd84a', transparent: true, opacity: 0.9, depthTest: false }),
);
pickRing.renderOrder = 10;
pickRing.visible = false;
world.add(pickRing);

function markBall(id: string | null): void {
  const b = id ? balls.find((x) => x.id === id) : undefined;
  pickRing.visible = !!b;
  if (b) {
    pickRing.scale.setScalar(b.radius);
    pickRing.position.set(b.pos.x, b.pos.y, b.radius * 2.2);
  }
  dirty = true;
}

function updatePickBar(): void {
  if (!picking) return matchHud.showPickBar(null);
  const cancel = { label: 'Cancel', run: () => endPick() };
  const auto = {
    label: 'Auto',
    run: () => {
      if (picking?.kind === 'nominate') manualNominate = null;
      else manualCall = null;
      endPick();
    },
  };
  if (picking.kind === 'nominate') {
    matchHud.showPickBar('Tap a ball', [auto, cancel]);
    return;
  }
  // Choosing the cue ball needs no panel over the table: the chip says what to do.
  if (picking.kind === 'cue') return matchHud.showPickBar(null);
  const text = picking.ball ? `${picking.ball}: tap a pocket` : 'Tap a ball';
  const actions = [{ label: 'Safety', run: () => ((manualCall = 'safety'), endPick()) }, auto, cancel];
  if (picking.ball && picking.candidates.length > 1)
    actions.unshift({
      label: 'Change ball',
      run: () => ((picking!.ball = null), markBall(null), updatePickBar()),
    });
  matchHud.showPickBar(text, actions);
}

function startPick(): void {
  if (!match || phase !== 'aim' || aiTurn()) return;
  const nominate = !!match.turn.mustNominate;
  const chooseCue = !!match.turn.cueBallChoices;
  const candidates = chooseCue
    ? match.turn.cueBallChoices!
    : nominate
      ? match.turn.targets
      : numberedOnTable(balls);
  if (candidates.length === 0) return;
  picking = {
    kind: chooseCue ? 'cue' : nominate ? 'nominate' : 'call',
    candidates,
    // With only one ball left the choice of ball is irrelevant: go straight to the pocket.
    ball: !nominate && !chooseCue && candidates.length === 1 ? candidates[0]! : null,
    back: picking?.back ?? rig.mode,
  };
  rig.setMode('top');
  hud.setCamera('top');
  markBall(chooseCue ? cueId : picking.ball);
  updatePickBar();
}

function endPick(): void {
  if (!picking) return;
  const back = picking.back;
  picking = null;
  pickRing.visible = false;
  matchHud.showPickBar(null);
  if (back !== 'top') {
    rig.setMode(back);
    hud.setCamera(back);
  }
  dirty = true;
}

/** Handles a tap on the table while picking. */
function pickAt(p: { x: number; y: number }): void {
  if (!picking) return;
  const near = (id: string) => {
    const b = balls.find((x) => x.id === id && x.state !== 'pocketed');
    return b ? Math.hypot(b.pos.x - p.x, b.pos.y - p.y) / b.radius : Infinity;
  };
  let best: string | null = null;
  for (const id of picking.candidates) if (near(id) < 2.5 && (!best || near(id) < near(best))) best = id;
  if (picking.kind === 'nominate') {
    if (!best) return;
    manualNominate = best;
    endPick();
    return;
  }
  if (picking.kind === 'cue') {
    // A tap on a ball strikes with it; a tap on the cloth keeps the ball already chosen.
    if (best) chooseCueBall(best);
    endPick();
    return;
  }
  // A tap on a ball (re)selects the ball; otherwise, with a ball chosen, it picks the nearest pocket.
  if (best && (!picking.ball || best !== picking.ball)) {
    picking.ball = best;
    markBall(best);
    updatePickBar();
    return;
  }
  if (!picking.ball) return;
  let pocket: string | null = null;
  let dist = Infinity;
  for (const pk of game.table.pockets) {
    const d = Math.hypot(pk.position.x - p.x, pk.position.y - p.y);
    if (d < dist) [pocket, dist] = [pk.id, d];
  }
  if (!pocket || dist > game.table.playfield.width * 0.3) return;
  manualCall = { ball: picking.ball, pocket };
  endPick();
}

matchHud.onCallClick(() => (picking ? endPick() : startPick()));
hud.setCamera('aim');

// ---------------------------------------------------------------------------------------------
// Canvas input

const pointers = new Map<number, { x: number; y: number; t: number }>();
let pinch: { d: number; y: number } | null = null;
/** Fingers that no longer steer anything (left over from a pinch, or down when a stroke began). */
const ignored = new Set<number>();
/**
 * Top-down aim gesture. A quick tap sets the aim at the tapped point (on release, so a finger
 * that turns into a pinch or a drag never snaps the line); a drag turns the aim relative to
 * where it already was, by how far the finger swings around the cue ball.
 */
let topGesture: {
  id: number;
  x: number;
  y: number;
  t: number;
  /** Set once the finger has moved far enough to count as a drag. */
  dragging: boolean;
  /** Angle of the finger around the cue ball at the last move (radians). */
  angle: number | null;
} | null = null;
const TAP_SLOP_PX = 10;
/** Where each finger went down on the table, and the fingers that have started an aim-cam drag. */
const aimDowns = new Map<number, { x: number; y: number }>();
const aimDrags = new Set<number>();
/**
 * The aim when the last touch on the table began, if it began close to the power bar or fine aim.
 * If one of those is taken up just after (the touch was really reaching for it), the aim goes
 * back to this. Touches elsewhere on the table are deliberate and are never undone.
 */
let strayAim: { aim: number; t: number } | null = null;
const STRAY_MS = 800;
/** How close to a stroke control a touch on the table counts as reaching for it (px). */
const STRAY_NEAR_PX = 64;

/** Puts back an aim the table took from a touch that was really reaching for a control. */
function undoStrayAim(): void {
  const s = strayAim;
  strayAim = null;
  if (!s || phase !== 'aim' || performance.now() - s.t > STRAY_MS || s.aim === shot.aim) return;
  shot.aim = s.aim;
  rig.followAimInstantly();
  dirty = true;
}
const TAP_MAX_MS = 350;
const raycaster = new Raycaster();
const ndc = new Vector2();

/** A touch in the game's own coordinates (it may be turned inside the screen: see orient.ts). */
const ap = (e: PointerEvent): { x: number; y: number } => toApp(e.clientX, e.clientY);

/** The table point under game coordinates (x, y): the canvas fills the game. */
function tablePoint(x: number, y: number): { x: number; y: number } | null {
  ndc.set((x / canvas.clientWidth) * 2 - 1, -(y / canvas.clientHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, rig.camera);
  const R = cueBall()?.radius ?? 0.028;
  const hit = raycaster.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -R), new Vector3());
  if (!hit) return null;
  const p = toPhysics(hit);
  return { x: p.x, y: p.y };
}

/** Angle of table point p around the cue ball, or null when p is on the ball itself. */
function angleFromCue(p: { x: number; y: number }): number | null {
  const cue = cueBall();
  if (!cue || Math.hypot(p.x - cue.pos.x, p.y - cue.pos.y) < cue.radius * 1.2) return null;
  return Math.atan2(p.y - cue.pos.y, p.x - cue.pos.x);
}

function aimAtPoint(p: { x: number; y: number }): void {
  const cue = cueBall();
  if (!cue) return;
  if (Math.hypot(p.x - cue.pos.x, p.y - cue.pos.y) < cue.radius * 1.2) return;
  const before = shot.aim;
  shot.aim = Math.atan2(p.y - cue.pos.y, p.x - cue.pos.x);
  const turn = Math.atan2(Math.sin(shot.aim - before), Math.cos(shot.aim - before));
  teach({ type: 'aim', amount: turn });
}

canvas.addEventListener('pointerdown', (e) => {
  if (rig.mode === 'free' || aiTurn()) return;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { ...ap(e), t: e.timeStamp });
  aimDowns.set(e.pointerId, ap(e));
  if (pointers.size === 1)
    strayAim = hud.nearStrokeControls(ap(e).x, ap(e).y, STRAY_NEAR_PX)
      ? { aim: shot.aim, t: performance.now() }
      : null;
  if (stroking) {
    // A palm or second finger on the table while pulling power must not touch the aim.
    ignored.add(e.pointerId);
  } else if (
    pointers.size === 1 &&
    phase === 'aim' &&
    !placing &&
    !picking &&
    hud.nearStrokeControls(ap(e).x, ap(e).y, rig.mode === 'top' ? STRAY_NEAR_PX : undefined)
  ) {
    // A finger reaching for the power bar or fine aim that lands just beside it doesn't aim. In
    // the top-down view a single tap swings the whole line to where it lands, so the guard there
    // is the wider stray zone.
    ignored.add(e.pointerId);
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinch = { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), y: (a!.y + b!.y) / 2 };
    topGesture = null;
  } else if (pointers.size > 2) {
    topGesture = null;
  } else if (phase === 'aim') {
    const p = tablePoint(ap(e).x, ap(e).y);
    if (picking) {
      if (p) pickAt(p);
    } else if (p && placing && !match) arrangeAt(p);
    else if (p && placing) placeCue(p);
    else if (p && rig.mode === 'top')
      topGesture = {
        id: e.pointerId,
        ...ap(e),
        t: e.timeStamp,
        dragging: false,
        angle: null,
      };
  }
  dirty = true;
});

canvas.addEventListener('pointermove', (e) => {
  const prev = pointers.get(e.pointerId);
  if (!prev || rig.mode === 'free') return;
  if (aiTurn()) {
    pointers.set(e.pointerId, { ...ap(e), t: e.timeStamp });
    return;
  }
  const cur = { ...ap(e), t: e.timeStamp };
  pointers.set(e.pointerId, cur);
  if (pointers.size >= 2 && pinch) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
    const y = (a!.y + b!.y) / 2;
    rig.zoom(d / pinch.d);
    if (rig.mode === 'aim') rig.tilt((y - pinch.y) * 0.15);
    pinch = { d, y };
    dirty = true;
    return;
  }
  if (phase !== 'aim' || picking || stroking || ignored.has(e.pointerId)) return;
  if (placing) {
    const p = tablePoint(ap(e).x, ap(e).y);
    if (p && grabbed) moveBall(grabbed, p);
    else if (p && !removing) placeCue(p);
  } else if (rig.mode === 'top') {
    const g = topGesture;
    if (!g || g.id !== e.pointerId) return;
    if (!g.dragging) {
      if (Math.hypot(cur.x - g.x, cur.y - g.y) < TAP_SLOP_PX) return;
      g.dragging = true;
    }
    const p = tablePoint(ap(e).x, ap(e).y);
    const angle = p ? angleFromCue(p) : null;
    if (angle === null) return void (g.angle = null);
    if (g.angle !== null) {
      // Turn by the finger's swing around the cue ball: the farther out, the finer. Slow drags
      // are finer still, as in the aim cam.
      const swing = Math.atan2(Math.sin(angle - g.angle), Math.cos(angle - g.angle));
      const speed = Math.hypot(cur.x - prev.x, cur.y - prev.y) / Math.max(1, cur.t - prev.t);
      const gain = Math.min(1, Math.max(0.25, speed / 1.2));
      shot.aim += swing * gain;
      teach({ type: 'aim', amount: swing * gain });
    }
    g.angle = angle;
  } else {
    // Aim cam: sideways drag turns the aim. Slow drags are much finer than fast ones. A finger
    // has to move a little first, so a touch on the way to a control doesn't nudge the line.
    if (!aimDrags.has(e.pointerId)) {
      const down = aimDowns.get(e.pointerId);
      if (down && Math.hypot(cur.x - down.x, cur.y - down.y) < TAP_SLOP_PX) return;
      aimDrags.add(e.pointerId);
    }
    const dx = cur.x - prev.x;
    const dt = Math.max(1, cur.t - prev.t);
    const speed = Math.abs(dx) / dt; // px per ms
    const gain = Math.min(1, Math.max(0.06, speed / 1.2));
    shot.aim -= dx * 0.0035 * gain;
    teach({ type: 'aim', amount: dx * 0.0035 * gain });
    rig.followAimInstantly();
  }
  dirty = true;
});

const endPointer = (e: PointerEvent, tap: boolean): void => {
  const g = topGesture;
  if (g && g.id === e.pointerId) {
    topGesture = null;
    // A clean tap (short, barely moved, nothing else going on) sets the aim at that point.
    const still = Math.hypot(ap(e).x - g.x, ap(e).y - g.y) < TAP_SLOP_PX;
    if (
      tap &&
      !g.dragging &&
      still &&
      e.timeStamp - g.t < TAP_MAX_MS &&
      !stroking &&
      phase === 'aim' &&
      rig.mode === 'top'
    ) {
      const p = tablePoint(ap(e).x, ap(e).y);
      if (p) aimAtPoint(p);
      dirty = true;
    }
  }
  pointers.delete(e.pointerId);
  ignored.delete(e.pointerId);
  aimDowns.delete(e.pointerId);
  aimDrags.delete(e.pointerId);
  grabbed = null;
  if (pointers.size < 2 && pinch) {
    pinch = null;
    // The finger still down after a pinch would otherwise jump straight into aiming.
    for (const id of pointers.keys()) ignored.add(id);
  }
};
canvas.addEventListener('pointerup', (e) => endPointer(e, true));
canvas.addEventListener('pointercancel', (e) => endPointer(e, false));
canvas.addEventListener(
  'wheel',
  (e) => {
    if (rig.mode === 'free') return;
    e.preventDefault();
    if (e.ctrlKey && rig.mode === 'aim') rig.tilt(-e.deltaY * 0.05);
    else rig.zoom(Math.exp(-e.deltaY * 0.0012));
    dirty = true;
  },
  { passive: false },
);

// ---------------------------------------------------------------------------------------------
// Practice: arranging the balls

/** The ball being dragged while arranging. */
let grabbed: string | null = null;
/** Arranging: taps take balls off the table. */
let removing = false;

/** Whether ball `id` fits at p: on the cloth and clear of every other ball. */
function fits(id: string, p: { x: number; y: number }): boolean {
  const b = balls.find((x) => x.id === id);
  if (!b) return false;
  const hl = game.table.playfield.length / 2 - b.radius;
  const hw = game.table.playfield.width / 2 - b.radius;
  if (Math.abs(p.x) > hl || Math.abs(p.y) > hw) return false;
  return balls.every(
    (o) =>
      o === b || o.state === 'pocketed' || Math.hypot(o.pos.x - p.x, o.pos.y - p.y) >= o.radius + b.radius,
  );
}

function ballAtPoint(p: { x: number; y: number }): BallState | undefined {
  let best: BallState | undefined;
  let d = Infinity;
  for (const b of balls) {
    if (b.state === 'pocketed') continue;
    const e = Math.hypot(b.pos.x - p.x, b.pos.y - p.y);
    if (e < b.radius * 1.8 && e < d) [best, d] = [b, e];
  }
  return best;
}

/** A tap while arranging: take a ball off, pick one up, or move the cue ball here. */
function arrangeAt(p: { x: number; y: number }): void {
  const b = ballAtPoint(p);
  if (removing) {
    if (b && b.id !== 'cue') {
      b.state = 'pocketed';
      delete b.pocket;
      tableEdited();
    }
    return;
  }
  grabbed = b?.id ?? 'cue';
  if (!b) moveBall('cue', p);
}

function moveBall(id: string, p: { x: number; y: number }): void {
  const b = balls.find((x) => x.id === id);
  if (!b || !fits(id, p)) return;
  b.pos = { ...p };
  b.state = 'stationary';
  delete b.pocket;
  tableEdited();
}

/** Nearest free point to p, searching outwards (null if the table is somehow full there). */
function freeNear(id: string, p: { x: number; y: number }): { x: number; y: number } | null {
  const step = (balls.find((b) => b.id === id)?.radius ?? 0.028) * 0.5;
  for (let r = 0; r < 120; r++)
    for (let k = 0; k < Math.max(1, r * 6); k++) {
      const a = (k / Math.max(1, r * 6)) * Math.PI * 2;
      const q = { x: p.x + Math.cos(a) * r * step, y: p.y + Math.sin(a) * r * step };
      if (fits(id, q)) return q;
    }
  return null;
}

/** Puts potted balls back, each as close to its place in the rack (or its spot) as it fits. */
function spotPotted(): void {
  const home = new Map(layout(game.table, game.layout, 1).map((b) => [b.id, b.pos]));
  for (const b of balls) {
    if (b.state !== 'pocketed') continue;
    const q = freeNear(b.id, home.get(b.id) ?? { x: game.table.playfield.length / 4, y: 0 });
    if (!q) continue;
    b.pos = q;
    b.state = 'stationary';
    delete b.pocket;
  }
  tableEdited();
}

function clearTable(): void {
  for (const b of balls)
    if (b.id !== 'cue') {
      b.state = 'pocketed';
      delete b.pocket;
    }
  tableEdited();
}

function tableEdited(): void {
  // The last shot no longer matches the table, so it can't be undone onto it.
  last = null;
  ballsView.showState(balls);
  dirty = true;
}

function stopArranging(): void {
  placing = false;
  removing = false;
  hud.setPlacing(false);
  dirty = true;
}

const editorBar = new EditorBar({
  onRemove: (on) => (removing = on),
  onSpot: spotPotted,
  onClear: clearTable,
  onDone: stopArranging,
  // The challenge level editor: arrange the table, then paste this into a ChallengeSpec.
  onCopy: import.meta.env.DEV || new URLSearchParams(location.search).has('debug') ? copyLayout : undefined,
});

function copyLayout(): void {
  const text = JSON.stringify({
    table: game.id,
    balls: compactBalls(balls)
      .filter((b) => b.length === 3)
      .map(([id, x, y]) => [id, Math.round(x! * 1e4) / 1e4, Math.round(y! * 1e4) / 1e4]),
  });
  console.info('Challenge layout:', text);
  void navigator.clipboard?.writeText(text).then(
    () => status('layout copied'),
    () => status('layout in the console'),
  );
}
app.append(editorBar.root);

function placeCue(p: { x: number; y: number }, force = false): void {
  const cue = cueBall();
  if (!cue || (!force && !canPlace(cue, p))) return;
  cue.pos = p;
  cue.state = 'stationary';
  ballsView.showState(balls);
  dirty = true;
}

window.addEventListener('keydown', (e) => {
  if (menu.isOpen) return;
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  const step = ((e.shiftKey ? 1 : 0.05) * Math.PI) / 180;
  if (e.key === 'ArrowLeft') shot.aim += step;
  else if (e.key === 'ArrowRight') shot.aim -= step;
  else if (e.key === 'ArrowUp') rig.tilt(2);
  else if (e.key === 'ArrowDown') rig.tilt(-2);
  else if (e.key === ' ') {
    e.preventDefault();
    shoot(hud.power);
  } else if (e.key === '1' || e.key === '2' || e.key === '3') {
    const mode = (['aim', 'top', 'free'] as const)[Number(e.key) - 1]!;
    rig.setMode(mode);
    hud.setCamera(mode);
  } else return;
  rig.followAimInstantly();
  dirty = true;
});

// ---------------------------------------------------------------------------------------------
// Frame loop: renders only when something changes, and lowers the resolution if frames are slow.

let pixelRatio = Math.min(window.devicePixelRatio || 1, tierParams.maxRatio);
const maxRatio = pixelRatio;
let slowFrames = 0;
let fastFrames = 0;

/** What the scoreboard, the power bar and the bottom controls cover, for the top view to keep clear of. */
function topInsets(): Insets {
  const w = app.clientWidth;
  const h = app.clientHeight;
  // Upright there is height to spare, so the table also starts below the buttons in the top corners.
  const upright = h > w ? [hud.camButton] : [];
  const { left, top, right, bottom } = hud.edges([matchHud.board, killerBoard.root, ...upright], w);
  // On its side a phone has no height to spare: the table keeps it, under the see-through aim strip.
  return { top, right: w - right, bottom: h > 500 && bottom !== null ? h - bottom : 0, left };
}

/** A scoreboard or the controls came, went or changed size: fit the top view between them. */
const boardSizes = new ResizeObserver(() => {
  rig.resize(app.clientWidth, app.clientHeight, topInsets());
  dirty = true;
});
boardSizes.observe(matchHud.board);
boardSizes.observe(killerBoard.root);
hud.watchSize(boardSizes);

function resize(): void {
  const w = app.clientWidth;
  const h = app.clientHeight;
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(w, h);
  rig.resize(w, h, topInsets());
  framePreview();
  rig.snap();
  dirty = true;
}
window.addEventListener('resize', resize);

let lastT = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  const cue = cueBall();

  if (phase === 'striking') {
    strikeT += dt;
    dirty = true;
    if (strikeT >= 0.09 && pending) startPlayback();
    else if (replaying && strikeT < 0 && cue) {
      // Replay: side-on to the player down on the shot.
      const c = Math.cos(shot.aim);
      const sn = Math.sin(shot.aim);
      rig.shotView = {
        eye: { x: cue.pos.x - sn * 1.5 - c * 0.5, y: cue.pos.y + c * 1.5 - sn * 0.5, z: 0.75 },
        look: { x: cue.pos.x - c * 0.55, y: cue.pos.y - sn * 0.55, z: 0.05 },
        cut: strikeT + dt <= -REPLAY_PREROLL + 1e-6,
      };
    }
  }
  if (phase === 'playing' && playing) {
    if (!frozen) playT += dt * (viewer ? replaySpeed : 1);
    // The sounds of the shot as playback passes them (a fast-forward skips them).
    if (playT - heardTo < 0.25)
      for (const c of due(shotCues, heardTo, playT)) {
        sound.play(c);
        // A short buzz as a ball drops.
        if ((c.kind === 'drop' || c.kind === 'net') && haptics) navigator.vibrate?.(18);
      }
    for (const r of crowdCues) if (r.t > heardTo && r.t <= playT) crowd.react({ ...r, t: 0 });
    // The scoreboard's ball rail greys a ball out as it drops.
    if (match && !replaying)
      for (const e of playing.events)
        if (e.type === 'pocket' && e.t > heardTo && e.t <= playT) matchHud.railPotted(e.ball);
    heardTo = playT;
    // The drop animation keeps running after the simulation ends.
    ballsView.showFrame(playing, playT);
    if (playT >= playbackEnd(playing)) endPlayback();
    dirty = true;
  }

  editorBar.show(placing && !match && !killer && !viewer && phase === 'aim' && !menu.isOpen);
  syncUndo();
  if (!placing) removing = false;
  if (menu.isOpen) dirty = true;
  if (cue) {
    // While aiming the camera rides just above the cue when it is raised (chin on the cue).
    const raised =
      phase === 'aim' ? withClearance(shot).elevation : phase === 'striking' ? shot.elevation : 0;
    // The cue is drawn with its natural lift on top; the chin sits over the cue as drawn.
    const cueElevation = raised > 0 ? raised + NATURAL_LIFT : 0;
    const moving = rig.update(dt, cue.pos, cue.radius, shot.aim, cueElevation);
    if (moving) dirty = true;
    if (phase === 'playing' && shotCam) rig.shotView = shotCam.view(playT);
    if (phase !== 'playing') {
      // The cue draws back as the power bar is pulled, then drives through during the strike.
      const back = 0.015 + pull * 0.22;
      const gap = phase === 'striking' ? Math.max(0, back * (1 - (Math.max(0, strikeT) / 0.09) ** 2)) : back;
      const live = phase === 'aim' ? withClearance(shot) : shot;
      cueView.pose(cue.pos.x, cue.pos.y, cue.radius, live, gap);
      if (phase === 'aim') hud.setForcedElevation((live.elevation * 180) / Math.PI);
    }
  }
  updatePlayers(dt, cue);
  const tuning = phase === 'aim' ? careerTuning() : null;
  const sit = tuning ? shotSituation() : {};
  // The heart and why (money ball, frame ball, closing out); the kind of shot in its own tag.
  const pressured = tuning && (sit.pressure ?? 0) >= PRESSURE_BALL;
  matchHud.setPressure(pressured ? (sit.pressureKind ?? 'Pressure') : null, sit.pressure ?? 0);
  matchHud.setShot(tuning ? shotBadge(sit) : null);
  const swayed = shot;
  // In the career Touch decides how much of the squirt from side the guide allows for.
  const squirtShare = tuning ? tuning.squirt : guideSquirt ? 1 : 0;
  const guide =
    phase === 'aim' && cue
      ? computeGuide(
          game.table,
          balls,
          cueId,
          squirtShare ? swayed.aim + squirtShare * (launchDirection(cue, swayed) - swayed.aim) : swayed.aim,
        )
      : null;
  hud.setLimits(tuning);
  updateRing(tuning, cue, now);
  const speed = powerToSpeed(hud.power, game.maxSpeed);
  // 3-cushion is hard to read without a longer line: on to the first cushion and a stub of the
  // rebound, in the career too (whatever your Vision), unless it is switched off.
  const caromPath =
    guide && cushionLine && game.id === 'three-cushion' && !(match && aiTurn())
      ? cushionPath(game.table, balls, guide, cueId, shot.tip.b, speed)
      : null;
  const withCarom = (s: GuideShape | undefined): GuideShape | undefined =>
    caromPath ? { object: s?.object ?? defaultObject(guide!), cue: caromPath } : s;
  if (tuning && guide)
    guideView.update(
      placing ? null : guide,
      withCarom(careerShape(game.table, guide, tuning.vision, shot.tip.b, speed)),
    );
  else
    guideView.update(
      showGuide && !placing && !(match?.config.career && aiTurn()) ? guide : null,
      withCarom(undefined),
    );
  if (match && phase === 'aim') {
    const pocket = guide?.object ? pocketAhead(game.table, guide.object.from, guide.object.dir) : null;
    autoCall = guide?.object && pocket ? { ball: guide.object.id, pocket } : null;
    const free = !match.turn.decision && !match.rackResult && !aiTurn() && !picking;
    if (match.turn.cueBallChoices) {
      const choosing = picking?.kind === 'cue';
      matchHud.showCueBall(choosing ? 'tap a ball' : cueLabel(cueId), free || choosing);
    } else if (match.turn.mustNominate) {
      const aimed = guide?.object?.id ?? null;
      autoNominate = aimed && match.turn.targets.includes(aimed) ? aimed : null;
      matchHud.showNomination(manualNominate ?? autoNominate, manualNominate !== null, free);
    } else {
      const needsCall = match.turn.mustCall && !matchHud.pushOut && free;
      const call = manualCall ?? autoCall;
      matchHud.showCall(call, manualCall !== null, needsCall);
      showCallGlow(needsCall && call && call !== 'safety' ? call.pocket : null);
    }
  }
  if (phase !== 'aim' || !match) showCallGlow(null);

  sound.setCrowd(room?.people ?? 0);
  if (crowd.update(frozen ? 0 : dt)) {
    sound.crowd(crowd.pose);
    // With reduced motion they are heard but stay in their seats.
    const { clap, rise, gasp } = calm ? STILL : crowd.pose;
    if (room?.crowd) {
      const { uTime, uClap, uRise, uGasp } = room.crowd;
      uTime.value = crowd.time;
      uClap.value = clap;
      uRise.value = rise;
      uGasp.value = gasp;
    }
    dirty = true;
  }

  // What hangs over the table hides once the camera rises past it.
  if (room && tableView && room.update(rig.camera.position.y - tableView.floorZ, rig.mode === 'top'))
    dirty = true;
  if (dirty) {
    const t0 = performance.now();
    if (renderer.shadowMap.enabled) markShadowCasters();
    // The magnifier first: it borrows a corner of the canvas the main view then draws over.
    const contact = guide?.ghost;
    if (
      contact &&
      loupeOn &&
      !placing &&
      !menu.isOpen &&
      !picking &&
      !aiTurn() &&
      showGuide &&
      Loupe.helps(rig)
    )
      loupe.draw(renderer, scene, rig, contact, screenPoint(contact).y < app.clientHeight / 2);
    else loupe.hide();
    renderer.render(scene, rig.camera);
    adaptQuality(performance.now() - t0 + (now - lastT));
    dirty = false;
  }
  requestAnimationFrame(frame);
}

function updatePlayers(dt: number, cue: BallState | undefined): void {
  if (previewing) {
    // The customiser: player 1 stands for inspection, everyone else sits.
    players.forEach((p, i) => {
      p.chair.visible = false;
      if (p.update(dt, i === 0 ? { kind: 'watch', at: previewSpot() } : { kind: 'sit' }, dirty)) dirty = true;
      p.group.visible = i === 0;
    });
    cueView.group.visible = false;
    return;
  }
  const back = 0.015 + pull * 0.22;
  const gap = phase === 'striking' ? Math.max(0, back * (1 - (Math.max(0, strikeT) / 0.09) ** 2)) : back;
  players.forEach((p, i) => {
    const inMatch = match !== null || lagging !== null;
    // Practice has one player; the chairs come out for matches.
    p.chair.visible = inMatch;
    const here = i === 0 || inMatch;
    const want = playerWants(i, cue, gap);
    if (p.update(menu.isOpen ? 0 : dt, here ? want : { kind: 'sit' }, dirty)) dirty = true;
    // The player at the table would block the aim cam while aiming: cue only.
    const blocks =
      i === activePlayer() && rig.mode === 'aim' && phase !== 'playing' && !menu.isOpen && !replaying;
    p.group.visible = showPlayer && here && !blocks;
  });
  // One cue: while the player is up and walking they carry their own; once down on the shot the
  // shot cue (which follows the aim and stroke exactly) takes over.
  const a = players[activePlayer()];
  if (phase !== 'playing') cueView.group.visible = !(a && a.group.visible && !a.isDown);
  players.forEach((p, i) => (p.ownCue = !(i === activePlayer() && p.isDown && cueView.group.visible)));
}

/** Where a point on the table is on the game's screen, in pixels. */
function screenPoint(p: { x: number; y: number }): { x: number; y: number } {
  const v = toWorld(p.x, p.y, 0).project(rig.camera);
  return { x: ((v.x + 1) / 2) * app.clientWidth, y: ((1 - v.y) / 2) * app.clientHeight };
}

/**
 * What casts a shadow under the canopy: the balls, the cue and the players (solid meshes only: not
 * the balls' contact shadows, labels or guides). Their meshes are rebuilt now and then, so this is
 * checked before each frame; it is a short walk.
 */
function markShadowCasters(): void {
  const mark = (root: import('three').Object3D) =>
    root.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh && !m.castShadow && !(m.material as import('three').Material).transparent)
        m.castShadow = true;
    });
  mark(ballsView.group);
  mark(cueView.group);
  for (const p of players) mark(p.group);
}

function adaptQuality(ms: number): void {
  if (ms > 24) slowFrames++;
  else if (ms < 10) fastFrames++;
  if (slowFrames > 40 && pixelRatio > 1) {
    pixelRatio = Math.max(1, pixelRatio - 0.25);
    slowFrames = fastFrames = 0;
    resize();
  } else if (fastFrames > 240 && pixelRatio < maxRatio) {
    pixelRatio = Math.min(maxRatio, pixelRatio + 0.25);
    slowFrames = fastFrames = 0;
    resize();
  }
}

// ---------------------------------------------------------------------------------------------
// Boot

setGame(GAMES[0]!);
menu.open('home');
resize();
requestAnimationFrame(frame);

// Updates: a new version is put in straight away when nothing is in progress (at launch, or back
// on the home screen), so closing and reopening the app always brings it up to date. During a
// match, challenge or replay it waits, with a "Restart to update" button, and goes in as soon as
// the player is back home.
let offlineReady = false;
let updateWaiting = false;
const showStatus = (): void =>
  menu.setStatus(updateWaiting ? { offline: offlineReady, update: applyUpdate } : { offline: offlineReady });
const busy = (): boolean =>
  match !== null ||
  challenge !== null ||
  killer !== null ||
  lagging !== null ||
  tutorial !== null ||
  viewer !== null;
function applyUpdate(): void {
  void updateSW(true);
}
function maybeUpdate(): void {
  if (updateWaiting && !busy()) applyUpdate();
}
const updateSW = registerSW({
  immediate: true,
  onOfflineReady() {
    offlineReady = true;
    showStatus();
  },
  onNeedRefresh() {
    updateWaiting = true;
    showStatus();
    maybeUpdate();
  },
  onRegisteredSW(_url, reg) {
    // An installed copy that already works offline reports nothing new: say so from the cache.
    if (reg?.active && navigator.serviceWorker.controller) offlineReady = true;
    showStatus();
    if (!reg) return;
    // Look for a new version whenever the app comes back to the front, and hourly while open.
    const check = () => void reg.update().catch(() => {});
    // Browsers don't reliably check on launch (an installed app may not even navigate), so ask now.
    check();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
    });
    setInterval(check, 60 * 60 * 1000);
  },
});
// Ask the browser not to clear saved matches, replays and career progress under storage pressure.
void navigator.storage?.persist?.().catch(() => false);

void openShared();
window.addEventListener('hashchange', () => void openShared());

// Exposed for automated smoke tests.
(window as unknown as { __cuesports: unknown }).__cuesports = {
  shoot,
  /** Puts the table in a room (as practice would), e.g. to look round it. */
  room: (id: RoomId, seed = 7) => setRoom({ id, seed }),
  /** Free camera at `eye` looking at `look` (physics coordinates). */
  look: (eye: [number, number, number], look: [number, number, number]) => {
    rig.setMode('free');
    rig.orbit.target.copy(toWorld(...look));
    rig.persp.position.copy(toWorld(...eye));
    dirty = true;
  },
  /** The last frame's draw calls and triangles, and the quality tier. */
  /** The last frame's draw calls and triangles, and the quality tier. */
  perfTree: () => {
    const lines: string[] = [];
    const count = (o: import('three').Object3D): [number, number] => {
      if (!o.visible) return [0, 0];
      let n = 0,
        t = 0;
      const m = o as import('three').Mesh;
      if (m.isMesh || (o as import('three').Sprite).isSprite) {
        n++;
        const g = m.geometry;
        t += g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
      }
      for (const c of o.children) {
        const [a, b] = count(c);
        n += a;
        t += b;
      }
      return [n, Math.round(t)];
    };
    const show = (o: import('three').Object3D, d: number) => {
      const [n, t] = count(o);
      if (n < 3) return;
      lines.push('  '.repeat(d) + `${o.name || o.type} (${o.children.length}): ${n} draws, ${t} tris`);
      if (d < 4) for (const c of o.children) show(c, d + 1);
    };
    show(scene, 0);
    return lines.join('\n');
  },
  /** The crowd reacts (a test hook). */
  crowd: (clap: number, rise = 0, gasp = 0, hold = 4) => crowd.react({ t: 0, clap, rise, gasp, hold }),
  crowdPose: () => ({ ...crowd.pose }),
  /** The share of the crowd seen to clap. */
  crowdSeen: () => room?.crowd?.uClap.value ?? 0,
  roomPeople: () => room?.people ?? 0,
  perf: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, tier }),
  state: () => ({
    phase,
    balls,
    shot,
    lagging: lagging ? { lagger: lagging.lagger } : null,
    match: match
      ? {
          score: match.score,
          turn: match.turn,
          message: match.message,
          fouls: match.fouls,
          rack: match.rack,
          rackResult: match.rackResult,
        }
      : null,
  }),
  /** Starts a match with default settings (9-ball unless another game is given); player 1 breaks. */
  startMatch: (players?: [string, string], game?: MatchConfig['game']) => {
    const lag = forcedLag;
    forcedLag = 0;
    startMatch({
      ...DEFAULT_MATCH,
      players: players ?? DEFAULT_MATCH.players,
      game: game ?? DEFAULT_MATCH.game,
    });
    forcedLag = lag;
  },
  /** Decides the lag for matches started from now on (0 or 1), or makes it fair again (null). */
  lag: (p: 0 | 1 | null) => {
    forcedLag = p;
  },
  /** Takes a decision offered to the player at the table (e.g. 'play' or 'pass' after a push out). */
  decide: (choice: string) => {
    if (!match) return;
    match.decide(choice);
    balls = match.balls.map(cloneBall);
    if (match.reracked) ballsView.setBalls(balls);
    else ballsView.showState(balls);
    syncTurn();
  },
  /** Free camera at a physics-space eye position looking at a target (for screenshots). */
  view: (eye: [number, number, number], target: [number, number, number]) => {
    rig.setMode('free');
    hud.setCamera('free');
    rig.persp.position.set(eye[0], eye[2], -eye[1]);
    rig.orbit.target.set(target[0], target[2], -target[1]);
    rig.orbit.update();
    dirty = true;
  },
  /** Moves a ball (for scripted test set-ups). */
  place: (id: string, x: number, y: number) => {
    const b = balls.find((q) => q.id === id);
    if (!b || phase !== 'aim') return;
    b.pos = { x, y };
    b.state = 'stationary';
    delete b.pocket;
    ballsView.showState(balls);
    dirty = true;
  },
  /** Sets the aim angle in radians. */
  /** Opens a practice table for a game (no rules), e.g. 'snooker'. */
  practice: (id: string) => {
    match = null;
    setGame(GAMES.find((g) => g.id === id) ?? GAMES[0]!);
  },
  /** Sets the cue elevation in degrees. */
  elevation: (deg: number) => {
    shot.elevation = (deg * Math.PI) / 180;
    dirty = true;
  },
  aim: (rad: number) => {
    shot.aim = rad;
    rig.followAimInstantly();
    dirty = true;
  },
  /** Freezes playback of the current shot at time t (seconds), or resumes it with null. */
  seek: (t: number | null) => {
    frozen = t !== null;
    if (t !== null) playT = t;
    dirty = true;
  },
  /** Events of the shot being played. */
  events: () => playing?.events.filter((e) => e.type !== 'state') ?? [],
  /** Jumps to the end of the shot being played. */
  fastForward: () => {
    if (playing) playT = playbackEnd(playing);
  },
  /** Screen (client) position of a physics-space point on the table, for driving taps in tests. */
  screenOf: (x: number, y: number) => {
    const v = toWorld(x, y, cueBall()?.radius ?? 0.028).project(rig.camera);
    return fromApp(((v.x + 1) / 2) * canvas.clientWidth, ((1 - v.y) / 2) * canvas.clientHeight);
  },
  setCamera: (m: CameraMode) => {
    rig.setMode(m);
    hud.setCamera(m);
    dirty = true;
  },
};
