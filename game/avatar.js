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

// Each symbol is one pixel on a 40 × 58 grid. Dots leave the layers underneath intact.
const trousers = `
..################
..#ppppppppppppnn#
..#pPPPppppnppppn#
..#pPPpppn##npppn#
..#ppppppn##npppn#
..#ppppppn##npppn#
..#pppppnn##npppn#
..#nnnnnnn##nnnnn#
..#ppggppn##ppggp##
..#ppppwwp##ggwwwg#
..#ggwwwgg#########
..#########`;

const leftStride = `
..################
..#ppppppppppppnn#
..#pPPPppppnppppn#
..#pPPppppnnnppppn#
..#ppppppn##nnpppn#
.#ppppppn#..#nnnnn##
.#ppppnn#....#ppggpp#
#ppppnnn#.....#pggww#
#nnnnnn#.......#####
#ppggpp#
#pppwwwp#
#ggwwwwg#
.#######`;

const rightStride = `
..################
..#ppppppppppppnn#
..#npppppPPpppppn#
.#nppppn#pPPppppn#
.#ppppn#.#pppppppn#
#ppppnn#..#ppppppn#
#nnnnn#....#ppppnn#
#pgppp#.....#nnnnnn#
#pggwww#....#ppggppp#
.######.....#ppppwwwp#
............#ggwwwwwg#
.............########`;

const clothes = {
  'Hoodie': `
.......##############
.....##BBBBbbbbbbbqq##
....#BBbbbbbbbbbbqqqq#
...#BBbb#bbqbbbbbbqbbb#
..#BBbbqq#bqqqqqqqbbbq#
..#BbbBBbbb#QQQQQ#bbqbq#
.#BbbBBBb#bbqbbbbqb#bbq#
.#BbBBBqq#bBwbbbBwb#bbq#
.#bbbbbbq#bbwbbbbwbb#bqq#
#Bbbbbbqq#bbwbbbbwbb#bqq#
#bbbbbbq#bbbbbbbbbbb#bqq#
#qbbbbqq#bbbqBBBBBbb#bqQ#
#qqqqqqq#bbqBBBBBBbb#QQQ#
.#QQQQQ##bqBBBBBBBbb##tt#
.#ttttt#bbqbbbbbbbqq#sst#
.#tssst#bbbqqqqqqqbb#st#
.#tssst#qbbbbbbbbqqq#tt#
..#ttt##QqqqqqqqqQQQ###
...###..############`,
  'Striped tee': `
........###########
......##BBbbbbbbbbq##
.....#BBbbbbbbbbbbqq#
....#BbbbbBqtsstqbbqq#
...#wwwwbbBbqqqqbbbb#q#
...#wwwwwwg#wwwwwwww#g#
..#wwwwwggg#wwwwwwww#g#
..#bbbbbqq#bbbbbbbbb#q#
.#bbbbbqqq#bbbbbbbbb#Q##
..###bbqq#bbbbbbbbbbq#t#
..#ts####wwwwwwwwwwwg#s#
..#sssst#wwwwwwwwwwwg#s#
.#tsssst#bbbbbbbbbbbb#t#
.#tsssst#bbbbbbbbbbbb#t#
..#sssst#bbbbbbbbbbbb##
..#tttt##wwwwwwwwwwwg#
...####.#gggggggggggg#
.........############`,
  'Overalls': `
........############
......##wwwwwwwwwwgg#
.....#wwwwwwwwwwwwwgg#
....#wwwbbbwwttwwwbbg#
...#wwwwqbbwwwwwwwbbgg#
...#wwwwg#bbwwwwwwbb#g#
..#wwwwwg#bbwwwwwwbb#g#
..#wwwwgg#bbbbbbbbbb#g#
.##wwggg#bbyybbbbbyyb###
..#ggg###bbyybbbbbyyb#t#
..#tttst#bbbbbbbbbbbb#s#
..#sssst#bbqBBBBBBBbb#s#
.#tsssst#bbqbbbbbbqbb#t#
.#tsssst#bbqbbbbbbqbb#t#
..#sssst#bbbqqqqqqbbb##
..#tttt##qbbbbbbbbbbq#
...####.#QqqqqqqqqqqQ#
.........############`,
  'Varsity jacket': `
.......############
.....##bbbBbbbbbbbq##
....#bbbBbbqbbbbbqqq#
...#Bbbbbbqqwwwwqqbbq#
...#wwwbbbqwwwwwwqbbb#
..#wwwwwqbqwwwwwwqb#bg#
..#wwwwwqbqwwwwwwqb#gg#
.#wwwwwgg#qwwwwwwqb#gg#
.#wwwwwgg#qwwwwwwqb#gg#
.#wwwwgg#bqwwwwwwqb#gg#
.#wwwwgg#bqwwwwwwqb#gg#
.#wwwggg#bqwwwwwwqq#qq#
.#gwwggg#bqwwwwwwqq#qq#
.#gggggg#bqwwwwwwqq##t#
.#qbbbqq#bqwwwwwwqq#st#
..#tttt#bbqwwwwwwqq#tt#
..#ssst#wwqggggggqwq##
..#ttt##qqqggggggqqq#
...###..############`,
};

