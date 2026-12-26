// The story: a nest built for two, three eagles worth knowing, and one you would fall out of the sky with.
import * as THREE from 'three';
import { roadX, roadZ } from './city.js';
import { NEST, ISLE, CITY, LEDGE, heightAt } from './terrain.js';
import { STAGE } from './sets.js';
import { clamp, lerp, smooth, damp, wrapAngle, TAU } from './util.js';
const V3 = THREE.Vector3, P = (x, y, z) => new V3(x, y, z), AV = roadX(8), WEST = P(-1, 0, 0), UP = P(0, 1, 0);
export const SPOT = { nest: P(NEST.x - 4.6, 0, NEST.z + 0.6), pier: P(-1322, 6.4, 165), sand: P(-1012, 0, -330), roof: P(...STAGE.roof), ledge: P(LEDGE.x - 10, 0, LEDGE.z), tower: P(...STAGE.tower), wreck: P(ISLE.x - 34, 0, ISLE.z + 20) };
export const IDS = ['river', 'sol', 'juno'], NAME = { river: 'River', sol: 'Sol', juno: 'Juno' };
export const ranked = (g) => [...IDS].sort((a, b) => (g.save.bond[b] || 0) - (g.save.bond[a] || 0));

// ---------- staging ----------
const face = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
/** Put the player and another eagle side by side, turned towards each other and the view */
export function stage(g, id, spot, view = WEST, sep = 1.75) {
  const p = g.player, F = view.clone().setY(0).normalize(), ax = P(-F.z, 0, F.x), y = (x, z) => g.solids.floor(x, z, spot.y > 1 ? spot.y + 0.6 : 2000), put = (s) => { const x = spot.x + ax.x * s, z = spot.z + ax.z * s; return P(x, y(x, z), z); }, A = put(-sep / 2), B = put(sep / 2), yaw = (s) => Math.atan2(F.x + ax.x * s * 1.5, F.z + ax.z * s * 1.5);
  p.puppet = null; p.free = false; p.place(A.x, A.y, A.z, yaw(1)); p.eagle.still = false; snapPose(p.eagle); if (id) { const m = g.mates[id]; m.buddy = false; m.landing = false; m.carrying = false; m.e.grip.clear(); m.perch(B.x, B.y, B.z, yaw(-1)); m.look = g.eyes; m.turnTo = 0; p.lookAt = () => m.head; } else p.lookAt = null; g.stopFollow(id); g.magsHome(); for (const q of IDS) if (q !== id) { const m = g.mates[q]; if (m.mode === 'off' || Math.hypot(m.pos.x - spot.x, m.pos.z - spot.z) > 45) continue; const h = g.homeOf(q); if (Math.hypot(h[0] - spot.x, h[2] - spot.z) > 45) g.goHome(q); else m.hide(); } return { A, B, F, ax };
}
const snapPose = (e) => { const S = e.s; S.fold.x = S.stand.x = 1; S.fold.v = S.stand.v = 0; for (const k of ['amp', 'legs', 'brake', 'tuck', 'bank', 'pitch', 'grip']) S[k].x = S[k].v = 0; e.act = null; };
const withMags = (g, spot = SPOT.nest) => { const s = stage(g, null, spot), x = spot.x + s.ax.x * 1.1 + s.F.x * 0.5, z = spot.z + s.ax.z * 1.1 + s.F.z * 0.5; g.mags.at(x, g.solids.floor(x, z, 2000), z, Math.atan2(s.F.x - s.ax.x, s.F.z - s.ax.z)); g.mags.lookAt = g.eyes; g.player.lookAt = () => g.mags.headPos; return s; };
const wing = (a, o = {}) => Object.assign(a, { flap: 0, rate: 2.7, tuck: 0, fold: 0, bank: 0, pitch: 0, yaw: 0, legs: 0, grip: 0, stand: 0, brake: 0, headYaw: 0, headPitch: 0.04, fan: 0.3, load: 0.2, walk: 0, crouch: 0, level: 0 }, o);
const lead = (fn) => (g) => fn(NAME[g.save.mate], g.save.mate, g);
const spread = P(0, 0, 0), T1 = P(0, 0, 0), T2 = P(0, 0, 0), Q = new THREE.Matrix4();

// ---------- playable steps ----------
const climb = (m, id, words) => ({ with: id, say: words, start(g) { this.id = id === 'mate' ? g.save.mate : id; }, tick(g) { const y = g.player.pos.y; let best = null, bd = 1e9; for (const t of g.thermals) { if (t.top < m - 60) continue; const d = Math.hypot(t.x - g.player.pos.x, t.z - g.player.pos.z); if (d < bd) { bd = d; best = t; } } if (best) g.goal = T1.set(best.x, Math.min(m, Math.max(y + 30, heightAt(best.x, best.z) + 60)), best.z); if (y >= m) return true; return `Ride the warm air up to ${m} m with ${NAME[this.id]} (${Math.round(y)} m)`; } });
const reach = (at, r, text) => ({ text, tick(g) { g.goal = at; return g.player.pos.distanceTo(at) < r ? true : text; } });
const pause = (s) => ({ start() { this.t = 0; }, tick(g, dt) { this.t += dt; return this.t > s ? true : ''; } });
const scene = (fn) => ({ scene: fn });

const CHASE = [P(-1330, 24, 40), P(-1200, 18, -140), P(-1060, 13, -260), P(-960, 15, -275), P(-845, 17, -240), P(-838, 19, -60), P(-838, 20, 160), P(-838, 18, 330), P(-880, 20, 395), P(-1000, 15, 385), P(-1140, 26, 330), P(-1290, 58, 262), P(-1390, 46, 165)];
const DUET = [P(1540, 372, -440), P(1330, 350, -330), P(1000, 262, -160), P(600, 190, 20), P(200, 168, 160), P(-180, 172, 250), P(-560, 150, 170), P(-900, 116, -80), P(-1130, 76, -420), P(-1290, 48, -820), P(-1440, 44, -1140), P(-1480, 24, -1300), P(-1540, 40, -1450), P(-1800, 78, -1500), P(-2120, 100, -1390), P(-2290, 104, -1160), P(-2150, 92, -960), P(-1860, 80, -860), P(-1640, 92, -660), P(-1560, 110, -400)];

