import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SKILL = process.env.ANATOMY_SKILL ?? join(homedir(), ".claude", "skills", "anatomy");
const k = await import(pathToFileURL(join(SKILL, "kit", "iso-kit.mjs")).href);
const { kitScript } = await import(pathToFileURL(join(SKILL, "scripts", "inline-kit.mjs")).href);

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";

const WIDTH = 600;
const HEIGHT = 440;
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

const DEFAULT_LIMIT = 4;
const LIMIT_RANGE = [2, 8];
const COUNTER_TICKS = 12;
const QUEUE_SLOTS = 8;
const START_MESSAGES = 2;
const WASHERS = START_MESSAGES + LIMIT_RANGE[1] * 2;

const PLATE = { x: -98, y: -98, w: 196, d: 196, r: 12 };
const PLATE_H = 10;
const FOOT_H = 5;

const BEZEL_R = 66;
const BEZEL_H = 1.2;
const TABLE_R = 60;
const TABLE_TOP = 5;
const TRACK_R = 47;
const DOTS_R = 30;
const DOT_COUNT = 6;

const NEST_R = 9;
const NEST_TOP = TABLE_TOP + 2.5;
const WASHER_R = 6.2;
const WASHER_H = 1.6;
const SPINDLE_R = 1.3;
const SPINDLE_TOP = NEST_TOP + WASHERS * WASHER_H + 3;

const STATION_R = 90;
const ANGLES = [45, 135, 225, 315].map((degrees) => degrees * DEG);
const CENTRES = ANGLES.map((angle) => [Math.cos(angle) * STATION_R, Math.sin(angle) * STATION_R]);
const BLOCK = 32;
const BLOCK_TOP = 8;
const PIN_R = 2.4;
const PIN_REST = 0.7;
const PIN_UP = 8;
const PINS = CENTRES.map(([x, y]) => [x - Math.sign(x) * 10.5, y - Math.sign(y) * 10.5]);

const DIAL = [CENTRES[0][0] + 2.5, CENTRES[0][1] + 2.5];
const DIAL_R = 12;
const DIAL_TOP = BLOCK_TOP + 4;

const TOWER = CENTRES[2];
const MAGAZINE = [Math.cos(ANGLES[2]) * TRACK_R, Math.sin(ANGLES[2]) * TRACK_R];
const MAGAZINE_Z = SPINDLE_TOP + 4.5;
const TOWER_TOP = MAGAZINE_Z + 27;

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [TOWER[0], TOWER[1], TOWER_TOP], [MAGAZINE[0], MAGAZINE[1], TOWER_TOP]],
  WIDTH,
  HEIGHT,
  { pad: 40, azimuth: 75 },
);

const at = (point) => k.iso(point, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const depth = ([x, y]) => k.depthOf([x, y, 0], P);
const byDepth = (points) => [...points].sort((a, b) => depth(a) - depth(b));
const blockOf = ([x, y]) => ({ x: x - BLOCK / 2, y: y - BLOCK / 2, w: BLOCK, d: BLOCK, r: 3 });

function liveSolid(paths, { part, tone = "hi", crease = "faint", lit = false }) {
  const shades = paths.shades.map((d, shade) => `<path class="iso-shade" data-shade="${shade}" data-k="s${shade}" d="${d ?? ""}"/>`).join("");
  return `<g class="iso-solid" data-part="${part}"${lit ? ' data-lit=""' : ""}><path class="iso-fill" data-k="fill" d="${paths.fill}"/>${shades}<path class="iso-top" data-k="top" d="${paths.top}"/><path class="iso-line iso-crease" data-tone="${crease}" data-k="crease" d="${paths.crease ?? ""}"/><path class="iso-line iso-edge" data-tone="${tone}" data-k="outline" d="${paths.outline}"/></g>`;
}

function plate() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 20))) {
    out.push(S(k.cylinder(x, y, 8, -PLATE_H - FOOT_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 6.2, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 10, 1.6), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "faint" }));
  const screws = k.corners(PLATE, 11);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.4, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));

  const label = { x: -26, y: 84.5, w: 52, d: 9, r: 1.5 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 4), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P, 3), { tone: "faint" }));
  out.push(L([[20, 2.9], [30, 4.5], [14, 6.1]].map(([length, y]) => k.lineOnTop([label.x + 5, label.y + y], [label.x + 5 + length, label.y + y], 0.8, P)).join(""), { tone: "lo", free: true }));
  out.push(D([at([label.x + 2.6, label.y + 4.5, 0.8]), at([label.x + label.w - 2.6, label.y + 4.5, 0.8])], { size: 0.45 }));

  const strip = { x: 85.5, y: -32, w: 7, d: 64, r: 1 };
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(strip.y + 4, strip.y + strip.d - 4, 4, 5, strip.x + 0.2, 0.6, [2, 3.3], P, "y");
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(D([at([strip.x + 3.5, strip.y + 2, 0.6]), at([strip.x + 3.5, strip.y + strip.d - 2, 0.6])], { size: 0.45 }));
  return out.join("");
}

