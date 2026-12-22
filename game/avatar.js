export const options = {
  hair: ['Side sweep', 'Bob', 'Curls', 'Twin buns', 'Spikes', 'Headscarf'],
  outfit: ['Hoodie', 'Striped tee', 'Overalls', 'Varsity jacket'],
  accessory: ['None', 'Glasses', 'Sunglasses', 'Headphones', 'Flower'],
  skin: ['Porcelain', 'Peach', 'Honey', 'Tan', 'Brown', 'Deep brown'],
  hairColour: ['Midnight', 'Chestnut', 'Copper', 'Gold', 'Plum', 'Sea green'],
  topColour: ['Teal', 'Red', 'Mango', 'Blue', 'Violet', 'Rose'],
};

export const colours = {
  skin: ['#ffe0c3', '#ffc592', '#eaa068', '#c77a4b', '#995635', '#683823'],
  hairColour: ['#353044', '#733f32', '#c3512e', '#f3b744', '#9356ad', '#177e80'],
  topColour: ['#13bfa8', '#fa4e4a', '#ffb526', '#448af7', '#9660ec', '#fc719b'],
};

export function character(saved) {
  const name = typeof saved?.name === 'string' && saved.name.trim().slice(0, 30);
  const result = { name: name || 'Sam' };
  for (const [key, values] of Object.entries(options)) {
    const n = saved?.[key];
    result[key] = Number.isInteger(n) && values[n] ? n : key === 'skin' ? 1 : 0;
  }
  return result;
}

export function shuffle(look) {
  const next = { ...look };
  for (const [key, values] of Object.entries(options)) {
    next[key] = (look[key] + 1 + Math.floor(Math.random() * (values.length - 1))) % values.length;
  }
  return next;
}