export const MISSIONS = (city) => {
  const tower = SPOT.tower, L = LINES, W = city.landmarks.wheel.position, B = city.landmarks.bridge;
  return [
    // ---------------- 1 ----------------
    { name: 'A nest for two', at: P(NEST.x, 0, NEST.z), auto: true, reward: 100, steps: [
      scene((g) => ({ hour: 17.15, setup: () => withMags(g), beats: [
        { d: 6.5, title: ['A nest for two', 'Chapter one'], shot: (t, c) => { const k = smooth(0, 7, t); c.pos.set(NEST.x + lerp(10.5, -1.0, k), heightAt(NEST.x, NEST.z) + lerp(3.3, 1.25, k), NEST.z + lerp(-2.2, -0.7, k)); c.look.set(NEST.x - 5.4, heightAt(NEST.x, NEST.z) + lerp(1.5, 0.75, k), NEST.z + lerp(0.2, 0.7, k)); c.fov = lerp(50, 40, k); c.dof = 0; } },
        { say: 'Mags: Four hundred sticks. I counted. You built it wide enough for two.', shot: 'on:mags' },
        { say: 'Mags: And then you sat in it on your own for three winters.', shot: 'over:you:mags', act: { you: 'droop' } },
        { say: 'Mags: Eagles mate for life, featherweight. No pressure. But the good ones do not come to your door.', shot: 'two' },
        { shot: 'on:you:mags', keep: true, ask: [
          { t: 'I like the quiet.', then: [{ say: 'Mags: You talk to a magpie about your feelings. You do not like the quiet.', shot: 'on:mags' }] },
          { t: 'What if nobody fits?', then: [{ say: 'Mags: Then you had a lovely flight and met some people. Terrible. But somebody fits.', shot: 'on:mags' }] },
          { t: 'So who is out there?', then: [{ say: 'Mags: A thief at the bay. A hermit on the mountain. And a snob downtown. I like all three, and I do not like anybody.', shot: 'on:mags' }] }] },
        { say: 'Mags: Go down to the bay and catch a fish. Nobody ever found love on an empty stomach.', shot: 'view', act: { you: 'stretch' } }] })),
      { say: ['Mags: Stretch those wings. Follow the rings down to the water.'], rings: [P(1430, 330, -400), P(1200, 262, -330), P(930, 200, -210), P(640, 150, -40), P(320, 116, 120), P(-60, 84, 260), P(-420, 64, 220), P(-800, 62, 100), P(-1090, 30, 20)], text: 'Fly through the rings to the bay' },
      { say: ['Mags: See the silver flashes? Hold grab and let instinct do the rest.'], grab: ['fish'], n: 1, text: 'Catch a fish in the bay', at: P(-1230, 0, 0) },
      pause(0.9), scene(steal),
      { say: ['River: Yoink!', 'River: Finders keepers! Fliers keepers!'], start(g) { const m = g.mates.river; this.t = 0; const f = P(Math.sin(m.yaw), 0, Math.cos(m.yaw)), a = m.pos.clone().addScaledVector(f, 55).setY(Math.max(m.pos.y + 9, 22)); let bi = 0, bs = 1e9; CHASE.forEach((q, i) => { const s = q.distanceTo(a) + (q.clone().sub(a).dot(f) < 0 ? 260 : 0); if (s < bs) { bs = s; bi = i; } }); const loop = [...CHASE.slice(bi), ...CHASE, ...CHASE.slice(0, bi)]; m.path([m.pos.clone(), a, ...loop], (q) => { const d = q.pos.distanceTo(g.player.pos); if (this.t < 14) return d < 26 ? 46 : d < 60 ? 33 : d < 130 ? 25 : 16; const k = this.t > 50 ? 0.72 : this.t > 28 ? 0.88 : 1; return (d < 14 ? 35 : d < 45 ? 31 : d < 130 ? 24 : 15) * k; }, () => { this.t = 99; }); m.look = null; }, tick(g, dt) { this.t += dt; const m = g.mates.river, d = m.pos.distanceTo(g.player.pos); g.goal = m.pos; if (this.t > 16 && !this.s1) { this.s1 = 1; g.hud.say(['River: You are fast for somebody who sulks in a tree!']); } if (d < 7 && this.t > 8) { g.fx.feathers(m.pos, 10); g.audio.grab(); g.slow = 0.7; return true; } return `Catch River (${Math.round(d)} m)`; } },
      scene((g) => ({ hour: 17.75, with: 'river', setup: () => stage(g, 'river', SPOT.pier), beats: [
        { d: 2.6, shot: 'wide', act: { river: 'shake' } },
        { say: 'River: All right, all right. You got me. Nobody gets me.', act: { river: 'laugh' } },
        { say: 'River: I was going to give it back. Most of it. The tail, definitely.', shot: 'over:river:you' },
        { shot: 'on:you:river', keep: true, act: { you: ['tilt', 1] }, ask: [
          { t: 'Keep it. Best flight I have had all year.', bond: { river: 2 }, then: [{ say: 'River: Oh. You cannot just say things like that. I have a reputation.', act: { river: ['tilt', -1] } }] },
          { t: 'You could have asked.', bond: { river: 1 }, then: [{ say: 'River: Where is the fun in that? Next time I will ask. And then I will steal it.', act: { river: 'laugh' } }] },
          { t: 'That was my breakfast.', then: [{ say: 'River: Was. What a beautiful word.', act: { river: 'nod' } }] }] },
        { say: 'River: I am River. I live wherever the fish are.', shot: 'two' },
        { say: 'River: I am robbing every last french fry on Neon Shore. Come and be a bad influence on me.', shot: 'view', act: { river: ['nuzzle', 1] } }] }))],
      end: 'Mags: I saw that. You were smiling. With a beak. It was unsettling.' },

    // ---------------- 2 ----------------
    { name: 'Fries for two', at: P(-1012, 0, -330), reward: 300, steps: [
      scene((g) => ({ hour: 16.9, with: 'river', setup: () => stage(g, 'river', SPOT.sand), beats: [
        { say: 'River: You came. I had a whole speech ready in case you did not.', shot: 'two', act: { river: 'mantle' } },
        { say: 'River: Rules. First to five snacks. Nobody takes ice cream from anyone small.', act: { river: 'nod' } },
        { say: 'River: Loser says something nice. Go!', shot: 'low', act: { river: 'bow' } }] })),
      { with: 'river', grab: ['fries', 'icecream', 'hotdog'], n: 5, text: 'Steal snacks before River does', at: P(-960, 0, -200), start(g) { g.riv = 0; this.t = 13; }, more(g, dt) { this.t -= dt; if (this.t < 0 && g.riv < 4) { this.t = 15; g.riv++; const m = g.mates.river; g.fx.feathers(m.pos, 3); g.hud.say([['River: Hot dog! Still hot!', 'River: That one had two scoops. Two!', 'River: I am not even hungry. This is art.', 'River: One more and I win!'][g.riv - 1]]); } return `. River has ${g.riv}`; } },
      { with: 'river', say: ['River: I am too full to fly straight. Perfect. Follow me through the big wheel!'], rings: [P(W.x + 6, 34, W.z - 210), P(W.x, W.y, W.z - 46), P(W.x, W.y, W.z + 40), P(W.x - 80, 40, W.z + 150), P(W.x - 230, 22, W.z + 40), P(W.x - 220, 24, W.z - 200), P(-1130, 46, -460), P(-1010, 72, -640)], text: 'Show off with River' },
      scene((g) => ({ hour: 18.55, with: 'river', setup: () => stage(g, 'river', SPOT.roof), beats: [
        { d: 3.4, shot: 'view' },
        { say: g.riv >= 4 ? 'River: You only just beat me. So, something nice. You steal like you mean it.' : 'River: You won. I let you. I did not let you. Something nice: you steal like you mean it.', shot: 'on:river', act: { river: 'laugh' } },
        { say: 'River: Can I tell you a thing that is not funny?', shot: 'two', act: { river: 'droop' } },
        { say: 'River: I take the fish because then somebody comes after me. It is nice, being chased. Then they get it back, and they go home.', shot: 'over:river:you' },
        { shot: 'on:you:river', keep: true, ask: [
          { t: 'I did not go home.', bond: { river: 2 }, then: [{ say: 'River: No. You did not.', act: { river: ['tilt', -1] }, d: 3.2 }, { say: 'River: You are also sitting on the last fry, by the way.', act: { river: 'laugh' } }] },
          { t: 'You could just invite them.', bond: { river: 1 }, then: [{ say: 'River: Invite them. With words. You are a strange and brave bird.', act: { river: 'nod' } }] },
          { t: 'People do like their fish.', then: [{ say: 'River: Ha! Yes. That is fair.', act: { river: 'laugh' } }] }] },
        { say: 'River: Whoever ends up in that big nest of yours is going to be very lucky. And very badly behaved.', shot: 'view' }] }))],
      end: 'Mags: Salty. Greasy. Sweet. I mean the fries.' },

    // ---------------- 3 ----------------
    { name: 'Thin air', at: P(SPOT.ledge.x, 0, SPOT.ledge.z), hint: 'Ride the warm air by your nest, then fly up to the snow line', reward: 500, steps: [
      scene((g) => ({ hour: 15.6, with: 'sol', setup: () => stage(g, 'sol', SPOT.ledge), beats: [
        { d: 4.5, shot: 'wide', title: ['Thin air', 'Mount Talon'] },
        { say: 'Sol: You flap a great deal.', act: { sol: 'look' }, d: 3.4 },
        { say: 'Sol: I watched you cross the valley. Four hundred beats. The wind would have carried you for nothing.', shot: 'over:sol:you' },
        { shot: 'on:you:sol', keep: true, act: { you: 'shake' }, ask: [
          { t: 'Show me how.', bond: { sol: 2 }, then: [{ say: 'Sol: Good. Everyone tells me how far they can fly. Nobody asks how little it takes.', act: { sol: 'nod' } }] },
          { t: 'You counted?', bond: { sol: 1 }, then: [{ say: 'Sol: It is a quiet mountain. Visitors are interesting.', act: { sol: ['tilt', 1] } }] },
          { t: 'I was in a hurry.', then: [{ say: 'Sol: Has it arrived yet? The thing you were hurrying to?', act: { sol: ['tilt', 1] } }] }] },
        { say: 'Sol: Come. Open your wings and do nothing. It is harder than it sounds.', shot: 'view', act: { sol: 'stretch' } }] })),
      climb(1050, 'sol', ['Sol: Lean into the warm air and circle. Let the mountain do the lifting.', 'Sol: There. Do you feel it? That is the rock breathing out.']),
      { with: 'sol', say: ['Sol: Now the other half. Fold everything, and trust the ground to wait for you.'], start() { this.top = 0; }, tick(g) { const v = Math.round(g.player.speed * 3.6); this.top = Math.max(this.top, v); if (v >= 260) { g.slow = 0.9; return true; } g.goal = null; return `Dive with Sol until you reach 260 km/h (${v} now)`; } },
      pause(1.6), scene((g) => ({ hour: 17.55, with: 'sol', setup: () => stage(g, 'sol', SPOT.ledge), beats: [
        { d: 3.4, shot: 'view' },
        { say: 'Sol: You laughed. On the way down. I do not think you know that you did.', shot: 'on:sol', act: { sol: ['tilt', 1] } },
        { say: 'Sol: I had a mate, once. Nine summers. Then one autumn the sky only had me in it.', shot: 'two', act: { sol: 'droop' } },
        { say: 'Sol: So I came up here. It is easier to be alone in a place where nobody else could live.', shot: 'over:sol:you' },
        { shot: 'on:you:sol', keep: true, ask: [
          { t: 'You can stop there. I will just sit with you.', bond: { sol: 2 }, then: [{ say: 'Sol: Then sit.', d: 3, shot: 'two' }, { say: 'Sol: It is warmer with two. I had forgotten the numbers.', act: { sol: ['nuzzle', 1] } }] },
          { t: 'Do you still look for them?', bond: { sol: 1 }, then: [{ say: 'Sol: Less each year. Today I forgot to. I noticed that.', act: { sol: 'look' } }] },
          { t: 'You should try the city.', then: [{ say: 'Sol: Perhaps. I hear the thermals there smell of onions.', act: { sol: 'nod' } }] }] },
        { say: 'Sol: Come back when the wind is from the west. Or when it is not.', shot: 'view' }] }))],
      end: 'Mags: A hermit who invites you back. That is basically a parade.' },

    // ---------------- 4 ----------------
    { name: 'The proudest bird downtown', at: tower, reward: 700, hint: 'Fly to the light on the tallest roof downtown', steps: [
      scene((g) => ({ hour: 17.3, with: 'juno', view: P(-1, 0, 0.35), setup: () => stage(g, 'juno', tower, P(-1, 0, 0.35)), beats: [
        { d: 4.2, shot: 'wide', title: ['The proudest bird downtown', 'The tallest roof in the city'] },
        { say: 'Juno: You are standing on my building.', act: { juno: 'mantle' } },
        { say: 'Juno: You are from the hills. I can tell. You land like a dropped suitcase.', shot: 'over:juno:you' },
        { shot: 'on:you:juno', keep: true, ask: [
          { t: 'Race me, then.', bond: { juno: 2 }, then: [{ say: 'Juno: Oh, it talks. Good. Try to see more of me than my tail.', act: { juno: 'bow' } }] },
          { t: 'It is a very nice building.', bond: { juno: 1 }, then: [{ say: 'Juno: Flattery. Accurate flattery. You may race me.', act: { juno: ['tilt', 1] } }] },
          { t: 'I can leave.', then: [{ say: 'Juno: You could. You have not. So race me.', act: { juno: ['tilt', 1] } }] }] },
        { say: 'Juno: Down the avenue, over the bay, round the lighthouse. Win or lose, you finish.', shot: 'low' }],
      after: () => { g.player.place(AV, 70, roadZ(18), Math.PI); g.player.perched = false; g.player.speed = 26; } })),
      { say: ['Juno: Keep up, suitcase.'], race: [P(AV, 60, roadZ(15)), P(AV, 46, roadZ(12)), P(AV, 40, roadZ(9)), P(AV, 48, roadZ(6)), P(AV - 60, 66, roadZ(3) + 40), P(roadX(5), 60, roadZ(3)), P(roadX(2), 50, roadZ(3)), P(-1040, 42, -1200), P(-1360, 20, -1262), P(-1480, 20, -1330), P(-1720, 30, -1420), P(-2020, 52, -1400), P(-2235, 62, -1240), P(-2080, 66, -1060), P(-1760, 60, -960)], text: 'Race Juno to the last ring' },
      scene((g) => ({ hour: 20.6, with: 'juno', view: P(-1, 0, 0.35), setup: () => stage(g, 'juno', tower, P(-1, 0, 0.35)), beats: [
        { d: 3.6, shot: 'view' },
        ...(g.raceWon ? [{ say: 'Juno: You cut inside me at the bridge. Nobody cuts inside me.', shot: 'on:juno', act: { juno: 'shake' } }] : [{ say: 'Juno: You lost. And you finished anyway. Most of them turn off at the third ring and remember an appointment.', shot: 'on:juno', act: { juno: ['tilt', 1] } }]),
        { say: 'Juno: Do you know why I live up here? Everyone in this city looks up at me. In all that time, nobody has ever come looking for me.', shot: 'two', act: { juno: 'look' } },
        { say: 'Juno: That does not leave this roof.', shot: 'over:juno:you' },
        { shot: 'on:you:juno', keep: true, ask: [
          { t: 'I came looking for you.', bond: { juno: 2 }, then: [{ say: 'Juno: You are standing very close to the edge, saying things like that.', act: { juno: 'mantle' }, d: 4 }] },
          { t: 'It must get lonely.', bond: { juno: 1 }, then: [{ say: 'Juno: It gets quiet. I tell everyone I like the quiet.', act: { juno: 'droop' } }] },
          { t: 'They are missing a very good crest.', bond: { juno: 1 }, then: [{ say: 'Juno: It is an excellent crest. Thank you for noticing it before the view.', act: { juno: 'mantle' } }] }] },
        { say: 'Juno: Same time tomorrow. I will not be waiting. I will simply also be here.', shot: 'view' }] }))],
      end: 'Mags: You looked at that crest for eleven seconds. I had a stopwatch. I have since lost it to a smarter magpie.' },

    // ---------------- 5 ----------------
    { name: 'Something shiny', at: P(roadX(9), 0, roadZ(16) - 30), reward: 700, steps: [
      { say: ['Mags: Three good birds, and you were going to turn up with nothing? You bring a gift. Magpie law.', 'Mags: A delivery drone is circling Midtown with a gold case. Nobody has tipped it all day.'], courier: [P(roadX(4), 46, roadZ(6)), P(roadX(4), 52, roadZ(13)), P(roadX(11), 60, roadZ(13)), P(roadX(11), 50, roadZ(6))], text: 'Snatch the gold case from the delivery drone' },
      { say: ['Mags: Ooh, it rattles. Bring it home, and no peeking.'], land: P(NEST.x, 0, NEST.z), text: 'Land at your nest with the case' },
      scene((g) => ({ hour: 18.0, setup: () => withMags(g), beats: [
        { say: 'Mags: Let us see. Papers, papers, a sandwich, and a compass. Oh, that is pretty.', shot: 'on:mags' },
        { say: 'Mags: It does not point north. It points home. Wherever you decide that is.', shot: 'two', act: { you: ['tilt', 1] } },
        { say: 'Mags: Do not give it to me. I would sell it. Give it to somebody you would come back for.', shot: 'on:mags' }] }))],
      end: 'Mags: Come back to the nest when you are ready. One call carries the whole coast.' },

    // ---------------- 6 ----------------
    { name: 'One call', at: P(NEST.x, 0, NEST.z), reward: 0, steps: [
      scene((g) => { const back = {}; const list = () => IDS.filter((k) => !back[k]).map((k) => ({ t: L[k].call, run: () => { g.save.mate = k; }, then: answer(g, k, back, list) }));
        return { hour: 17.35, setup: () => withMags(g), beats: [
          { d: 3.6, shot: 'view', title: ['One call', 'Your nest, at sunset'] },
          { say: 'Mags: So. You have met them all, you have the compass, and the sun is doing the thing.', shot: 'on:mags' },
          { say: 'Mags: Who are you calling?', shot: 'two', act: { you: 'shake' } },
          { shot: 'on:you:mags', keep: true, ask: list() }] }; }),
      { keep: true, mood: 'tender', start(g) { this.k = 0; this.t = 0; this.said = 0; const m = g.mates[g.save.mate], L2 = L[g.save.mate].duet; g.hud.say([L2[0]]); this.L = L2; m.buddy = false; m.path([m.pos.clone(), m.pos.clone().add(P(-12, 5, 0)), ...DUET], (q) => lerp(34, 13, clamp((q.pos.distanceTo(g.player.pos) - 4) / 34)), (q) => { q.follow(4, 1, 2); }); m.look = g.eyes; }, tick(g, dt) { const m = g.mates[g.save.mate], d = m.pos.distanceTo(g.player.pos), near = d < 30 && !g.player.perched; g.goal = m.pos; if (near) { this.k += dt / 58; if (Math.random() < dt * 9) { const u = Math.random(); T1.copy(m.pos).lerp(g.player.pos, u); g.fx.emit(T1, T2.set(0, 0.6, 0), { kind: 1, life: 1.6, s0: 0.10, s1: 0.02, c: [6, 3.2, 1.6], drag: 1 }); } } if (this.k > 0.3 && this.said < 1) { this.said = 1; g.hud.say([this.L[1]]); } if (this.k > 0.68 && this.said < 2) { this.said = 2; g.hud.say([this.L[2]]); } g.storm = smooth(0.62, 1, this.k) * 0.8; if (this.k >= 1) return true; return `Fly wing to wing with ${m.name} (${Math.round(this.k * 100)}%)`; } },
      scene(blown)], done: ['The storm', 'Your mate is out there'] },

    // ---------------- 7 ----------------
    { name: 'Into the storm', at: P(NEST.x, 0, NEST.z), auto: true, reward: 2000, steps: [
      scene((g) => ({ hour: 18.4, storm: 0.8, setup: () => { withMags(g); lost(g); }, beats: [
        { d: 3.2, shot: 'view' },
        { say: lead((n) => `Mags: The wind took ${n} straight out over the bay. I lost sight of them.`)(g), shot: 'on:mags' },
        { say: 'Mags: But they still have that silly compass. It does not point north, and it is not pointing at the nest. It is pointing at you.', shot: 'over:you:mags', act: { you: 'droop' } },
        { shot: 'on:you:mags', keep: true, ask: [
          { t: 'I am going out there.', then: [{ say: 'Mags: I know you are. So look west. See that gold light, low down? That is no star.', shot: 'on:mags' }] },
          { t: 'What if I am not enough?', then: [{ say: 'Mags: You are the one it points at. You are plenty. Now look west. See the gold?', shot: 'on:mags' }] }] },
        { act: { you: 'screech' }, d: 1.8, shot: 'low' }] })),
      { storm: 1, say: ['Mags: Follow the gold! It is only weather. Loud, wet weather.'], start(g) { lost(g); }, rings: [P(1240, 290, -600), P(820, 250, -860), P(360, 235, -1120), P(-140, 205, -1290), P(-640, 140, -1390), P(-1130, 78, -1420), P(-1600, 58, -1390), P(-1960, 60, -1300)], text: 'Follow the gold lights to the lighthouse' },
      { storm: 1, say: [lead((n) => `Mags: There, on the rocks! ${n} is under that old fishing net. One good swoop on each rope!`)], start(g) { lost(g); this.n = 0; g.extraLoot = [0, 1, 2].map((k) => { const h = g.tangle.hold(k); return { kind: 'lock', x: h.x, y: h.y, z: h.z, s: 1.5, r: 2.8, k }; }); }, tick(g) { const near = g.extraLoot.filter((q) => !q.dead).sort((a, b) => Math.hypot(a.x - g.player.pos.x, a.z - g.player.pos.z) - Math.hypot(b.x - g.player.pos.x, b.z - g.player.pos.z))[0], c = g.tangle.pos; g.goal = T1.set(c.x, c.y + 1.6, c.z); if (near) g.beam(near, 3, c.y); return this.n >= 3 ? true : `Tear the ropes off (${this.n} of 3)`; }, on(g, k, v) { if (k !== 'grab' || v !== 'lock') return; this.n++; for (const q of g.extraLoot) if (q.dead && !q.done) { q.done = true; g.tangle.snap(q.k); } g.fx.burst(T1.copy(g.tangle.pos).setY(g.tangle.pos.y + 1.3), 26, 6, { kind: 3, life: 0.9, s0: 0.05, s1: 0.02, c: [1, 1, 1], g: 9 }); g.audio.splash(); g.shake = 0.35; } },
      pause(0.8),
      { storm: 0.3, scene: (g) => { const k = g.save.mate; return { hour: 20.9, storm: 0.3, with: k, setup: () => { g.tangle.hide(); stage(g, k, SPOT.wreck, WEST, 1.6); g.extraLoot = []; }, beats: [
        { say: L[k].free[0], shot: 'on:' + k, act: { [k]: 'shake' } },
        { shot: 'on:you:' + k, keep: true, ask: L[k].freeAsk },
        { say: L[k].free[1], shot: 'two', act: { [k]: ['nuzzle', 1], you: ['nuzzle', -1] }, d: 4.4 },
        { say: 'Mags: The rain is stopping! That was me. I shouted at it.', shot: 'wide' },
        { say: L[k].free[2], shot: 'low', act: { [k]: 'mantle' } }] }; } },
      { with: 'mate', mood: 'tender', say: ['Mags: Take the long way. Look at those stars. I will keep the nest warm.'], land: P(NEST.x, 0, NEST.z), text: 'Fly home together' },
      scene((g) => { const k = g.save.mate; return { hour: 22.6, with: k, setup: () => { stage(g, k, SPOT.nest, WEST, 1.3); g.magsHome(); g.mags.lookAt = g.eyes; }, beats: [
        { d: 3.4, shot: 'view' }, { say: L[k].home[0], shot: 'on:' + k, act: { [k]: 'preen' } }, { say: L[k].home[1], shot: 'two', act: { [k]: ['nuzzle', 1], you: ['nuzzle', -1] }, d: 5 }] }; })],
      end: 'Mags: I did not cry. Magpies have very shiny eyes. Look it up.' },

    // ---------------- 8 ----------------
    { name: 'For life', at: P(NEST.x, 0, NEST.z), reward: 5000, steps: [
      scene((g) => { const k = g.save.mate; return { hour: 9.9, with: k, key: 0.2, setup: () => stage(g, k, SPOT.nest, WEST, 1.5), beats: [
        { d: 4, shot: 'wide', title: ['For life', 'The next morning'] }, { say: L[k].morning[0], act: { [k]: 'stretch' } }, { say: L[k].morning[1], shot: 'two', act: { you: 'laugh' } }] }; }),
      { with: 'mate', start(g) { this.n = 0; this.c = 0; g.extraLoot = [[1490, -250], [1430, -560], [1760, -620], [1660, -170]].map(([x, z]) => ({ kind: 'stick', x, y: heightAt(x, z) + 0.7, z, s: 1.5, r: 2.8 })); }, tick(g) { const near = g.extraLoot.filter((q) => !q.dead).sort((a, b) => Math.hypot(a.x - g.player.pos.x, a.z - g.player.pos.z) - Math.hypot(b.x - g.player.pos.x, b.z - g.player.pos.z))[0]; if (near) { g.goal = T1.set(near.x, near.y + 1, near.z); g.beam(near, 3, near.y - 1); } return this.n >= 3 ? true : `Find sticks for the nest (${this.n} of 3)`; }, on(g, k, v) { if (k === 'grab' && v === 'stick') { this.n++; g.hud.say([[L[g.save.mate].sticks[0], L[g.save.mate].sticks[1], 'Mags: That one is mine. Fine. Wedding present.'][this.n - 1]]); } } },
      { with: 'mate', land: P(NEST.x, 0, NEST.z), text: 'Take the sticks back to the nest', start(g) { g.extraLoot = []; } },
      scene((g) => { const k = g.save.mate; return { hour: 16.9, with: k, setup: () => { stage(g, k, SPOT.nest, WEST, 1.9); g.hold(null); }, beats: [{ d: 3, shot: 'two', act: { [k]: 'nod' } }, { say: L[k].vow[0], shot: 'on:' + k }, { say: L[k].vow[1], shot: 'over:' + k + ':you' }, { shot: 'on:you:' + k, keep: true, ask: [{ t: 'I will not let go early.', then: L[k].vow[2] }, { t: 'What if we fall?', then: L[k].vow[3] }] }, { say: 'Mags: Oh, they are doing the talon thing. Do not look. I am looking.', shot: 'wide' }] }; }),
      climb(700, 'mate', ['Mags: As high as you can get. Then lock talons and fall. It is the stupidest, loveliest thing you people do.']),
      scene(fall), scene(epilogue)], done: ['For life', 'Talon Coast'], end: 'Mags: No more jobs unless you want them. Just sky, and somebody in it.' },

    // ---------------- afterwards ----------------
    { name: 'Show-offs', at: P(roadX(12), 0, roadZ(12)), extra: true, with: 'mate', reward: 1200, steps: [
      { with: 'mate', say: ['Mags: The whole city has heard about you two. Go on. Give them something to point at.'], rings: [P(AV, 92, roadZ(12)), P(AV, 62, roadZ(9)), P(AV, 88, roadZ(6)), P(-420, 118, -420), P(-860, 82, W.z - 230), P(W.x, W.y, W.z - 46), P(W.x, W.y, W.z + 40), P(W.x - 150, 40, W.z + 60), P(-1420, 28, -380), P(-1500, 22, -900), P(B.x, 19, B.z + 60), P(B.x, 19, B.z - 60), P(-1220, 90, -1560), P(-760, 190, -1220), P(-260, 290, -820)], text: 'Fly the grand tour together' },
      { with: 'mate', land: tower, text: 'Take a bow on the tallest roof' }], end: 'Mags: Somebody took a photograph. My good side, too.' },
    { name: 'The big nest egg', at: P(roadX(6), 0, roadZ(18)), extra: true, reward: 5000, steps: [
      { with: 'mate', say: ['Mags: One last silly thing. The Golden Egg, on the roof of the tallest tower. The chick needs a toy.'], egg: P(tower.x, tower.y + 1.1, tower.z), text: 'Take the Golden Egg from the tallest roof' },
      { with: 'mate', say: ['Mags: Beautiful. Heavy. Do not drop it. Home!'], land: P(NEST.x, 0, NEST.z), text: 'Bring the Golden Egg to your nest' }], end: 'Mags: Look at that little face. Worth every feather.' },
  ];
};