function table() {
  const out = [];
  out.push(S(k.cylinder(0, 0, BEZEL_R, 0, BEZEL_H, P, 96), { tone: "lo", crease: "lo" }));
  const degrees = k.radialTicks(0, 0, BEZEL_R, 72, 6, BEZEL_H, [2, 3.2], P);
  out.push(L(degrees.minor, { tone: "lo" }), L(degrees.major, { tone: "mid" }));
  out.push(S(k.cylinder(0, 0, TABLE_R, 0, TABLE_TOP, P, 96, 1), { tone: "mid" }));
  out.push(L(k.ring(0, 0, TRACK_R + NEST_R + 1.6, TABLE_TOP, P, 96), { tone: "faint" }));
  out.push(L(k.ring(0, 0, TRACK_R - NEST_R - 1.6, TABLE_TOP, P, 96), { tone: "faint" }));
  const spots = Array.from({ length: DOT_COUNT }, (_, index) => at([Math.cos((index / DOT_COUNT) * TAU) * DOTS_R, Math.sin((index / DOT_COUNT) * TAU) * DOTS_R, TABLE_TOP]));
  out.push(`<g class="iso-dots" data-tone="mid" data-part="spots">${spots.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="0.8"/>`).join("")}</g>`);
  out.push(S(k.cylinder(0, 0, 14, TABLE_TOP, 4, P, 48, 0.8), { tone: "mid" }));
  out.push(D(Array.from({ length: 6 }, (_, index) => at([Math.cos((index / 6) * TAU) * 10.4, Math.sin((index / 6) * TAU) * 10.4, TABLE_TOP + 4])), { size: 0.45 }));
  out.push(S(k.cylinder(0, 0, 6, TABLE_TOP + 4, 3, P, 32, 0.5), { tone: "mid" }));
  out.push(L(k.knurl(0, 0, 6, TABLE_TOP + 4, TABLE_TOP + 7, 28, P), { tone: "lo" }));
  out.push(L(k.ring(0, 0, 2.2, TABLE_TOP + 7, P, 16), { tone: "lo" }));
  return out.join("");
}

function block(index) {
  const plan = blockOf(CENTRES[index]);
  const out = [`<path class="iso-halo" d="${k.haloOf(k.insetPlan(plan, 2), 0, 0.1, P)}" style="filter:blur(3px)"/>`];
  out.push(S(k.slabOf(plan, 0, BLOCK_TOP, P, 5, 0.8), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(plan, 2.4), BLOCK_TOP, P, 4), { tone: "faint" }));
  const [px, py] = PINS[index];
  const screws = k.corners(plan, 4.6).filter(([x, y]) => Math.hypot(x - px, y - py) > 8);
  out.push(D(screws.map(([x, y]) => at([x, y, BLOCK_TOP])), { size: 0.45 }));
  return out.join("");
}

function pin(index) {
  const [x, y] = PINS[index];
  return L(k.ring(x, y, PIN_R + 1.3, BLOCK_TOP, P, 20), { tone: "lo" }) + liveSolid(k.cylinder(x, y, PIN_R, BLOCK_TOP, PIN_REST, P, 20), { part: `pin${index}`, tone: "hi", crease: "lo" });
}

function gate() {
  const out = [block(0)];
  const [x, y] = DIAL;
  out.push(S(k.cylinder(x, y, DIAL_R, BLOCK_TOP, DIAL_TOP - BLOCK_TOP, P, 56, 0.6), { tone: "hi", crease: "lo" }));
  out.push(L(k.knurl(x, y, DIAL_R, DIAL_TOP - 2.4, DIAL_TOP, 60, P, 0.3), { tone: "lo" }));
  out.push(L(k.sideArc(x, y, DIAL_R, DIAL_TOP - 2.4, P, 32), { tone: "faint" }));
  out.push(L(k.ring(x, y, DIAL_R - 2.2, DIAL_TOP, P, 56), { tone: "lo" }));
  const ticks = k.radialTicks(x, y, DIAL_R - 3, COUNTER_TICKS, 3, DIAL_TOP, [1.6, 3], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(L(k.ring(x, y, 1.5, DIAL_TOP, P, 14), { tone: "mid" }));
  out.push(`<g class="iso-dots" data-tone="hi" data-part="mark"><circle r="1.1"/></g>`);
  out.push(`<path data-part="needle" class="iso-line" data-tone="hi" data-free="start" style="stroke-width:1.1" d=""/>`);
  out.push(pin(0));
  return out.join("");
}

function inbox() {
  const [cx, cy] = CENTRES[1];
  const out = [block(1)];
  const tray = { x: cx - 13, y: cy + 1.5, w: 24, d: 11.5, r: 1.2 };
  out.push(S(k.slabOf(tray, BLOCK_TOP, 1.2, P, 3, 0.3), { tone: "lo" }));
  const gap = (tray.w - 3) / QUEUE_SLOTS;
  out.push(L(Array.from({ length: QUEUE_SLOTS }, (_, slot) => k.planOutline({ x: tray.x + 1.5 + gap * slot + (gap - 1.6) / 2, y: tray.y + 1.6, w: 1.6, d: tray.d - 3.2, r: 0.7 }, BLOCK_TOP + 1.2, P, 3)).join(""), { tone: "mid" }));
  const knob = [cx - 6, cy - 8];
  out.push(S(k.cylinder(knob[0], knob[1], 2.2, BLOCK_TOP, 4.4, P, 16), { tone: "mid", crease: "none" }));
  out.push(`<g data-part="knob">${S(k.cylinder(knob[0], knob[1], 4.8, BLOCK_TOP + 3, 4, P, 28, 0.4), { tone: "hi", crease: "lo" })}${L(k.knurl(knob[0], knob[1], 4.8, BLOCK_TOP + 3, BLOCK_TOP + 7, 26, P), { tone: "lo" })}${L(k.ring(knob[0], knob[1], 2.6, BLOCK_TOP + 7, P, 16), { tone: "lo" })}</g>`);
  out.push(pin(1));
  return out.join("");
}

function handler() {
  const [cx, cy] = CENTRES[3];
  const out = [block(3)];
  const rack = { x: cx - 4, y: cy - 13, w: 15, d: 26, r: 1.5 };
  out.push(S(k.slabOf(rack, BLOCK_TOP, 1.6, P, 3, 0.3), { tone: "lo" }));
  out.push(D([at([rack.x + 2, rack.y + 2, BLOCK_TOP + 1.6]), at([rack.x + 2, rack.y + rack.d - 2, BLOCK_TOP + 1.6])], { size: 0.4 }));
  const tools = [[cx + 4.5, cy - 8, 12], [cx + 4.5, cy, 7], [cx + 4.5, cy + 8, 10]];
  for (const [x, y, height] of byDepth(tools.map(([x, y, height]) => [x, y, height]))) {
    out.push(S(k.cylinder(x, y, 3.1, BLOCK_TOP + 1.6, 2.6, P, 20, 0.3), { tone: "mid" }));
    out.push(L(k.knurl(x, y, 3.1, BLOCK_TOP + 1.6, BLOCK_TOP + 4.2, 16, P), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 1.5, BLOCK_TOP + 4.2, height, P, 14), { tone: "hi", crease: "none" }));
    out.push(S(k.cylinder(x, y, 2.1, BLOCK_TOP + 4.2 + height, 1.4, P, 16), { tone: "hi", crease: "lo" }));
  }
  out.push(pin(3));
  return out.join("");
}

function towerBase() {
  const [x, y] = TOWER;
  const out = [block(2)];
  out.push(S(k.cylinder(x, y, 6.5, BLOCK_TOP, 3, P, 28, 0.4), { tone: "mid" }));
  out.push(S(k.cylinder(x, y, 4, BLOCK_TOP + 3, MAGAZINE_Z + 4 - BLOCK_TOP - 3, P, 28), { tone: "mid", crease: "none", inner: L([24, 38].map((z) => k.sideArc(x, y, 4, z, P, 16)).join(""), { tone: "faint" }) }));
  out.push(pin(2));
  return out.join("");
}

function towerHead() {
  const [x, y] = TOWER;
  const [mx, my] = MAGAZINE;
  const out = [];
  const clampZ = MAGAZINE_Z + 4;
  const clamp = { x: x - 8, y: y - 8, w: 16, d: 16, r: 3 };
  out.push(S(k.slabOf(clamp, clampZ, 11, P, 4, 0.6), { tone: "mid" }));
  out.push(D([at([x - 4.6, y + 4.6, clampZ + 11]), at([x + 4.6, y - 4.6, clampZ + 11])], { size: 0.45 }));
  out.push(S(k.cylinder(x, y, 4, clampZ + 11, 5, P, 28), { tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(x, y, 4.8, clampZ + 16, 2, P, 28), { tone: "mid" }));
  const along = [Math.SQRT1_2, Math.SQRT1_2];
  const across = [-Math.SQRT1_2, Math.SQRT1_2];
  const reach = STATION_R - TRACK_R;
  const point = (s, t) => [x + along[0] * s + across[0] * t, y + along[1] * s + across[1] * t];
  const arm = [point(6, -3.5), point(reach - 7.6, -3.5), point(reach - 7.6, 3.5), point(6, 3.5)];
  out.push(S(k.extrude(arm, clampZ + 3, 5, P, { bevel: 0.5 }), { tone: "mid" }));
  out.push(D([at([...point(11, 0), clampZ + 8]), at([...point(reach - 12, 0), clampZ + 8])], { size: 0.45 }));
  out.push(S(k.cylinder(mx, my, 6.4, MAGAZINE_Z - 1.6, 1.6, P, 32), { tone: "mid" }));
  out.push(S(k.cylinder(mx, my, 7.5, MAGAZINE_Z, 6.5, P, 40), { tone: "hi", crease: "none" }));
  out.push(S(k.cylinder(mx, my, 8.8, MAGAZINE_Z + 6.5, 8, P, 44, 0.5), { tone: "mid" }));
  out.push(S(k.cylinder(mx, my, 7.5, MAGAZINE_Z + 14.5, 9, P, 40), { tone: "hi", crease: "lo", inner: L([16.6, 18.6, 20.6].map((z) => k.sideArc(mx, my, 7.5, MAGAZINE_Z + z, P, 28)).join(""), { tone: "faint" }) }));
  out.push(S(k.cylinder(mx, my, 8.2, MAGAZINE_Z + 23.5, 1.6, P, 40, 0.4), { tone: "mid" }));
  out.push(S(k.cylinder(mx, my, 2.6, MAGAZINE_Z + 25.1, 1.9, P, 18), { tone: "mid" }));
  out.push(L(k.knurl(mx, my, 2.6, MAGAZINE_Z + 25.1, MAGAZINE_Z + 27, 14, P), { tone: "lo" }));
  return out.join("");
}

function carrier() {
  const out = [`<path class="iso-halo" d="${k.cylinder(0, 0, NEST_R - 1, TABLE_TOP, 0.1, P, 28).fill}" style="filter:blur(3px)"/>`];
  out.push(S(k.cylinder(0, 0, NEST_R, TABLE_TOP, NEST_TOP - TABLE_TOP, P, 40, 0.5), { tone: "hi", crease: "lo", lit: true }));
  out.push(L(k.knurl(0, 0, NEST_R, TABLE_TOP, NEST_TOP, 34, P), { tone: "lo" }));
  for (let index = 0; index < WASHERS; index++) {
    const washer = S(k.cylinder(0, 0, WASHER_R, NEST_TOP + index * WASHER_H, WASHER_H, P, 32), { tone: "hi", crease: "lo", lit: true });
    out.push(`<g data-washer="${index}"${index < START_MESSAGES ? "" : ' style="display:none"'}>${washer}</g>`);
  }
  for (let count = 0; count <= WASHERS; count++) {
    const from = NEST_TOP + count * WASHER_H;
    const spindle = S(k.cylinder(0, 0, SPINDLE_R, from, SPINDLE_TOP - from, P, 14), { tone: "hi", crease: "none", lit: true }) + S(k.cylinder(0, 0, SPINDLE_R + 0.7, SPINDLE_TOP, 1, P, 14), { tone: "hi", crease: "lo", lit: true });
    out.push(`<g data-spindle="${count}"${count === START_MESSAGES ? "" : ' style="display:none"'}>${spindle}</g>`);
  }
  return out.join("");
}

const START = ANGLES[3] - TAU;
const startAt = [Math.cos(START) * TRACK_R, Math.sin(START) * TRACK_R, 0];
const far = [1, 3].sort((a, b) => depth(CENTRES[a]) - depth(CENTRES[b]));

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label:
    "A round indexing table on a square base plate. The table carries one spindle of washers past four stations at the corners: a pass counter with a limit mark, an inbox tray of eight slots with a separate stop knob, a tower that drops one washer onto the spindle, and a tool rack. Each station has a stop pin; the run ends at the station whose pin rises.",
  body: [
    plate(),
    table(),
    towerBase(),
    ...far.map((index) => (index === 1 ? inbox() : handler())),
    `<g data-part="carrier" transform="${k.translateAlong(P, startAt)}">${carrier()}</g>`,
    towerHead(),
    gate(),
  ],
});

const live = `
{
const P = ${JSON.stringify(P)};
const TAU = Math.PI * 2;
const ANGLES = ${JSON.stringify(ANGLES)};
const PINS = ${JSON.stringify(PINS)};
const DIAL = ${JSON.stringify(DIAL)};
const TRACK_R = ${TRACK_R}, TABLE_TOP = ${TABLE_TOP}, BLOCK_TOP = ${BLOCK_TOP}, PIN_R = ${PIN_R}, PIN_REST = ${PIN_REST}, PIN_UP = ${PIN_UP};
const DIAL_R = ${DIAL_R}, DIAL_TOP = ${DIAL_TOP}, TICKS = ${COUNTER_TICKS}, DOTS_R = ${DOTS_R};
const WASHERS = ${WASHERS}, START_MESSAGES = ${START_MESSAGES}, LOW = ${LIMIT_RANGE[0]}, HIGH = ${LIMIT_RANGE[1]};
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const part = (name) => svg.querySelector('[data-part="' + name + '"]');
const carrier = part("carrier");
const needle = part("needle");
const mark = part("mark").firstElementChild;
const knob = part("knob");
const spots = [...part("spots").children];
const pins = PINS.map((_, index) => part("pin" + index));
const washers = [...carrier.querySelectorAll("[data-washer]")];
const spindles = [...carrier.querySelectorAll("[data-spindle]")];
const carried = [...carrier.querySelectorAll(".iso-solid")];
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const ease = (t) => t * t * (3 - 2 * t);
const within = (value, low, high) => Math.min(high, Math.max(low, value));
const RUNS = [
  { reply: (pass) => (pass < 3 ? "tool" : "text") },
  { reply: () => "tool" },
  { reply: () => "tool", stopAfter: 2 },
  { reply: (pass) => (pass === 2 ? "fail" : "tool") },
];
const MOVE = 0.95, PAUSE = 0.32, WORK = 0.75, HOLD = 2.8;
let limit = ${DEFAULT_LIMIT}, script = 0, asked = false;
let run = { pass: 0, messages: START_MESSAGES, stop: false, over: -1, reply: "" };
let theta = ${START}, from = theta, to = ANGLES[0], moved = 0, station = 0, mode = "move", timer = 0;
let clock = 0, frame = 0, last = 0, visible = false;
let turn = 0, sink = 0, shown = -1, wasLit = true, ghosts = 0, ghostAt = -9;
const landed = Array.from({ length: WASHERS }, () => -9);
const heights = PINS.map(() => PIN_REST);
const drawn = PINS.map(() => -1);

const setSolid = (group, paths) => {
  for (const element of group.children) {
    const key = element.dataset.k;
    element.setAttribute("d", (key[0] === "s" ? paths.shades[Number(key[1])] : paths[key]) || "");
  }
};
const after = (angle, than) => {
  let next = angle;
  while (next <= than + 1e-6) next += TAU;
  while (next - TAU > than + 1e-6) next -= TAU;
  return next;
};
const outcome = (reply, stop) => {
  let pass = 0, messages = START_MESSAGES;
  for (;;) {
    if (pass >= limit) return { pass, messages, over: 0 };
    if (stop) return { pass, messages, over: 1 };
    pass++;
    const said = reply(pass);
    if (said === "fail") return { pass, messages, over: 2 };
    messages++;
    if (said !== "tool") return { pass, messages, over: 3 };
    messages++;
  }
};
const textOf = () => {
  const count = run.messages + " messages";
  if (run.over === 0) return "limit reached · " + run.pass + " of " + limit + " passes";
  if (run.over === 1) return "stopped · after pass " + run.pass + " · " + count;
  if (run.over === 2) return "model call failed · pass " + run.pass;
  if (run.over === 3) return "finished · pass " + run.pass + " · " + count;
  if (run.pass === 0) return "start · " + count + " · limit " + limit;
  return "pass " + run.pass + " of " + limit + " · " + count;
};
const describe = () => {
  const ends = ["The pass limit was reached.", "A stop was requested.", "The model call failed.", "The model finished."];
  stage.setAttribute("aria-valuenow", String(limit));
  stage.setAttribute("aria-valuetext", "Limit " + limit + " passes. " + (run.over < 0 ? (run.stop ? "Stop requested." : "Running.") : ends[run.over] + " " + textOf() + "."));
};
const placeMark = () => {
  const angle = (limit / TICKS) * TAU;
  const [x, y] = iso([DIAL[0] + Math.sin(angle) * (DIAL_R - 2.2), DIAL[1] - Math.cos(angle) * (DIAL_R - 2.2), DIAL_TOP], P);
  mark.setAttribute("cx", x.toFixed(1));
  mark.setAttribute("cy", y.toFixed(1));
};

function draw(dt, calm) {
  const follow = (value, target, seconds) => (calm || Math.abs(target - value) < 0.002 ? target : value + (target - value) * (1 - Math.exp(-dt / seconds)));
  carrier.setAttribute("transform", translateAlong(P, [Math.cos(theta) * TRACK_R, Math.sin(theta) * TRACK_R, 0]));
  spots.forEach((spot, index) => {
    const angle = theta + (index / spots.length) * TAU;
    const [x, y] = iso([Math.cos(angle) * DOTS_R, Math.sin(angle) * DOTS_R, TABLE_TOP], P);
    spot.setAttribute("cx", x.toFixed(1));
    spot.setAttribute("cy", y.toFixed(1));
  });
  turn = follow(turn, run.pass / TICKS, 0.16);
  const angle = turn * TAU;
  needle.setAttribute("d", lineOnTop([DIAL[0] - Math.sin(angle) * 2.6, DIAL[1] + Math.cos(angle) * 2.6], [DIAL[0] + Math.sin(angle) * (DIAL_R - 3.4), DIAL[1] - Math.cos(angle) * (DIAL_R - 3.4)], DIAL_TOP + 0.2, P));
  sink = follow(sink, run.stop ? -2.4 : 0, 0.07);
  knob.setAttribute("transform", translateAlong(P, [0, 0, sink]));
  const fading = !calm && clock - ghostAt < 0.4 ? ghosts : 0;
  washers.forEach((washer, index) => {
    const on = index < run.messages;
    const ghost = !on && index < fading;
    if (!on && !ghost) {
      if (washer.style.display !== "none") washer.style.display = "none";
      return;
    }
    const gone = ghost ? ease((clock - ghostAt) / 0.4) : calm ? 0 : 1 - ease(within((clock - landed[index]) / 0.34, 0, 1));
    washer.style.display = "";
    washer.style.opacity = String(1 - gone);
    washer.setAttribute("transform", translateAlong(P, [0, 0, gone * (ghost ? 3 : 5)]));
  });
  const stack = Math.max(run.messages, fading);
  if (stack !== shown) {
    spindles.forEach((spindle, count) => { spindle.style.display = count === stack ? "" : "none"; });
    shown = stack;
  }
  const lit = run.over < 0;
  if (lit !== wasLit) {
    carried.forEach((solid) => solid.toggleAttribute("data-lit", lit));
    wasLit = lit;
  }
  pins.forEach((pin, index) => {
    heights[index] = follow(heights[index], run.over === index ? PIN_UP : PIN_REST, 0.11);
    if (heights[index] !== drawn[index]) {
      setSolid(pin, cylinder(PINS[index][0], PINS[index][1], PIN_R, BLOCK_TOP, heights[index], P, 20));
      pin.toggleAttribute("data-lit", run.over === index);
      drawn[index] = heights[index];
    }
  });
  const text = textOf();
  if (readout.textContent !== text) readout.textContent = text;
}

const finish = (index) => { run.over = index; mode = "over"; timer = HOLD; describe(); };
const rest = (seconds) => { mode = "rest"; timer = seconds; };
const add = () => { if (run.messages < WASHERS) { landed[run.messages] = clock; run.messages++; } };
function arrive() {
  if (station === 0) return run.pass >= limit ? finish(0) : rest(PAUSE);
  if (station === 1) return run.stop ? finish(1) : rest(PAUSE);
  if (station === 2) {
    run.pass++;
    const said = RUNS[script].reply(run.pass);
    if (said === "fail") return finish(2);
    run.reply = said;
    add();
    if (RUNS[script].stopAfter === run.pass) { run.stop = true; describe(); }
    return rest(WORK);
  }
  if (run.reply !== "tool") return finish(3);
  add();
  rest(WORK);
}
const leave = (next) => { station = next; from = theta; to = after(ANGLES[next], theta); moved = 0; mode = "move"; };
function restart() {
  ghosts = run.messages;
  ghostAt = clock;
  script = (script + 1) % RUNS.length;
  run = { pass: 0, messages: START_MESSAGES, stop: false, over: -1, reply: "" };
  describe();
  leave(0);
}
function settleStill() {
  run = { ...outcome(RUNS[asked ? 1 : 0].reply, asked), stop: asked, reply: "" };
  theta = ANGLES[run.over];
  mode = "still";
  describe();
  draw(0, true);
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  clock += dt;
  if (mode === "move") {
    moved = Math.min(1, moved + dt / MOVE);
    theta = from + (to - from) * ease(moved);
    if (moved === 1) arrive();
  } else if (mode === "rest") {
    timer -= dt;
    if (timer <= 0) leave((station + 1) % ANGLES.length);
  } else if (mode === "over") {
    timer -= dt;
    if (timer <= 0) restart();
  }
  draw(dt, false);
  frame = visible && mode !== "still" ? requestAnimationFrame(tick) : 0;
}
const go = () => { if (!frame && visible && mode !== "still") { last = 0; frame = requestAnimationFrame(tick); } };
const begin = () => {
  if (still.matches) return settleStill();
  if (mode === "still") { run = { pass: 0, messages: START_MESSAGES, stop: false, over: -1, reply: "" }; leave(0); }
  go();
};
const stop = () => {
  if (still.matches) { asked = !asked; return settleStill(); }
  if (run.over >= 0) { timer = 0; return; }
  run.stop = true;
  describe();
};
const bound = (next) => {
  limit = within(next, LOW, HIGH);
  placeMark();
  if (still.matches) return settleStill();
  describe();
};
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) go(); }, { rootMargin: "120px 0px" }).observe(stage);
still.addEventListener("change", begin);
stage.addEventListener("click", stop);
stage.addEventListener("keydown", (event) => {
  if (event.key === " " || event.key === "Enter") { event.preventDefault(); return stop(); }
  let next = null;
  if (event.key === "ArrowUp" || event.key === "ArrowRight") next = limit + 1;
  if (event.key === "ArrowDown" || event.key === "ArrowLeft") next = limit - 1;
  if (event.key === "Home") next = LOW;
  if (event.key === "End") next = HIGH;
  if (next === null) return;
  event.preventDefault();
  bound(next);
});
placeMark();
describe();
draw(0, true);
begin();
}
`;

const body = k.plateHtml({
  fig: "Fig 1",
  title: "The run loop",
  hint: "Space or click: stop · ↑ ↓: limit",
  readout: `start · ${START_MESSAGES} messages · limit ${DEFAULT_LIMIT}`,
  keys: [
    { mark: "lit", label: "The spindle: one washer per message, and the whole stack goes round every pass" },
    { mark: "raised", label: "Four stations in lap order: pass counter, inbox, model, tool rack" },
    { mark: "edge", label: "Four stop pins, one per exit: the run ends where a pin rises" },
  ],
  caption:
    "steerloop's Run as an indexing table. One lap is one pass. The counter station stops the run when the needle has reached the limit mark (set to 4 here; steerloop's default is 12 model calls) and also stands for the timeout. The inbox has a tray of 8 slots for queued controls and a separate stop knob, so a stop is never lost to a full tray. The tower is the model call: it moves the counter on one tick and drops the reply onto the stack, or its pin rises when the call fails. At the tool rack a tool call adds one result and the table goes round again; a plain-text reply ends the run. The stack starts with 2 washers, the task and the stop instructions. Reviews are off by default and are not drawn.",
  body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="Agent run loop: arrow keys set the pass limit, Space requests a stop" aria-valuemin="${LIMIT_RANGE[0]}" aria-valuemax="${LIMIT_RANGE[1]}" aria-valuenow="${DEFAULT_LIMIT}">${svg}</div>`,
});

const file = theme === "light" ? "run-loop-light.html" : "run-loop.html";
writeFileSync(join(HERE, file), k.pageHtml({ title: "The run loop", theme, body, script: kitScript() + live }));
console.log("wrote", file);