const face = `
..............ttttttttttt
............ttsssssssssstt#
..........ttssssssssssssst#
.........tssssssssssssssstt#
.........tsssssssssssssssst#
........tssssssssssssssssst#
........tssssssssssssssssstt#
.......ttsssssssssssssssssst#
.......tssssssssssssssssssst#
...###.tssssssssssssssssssst#
..#sstttssssssssssssssssssst#
.#ssssstssssssssssssssssssst#
.#sccsssssssssssssssssssssst#
.#scctssssssssssssssssssssst#
.#tsttssssssssssssssssssssst#
..#tttsssssssssssssssssssst#
...###ttssssssssssssssssstt#
......##ttssssssssssssstt##
........##ttttttttttttt##
..........#############`;

const haircuts = {
  'Side sweep': `
.............##########
..........###hhhhhhhhhh###
......####hhhhhhhhhhhhhhhh##
......#hhhhhhHH+HHhhHHhhhhhh#
.....#hhhhHHHHHHhhhhhhhhhhhhh#
....#hhhHHHhhhhhhhhhhhhhhhhhhd#
...#hhHHhhhhhhhhhhhhhhhdhhhhdhd#
...#hhHhhhhhhhhhhhhhhhdddhdhdhd#
..#hhhhhhhhhhhhhhhhhddddkhdhhdd#
..#dhhhhhhhhhhhhhhhdddkk#dhhhddk#
..#dhhhhhhhhhhhhhddddkk#.#dhhddk#
.#ddhhhhhhhhhhddddkk##....#dddkk#
.#ddhhhhhhddddkk##.........#ddkk#
.#ddhhhddddkk##.............#ddk#
.#ddhhddddkk#................#dk#
..#dddhhddk#..................##
..#dddhhddkk#
...#ddkkhddk#
...#kk###ddk#
....##...###`,
  'Bob': `
..............########
...........###hhhhhhhh###
.........##hhhhhhhhhhhhhh##
........#hhhhhHH++Hhhhhhhhh#
.......#hhhhHHHHhhhhHHhhhhhh#
......#hhhHHHHhhhhhhhhhhhhhhh#
.....#hhhHHhhhhhhhhhhhhhhhhhhd#
.....#hhHHhhhhhhhhhhhhhhhhhhhd#
....#hhhHhhhhhhhhhhhhhhhhhhdhhd#
....#hhhhhhhhhhhhhhhdhhhhhhdhdd#
....#ddhhhhhhhdhhhhdhdhhhhdhdhd#
....#ddhhhhhhhdhhhdh#ddhhhd#ddd#
....#ddhhhhhhddkkkk#.#####..####
...#dddhhdddkk##
...#ddddhhddk#
...#ddddhddk#
...#ddddhddk#
...#dddhhddk#
..#dddhhhddk#
..#dddhhddk#
..#dddhhddk#
..#dddhhddk#
.#kdddhhddk#
.#kkdddhdddk#
..#kkdddhdkk#
...#kkdddhddk#
....##kkdddddkk#
......###kkkkkk##
.........#######`,
  'Curls': `
.................####...####
...........######dhhh###hhhh#
..........#hhhhhhdhhhhddhhhhh#
......####hhhHHdhhhhhhdhhHHhh#
.....#hhhhhhHHhdhhHHhhddhhhhhd#
....#hhHHhhhhhdddhhhddddhhhhdd#
....#hhHhhdddddhdkkddhhhddddhdd#
...#dhhhdddhdhhhhhdhhHHhhdddhhh#
..#dddhddhhhHhhhhhdhhhhhhddhhhhd#
..#hhhdhhhhHhhhhhhddhhhhddhhhhhd#
.#hhhhhddhhhhhhhddhkkdddddhhhddk#
.#hHHhhdddhhhhddhhhhhkkkkhhdddk#
.#hhhhdddhhddddkkkddkk######ddk#
.#dhhdddhhhhddk#..##........#dk#
..#dddhhhhhhdk#..............##
...#ddhhhhddk#
...#ddhhddkk##
....#ddkkkk#
.....######`,
  'Twin buns': `
.............########
..........###hhhhhhhh###
........##hhhhhhhhhhhhhh##
.......#hhhhhHHHHhhhhhhhhh#
......#hhhhhHHhhhhhhhhhhhhh#
.....#hhhHHHhhhhhhhhhhhhhhhd#
....#hhhHHhhhhhhhhhhhhhhhhhhd#
...#hhhhhhhhhhhhhhhhhdhhhhhhd#
...#hhhhhhhhhhhhhhhhdddhhhhhd#
...#hhhhhhhhhhhhhhhdd#dhhhhhd#
..#dhhhhhhhhhhhhhddd#.#ddhhhdd#
..#ddhhhhhhhhhhdddd#...#ddhhdd#
..#ddhhhhhdddddk#........#dhdd#
...#dddhhhddkk#............#dk#
...#dddhhdddk##............#dk#
...#ddhhhddk#...............#k#
....#ddhdddk#................##
....#kdkkddk#
.....#####dk#
..........##`,
  'Spikes': `
.....................####...##
........##........###hhh####d#
....#...#h##...###hhhhhhhhhhd#
....##..#hhh###hhhhhhhhhhhhdd#
....#h##hhhhhhhhhHHHhhhhhhhhd####
....#hhhhhhhhhHHHHhhhhhhhhhhhhhd#
....#hhhhhHHHHhhhhhhhhhhhhhhhhhd#
.###hhhhhHHhhhhhhhhhhhhhhhhhhdd#
..#hhhhhHHhhhhhhhhhhhhhhhhhhhd#
..#dhhhhhhhhhhhhhhhhhhhhhhhhhhd#
...#dhhhhhhhhhhhhhdddhhdhhhhhhd#
...#ddhhhhhhhhhhddddhhdhdhhhhhdd#
...#ddhhhhhhhddddhhhddhhddhhhhdd#
..#dddhhhhddddhhhhddd#hddhhddhddk#
.#kddddhdhhhhdddk#.....#ddk#dddk#
..##dddhhhdddk##........##...##k#
....#ddhhddkk##................##
...#dddhdkkk##
...#dddddkkk#
....#kkkdddk#
.....####kdk#
.........###`,
  'Headscarf': `
..............#########
...........###hhhhhhhhh###
.........##hhhhhhhhhhhhhhh##
.......##hhhhhhHHHhhhhhhhhhh#
......#hhhhhHHHHhhhhhhhhhhhhh#
.....#hhhHHHhhhhhhhhhhhhhhhhhd#
.....#hhHHhhhhhhhhhhhhhhhhhhhd#
....#hhHHhhhhhhhhhhhdddhhhhhhd#
....#hhHhhhhhhhhhdddkkkddhhhhd#
...#hhhHhhhhhhhdddk####kddhhhhd#
...#hhhHhhhhhdddk##....#kddhhhd#
...#hhhhhhhhddkk#.......#kddhhd#
...#dhhhhhhhdk##.........#kddhd#
...#dhhhhhhdk#.............#kdd#
...#dhhhhhdkk#..............#dk#
...#dhhhhhdk#...............#dk#
...#dhhhhhdk#...............#kk#
...#ddhhhhdk#................##
..#hdddhhhdkk#
..#hhdddhhhdk#
..#hhdddhhhddk#
..#dhhdddhhhddk#
..#ddhhdddhhhdk#
.#hhdddhdddhhddk#
.#dhhhdddhddhhddkk#
.#dddhhddddhhhhdddkk##
..#dddhhhddhhhhhddddkk###
...#kdddhhhddhhhhhhddddkk####
....#kkkdddhhhdddhhhhhhdkkk##
......##kkddhhhhhhhhhhhdddk#
........##kkddhhhhhhhhhhddk#
..........##kddddddhhddddkk#
............##kkdddddddkk##
..............##kkkkkkk##
................#######`,
};