// ---------- set pieces ----------
function lost(g) { const k = g.save.mate, m = g.mates[k], s = SPOT.wreck, y = g.solids.floor(s.x, s.z, 2000); g.stopFollow(); g.tangle.at(s.x, y, s.z); m.buddy = false; m.perch(s.x, y + 0.02, s.z, -1.2); m.look = g.eyes; }

// River takes the fish straight out of your feet
function steal(g) {
  const p = g.player, m = g.mates.river, yaw = p.yaw, f = P(Math.sin(yaw), 0, Math.cos(yaw)), r = P(-Math.cos(yaw), 0, Math.sin(yaw)); let took = false; const y0 = Math.max(p.pos.y, 9);
  const off = (t, o) => { const a = clamp(t / 1.3), b = clamp((t - 1.3) / 1.6); return o.set(0, 0, 0).addScaledVector(r, lerp(15, 0, a) + lerp(0, -13, b)).addScaledVector(f, lerp(-24, 0.4, a) + 30 * b * b + 6 * b).addScaledVector(UP, lerp(10, -0.62, smooth(0, 1, a)) + 9 * b); };
  return { soft: true, noskip: true, with: 'river', setup: () => { let t = 0; p.perched = false; p.puppet = (dt) => { t += dt; p.speed = 21; p.pos.addScaledVector(f, 21 * dt); p.pos.y = damp(p.pos.y, y0 + 2, 1.5, dt); p.yaw = yaw; const hit = t > 1.25 && t < 2.1; p.pitch = damp(p.pitch, 0.06, 4, dt); p.bank = damp(p.bank, hit ? 0.5 : 0, 5, dt); wing(p.a, { flap: 0.8, legs: took ? 0.2 : 0.6, grip: took ? 0 : 1, headYaw: hit ? 0.8 : t > 2.1 ? 0.5 : 0 }); }; let u = 0; const prev = P(0, 0, 0); m.puppet((dt) => { u += dt; prev.copy(m.pos); m.pos.copy(p.pos).add(off(u, T1)); m.vel.subVectors(m.pos, prev).divideScalar(Math.max(dt, 0.004)); if (u > 0.05) { m.yaw = Math.atan2(m.vel.x, m.vel.z); m.pitch = Math.asin(clamp(m.vel.y / (m.vel.length() || 1), -1, 1)) * 0.8; } m.bank = lerp(0.5, -0.4, clamp(u / 2.4)); wing(m.a, { tuck: u < 1 ? 0.7 : 0, flap: u > 1.4 ? 1 : 0, legs: u > 0.7 ? 1 : 0, grip: u > 1.25 ? 1 : 0 }); if (u > 1.28 && !took) { took = true; g.hold(null); g.carry = g.carry.filter((q) => q !== 'fish'); g.giveTo(m, 'fish'); g.fx.feathers(p.pos, 14); g.audio.grab(); g.shake = 0.4; } }); g.hud.line(); },
    beats: [{ d: 3.3, shot: (t, c) => { const s = smooth(0, 3.2, t); c.pos.copy(p.pos).addScaledVector(r, lerp(-4.0, -4.4, s)).addScaledVector(f, lerp(4.2, -3.2, s)).addScaledVector(UP, lerp(0.8, 1.5, s)); c.look.copy(p.pos).lerp(m.pos, t < 1.2 ? 0.15 : 0.45); c.fov = 46; c.dof = 0; }, act: { river: 'laugh' } }], after: () => { p.puppet = null; } };
}

