import { character, colours, drawAvatar, options, shuffle } from './avatar.js';

const labels = {
  hair: 'Hair style', outfit: 'Outfit', accessory: 'Accessory',
  skin: 'Skin tone', hairColour: 'Hair colour', topColour: 'Outfit colour',
};
const storageKey = 'living-singapore.player';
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

  function save() {
    byId('name-tag').textContent = current.name;
    you.title = current.name + ' · Edit character';
    try {
      localStorage.setItem(storageKey, JSON.stringify(current));
    } catch {
      // Keep the current character in memory if storage is disabled.
    }
  }

  function refresh() {
    for (const [key, values] of Object.entries(options)) {
      if (colours[key]) byId(key).querySelectorAll('input')[draft[key]].checked = true;
      else byId(key).querySelector('output').value = values[draft[key]];
    }
    drawAvatar(preview, draft);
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
      current = { ...draft, name: name.value.trim() };
      player.value = current.name;
      save();
      for (const canvas of [byId('player-sprite'), byId('player-face')]) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(preview, 0, 0);
      }
      you.hidden = edit.hidden = false;
      dialog.close();
      enter(step => drawAvatar(byId('player-sprite'), current, step));
    };
    open();
  });
}
