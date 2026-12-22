import * as connection from './connection.js';
import { showCatch, sprintTrail } from './effects.js';
import { beside, newConversations, onPath, positionsAt, walkTo } from './town.js';
import { setupCharacter } from './creator.js';
import { missions, startRound, observe, advance, talk, moveTown } from './round.js';
import { setupPanels, missionTitle, clock, groupChat, announce, newspaper } from './panels.js';

const byId = id => document.getElementById(id);
const zoom = 1.65; // Render close to the artwork's native resolution.
const map = byId('map');
const you = byId('you');
const cast = byId('cast');
const send = byId('send');
const rumour = byId('rumour');
const marker = byId('marker');
const hint = byId('hint');
const speeches = byId('speeches');
const status = byId('status');
const fresh = newConversations();
const actors = new Map();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let tracks;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
// Next to the 3D edition, offer the way back to the page that lists both.
byId('home').hidden = !location.pathname.startsWith('/2d/');
const query = new URLSearchParams(location.search);
const speed = query.get('demo') === '1' ? 4 : 1;
// The short demo always runs in this tab, so it never speeds up paid requests.
const { request, shared } = speed > 1 && connection.shared ? await import('./demo.js') : connection;
const entered = shared && query.has('watch') ? null : setupCharacter();

const firstListener = speed > 1 ? 'ravi' : 'mei';
let selected = firstListener;
let mission = 0;
let round = null;
let people = positionsAt(Date.now());
let watching;
const names = {};
let reward;
let nextClock = 0;
let host = !shared;
let sending = false;
let feet = { x: 480, y: 156 };
let playerPosition = feet;
let destination, pending, drawStep, ownBubble;
let pose = 0;
const keys = new Set();

setupPanels(index => {
  mission = index;
  missionTitle(index);
  rumour.value = missions[index].seed;
  rumour.oninput();
});
missionTitle(mission);
groupChat(null);
if (!entered) {
  for (const id of ['shop-open', 'phone-open', 'draft', 'send', 'hud']) byId(id).hidden = true;
  byId('prompt').textContent = 'Watching town';
}

byId('help').onclick = () => byId('instructions').showModal();
rumour.oninput = () => { byId('count').textContent = rumour.value.length + '/200'; };
clock(null, Date.now(), speed);
if (speed > 1) {
  byId('mission-duration').textContent = '30 seconds';
  rumour.value = missions[mission].seed;
  rumour.oninput();
}

const pursuit = () => ['warning', 'chase'].includes(round?.phase);
const ended = () => ['time', 'caught'].includes(round?.phase);

function updateSend() {
  const blocked = sending || !!pending || !status.classList.contains('live') || pursuit() || ended();
  const known = round?.trail.some(s => s.to_id === selected);
  const single = round && mission === 2;
  const name = names[selected];
  send.disabled = blocked || known || single;
  byId('ask').disabled = byId('deny').disabled = blocked;
  byId('mission').disabled = !!round || !!pending || sending;
  byId('contact').textContent = name;
  send.querySelector('span').textContent = pursuit() ? 'Run!' : pending ? 'Walking to ' + name :
    single ? 'One whisper only' : known ? 'Already heard it' : 'Whisper to ' + name;
  byId('evidence').textContent = pursuit() ? 'Use WASD, arrow keys or tap a path to run!' :
    round?.alibi ? 'Alibi ready · one free escape' :
    round?.phase === 'safe' ? 'Mr Raj is off your trail.' : 'Ask a second-hand witness for an alibi.';
}

function cancelWalk() {
  destination = null;
  if (!pending) return;
  pending = null;
  updateSend();
}