// The gift, the answer
function answer(g, k, back, list) {
  const L = LINES[k], n = NAME[k], yes = (g.save.bond[k] || 0) >= 2 || ranked(g).find((q) => !back[q]) === k || ranked(g)[0] === k, m = g.mates[k];
  const arrive = { d: 5.2, act: { you: 'screech' }, run: () => { const s = stage(g, null, SPOT.nest, WEST, 1.75), x = SPOT.nest.x + s.ax.x * 0.875, z = SPOT.nest.z + s.ax.z * 0.875, y = g.solids.floor(x, z, 2000); m.landing = false; m.path([P(x - 120, y + 34, z - 70), P(x - 60, y + 16, z - 34), P(x - 20, y + 4.5, z - 8), P(x - 5, y + 1.0, z - 1), P(x, y + 0.05, z)], (q) => lerp(30, 3.2, smooth(0.45, 0.98, q.s / q.len)), () => { m.perch(x, y, z, Math.atan2(-1 - s.ax.x * 0.95, -s.ax.z * 0.95), false); m.look = g.eyes; }); m.ghost = true; g.player.lookAt = () => m.head; g.magsHome(); }, shot: (t, c) => { const y = g.player.pos.y; c.pos.copy(g.player.pos).add(P(3.4, 1.5, -1.6)); c.look.copy(m.pos).lerp(g.player.pos, 0.35); c.look.y = Math.max(c.look.y, y + 0.7); c.fov = lerp(44, 38, smooth(0, 5, t)); c.dof = 0; } };
  if (!yes) { back[k] = true; const top = ranked(g).find((q) => !back[q]); return [arrive, { say: L.no[0], shot: 'on:' + k, act: { [k]: 'droop' }, run: () => { if (m.mode !== 'perch') stage(g, k, SPOT.nest); } }, { say: L.no[1].replace('%', NAME[top]), shot: 'two:' + k }, { shot: 'view:' + k, d: 2.6, run: () => { m.follow(0, 0, 0); m.path([m.pos.clone(), m.pos.clone().add(P(-20, 9, 6)), m.pos.clone().add(P(-160, 40, 60))], 16, () => g.goHome(k)); withMags(g); } }, { say: 'Mags: That was honest, and it was kind. So. Who were you really thinking of?', shot: 'on:mags' }, { shot: 'on:you:mags', keep: true, ask: IDS.filter((q) => !back[q]).map((q) => ({ t: LINES[q].call, run: () => { g.save.mate = q; }, then: answer(g, q, back, list) })) }]; }
  return [arrive, { say: L.yes[0], shot: 'on:' + k, act: { [k]: 'bow' }, run: () => { stage(g, k, SPOT.nest); } }, { say: L.yes[1], shot: 'over:' + k + ':you', act: { you: ['tilt', 1] } }, { d: 3.6, shot: 'two:' + k, act: { you: 'bow' }, run: () => g.toast('You give the compass', '', 'good') }, { say: L.yes[2], shot: 'on:' + k, act: { [k]: ['nuzzle', 1] } }, { say: L.yes[3], shot: 'view:' + k, act: { [k]: 'stretch' } }];
}

