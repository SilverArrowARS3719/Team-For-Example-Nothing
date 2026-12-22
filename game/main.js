import { beside, newConversations, onPath, positionsAt, walkTo } from './town.js';
import { setupCharacter } from './creator.js';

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
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const entered = new URLSearchParams(location.search).has('watch') ? null : setupCharacter();

let selected = 'mei';
let tracking;
let host = false;
let sending = false;
let feet = { x: 480, y: 156 };
let destination, pending, drawStep, ownBubble;
let pose = 0;
const keys = new Set();

byId('help').onclick = () => byId('instructions').showModal();
rumour.oninput = () => { byId('count').textContent = rumour.value.length + '/200'; };

function updateSend() {
  send.disabled = sending || !!pending || !status.classList.contains('live');
  const action = pending ? 'Walking to ' : 'Whisper to ';
  send.querySelector('span').textContent = action + actors.get(selected).button.textContent;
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
  for (const [key, actor] of actors) actor.button.setAttribute('aria-pressed', key === id);
  updateSend();
  marker.hidden = false;
}

async function request(path, data) {
  const response = await fetch('http://127.0.0.1:3001/' + path, {
    signal: AbortSignal.timeout(4000),
    method: data ? 'POST' : 'GET',
    headers: data && { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body;
}

byId('whisper').onsubmit = event => {
  event.preventDefault();
  const player = byId('player').value.trim();
  const text = rumour.value.trim();
  const error = byId('error');
  if (!player || !text) {
    error.textContent = 'Enter a name and a rumour.';
    return;
  }
  if (sending || pending) return;
  error.textContent = '';
  const whisper = { player, characterId: selected, text };
  if (you.hidden) return deliver(whisper);
  document.activeElement.blur();
  keys.clear();
  destination = null;
  pending = whisper;
  updateSend();
  if (matchMedia('(max-width: 900px)').matches) map.scrollIntoView({ block: 'center' });
};

async function deliver(whisper) {
  sending = true;
  updateSend();
  const { characterId, text } = whisper;
  try {
    const result = await request('whisper', whisper);
    tracking = result.rumourId;
    if (rumour.value.trim() === text) rumour.value = '';
    rumour.oninput();
    hint.textContent = actors.get(characterId).button.textContent + ' heard your whisper!';
    if (!you.hidden) speak({ dialogue: [{ who: 'you', line: text }] }, characterId);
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
    const label = document.createElement('strong');
    label.textContent = 'You → ' + actors.get(listener).button.textContent;
    bubble.append(label);
    map.append(bubble);
  } else speeches.append(bubble);
  const words = document.createElement('span');
  bubble.append(words);
  for (const { who, line } of dialogue) {
    if (!listener && !actors.has(who)) continue;
    bubble.dataset.who = who;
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

function renderState({ characters, rumours, conversations }) {
  const first = !cast.childElementCount;
  for (const { id, name, mood } of characters) {
    const actor = actors.get(id);
    if (!actor) continue;
    actor.button.title = name + ' · ' + mood;
    actor.button.dataset.mood = mood;
    if (first) {
      actor.button.append(name);
      cast.append(actor.button);
    }
  }
  if (first) choose(selected);
  if (!ownBubble) {
    const incoming = fresh(conversations);
    if (!conversations.length || incoming[0]?.id === 1) speeches.replaceChildren();
    if (!first) for (const chat of incoming) speak(chat);
  }
  const current = rumours.find(r => r.id === tracking) ?? rumours.at(-1);
  byId('heard').textContent = (current?.heard ?? 0) + '/9';
  byId('believers').textContent = (current?.believers ?? 0) + '/9';
  const message = current ? '“' + current.text + '”' : 'Walk with WASD, arrow keys or a tap on the path.';
  if (hint.textContent !== message) hint.textContent = hint.title = message;
}

async function poll() {
  try {
    const [state] = await Promise.all([
      request('state'),
      host && request('positions', positionsAt(Date.now())),
    ]);
    renderState(state);
    if (!status.classList.contains('live')) {
      status.textContent = 'Live';
      status.classList.add('live');
      updateSend();
    }
  } catch {
    if (status.textContent !== 'Offline') {
      speeches.replaceChildren();
      status.textContent = 'Offline';
      status.classList.remove('live');
      hint.textContent = 'Start the brain with npm run fake to reconnect.';
      send.disabled = true;
    }
  }
  setTimeout(poll, 1000);
}

function create() {
  this.cameras.main.setZoom(zoom).centerOn(480, 300);
  this.add.image(480, 300, 'town').setDisplaySize(960, 600);
  entered?.then(draw => {
    drawStep = draw;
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
      if (!button.isConnected) return;
      choose(id);
      rumour.focus();
    });
    sprite.on('pointerover', () => {
      name.textContent = button.textContent;
      name.dataset.who = id;
      name.hidden = !button.isConnected;
    });
    sprite.on('pointerout', () => { name.hidden = true; });
    actors.set(id, { column, button, sprite, shadow });
  }

  poll();
}

// A lock lasts until pagehide, including when Back puts this page into the cache.
window.addEventListener('pageshow', async () => {
  if (!entered) return;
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
  if (moving) {
    you.style.left = feet.x / 960 * 100 + '%';
    you.style.top = feet.y / 600 * 100 + '%';
  }
  if (arrived && pending) {
    const whisper = pending;
    pending = null;
    you.classList.toggle('left', positions[whisper.characterId].x < feet.x);
    deliver(whisper);
  } else if (feet.x !== before.x) {
    you.classList.toggle('left', feet.x < before.x);
  }
  const next = moving && !arrived ? [0, 1, 0, -1][Math.floor(time / 115) % 4] : 0;
  if (next !== pose) {
    pose = next;
    drawStep(pose);
  }
}

function update(time, delta) {
  const now = Date.now();
  const positions = positionsAt(now);
  movePlayer(positions, time, delta);
  for (const [id, { column, sprite, shadow }] of actors) {
    const { x, y } = positions[id];
    const moving = sprite.x !== x || sprite.y !== y;
    if (x !== sprite.x) sprite.flipX = x < sprite.x;
    if (!moving) sprite.flipX = ownBubble?.dataset.listener === id ? feet.x < x : x === 233 || x === 780;
    const step = moving ? [0, 9, 0, 18][Math.floor(now / 145 + column) % 4] : 0;
    sprite.setPosition(x, y).setDepth(y).setFrame(column + step);
    shadow.setPosition(x, y - 3);
  }

  const { clientWidth: width, clientHeight: height } = map;
  for (const tag of map.querySelectorAll('#marker, #name-tag, .name, .bubble')) {
    if (tag.hidden) continue;
    const { x, y } = tag.dataset.who === 'you' ? feet : positions[tag.dataset.who ?? selected];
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
