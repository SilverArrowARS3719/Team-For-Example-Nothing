import { character, colours, drawAvatar, options, shuffle } from './avatar.js';
import { costumes, inventory, purchase } from './round.js';

const labels = {
  hair: 'Hair style', outfit: 'Outfit', accessory: 'Accessory',
  skin: 'Skin tone', hairColour: 'Hair colour', topColour: 'Outfit colour',
};
const storageKey = 'living-singapore.player';
const walletKey = 'living-singapore.outfits';
const byId = id => document.getElementById(id);

export function setupCharacter() {
  const dialog = byId('creator');
  const name = byId('avatar-name');
  const player = byId('player');
  const you = byId('you');
  const edit = byId('edit-look');
  const preview = byId('preview');
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey));
  } catch {
    // Private browsing or invalid save. Customisation still works in this tab.
  }
  let current = character(saved);
  let draft;
  let purse = inventory();
  try { purse = inventory(JSON.parse(localStorage.getItem(walletKey))); } catch { /* Tab only. */ }
  byId('balance').textContent = purse.coins;

  function savePurse() {
    byId('balance').textContent = byId('shop-coins').textContent = purse.coins;
    try { localStorage.setItem(walletKey, JSON.stringify(purse)); } catch { /* Tab only. */ }
  }

  function drawStep(step) {
    drawAvatar(byId('player-sprite'), current, step, purse.wearing);
  }

  function wear() {
    drawStep(0);
    const face = byId('player-face');
    const ctx = face.getContext('2d');
    ctx.clearRect(0, 0, face.width, face.height);
    ctx.drawImage(byId('player-sprite'), 0, 0);
  }

  function shop() {
    byId('shop-coins').textContent = purse.coins;
    byId('stock').replaceChildren();
    for (const { id, name: title, price } of costumes) {
      const card = document.createElement('article');
      const canvas = preview.cloneNode();
      canvas.removeAttribute('id');
      canvas.setAttribute('aria-label', title);
      drawAvatar(canvas, current, 0, id);
      const buy = document.createElement('button');
      const owned = purse.owned.includes(id);
      buy.disabled = !owned && purse.coins < price;
      buy.textContent = purse.wearing === id ? 'Take off' : owned ? 'Wear' : price + ' coins';
      buy.onclick = () => {
        if (!purchase(purse, id)) return;
        savePurse();
        wear();
        shop();
      };
      card.append(canvas, title, buy);
      byId('stock').append(card);
    }
    if (!byId('shop').open) byId('shop').showModal();
  }
  byId('shop-open').onclick = byId('spend').onclick = shop;

  function save() {
    byId('name-tag').textContent = current.name;
    you.title = current.name + ' · Edit character';
    try {
      localStorage.setItem(storageKey, JSON.stringify(current));
    } catch {
      // Keep the current character in memory if storage is disabled.
    }
  }

  function draftCostume() {
    return ['outfit', 'accessory', 'topColour'].every(key => current[key] === draft[key]) ? purse.wearing : null;
  }

  function refresh() {
    for (const [key, values] of Object.entries(options)) {
      if (colours[key]) byId(key).querySelectorAll('input')[draft[key]].checked = true;
      else byId(key).querySelector('output').value = values[draft[key]];
    }
    drawAvatar(preview, draft, 0, draftCostume());
    preview.setAttribute('aria-label', Object.entries(options).map(([key, values]) =>
      labels[key] + ' ' + values[draft[key]]).join(', '));
  }

  for (const [key, values] of Object.entries(options)) {
    const row = document.createElement('div');
    row.className = 'choice';
    row.textContent = labels[key];
    const group = document.createElement('div');
    group.id = key;
    group.setAttribute('role', colours[key] ? 'radiogroup' : 'group');
    group.setAttribute('aria-label', labels[key]);
    row.append(group);
    byId('choices').append(row);
    if (colours[key]) {
      group.className = 'swatches';
      values.forEach((colour, i) => {
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = key;
        input.title = colour;
        input.setAttribute('aria-label', colour);
        input.style.setProperty('--swatch', colours[key][i]);
        input.onchange = () => {
          draft[key] = i;
          refresh();
        };
        group.append(input);
      });
    } else {
      group.className = 'cycle';
      const arrow = direction => {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-label', (direction < 0 ? 'Previous ' : 'Next ') + labels[key].toLowerCase());
        button.onclick = () => {
          draft[key] = (draft[key] + values.length + direction) % values.length;
          refresh();
        };
        return button;
      };
      group.append(arrow(-1), document.createElement('output'), arrow(1));
    }
  }

  function open() {
    draft = { ...current };
    name.value = current.name;
    byId('creator-title').textContent = you.hidden ? 'Create your character' : 'Edit your character';
    byId('confirm-look').textContent = you.hidden ? 'Enter town' : 'Save changes';
    byId('cancel-look').hidden = you.hidden;
    refresh();
    dialog.showModal();
  }

  byId('shuffle').onclick = () => {
    draft = shuffle(draft);
    refresh();
  };
  byId('cancel-look').onclick = () => dialog.close();
  dialog.oncancel = event => { if (you.hidden) event.preventDefault(); };
  edit.onclick = you.onclick = open;
  player.onchange = () => {
    if (!player.value.trim()) return;
    current.name = player.value.trim();
    save();
  };

  // Only the first entry starts broadcasting the neighbours' positions.
  return new Promise(enter => {
    byId('wardrobe').onsubmit = event => {
      event.preventDefault();
      purse.wearing = draftCostume();
      current = { ...draft, name: name.value.trim() };
      player.value = current.name;
      save();
      savePurse();
      wear();
      you.hidden = edit.hidden = false;
      dialog.close();
      enter({ drawStep, reward(coins) { purse.coins += coins; savePurse(); } });
    };
    open();
  });
}