// The sky takes somebody away: a shove, a flash, and a wind that does not let go
function blown(g) {
  const p = g.player, k = g.save.mate, m = g.mates[k], yaw = p.yaw, f = P(Math.sin(yaw), 0, Math.cos(yaw)), r = P(-Math.cos(yaw), 0, Math.sin(yaw)); let t = 0, go = 0, hit = false, ht = 0; const L = LINES[k].taken, up0 = P(p.pos.x, Math.max(p.pos.y, Math.max(0, heightAt(p.pos.x, p.pos.z)) + 60), p.pos.z); while (g.solids.ray(up0, f, 420) < 420 && up0.y < 460) up0.y += 25; const y0 = up0.y;
  const o = P(2.5, 0.55, 0.3), w = P(0, 0, 0), at = (c, q, a, b, h) => c.copy(q).addScaledVector(f, a).addScaledVector(r, b).addScaledVector(UP, h);
  return { with: k, noskip: true, hour: 18.2, storm: 1, setup: () => { p.perched = false; p.pos.y = y0;
    p.puppet = (dt) => { t += dt; const q = t - ht, sh = Math.sin(t * 3.1) * 0.10 + Math.sin(t * 7.3) * 0.05; p.speed = hit ? lerp(20, 12, smooth(0, 1.5, q)) : 20; p.pos.addScaledVector(f, p.speed * dt); p.pos.y += Math.sin(t * 2.3) * 0.5 * dt; p.yaw = yaw; if (hit) { p.pos.addScaledVector(r, -9 * dt * smooth(1.2, 0, q)); p.pos.y += (q < 0.7 ? -4 : 1.6) * dt; } p.pitch = damp(p.pitch, hit && q < 0.8 ? -0.35 : 0.05, 6, dt); p.bank = damp(p.bank, hit && q < 0.8 ? -1.1 : sh * 2, 6, dt); wing(p.a, { flap: hit ? 1 : 0.7, rate: 3.2, brake: hit ? 0.5 * smooth(0.6, 1.4, q) : 0, headYaw: hit ? -0.95 : t > 2 && !go ? 0.1 : -0.55, level: -p.bank * 0.7 }); };
    m.puppet((dt) => { m.yaw = yaw; if (go && !hit && t > go + 0.30) { o.x = damp(o.x, 0.4, 8, dt); o.y = damp(o.y, 0.30, 6, dt); if (o.x < 0.95) { hit = true; ht = t; w.copy(f).multiplyScalar(14).addScaledVector(UP, 7).addScaledVector(r, 3); g.weather.strike(p.pos.x - f.x * 5 + r.x * 16, 0, p.pos.z - f.z * 5 + r.z * 16, g, 1.4, 20); g.audio.thunder(1); g.shake = 1.1; g.fx.feathers(p.pos, 26); } }
      if (hit) { const q = t - ht; w.addScaledVector(f, -17 * dt).addScaledVector(r, 5 * dt); w.y = damp(w.y, 2.4, 0.8, dt); m.pos.addScaledVector(w, dt); m.bank = Math.sin(q * 2.6) * 1.0 * smooth(0, 0.6, q); m.pitch = 0.5 * Math.sin(q * 1.9); m.yaw = yaw + Math.sin(q * 1.5) * 0.8; wing(m.a, { flap: 1, rate: 4.4, fold: clamp(0.25 + Math.sin(q * 4) * 0.2, 0, 0.5), brake: 0.7, fan: 1, legs: 0.6, headYaw: clamp(-0.5 + Math.sin(q * 2.1) * 0.35, -1, 1) }); if (Math.random() < dt * 9) g.fx.feathers(m.pos, 1); }
      else { m.bank = go ? damp(m.bank, 0.8, 6, dt) : Math.sin(t * 2.7 + 1) * 0.22; m.pitch = 0.04; wing(m.a, { flap: go ? 1 : 0.7, rate: 3.3, headYaw: 0.6 }); m.pos.copy(p.pos).addScaledVector(r, o.x).addScaledVector(f, o.z).addScaledVector(UP, o.y + Math.sin(t * 1.9) * 0.12); } }); },
    beats: [{ d: 3.6, shot: (q, c) => { at(c.pos, p.pos, 6.4, 1.3 + q * 0.12, 0.75); c.look.copy(p.pos).lerp(m.pos, 0.5); c.fov = 38; c.dof = 0; } },
      { say: 'Mags: That is not a cloud, that is a wall! Get out of there!', shot: (q, c) => { at(c.pos, p.pos, -13 + q * 0.9, -4.2, 3.6); c.look.copy(p.pos).lerp(m.pos, 0.5); c.look.y += 1.2; c.fov = 44; c.dof = 0; } },
      { say: L[0], d: 2.7, must: true, run: () => { go = t; }, shot: (q, c) => { at(c.pos, p.pos, 2.2, -8.2, 0.4); c.look.copy(p.pos).lerp(m.pos, 0.42); c.look.y += 0.4; c.fov = 48; c.dof = 0; } },
      { say: L[1], d: 4.6, shot: (q, c) => { at(c.pos, m.pos, 3.6, -1.0, -0.2); c.look.copy(m.pos); c.look.y += 0.1; c.fov = 42; c.dof = 0; } },
      { d: 3.4, shot: (q, c) => { at(c.pos, p.pos, 3.4, -1.7, 0.7); c.look.copy(p.pos).lerp(m.pos, 0.35); c.fov = 46; c.dof = 0; } }],
    after: () => { p.puppet = null; m.hide(); withMags(g); p.lookAt = null; } };
}