window.addEventListener('keydown', event => {
  if (you.hidden || event.ctrlKey || event.metaKey || event.altKey ||
      event.target.matches('input, textarea') || document.querySelector('dialog[open]')) return;
  const key = event.key.toLowerCase();
  if (!['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) return;
  event.preventDefault();
  cancelWalk();
  keys.add(key);
});
window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
document.addEventListener('focusin', event => {
  if (event.target.matches('input, textarea, dialog *')) keys.clear();
});

function choose(id) {
  cancelWalk();
  selected = id;
  const source = round?.trail.find(row => row.to_id === id);
  byId('reply').textContent = !source ? 'Hasn’t heard it yet. Telling them adds 18 suspicion.' :
    !source.from_id ? 'Heard it from you. A denial could backfire.' : 'Heard it from a neighbour. Ask who, or deny the story.';
  for (const [key, actor] of actors) actor.button.setAttribute('aria-pressed', key === id);
  updateSend();
  marker.hidden = false;
}

function approach(action) {
  const player = round?.player ?? byId('player').value.trim();
  const text = round?.text ?? rumour.value.trim();
  const error = byId('error');
  if (!player || !text) {
    error.textContent = 'Enter a name and a rumour.';
    return;
  }
  if (!entered || sending || pending || pursuit() || ended()) return;
  error.textContent = '';
  document.activeElement.blur();
  keys.clear();
  destination = null;
  pending = { player, characterId: selected, text, action };
  if (!round && speed > 1) pending.speed = speed;
  updateSend();
  if (matchMedia('(max-width: 900px)').matches) map.scrollIntoView({ block: 'center' });
}

byId('whisper').onsubmit = event => {
  event.preventDefault();
  if (!send.disabled) approach('tell');
};
byId('ask').onclick = () => approach('ask');
byId('deny').onclick = () => approach('deny');

async function deliver({ action, ...whisper }) {
  sending = true;
  updateSend();
  const { characterId } = whisper;
  try {
    if (action === 'tell') {
      if (round?.trail.some(s => s.to_id === characterId)) {
        byId('reply').textContent = 'Someone beat you to it! Ask who told them.';
        return;
      }
      const before = round;
      const data = await request('whisper', { ...whisper, ...(round ? { roundId: round.id } : { startRound: true }) });
      if (before !== round || ended()) return;
      if (!round) {
        round = startRound(mission, whisper, data.rumourId, Date.now());
        byId('draft').hidden = byId('draft').disabled = true;
        byId('interview').hidden = false;
        byId('prompt').textContent = 'Talk to locals';
        rumour.value = '';
        rumour.oninput();
        speeches.replaceChildren();
      } else round.trail.push({ from_id: null, to_id: characterId, text: round.text });
    }
    const { question, answer, effect } = talk(round, characterId, action, names);
    byId('reply').textContent = answer;
    if (effect) announce(effect);
    speak({ dialogue: [{ who: 'you', line: question }, { who: characterId, line: answer }] }, characterId);
  } catch {
    byId('error').textContent = 'Whisper failed. Check the connection and try again.';
  } finally {
    sending = false;
    updateSend();
  }
}

async function speak({ dialogue }, listener) {
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  if (listener) {
    ownBubble?.remove();
    ownBubble = bubble;
    bubble.dataset.listener = listener;
    bubble.setAttribute('role', 'status');
    bubble.append(document.createElement('strong'));
    map.append(bubble);
  } else speeches.replaceChildren(bubble);
  const words = document.createElement('span');
  bubble.append(words);
  for (const { who, line } of dialogue) {
    if (!listener && !actors.has(who)) continue;
    bubble.dataset.who = who;
    if (listener) bubble.firstChild.textContent = who === 'you' ? 'You → ' + names[listener] : names[who];
    // Split long speech at word boundaries so it fits above the speaker on phones.
    const chunk = map.clientWidth < 390 ? /.{1,36}(?:\s|$)|.{1,36}/gu : /.{1,68}(?:\s|$)|.{1,68}/gu;
    const parts = line.replace(/\s+/g, ' ').match(chunk) ?? [];
    for (const part of parts) {
      if (!bubble.isConnected) return;
      words.textContent = part;
      bubble.classList.toggle('long', part.length > 43);
      await delay(dialogue.length === 1 && parts.length === 1 ? 4000 : 2300);
    }
  }
  bubble.remove();
  if (ownBubble === bubble) ownBubble = null;
}

function resetPortrait(actor) {
  delete actor.button.dataset.heard;
  delete actor.button.dataset.direct;
  actor.button.title = actor.button.textContent;
  actor.reactUntil = 0;
}

function renderState({ characters, rumours, conversations, spread, round: live, engine }) {
  status.textContent = engine ?? 'Connected';
  const first = !cast.childElementCount;
  if (first) for (const { id, name } of characters) names[id] = name;
  if (!entered) watching = live?.positions && { ...positionsAt(Date.now()), ...live.positions };
  const story = round ? rumours.find(r => r.id === round.id) : !entered && rumours.at(-1);
  if (round && story && !ended()) {
    const previous = round.trail.length;
    const trail = spread.filter(row => row.rumour_id === story.id);
    observe(round, story, trail, Date.now());
    if (live?.forward && !round.forwarded) {
      round.forwarded = live.forward;
      groupChat(live.forward, names);
      if (!pursuit()) announce('Ravi forwarded your story to Boon Lay Kakis');
    } else if (previous < 3 && trail.length >= 3 && !pursuit()) {
      announce('Crowd heading to the ' + round.place.name + '!');
    }
    updateSend();
  }
  for (const { id, name } of characters) {
    const actor = actors.get(id);
    if (!actor) continue;
    const source = entered ? round?.trail.find(s => s.to_id === id)
      : spread.find(s => s.rumour_id === story?.id && s.to_id === id);
    if (!source && actor.button.dataset.heard) resetPortrait(actor);
    if (source && actor.button.dataset.heard !== String(round?.id ?? story.id)) {
      actor.button.dataset.heard = String(round?.id ?? story.id);
      actor.button.dataset.direct = String(!source.from_id);
      actor.reactUntil = Date.now() + 3000;
      actor.button.title = name + ' · Heard it from ' + (names[source.from_id] ?? 'you');
      if (selected === id && !ownBubble) byId('reply').textContent = 'Heard the story. Ask who told them.';
    }
    if (first) {
      actor.button.append(name);
      cast.append(actor.button);
    }
  }
  if (first) choose(selected);
  if (!ownBubble && !ended() && !pursuit()) {
    const incoming = fresh(conversations);
    if (!conversations.length || incoming[0]?.id === 1) speeches.replaceChildren();
    // Neighbours cluster at a single landmark. Only show the lead exchange.
    if (!first && (round || !entered) && incoming.length && (speed === 1 || !speeches.childElementCount)) {
      speak(incoming[0]);
    }
  }
  byId('heard').textContent = (round?.trail.length ?? story?.heard ?? 0) + '/9';
  byId('believers').textContent = (round?.believers ?? story?.believers ?? 0) + '/9';
  const message = round || story ? '“' + (round ?? story).text + '”' :
    entered ? 'Walk with WASD, arrow keys or a tap on the path.' : 'Waiting for the first whisper…';
  if (hint.textContent !== message) hint.textContent = hint.title = message;
}

async function poll() {
  try {
    const [state] = await Promise.all([
      request('state'),
      host && round && !ended() && request('positions', people),
    ]);
    renderState(state);
    if (!status.classList.contains('live')) {
      status.classList.add('live');
      updateSend();
    }
  } catch {
    if (status.textContent !== 'Offline') {
      speeches.replaceChildren();
      status.textContent = 'Offline';
      status.classList.remove('live');
      hint.textContent = 'Start the brain with npm run fake to reconnect.';
      updateSend();
    }
  }
  setTimeout(poll, 1000 / speed);
}

function create() {
  this.cameras.main.setZoom(zoom).centerOn(480, 300);
  this.add.image(480, 300, 'town').setDisplaySize(960, 600);
  tracks = this.add.graphics().setDepth(2);
  entered?.then(player => {
    drawStep = player.drawStep;
    reward = player.reward;
    this.scale.refresh(); // Closing the wardrobe can resize the map before the first tap.
  });
  this.input.on('pointerdown', (pointer, hits) => {
    if (you.hidden || hits.length || document.querySelector('dialog[open]')) return;
    document.activeElement.blur();
    cancelWalk();
    destination = onPath(pointer.worldX, pointer.worldY);
  });
  const name = document.createElement('div');
  name.className = 'name';
  map.append(name);
  name.hidden = true;
  // Route order matches the nine columns on the sprite sheet.
  for (const [column, id] of Object.keys(positionsAt(0)).entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    const portrait = document.createElement('span');
    portrait.className = 'portrait';
    portrait.style.setProperty('--column', column * 12.5 + '%');
    button.append(portrait);
    button.onclick = () => choose(id);

    const shadow = this.add.ellipse(0, 0, 44, 13, 0x633c33, .35).setDepth(1);
    const sprite = this.add.sprite(0, 0, 'people', column).setOrigin(.5, 1).setScale(.25);
    sprite.setInteractive({ useHandCursor: true });
    sprite.on('pointerdown', () => {
      if (!button.isConnected || !entered || pursuit()) return;
      choose(id);
      if (!round) rumour.focus();
      else if (matchMedia('(max-width: 900px)').matches) byId('interview').scrollIntoView({ block: 'nearest' });
    });
    sprite.on('pointerover', () => {
      name.textContent = button.textContent;
      name.dataset.who = id;
      name.hidden = !button.isConnected;
    });
    sprite.on('pointerout', () => { name.hidden = true; });
    const reaction = this.add.text(0, 0, '', {
      fontFamily: 'Jersey, monospace', fontSize: '30px', color: '#ffdb6e', stroke: '#291e2d', strokeThickness: 5,
    }).setOrigin(.5, 1).setDepth(700).setVisible(false);
    actors.set(id, { column, button, sprite, shadow, reaction, reactUntil: 0 });
  }

  poll();
}

// A lock lasts until pagehide, including when Back puts this page into the cache.
window.addEventListener('pageshow', async () => {
  if (!shared || !entered) return;
  const hidden = new Promise(resolve => window.addEventListener('pagehide', () => resolve(false), { once: true }));
  if (!await Promise.race([entered, hidden])) return;
  if (!navigator.locks) {
    host = true;
    await hidden;
    host = false;
    return;
  }
  navigator.locks.request('living-singapore-host', async () => {
    host = true;
    await hidden;
    host = false;
  });
});

const down = (a, b) => Number(keys.has(a) || keys.has(b));

function movePlayer(positions, time, delta) {
  if (!drawStep || (!pending && !destination && !keys.size && !pose) || document.querySelector('dialog[open]')) return;
  const step = 250 * Math.min(delta, 50) / 1000;
  const dx = down('d', 'arrowright') - down('a', 'arrowleft');
  const dy = down('s', 'arrowdown') - down('w', 'arrowup');
  const before = feet;
  let arrived = false;
  if (dx || dy) {
    const amount = step / Math.hypot(dx, dy);
    feet = onPath(feet.x + dx * amount, feet.y + dy * amount);
  } else if (pending || destination) {
    const goal = pending ? beside(feet, positions[pending.characterId], positions) : destination;
    feet = walkTo(feet, goal, step);
    arrived = feet.x === goal.x && feet.y === goal.y;
    if (arrived) destination = null;
  }
  const moving = before.x !== feet.x || before.y !== feet.y;
  if (feet.x !== before.x) you.classList.toggle('left', feet.x < before.x);
  const next = moving && !arrived ? [0, 1, 0, -1][Math.floor(time / (pursuit() ? 74 : 115)) % 4] : 0;
  if (next !== pose) {
    pose = next;
    drawStep(pose);
  }
}

function silence() {
  ownBubble?.remove();
  ownBubble = null;
  speeches.replaceChildren();
}

function changePhase(now) {
  map.classList.toggle('pursuit', pursuit());
  tracks.clear();
  if (pursuit() || ended()) {
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    silence();
    if (pending || ended()) cancelWalk();
    if (matchMedia('(max-width: 900px)').matches) map.scrollIntoView({ block: 'center' });
  }
  if (round.phase === 'safe') announce(round.usedAlibi ? 'Your alibi checked out!' : 'You escaped Mr Raj!');
  clock(round, now);
  updateSend();
  if (ended()) {
    keys.clear();
    byId('alert').hidden = true;
    request('finish', { roundId: round.id }).catch(() => {}); // The brain also expires the round on its own.
    const report = () => reward(newspaper(round, playerPosition, names));
    if (round.phase === 'caught') showCatch(report);
    else report();
  }
}

byId('again').onclick = () => {
  byId('paper').close();
  round = null;
  feet = { x: 480, y: 156 };
  playerPosition = feet;
  people = positionsAt(Date.now());
  you.style.left = '50%';
  you.style.top = '26%';
  you.classList.remove('left');
  drawStep(pose = 0);
  byId('draft').hidden = byId('draft').disabled = false;
  byId('interview').hidden = true;
  byId('prompt').textContent = 'Start a rumour';
  byId('heard').textContent = byId('believers').textContent = '0/9';
  byId('error').textContent = '';
  byId('player').value = byId('name-tag').textContent;
  hint.textContent = 'Choose your next mission or type a rumour.';
  for (const actor of actors.values()) resetPortrait(actor);
  groupChat(null);
  clock(null, Date.now(), speed);
  missionTitle(mission);
  choose(firstListener);
  byId('mission').click();
};

function update(time, delta) {
  const now = Date.now();
  if (ended()) return;
  const before = playerPosition;
  movePlayer(people, time, delta);
  // A passing neighbour can make us sidestep without dragging our destination along.
  playerPosition = { ...feet };
  people = watching ?? moveTown(round, people, now, Math.min(delta, 60), you.hidden ? null : playerPosition, ownBubble?.dataset.listener);
  if (before.x !== playerPosition.x) you.style.left = playerPosition.x / 960 * 100 + '%';
  if (before.y !== playerPosition.y) you.style.top = playerPosition.y / 600 * 100 + '%';
  if (round) {
    const previous = round.phase;
    advance(round, now, Math.hypot(people.raj.x - playerPosition.x, people.raj.y - playerPosition.y));
    if (round.phase !== previous) changePhase(now);
    if (ended()) return;
    if (now >= nextClock) {
      nextClock = now + 200;
      clock(round, now);
    }
  }
  // A moving listener can keep shifting the exact target while already in earshot.
  if (pending && !document.querySelector('dialog[open]')) {
    const listener = people[pending.characterId];
    if (Math.hypot(playerPosition.x - listener.x, playerPosition.y - listener.y) <= 56) {
      const whisper = pending;
      pending = null;
      feet = playerPosition;
      you.classList.toggle('left', listener.x < feet.x);
      deliver(whisper);
    }
  }
  const animated = pursuit() && !reducedMotion.matches;
  if (pursuit()) tracks.clear();
  if (animated) {
    sprintTrail(tracks, time, before, playerPosition, 0xffd033);
    sprintTrail(tracks, time, actors.get('raj'), people.raj, 0xf6372e);
  }
  for (const [id, actor] of actors) {
    const { column, sprite, shadow, reaction } = actor;
    const { x, y } = people[id];
    const guard = id === 'raj' && pursuit();
    const surprised = now < actor.reactUntil;
    const moving = x !== actor.x || y !== actor.y;
    actor.x = x;
    actor.y = y;
    if (x !== sprite.x) sprite.flipX = x < sprite.x;
    if (!moving) sprite.flipX = ownBubble?.dataset.listener === id ? playerPosition.x < x : x === 233 || x === 780;
    if (guard && !moving) sprite.flipX = playerPosition.x < x;
    const step = moving ? [0, 9, 0, 18][Math.floor(now / (guard ? 72 : surprised ? 88 : 145) + column) % 4] : 0;
    const bounce = guard && animated ? Math.abs(Math.sin(time / 46)) * (moving ? 5 : 3) : 0;
    sprite.setPosition(x, y - bounce).setDepth(guard ? 650 : y).setFrame(column + step);
    sprite.setAngle(guard && animated ? (sprite.flipX ? -1 : 1) * (moving ? 10 : -5) : 0);
    shadow.setPosition(x, y - 3);
    reaction.setVisible(guard || (surprised && !ownBubble && !pursuit()));
    if (reaction.visible) {
      const rise = reducedMotion.matches ? 0 : Math.abs(Math.sin(now / 122)) * 7;
      reaction.setText(guard ? (moving ? 'RAJ!' : '!!!') : ['Eh?', 'Wah!', 'Haha!', '?!', '!', 'Hmm?', 'Scoop!', 'Aiyoh!', '!!'][column])
        .setColor(guard ? '#ff6354' : '#ffdf65').setPosition(x, y - 68 - rise - bounce);
    }
  }

  const { clientWidth: width, clientHeight: height } = map;
  for (const tag of map.querySelectorAll('#marker, #name-tag, .name, .bubble')) {
    if (tag.hidden) continue;
    const { x, y } = tag.dataset.who === 'you' ? playerPosition : people[tag.dataset.who ?? selected];
    const left = x / 960 * width;
    const edge = tag.offsetWidth / 2 + 6;
    const centre = Math.max(edge, Math.min(width - edge, left));
    const above = (y - (tag.id === 'name-tag' ? 67 : 78)) / 600 * height;
    const below = tag === ownBubble && above < tag.offsetHeight + 4;
    tag.classList.toggle('below', below);
    tag.style.top = (below ? y / 600 * height + 13 : Math.max(tag.offsetHeight + 4, above)) + 'px';
    tag.style.left = centre + 'px';
    tag.style.setProperty('--tail', edge + left - centre - 10 + 'px');
  }
}

new Phaser.Game({
  type: Phaser.CANVAS,
  parent: 'map',
  width: 960 * zoom, height: 600 * zoom,
  scale: { mode: Phaser.Scale.FIT },
  input: { windowEvents: false }, // Wardrobe clicks must not select a resident underneath.
  audio: { noAudio: true },
  scene: {
    preload() {
      this.load.image('town', 'neighbourhood.png');
      this.load.spritesheet('people', 'neighbours.png', { frameWidth: 197, frameHeight: 291 });
    },
    create, update,
  },
});