// Light and shade follow the chosen swatches, including very dark skin and hair.
function mix(a, b, amount) {
  const channels = [1, 3, 5].map(i => {
    const from = parseInt(a.slice(i, i + 2), 16);
    const to = parseInt(b.slice(i, i + 2), 16);
    return Math.round(from + (to - from) * amount);
  });
  return 'rgb(' + channels.join(',') + ')';
}

export function drawAvatar(canvas, look, step = 0, costume = null) {
  if (costume === 'cat') look = { ...look, accessory: 0, outfit: 2, topColour: 5 };
  if (costume === 'racer') look = { ...look, accessory: 2, outfit: 3, topColour: 1 };
  if (costume === 'crown') look = { ...look, accessory: 0, outfit: 0, topColour: 4 };
  const ctx = canvas.getContext('2d');
  const size = canvas.width / 40;
  const s = colours.skin[look.skin], h = colours.hairColour[look.hairColour], b = colours.topColour[look.topColour];
  const ink = '#100e20';
  const palette = {
    '#': ink, i: '#160d15', m: look.skin > 3 ? '#310d1e' : '#841937', y: '#ffce45',
    n: '#211f35', p: '#343349', P: '#44445d', g: '#b6bed3', w: '#fffcf2',
    s: mix(s, '#ffbf94', .16), t: mix(s, '#982e22', .25), c: mix(s, '#a23323', .52), r: mix(s, '#ed5450', .63),
    h, H: mix(h, '#ffdbbf', .19), '+': mix(h, '#fff0cd', .38),
    d: mix(h, '#38112e', .30), k: mix(h, ink, .6),
    b, B: mix(b, '#fffffa', .28), q: mix(b, '#27105e', .25), Q: mix(b, '#211137', .52),
  };
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  function layer(x, y, pixels) {
    if (step) y--;
    for (const row of pixels.trim().split('\n')) {
      for (let i = 0; i < row.length; i++) {
        if (row[i] === '.') continue;
        ctx.fillStyle = palette[row[i]];
        ctx.fillRect((x + i) * size, y * size, size, size);
      }
      y++;
    }
  }

  const style = options.hair[look.hair];
  const outfit = options.outfit[look.outfit];
  const accessory = options.accessory[look.accessory];
  layer(10, 45, step < 0 ? leftStride : step > 0 ? rightStride : trousers);
  layer(7, 29, clothes[outfit]);
  if (style === 'Twin buns') {
    for (const x of [1, 26]) layer(x, 2, `
....#####
..##hhhhh##
.#hhH++Hhhh#
.#hHHhhhhdh#
#hHhhhhhhhdd#
#hhhhhhhhhdd#
#dhhhhhhhddk#
#dddhhhhdddk#
.#ddddddddk#
.#kkddddkkk#
..##kkkkk##
....#####`);
  }
  if (style === 'Bob' || style === 'Headscarf') layer(27, 15, `
.....hd#
.....hdd#
.....hdd#
.....hhdd#
.....hhdd#
.....hhdd#
.....hhdd#
.....hhdd#
.....hhdd#
.....hhdd#
.....hhddk#
.....hhhdk#
.....hhddk#
....hhdddk#
...hhdddk#
..hddddkk#
.ddddkkk#
.kkkkk##
.#####`);

  layer(6, 12, face);
  layer(17, 17, `
..###......###
.#...#....#...#
...............
...i........i
..iii......iii
..iii......iii
..iii......iii
...i........i`);
  layer(14, 24, `
..rr............rr
.rrrr..........rrrr
........m....m
........mm..mm
.........mmmm`);
  layer(3, style === 'Spikes' ? 1 : 3, haircuts[style]);

  if (accessory === 'Glasses' || accessory === 'Sunglasses') {
    layer(13, 21, '####......####');
    for (const x of [16, 25]) {
      layer(x, 18, accessory === 'Glasses' ? `
..#####..
.#.....#.
#.......#
#.......#
#.......#
#.......#
.#.....#.
..#####..` : `
.........
#########
#Pggpppp#
#pgppppp#
#ppppppp#
#nnnnnnn#
.#######.`);
    }
  } else if (accessory === 'Headphones') {
    layer(4, 2, `
.............########
..........###BBBBBBBB###
........##BBBbbbbbbbbBBB##
.......#BBbbbqqqqqqqqbbbBB#
......#Bbqqqq########qqqbbB#
.....#Bbqq###........###qqbB#
....#Bbq##..............##qbB#
...#Bbq#..................#qbB#
...#bq#....................#qb#
..#Bb#.....................#qbB#
..#bq#......................#qb#
..#bq#......................#qb#
.#Bb#.......................#qb#
.#bq#.......................#qb#
.#bq#.......................#qb#
.#bq#.......................#qb#
.#bq#.......................#qb#
.#bq#.......................#qb#`);
    layer(33, 18, `
.###.
#BBb#
#Bbbq#
#bbbq#
#bbbq#
#bbqQ#
#bqqQ#
#qQQ#
.###`);
    layer(4, 18, `
...####
..#BBBb#
.#BBbbqq#
#BbqqbbQ#
#BbqBbbQ#
#BbqBbbQ#
#BbqqbbQ#
.#bbqqqQ#
.#bqqQQ#
..#QQQ#
...###`);
  } else if (accessory === 'Flower') {
    layer(6, 10, `
....###..
...#www#.
.##wwww##
#wwwyywww#
#wwyyyyww#
.##wyyww#
.#wwwwww#
.#ww##ww#
..##..##`);
  }
  if (costume === 'cat') {
    for (const x of [6, 25]) layer(x, 2, `
....##
...#nn#
..#nBBn#
.#nBbbBn#
.#nBbbbBn#
#nBbbbbbBn#
#nnnnnnnnn#`);
    layer(19, 40, '.##..##\n#wwwwww#\n#w#ww#w#\n.#wbbw#\n..####');
  } else if (costume === 'racer') {
    layer(11, 10, '##gg##gg##gg##gg##gg##gg\n##gg##gg##gg##gg##gg##gg\ngg##gg##gg##gg##gg##gg##\ngg##gg##gg##gg##gg##gg##');
    layer(19, 35, '...##yy\n..##yy\n.##yy\n#yyyyy#\n..#yy#\n.#yy#\n#y#');
  } else if (costume === 'crown') {
    layer(11, 1, `
.........##.........
##......#yy#......##
#y#....#ywwy#....#y#
#wy#..#ywyywy#..#wy#
#wyy##yyyyyyyy##yyw#
.#yyyyyyy##yyyyyyy#
.#yyy##y#bb#y##yyy#
.#yy#BB#y##y#BB#yy#
..#yy##yyyyyy##yy#
..#wwwwwwwwwwwwww#
..################`);
    layer(19, 39, '..y..y..y\n..yyyyyyy\n..ywywywy\n..yyyyyyy');
  }
}