// Lock talons and fall. Let go too soon and it is only flying.
function fall(g) {
  const p = g.player, k = g.save.mate, m = g.mates[k], C = p.pos.clone(), L = LINES[k].fall; let t = 0, w = 0.6, a = 0, v = 9, phase = 0, out = 0, ground = 0; const F = P(0, 0, 0), U2 = P(0, 0, 0), X = P(0, 0, 0), tilt = new THREE.Quaternion().setFromAxisAngle(P(0.8, 0, 0.6), 0.42), dirA = P(0, 0, 0);
  const pose = (root, pos, sgn, lean, R) => { const th = a + (sgn > 0 ? 0 : Math.PI); dirA.set(Math.cos(th), 0, Math.sin(th)).applyQuaternion(tilt); const N = U2.set(0, 1, 0).applyQuaternion(tilt).clone(); F.copy(dirA).multiplyScalar(-Math.cos(lean)).addScaledVector(N, Math.sin(lean)); const up = dirA.clone().multiplyScalar(Math.sin(lean)).addScaledVector(N, Math.cos(lean)); X.crossVectors(up, F); Q.makeBasis(X, up, F); root.quaternion.setFromRotationMatrix(Q); pos.copy(C).addScaledVector(dirA, R); };
  const height = () => C.y - ground;
  return { with: k, noskip: true, hour: 17.7, setup: () => { ground = Math.max(0, heightAt(C.x, C.z)); C.y = Math.max(C.y, ground + 560); p.perched = false; p.free = m.free = true; g.stopFollow(k);
    p.puppet = (dt) => { t += dt; if (phase === 1) { w = damp(w, 5.6, 0.55, dt); v = Math.min(58, v + 7.5 * dt); C.y -= v * dt; } else if (phase === 0) { w = damp(w, 1.1, 1, dt); C.y -= 3 * dt; } a += w * dt; p.speed = v; if (phase < 2) { const R = phase ? 0.60 : lerp(5.5, 0.60, smooth(0.2, 3.0, t)); pose(p.eagle.root, p.pos, 1, lerp(0.35, 0.95, smooth(1.4, 3.0, t)), R); wing(p.a, { legs: 1, grip: phase ? 1 : 0, brake: 0.25, fan: 1, flap: phase ? 0 : 0.7, load: 0.7 + Math.sin(t * 9) * 0.15, headPitch: 0.1 }); }
      else { out += dt; const s = smooth(0, 1.6, out); p.vel.set(-1, 0, -0.15).normalize().multiplyScalar(30); p.pos.addScaledVector(p.vel, dt); p.pos.y += lerp(-v * 0.75, 4, s) * dt; p.eagle.root.quaternion.slerp(X4.setFromEuler(E.set(-lerp(-0.5, 0.12, s), -Math.PI / 2 - 0.15, 0, 'YXZ')), 1 - Math.exp(-4 * dt)); wing(p.a, { flap: out > 0.8 ? 1 : 0, load: 1, fan: 0.6 }); } };
    m.puppet((dt) => { if (phase < 2) { const R = phase ? 0.60 : lerp(5.5, 0.60, smooth(0.2, 3.0, t)); pose(m.e.root, m.pos, -1, lerp(0.35, 0.95, smooth(1.4, 3.0, t)), R); wing(m.a, { legs: 1, grip: phase ? 1 : 0, brake: 0.25, fan: 1, flap: phase ? 0 : 0.7, load: 0.7 + Math.sin(t * 9 + 1) * 0.15, headPitch: 0.1 }); } else { m.pos.copy(p.pos).add(T1.set(0.4, 0.5, 3.4 + out * 0.15)); m.e.root.quaternion.copy(p.eagle.root.quaternion); wing(m.a, { flap: out > 0.6 ? 1 : 0, load: 1, fan: 0.6, headYaw: 0.5 }); } }); },
    beats: [
      { d: 3.4, shot: (q, c) => { c.pos.copy(C).add(P(-7.5, 0.6 + q * 0.2, 5.5)); c.look.copy(C); c.fov = 42; c.dof = 0; } },
      { say: L[0], hold: true, run: () => { phase = 1; g.audio.grab(); g.slow = 0.6; g.hud.hint(''); }, shot: (q, c) => { const s = smooth(0, 9, q), an = 0.7 + q * 0.24; c.pos.set(C.x + Math.cos(an) * lerp(6.5, 3.9, s), C.y + lerp(2.6, -1.1, smooth(2, 8, q)), C.z + Math.sin(an) * lerp(6.5, 3.9, s)); c.look.copy(C); c.fov = lerp(46, 58, s); c.dof = 0; c.roll = Math.sin(q * 0.8) * 0.10 * s; }, each: (q, dt, adv) => { const h = height(); g.fall = Math.max(0, Math.round(h)); g.hud.hint(q > 1.2 ? `Hold on. <kbd>Space</kbd> lets go &nbsp; ${g.fall} m` : ''); if (Math.random() < dt * 26) { T1.set(C.x + (Math.random() - 0.5) * 9, C.y - 9, C.z + (Math.random() - 0.5) * 9); g.fx.emit(T1, T2.set(0, 6, 0), { life: 0.7, s0: 0.25, s1: 0.6, c: [1, 0.9, 0.8], a: 0.18, drag: 0 }); } if ((adv && q > 1.4) || h < 85) { g.held = h; phase = 2; v = Math.min(v, 58); g.fx.feathers(C, 26); g.audio.flap(1.4); g.slow = 0.8; g.hud.hint(''); return true; } } },
      { d: 4.6, shot: (q, c) => { c.pos.copy(p.pos).add(P(-6.5, 1.0, 4.6 - q * 0.8)); c.look.copy(p.pos).lerp(m.pos, 0.5); c.fov = 42; c.dof = 0; c.roll = 0; }, run: () => { const h = g.held; g.hud.line(); const b = g.director.beats, i = g.director.i; b.splice(i + 1, 0, { say: h < 170 ? L[1] : h < 330 ? L[2] : L[3], d: 4, shot: (q, c) => { c.pos.copy(p.pos).add(P(5.4, 1.9, 2.0)); c.look.copy(p.pos).lerp(m.pos, 0.5).add(P(-3, 0, 0)); c.fov = 46; c.dof = 0; } }); } }],
    after: () => { p.puppet = null; p.free = m.free = false; p.speed = 24; } };
}
const X4 = new THREE.Quaternion(), E = new THREE.Euler();

