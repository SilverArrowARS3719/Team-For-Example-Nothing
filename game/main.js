import { newConversations, positionsAt } from './town.js';
import { setupCharacter } from './creator.js';

const byId = id => document.getElementById(id);
const zoom = 1.65; // Render close to the artwork's native resolution.
const map = byId('map');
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

byId('help').onclick = () => byId('instructions').showModal();
rumour.oninput = () => { byId('count').textContent = rumour.value.length + '/200'; };

function choose(id) {
  selected = id;
  for (const [key, actor] of actors) actor.button.setAttribute('aria-pressed', key === id);
  send.querySelector('span').textContent = 'Whisper to ' + actors.get(id).button.textContent;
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

byId('whisper').onsubmit = async event => {
  event.preventDefault();
  const player = byId('player').value.trim();
  const text = rumour.value.trim();
  const error = byId('error');
  if (!player || !text) {
    error.textContent = 'Enter a name and a rumour.';
    return;
  }
  if (sending) return;
  error.textContent = '';
  sending = send.disabled = true;
  const characterId = selected;
  try {
    const result = await request('whisper', { player, characterId, text });
    tracking = result.rumourId;
    if (rumour.value.trim() === text) rumour.value = '';
    rumour.oninput();
    hint.textContent = actors.get(characterId).button.textContent + ' heard your whisper!';
    if (matchMedia('(max-width: 900px)').matches) map.scrollIntoView({ block: 'center' });
  } catch {
    error.textContent = 'Whisper failed. Check the connection and try again.';
  } finally {
    sending = false;
    send.disabled = !status.classList.contains('live');
  }
};

async function speak({ dialogue }) {
  const bubble = document.createElement('div');
  speeches.append(bubble);
  bubble.className = 'bubble';
  for (const { who, line } of dialogue) {
    if (!actors.has(who)) continue;
    bubble.dataset.who = who;
    // Split long speech at word boundaries so it fits above the speaker on phones.
    const parts = line.match(/.{1,68}(?:\s|$)|.{1,68}/gu) ?? [];
    for (const part of parts) {
      if (!bubble.isConnected) return;
      bubble.textContent = part;
      bubble.classList.toggle('long', part.length > 43);
      await delay(dialogue.length === 1 && parts.length === 1 ? 4000 : 2300);
    }
  }
  bubble.remove();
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
  const incoming = fresh(conversations);
  if (!conversations.length || incoming[0]?.id === 1) speeches.replaceChildren();
  if (!first) incoming.forEach(speak);
  const current = rumours.find(r => r.id === tracking) ?? rumours.at(-1);
  byId('heard').textContent = (current?.heard ?? 0) + '/9';
  byId('believers').textContent = (current?.believers ?? 0) + '/9';
  const message = current ? '“' + current.text + '”' : 'Click a neighbour to whisper a rumour.';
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
      send.disabled = sending;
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

function update() {
  const now = Date.now();
  const positions = positionsAt(now);
  for (const [id, { column, sprite, shadow }] of actors) {
    const { x, y } = positions[id];
    const moving = sprite.x !== x || sprite.y !== y;
    if (x !== sprite.x) sprite.flipX = x < sprite.x;
    if (!moving) sprite.flipX = x === 233 || x === 780;
    const step = moving ? [0, 9, 0, 18][Math.floor(now / 145 + column) % 4] : 0;
    sprite.setPosition(x, y).setDepth(y).setFrame(column + step);
    shadow.setPosition(x, y - 3);
  }

  const { clientWidth: width, clientHeight: height } = map;
  for (const tag of map.querySelectorAll('#marker, .name, .bubble')) {
    if (tag.hidden) continue;
    const { x, y } = positions[tag.dataset.who ?? selected];
    const left = x / 960 * width;
    const edge = tag.offsetWidth / 2 + 6;
    const centre = Math.max(edge, Math.min(width - edge, left));
    tag.style.top = Math.max(tag.offsetHeight + 4, (y - 78) / 600 * height) + 'px';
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