// Draw once at sprite resolution. The wardrobe, the name field and the map share this art.
export function drawAvatar(canvas, look) {
  const ctx = canvas.getContext('2d');
  const skin = colours.skin[look.skin], hair = colours.hairColour[look.hairColour];
  const shirt = colours.topColour[look.topColour];
  const style = options.hair[look.hair], outfit = options.outfit[look.outfit];
  const accessory = options.accessory[look.accessory];
  const ink = '#191428', dark = '#180e3c4f', light = '#fff5e44f', white = '#fff8e8';
  ctx.clearRect(0, 0, 64, 88);
  ctx.lineJoin = 'round';
  function paint(path, fill, border) {
    ctx.fillStyle = fill;
    ctx.fill(path);
    if (border) {
      ctx.lineWidth = border;
      ctx.strokeStyle = ink;
      ctx.stroke(path);
    }
  }
  const shape = (d, fill, border) => paint(new Path2D(d), fill, border);
  function oval(x, y, w, h, fill, border) {
    const path = new Path2D();
    path.ellipse(x, y, w, h, 0, 0, 2 * Math.PI);
    paint(path, fill, border);
  }
  function box(x, y, w, h, fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
  }

  // Hair behind the shoulders.
  if (style === 'Twin buns') {
    for (const x of [13, 51]) {
      oval(x, 14, 11, 11, hair, 2);
      oval(x - 2, 11, 5, 3, light);
      oval(x, 19, 8, 4, dark);
      oval(x, 21, 7, 3, shirt, 1.5);
    }
  }
  if (style === 'Bob' || style === 'Headscarf') {
    shape('M10 22 Q30 -5 54 18 L58 45 Q56 53 32 52 Q9 53 6 45 Z', hair, 2);
    shape('M11 29 L18 25 H46 L55 48 Q31 55 9 47 Z', dark);
  }

  // Trainers, trousers, hands and sleeves.
  shape('M20 64 H44 V80 H34 L32 72 L30 80 H20 Z', '#36354e', 2);
  box(23, 69, 3, 6, '#555979');
  box(36, 69, 3, 6, '#555979');
  for (const x of [24, 40]) {
    ctx.save();
    ctx.translate(x, 83);
    if (x === 40) ctx.scale(-1, 1);
    shape('M-8 0 Q-8 -6 -2 -6 H6 V2 H-8 Z', white, 2);
    box(-2, -5, 7, 3, shirt);
    box(-7, 0, 12, 1, '#b3b4c8');
    ctx.restore();
  }
  for (const x of [17, 47]) {
    oval(x, 64, 5, 5.5, skin, 2);
    oval(x - 1, 62, 2, 2, light);
  }
  const sleeves = outfit === 'Varsity jacket' || outfit === 'Overalls' ? white : shirt;
  shape('M25 45 Q14 46 11 59 L20 62 H44 L53 59 Q50 46 39 45 Z', sleeves, 2);
  shape('M20 49 Q32 42 44 49 L46 68 Q32 71 18 68 Z', shirt, 2);
  if (outfit === 'Hoodie') {
    shape('M18 47 Q14 53 31 55 Q50 53 46 47 Z', dark);
    shape('M25 60 H39 L42 66 H22 Z', dark);
    box(28, 52, 1, 6, white);
    box(35, 52, 1, 6, white);
    box(25, 60, 14, 1, light);
  } else if (outfit === 'Striped tee') {
    for (const y of [52, 59, 66]) box(21, y, 22, 3, white);
  } else if (outfit === 'Overalls') {
    box(26, 46, 12, 9, white);
    for (const x of [23, 39]) oval(x, 55, 1.6, 1.6, '#ffdc58', 1);
    shape('M26 59 H38 V64 L32 67 L26 64 Z', dark);
    box(26, 59, 12, 1, light);
  } else {
    shape('M27 47 H37 L35 68 H29 Z', white, 1);
    box(20, 64, 8, 2, white);
    box(36, 64, 8, 2, white);
    box(38, 53, 4, 4, white);
  }
  shape('M41 50 L43 52 L45 67 Q32 70 19 67 L19 65 H39 Z', dark);
  box(21, 52, 2, 6, light);

  // Face and expression.
  oval(32, 47, 6, 4, skin, 1.5);
  oval(32, 25, 24, 21, hair, 2);
  shape('M13 29 Q3 27 9 38 Q11 41 16 40 Q21 48 33 48 Q51 48 53 38 L53 24 Q50 10 33 12 Q15 12 13 29 Z', skin, 2);
  shape('M12 32 Q14 40 21 42 Q33 48 48 43 Q43 48 27 47 Q20 46 16 39 Q10 40 9 35 Z', '#8a28373a');
  oval(12, 34, 2, 2.5, '#9e342d63');
  for (const x of [25, 44]) {
    oval(x + (x === 25 ? -3 : 2), 38, 3.6, 2, '#ef4a6685');
    oval(x, 32.5, 2.5, 4, '#201524');
    box(x - 1, 30, 1.5, 1.5, white);
    oval(x, 26, 2.8, 1, ink);
  }
  shape('M31 39 Q35 43 39 39 Q35 46 31 39', '#aa3444', 1.2);

  // Front hair silhouettes, with a shared light source above the left brow.
  const fringe = {
    'Side sweep': 'M10 30 Q3 14 16 10 L14 7 L25 8 Q35 0 48 9 Q59 13 54 30 L48 19 L37 24 L40 18 Q34 24 20 24 L17 32 L13 29 Z',
    'Bob': 'M9 32 Q3 5 31 5 Q57 4 56 30 L51 35 L49 22 L42 23 L40 18 L39 23 H20 L17 35 L14 29 Z',
    'Curls': 'M9 30 Q1 26 7 18 Q4 8 15 9 Q20 0 29 6 Q37 -2 43 6 Q55 4 55 14 Q64 21 54 27 L49 21 Q43 26 38 20 Q31 26 25 21 Q18 25 17 32 L13 29 Z',
    'Twin buns': 'M10 30 Q4 8 30 5 Q56 4 55 27 Q42 26 34 15 Q31 23 20 23 L16 32 L14 29 Z',
    'Spikes': 'M9 30 L4 19 L10 20 L7 7 L19 11 L24 2 L31 8 L45 2 L44 9 L55 6 L53 14 L60 14 L54 28 L48 18 L36 22 L38 16 L20 23 L16 32 L14 29 Z',
    'Headscarf': 'M7 36 Q4 5 30 4 Q57 1 57 34 L53 50 Q39 59 16 50 Z M17 30 Q18 46 35 47 Q53 46 52 31 Q51 22 41 15 Q23 16 17 30 Z',
  };
  shape(fringe[style], hair, 2);
  if (style === 'Headscarf') {
    shape('M11 33 Q23 53 51 48 Q16 62 11 33', dark);
    shape('M49 49 L43 57 L53 60 L53 46 Z', hair, 1.5);
  } else {
    shape('M10 23 Q18 21 23 18 L18 22 L16 30 L12 28 Z', dark);
  }
  shape('M14 17 Q17 10 26 10 L22 14 L19 14 L18 17 Z', light);
  box(27, 9, 4, 2, light);
  box(34, 9, 2, 2, light);

  if (accessory === 'Glasses' || accessory === 'Sunglasses') {
    box(15, 31, 4, 2, ink);
    box(31, 31, 7, 2, ink);
    for (const x of [25, 44]) {
      oval(x, 33, 7, 6.5, accessory === 'Glasses' ? '#fffbea22' : '#302944', 1.8);
      box(x - 4, 30, 3, 1, '#ffffffaf');
    }
  } else if (accessory === 'Headphones') {
    shape('M7 32 C-1 -6 60 -10 57 32 H54 C55 -4 4 0 10 32 Z', shirt, 1.5);
    for (const x of [9, 55]) {
      oval(x, 32, 5, 8, shirt, 2);
      oval(x, 32, 2.5, 5, dark);
      box(x - 1, 28, 2, 3, light);
    }
  } else if (accessory === 'Flower') {
    for (const [x, y] of [[10, 21], [13, 16], [19, 17], [20, 23], [14, 26]]) {
      oval(x, y, 3.5, 3.5, '#fff6e7', 1);
    }
    oval(15, 21, 3.5, 3.5, '#ffc335', 1);
  }
}