function epilogue(g) {
  const k = g.save.mate, L = LINES[k].after, F = g.family; let s;
  const inNest = (hour) => { g.sky.hour = hour; g.sky.envAt = -1; g.sky.frame = 0; };
  return { hour: 17.35, with: k, setup: () => { s = stage(g, k, P(NEST.x - 3.0, 0, NEST.z), WEST, 1.5); const y = g.solids.floor(NEST.x, NEST.z, 2000); F.place(NEST.x - 0.5, y + 0.30, NEST.z, -1.4); F.egg.visible = true; F.chick.visible = false; F.rock = false; },
    beats: [
      { d: 5, title: ['Thirty-five days', 'Later'], shot: (t, c) => { const q = F.egg.position; c.pos.set(q.x - 1.5 + t * 0.06, q.y + 0.75, q.z + 0.9); c.look.copy(q); c.fov = 34; c.dof = 1; c.at = c.pos.distanceTo(q); } },
      { say: L[0], shot: 'two', act: { [k]: ['nuzzle', 1], you: ['nuzzle', -1] } },
      { say: 'Mags: It moved. The egg moved. Nobody panic. I am panicking.', run: () => { F.rock = true; }, shot: (t, c) => { const q = F.egg.position; c.pos.set(q.x - 1.1, q.y + 0.5, q.z - 0.7); c.look.copy(q); c.fov = 30; c.dof = 1; c.at = c.pos.distanceTo(q); } },
      { d: 3.4, must: true, run: () => { F.egg.visible = false; F.chick.visible = true; F.cheep = 3; g.audio.cheep(); g.fx.burst(F.egg.position, 16, 2, { life: 0.8, s0: 0.05, s1: 0.03, c: [0.95, 0.9, 0.8], g: 6 }); g.save.chick = true; g.store(); }, shot: (t, c) => { const q = F.chick.position; c.pos.set(q.x - 1.15 + t * 0.05, q.y + 0.22, q.z - 0.25); c.look.copy(q); c.look.y += 0.10; c.fov = 28; c.dof = 1; c.at = c.pos.distanceTo(q); } },
      { say: L[1], shot: 'on:' + k, act: { [k]: 'droop', you: 'nod' } },
      { say: 'Mags: It has your appetite. And it just bit me. I love it.', run: () => { F.cheep = 2.5; g.audio.cheep(); } },
      { say: L[2], shot: 'view', act: { [k]: ['nuzzle', 1], you: ['nuzzle', -1] } },
      { d: 7, title: ['Talon Coast', 'For life'], shot: (t, c) => { const y = heightAt(NEST.x, NEST.z), q = smooth(0, 8, t); c.pos.set(NEST.x + lerp(2.4, 9.5, q), y + lerp(1.9, 6.4, q), NEST.z - lerp(3.6, 11, q)); c.pos.y = Math.max(c.pos.y, heightAt(c.pos.x, c.pos.z) + 1.6); c.look.set(NEST.x - lerp(3, 9, q), y + lerp(0.7, 1.6, q), NEST.z + lerp(0.6, 1.5, q)); c.fov = 44; c.dof = 0; } }] };
}

// ---------- voices ----------
const LINES = {
  river: {
    call: 'River, who stole my fish', no: ['River: I came as fast as I could. I even left a fish.', 'River: But you did not call me like you mean it. You looked at the sky like that for %. Go on. I will heckle at the wedding.'],
    yes: ['River: You called. Out loud. Everybody heard. The gulls are being unbearable about it.', 'River: I brought you a fish. I caught it myself. Do not tell anyone, it would ruin me.', 'River: A compass. It is stuck. It just keeps pointing at... oh.', 'River: Come on. Before I say something nice. Last one to the lighthouse is a pigeon!'],
    duet: ['River: Stay close. I want to see if you can keep up when I am not stealing anything.', 'River: Huh. We have the same wingbeat. Did you do that on purpose?', 'River: I am not going to run off this time. I just thought I should say.'],
    taken: ['River: Look out!', 'River: Get low, you idiot! I will be fine! I am always fine!'],
    free: ['River: You came after me. In that.', 'River: You know the rule. Somebody chases you, gets their thing back, and goes home.', 'River: So take me home. And do not tell anybody I got caught by a net.'], freeAsk: [{ t: 'You still have my fish.', then: 'River: I cannot believe that is what you... I ate it. I was sad.' }, { t: 'I will always come after you.', then: 'River: Then I will always be very easy to catch.' }],
    home: ['River: So this is the nest. It is huge. It is ridiculous. Which side is mine?', 'River: I am not going to steal anything from here. There is nothing in it I do not already have.'],
    morning: ['River: I slept. All night. I never sleep all night.', 'River: Your nest has a draught. We need three sticks. I know a spot. It is not stealing if it is a tree.'], sticks: ['River: Oh, a good one. I would have stolen that.', 'River: Look at us. Domestic. Disgusting. Keep going.'],
    vow: ['River: There is a thing eagles do. You lock talons, way up high, and you fall.', 'River: I have never done it. You have to not let go. I am famous for letting go.', 'River: Good. Then neither will I.', 'River: We will fall. That is the whole idea. Together, though.'],
    fall: ['River: I am holding on! Look! I am holding on!', 'River: The treetops! We nearly hit the treetops! Again! Not today, but again!', 'River: That was forever. That was no time at all.', 'River: You let go first. That is fine. I will catch you. That is new for me.'],
    after: ['River: I have been sitting on this for a month. I have never sat on anything for a month.', 'River: Oh. Oh no. It is looking at me. It is going to steal everything. I am so proud.', 'River: I used to like being chased. This is better. This is just being found.'],
    banter: ['River: Nice of you to drop in. Is that a fish? Asking for me.', 'River: I am not waiting for you. I am loitering. Romantically.', 'River: Race you to the pier. You are standing on it. I win.'],
  },
  sol: {
    call: 'Sol, who counts wingbeats', no: ['Sol: I heard you from the summit. It is a fine call.', 'Sol: But it was a question, not a name. You fly differently when you talk about %. Go and be brave.'],
    yes: ['Sol: I heard you from the summit.', 'Sol: I flapped, coming here. The whole way. Eleven hundred beats. I was in a hurry.', 'Sol: It points home. Nine years I have not known which way that was.', 'Sol: Fly with me. No lesson this time. Only the sky.'],
    duet: ['Sol: Closer. The air off one wing carries the other. That is how the far flights are done.', 'Sol: I have stopped counting. I did not notice when.', 'Sol: I looked at the sky just now, and it had two in it.'],
    taken: ['Sol: Down!', 'Sol: Go low! Do not fight it! I will be all right. I know how to wait!'],
    free: ['Sol: I was not afraid. I knew the wind would bring you.', 'Sol: I lost someone to the sky once. I had decided never to stand on a ledge and hope again. I hoped.', 'Sol: The wind has dropped. Shall we not be in a hurry?'], freeAsk: [{ t: 'How many beats did I take?', then: 'Sol: All of them. I counted every one.' }, { t: 'You are never waiting alone again.', then: 'Sol: No. I do not think I am.' }],
    home: ['Sol: It is a good nest. It leans a little to the left. So do I.', 'Sol: I will keep the west side. Then I will see the weather before it reaches you.'],
    morning: ['Sol: The sun comes up behind the mountain here. I have only ever seen it from the other side.', 'Sol: This nest wants three more sticks. I have wanted to say so since I met you. It seemed forward.'], sticks: ['Sol: Straight grain. Good.', 'Sol: You are humming. Do not stop.'],
    vow: ['Sol: There is one thing I have not shown you. It is not a lesson. You cannot teach it.', 'Sol: You climb as high as you can. You take hold. And you stop flying, both of you, on purpose.', 'Sol: Then I will hold on until the ground asks us to stop.', 'Sol: We will. I am not afraid of falling. I was only afraid of falling alone.'],
    fall: ['Sol: Do not flap. Do not count. Only hold on.', 'Sol: I could hear the leaves. You waited until I could hear the leaves.', 'Sol: There it is. You laughed again. So did I.', 'Sol: A little early. It is all right. We have years to practise.'],
    after: ['Sol: Thirty-five days. I counted those. Some things you should count.', 'Sol: Small. Loud. Entirely in a hurry. Hello, little one.', 'Sol: The sky has three in it now.'],
    banter: ['Sol: The wind is from the west. You remembered.', 'Sol: You flapped less today. I am pretending not to be impressed.', 'Sol: Sit. The view is free, and so am I.'],
  },
  juno: {
    call: 'Juno, who owns downtown', no: ['Juno: You called. I came. I would like that noted.', 'Juno: But I will not be the second name on anyone’s list. It is %, isn’t it. Obviously it is. Go on. Stand up straight.'],
    yes: ['Juno: The entire city heard that.', 'Juno: Good.', 'Juno: A compass. For me. It is not even... why is it pointing at you?', 'Juno: You came looking. So now I am coming with you. Keep your wings level, suitcase.'],
    duet: ['Juno: Closer. If we are going to be seen together we are going to look magnificent.', 'Juno: They are all looking up. I am not looking at them. Interesting.', 'Juno: Nobody has flown on my left side before. You may keep it.'],
    taken: ['Juno: Suitcase, DOWN!', 'Juno: Do not you dare follow me into this! That is an order!'],
    free: ['Juno: You are late. I have been in this net for an hour. It smells of mackerel.', 'Juno: You came looking for me. That is twice. I am going to need you to keep doing it.', 'Juno: Crest up. If we are going home, we are going home in style.'], freeAsk: [{ t: 'I told you I would come looking.', then: 'Juno: You did. I believed you. It was very inconvenient.' }, { t: 'Your crest is crooked.', then: 'Juno: It is NOT. Fix it. ...Thank you.' }],
    home: ['Juno: It is a hill. It has grass on it. There is a magpie. I have never been so far from a doorman.', 'Juno: From here you can see my whole city. And nobody can see me but you. I will allow it.'],
    morning: ['Juno: I woke up and nobody was looking at me. Then you were. That is a better system.', 'Juno: This nest is three sticks short of elegant. Up. We are redecorating.'], sticks: ['Juno: Acceptable. It has presence.', 'Juno: That one is bent. So are you. Keep it.'],
    vow: ['Juno: I have refused eleven birds who asked me to do this. I counted for the pleasure of it.', 'Juno: You climb. You take hold. You fall, in front of everyone, and you do not look graceful at all.', 'Juno: See that you do not. I intend to be the last couple flying.', 'Juno: Of course we fall. We are going to do it better than anyone ever has.'],
    fall: ['Juno: I must look absurd! Do not let go! I do not care!', 'Juno: That was the ground. That was the actual ground. Magnificent.', 'Juno: Nobody will ever do that better. I will fight anyone who says so.', 'Juno: You let go early. I am choosing to find it charming.'],
    after: ['Juno: I have sat still for thirty-five days. In a hedge. For you. Remember that at my birthday.', 'Juno: It has a crest. It is tiny and it is ridiculous, and it has my crest.', 'Juno: All those people looking up. And the best thing in the city was a hill away.'],
    banter: ['Juno: You are standing on my building. You may continue.', 'Juno: I saw you coming from nine blocks away. Your left wing is still lazy.', 'Juno: I was not waiting. I was being visible.'],
  },
};
export { LINES };

export function featherSpots(city) {
  const L = city.landmarks, out = [P(L.bridge.x, 22, L.bridge.z), P(L.bridge.tower.x, L.bridge.tower.y + 5, L.bridge.tower.z), P(L.lamp.x, L.lamp.y + 9, L.lamp.z), P(L.wheel.position.x, L.wheel.position.y, L.wheel.position.z + 6), P(L.ship.x, L.ship.y + 9, L.ship.z), P(-985, 45, 1290), P(2650, 940, -700), P(1275, 44 + 90, -170), P(-2000, 14, 900), P(-2350, 14, 1450), P(-1900, 28, -2500), P(L.pier.x, 2.6, L.pier.z), P(585, 200, 2350), P(-150, 12, 275)];
  const r = [...city.roofs].sort((a, b) => b.y - a.y); for (let i = 0; i < 16; i++) { const q = r[Math.floor(i * i * 1.4) + i]; if (q) out.push(P(q.x, q.y + 1.6, q.z)); } return out;
}
