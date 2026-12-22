// Everything a character can wear, carry or be. The 100 neighbours and the player use the same pieces.

export type Collar = 'crew' | 'v' | 'polo' | 'shirt' | 'mandarin' | 'hood' | 'lapel' | 'none'
export type Pattern = 'plain' | 'stripe' | 'floral' | 'batik' | 'camo' | 'check' | 'dots' | 'denim' | 'knit' | 'star' | 'heart' | 'smile' | 'band'
export type Shoe = 'sneaker' | 'slipper' | 'boot' | 'formal' | 'mary'
export type Hat = 'cap' | 'backcap' | 'beanie' | 'bucket' | 'helmet' | 'chef' | 'santa' | 'veil' | 'bow' | 'flower' | 'dino' | 'headphones' | 'crown'
export interface Outfit {
  top?: string | string[]; sleeve?: number; fit?: number; hem?: number; collar?: Collar; pattern?: Pattern; alt?: string; close?: 'button' | 'zip'; inner?: string
  bottom?: string; legs?: 'trousers' | 'wide' | 'shorts' | 'skirt' | 'long' | 'gown'; denim?: boolean; shoe?: string; shoes?: Shoe
  hat?: Hat; hatColor?: string; apron?: string; vest?: string; tie?: string; belt?: string; badge?: boolean; stripes?: string; sash?: string; scarf?: string; bib?: string; fur?: boolean; bag?: string; watch?: boolean
}
export interface Face { jaw?: number; eyes?: number; eyeColor?: string; nose?: number; brow?: number; lips?: string; beard?: string; freckles?: boolean; glasses?: string }
export interface Look {
  sex: string; outfit: string; hair: string; prop: string; skin: number
  hairColor?: string; topColor?: string; glasses?: boolean
  /** Player only: swaps single pieces of the outfit, and shapes the body and face. */
  wear?: Outfit; face?: Face; build?: number; tall?: number
}

export const SKIN = ['#f4d0b0', '#e6b288', '#c68e62', '#9c6843', '#764c31', '#54351f']
export const CLOTH = ['#c8452f', '#2b7a80', '#dd9a24', '#3f64a6', '#6f9148', '#bd5a80', '#ece6d8', '#333d4c', '#7d5494', '#d6712f']

export const O: Record<string, Outfit> = {
  tee: { sleeve: 0.42, collar: 'crew', bottom: '#3f5a7d', legs: 'shorts', pattern: 'stripe', alt: '#f5f1e6' },
  polo: { sleeve: 0.42, collar: 'polo', bottom: '#b09a74', legs: 'trousers', belt: '#4a3423' },
  shirt: { sleeve: 0.44, collar: 'shirt', close: 'button', bottom: '#4b4843', legs: 'trousers', belt: '#2d2520', top: ['#efe9da', '#a3c0d4', '#d6c39c', '#b0c8a8'] },
  office: { sleeve: 1, collar: 'shirt', close: 'button', bottom: '#2a3140', legs: 'trousers', belt: '#1d1a18', badge: true, top: ['#f4f2ec', '#b4cbe0', '#e3c5c5'], shoe: '#2a1d16', shoes: 'formal' },
  blazer: { sleeve: 1, fit: 0.02, hem: 0.77, collar: 'lapel', inner: '#f4f0e6', top: ['#2b3650', '#64303a', '#2c4b45', '#463c33'], bottom: '#282b35', legs: 'trousers', shoe: '#231814', shoes: 'formal' },
  uniform: { sleeve: 0.42, collar: 'shirt', close: 'button', top: '#fafaf6', bottom: '#35573f', legs: 'trousers', badge: true, belt: '#222', shoe: '#f6f6f4' },
  uniformskirt: { sleeve: 0.42, collar: 'shirt', close: 'button', top: '#fafaf6', bottom: '#35573f', legs: 'skirt', badge: true, tie: '#35573f', shoe: '#f6f6f4' },
  pinafore: { sleeve: 0.36, collar: 'shirt', top: '#fafaf6', bib: '#234c86', bottom: '#234c86', legs: 'skirt', shoe: '#f6f6f4' },
  security: { sleeve: 0.42, collar: 'shirt', close: 'button', top: '#d3dae6', bottom: '#1c2740', legs: 'trousers', hat: 'cap', hatColor: '#1c2740', badge: true, belt: '#111', tie: '#1c2740', shoe: '#15130f', shoes: 'formal' },
  police: { sleeve: 0.42, collar: 'shirt', close: 'button', top: '#213259', bottom: '#1a2746', legs: 'trousers', hat: 'cap', hatColor: '#1a2746', badge: true, belt: '#111', shoe: '#15130f', shoes: 'boot' },
  ranger: { sleeve: 0.42, collar: 'shirt', close: 'button', top: '#86864f', bottom: '#554c32', legs: 'trousers', hat: 'bucket', hatColor: '#4c5a34', badge: true, belt: '#3b2a18', shoe: '#4a3320', shoes: 'boot' },
  driver: { sleeve: 0.42, collar: 'shirt', close: 'button', top: '#742036', bottom: '#28282f', legs: 'trousers', badge: true, belt: '#111', shoe: '#15130f', shoes: 'formal' },
  apron: { sleeve: 0.42, collar: 'crew', bottom: '#3b3f4a', legs: 'trousers', apron: '#efe5cf' },
  singlet: { sleeve: 0, collar: 'none', top: '#f6f4ee', bottom: '#34445c', legs: 'shorts', shoes: 'slipper', pattern: 'knit' },
  floral: { sleeve: 0.45, collar: 'v', close: 'button', pattern: 'floral', alt: '#fbe9c8', bottom: '#38313d', legs: 'trousers', shoes: 'slipper' },
  batik: { sleeve: 0.45, collar: 'shirt', close: 'button', pattern: 'batik', alt: '#f0c465', bottom: '#463b34', legs: 'trousers', shoes: 'slipper', top: ['#772a26', '#1b5461', '#37497d', '#63441b'] },
  kurung: { sleeve: 1, fit: 0.02, hem: 0.52, collar: 'crew', pattern: 'floral', alt: '#f3e2b0', legs: 'long', top: ['#267370', '#943f62', '#53539c', '#bc6433'], bottom: 'same', shoe: '#6a4a3a', shoes: 'mary' },
  sari: { sleeve: 0.3, collar: 'v', legs: 'long', top: ['#ac2e55', '#1b7266', '#cb841b'], bottom: '#dd9d35', sash: '#dd9d35', shoes: 'slipper' },
  scrubs: { sleeve: 0.42, collar: 'v', top: '#37908f', bottom: '#37908f', legs: 'trousers', badge: true, shoe: '#f6f6f4' },
  army: { sleeve: 1, fit: 0.008, collar: 'shirt', close: 'button', pattern: 'camo', top: '#5f7042', alt: '#36452a', bottom: '#5f7042', legs: 'trousers', shoe: '#1c1a17', shoes: 'boot', belt: '#2c331f' },
  hoodie: { sleeve: 1, fit: 0.016, collar: 'hood', bottom: '#2c313d', legs: 'trousers', denim: true, shoe: '#f2efe8' },
  sports: { sleeve: 0.36, collar: 'crew', bottom: '#20232b', legs: 'trousers', stripes: '#f5f5f5', shoe: '#e2563c', top: ['#dc4c33', '#228f86', '#e8a821', '#614cad'] },
  jersey: { sleeve: 0.46, collar: 'v', top: '#c92727', pattern: 'band', alt: '#f8f8f8', bottom: '#f5f5f5', legs: 'shorts', shoe: '#24313f' },
  chef: { sleeve: 1, collar: 'mandarin', top: '#fcfbf7', close: 'button', bottom: '#3b3f4a', legs: 'trousers', hat: 'chef', hatColor: '#fcfbf7', scarf: '#c92727' },
  cleaner: { sleeve: 0.45, collar: 'crew', top: '#df7f20', bottom: '#454852', legs: 'trousers', vest: '#c5de40', stripes: '#f3f6ef', shoe: '#3a3a3a', shoes: 'boot' },
  santa: { sleeve: 1, fit: 0.016, hem: 0.72, collar: 'none', top: '#bb1a26', bottom: '#bb1a26', legs: 'trousers', belt: '#171412', hat: 'santa', hatColor: '#bb1a26', shoe: '#171412', shoes: 'boot', fur: true },
  delivery: { sleeve: 1, fit: 0.01, collar: 'mandarin', close: 'zip', top: '#12997a', bottom: '#282b35', legs: 'trousers', hat: 'helmet', hatColor: '#12997a', stripes: '#e9fff7' },
  dress: { sleeve: 0.3, collar: 'v', legs: 'gown', pattern: 'floral', alt: '#fff4df', shoe: '#e9d7c2', shoes: 'mary' },
  vest: { sleeve: 0.45, collar: 'shirt', bottom: '#45453b', legs: 'trousers', vest: '#84744c', shoe: '#5a4028', shoes: 'boot' },
  hivis: { sleeve: 1, collar: 'crew', top: '#35476c', vest: '#ec7114', stripes: '#f4f28a', bottom: '#333c5a', legs: 'trousers', hat: 'helmet', hatColor: '#f2c012', shoe: '#6a4a2a', shoes: 'boot' },
  sweater: { sleeve: 1, fit: 0.012, collar: 'crew', bottom: '#645443', legs: 'trousers', pattern: 'knit' },
  jumpsuit: { sleeve: 1, fit: 0.008, collar: 'shirt', close: 'zip', top: ['#325b87', '#556535', '#9c4527', '#454a5a'], bottom: 'same', legs: 'trousers', badge: true, belt: '#2a2a2a', shoe: '#2a2a2a', shoes: 'boot' },
  dungarees: { sleeve: 0.42, collar: 'crew', bib: '#3a598d', bottom: '#3a598d', denim: true, legs: 'trousers', pattern: 'stripe', alt: '#fff' },
  fire: { sleeve: 1, fit: 0.016, hem: 0.74, collar: 'mandarin', close: 'zip', top: '#232b44', bottom: '#232b44', legs: 'trousers', stripes: '#f0e04a', hat: 'helmet', hatColor: '#d6b51c', shoe: '#1b1b1b', shoes: 'boot' },
  taichi: { sleeve: 1, fit: 0.014, hem: 0.74, collar: 'mandarin', close: 'button', top: ['#fcfbf7', '#dce8ef'], bottom: 'same', legs: 'wide', shoe: '#1b1b1b', shoes: 'mary' },
  wedding: { sleeve: 0, collar: 'none', top: '#fffaf2', legs: 'gown', hat: 'veil', hatColor: '#ffffff', shoe: '#fff', shoes: 'mary' },
  cosplay: { sleeve: 0.26, collar: 'shirt', top: '#fdf6ff', bottom: '#604bbf', legs: 'skirt', tie: '#d93a72', hat: 'bow', hatColor: '#d93a72', shoe: '#d93a72', shoes: 'boot' },
  dino: { sleeve: 1, fit: 0.02, collar: 'none', top: '#57a546', bottom: '#57a546', legs: 'wide', hat: 'dino', hatColor: '#57a546', shoe: '#3f7d34', shoes: 'boot' },
  // Player pieces
  kebaya: { sleeve: 1, fit: 0.004, hem: 0.76, collar: 'v', pattern: 'floral', alt: '#fff0d2', close: 'button', legs: 'long', bottom: '#7a3b2e', shoe: '#a8322d', shoes: 'mary' },
  kurta: { sleeve: 1, fit: 0.012, hem: 0.56, collar: 'mandarin', close: 'button', bottom: '#f3eee0', legs: 'trousers', shoe: '#7a4a28', shoes: 'formal' },
  bajumelayu: { sleeve: 1, fit: 0.014, hem: 0.74, collar: 'mandarin', close: 'button', bottom: 'same', legs: 'wide', sash: '', shoe: '#2a1d16', shoes: 'formal' },
  bomber: { sleeve: 1, fit: 0.02, hem: 0.86, collar: 'mandarin', close: 'zip', bottom: '#2c313d', legs: 'trousers', shoe: '#f2efe8' },
  cheongsam: { sleeve: 0.24, collar: 'mandarin', legs: 'long', pattern: 'floral', alt: '#f3c65b', bottom: 'same', shoe: '#8f1f2b', shoes: 'mary' },
}

export const LOW = new Set(['trolley', 'toolbox', 'groceries', 'bucket', 'basket', 'birdcage', 'catcarrier', 'keys', 'dumbbell', 'broom', 'cane', 'wateringcan', 'donationtin', 'helmet', 'flag', 'fishingrod', 'paddle', 'skateboard', 'yogamat'])
export type Prim = [shape: 'b' | 'c' | 's' | 'k' | 't', sx: number, sy: number, sz: number, x: number, y: number, z: number, color: string, rx?: number, rz?: number]
// Held upright: y is up, z is away from the body, origin is the palm.
export const P: Record<string, Prim[]> = {
  kopi: [['c', 0.038, 0.09, 0.038, 0, 0.04, 0, '#f4ead2'], ['c', 0.034, 0.01, 0.034, 0, 0.086, 0, '#5a2f16'], ['t', 0.025, 0.025, 0.02, 0.05, 0.04, 0, '#f4ead2'], ['c', 0.065, 0.01, 0.065, 0, -0.01, 0, '#3f7d5a']],
  fan: [['c', 0.12, 0.008, 0.12, 0, 0.16, 0, '#d8503f', 1.57], ['c', 0.008, 0.16, 0.008, 0, 0.02, 0, '#8a5a30']],
  torch: [['c', 0.02, 0.15, 0.02, 0, 0.01, 0.06, '#23252b', 1.57], ['c', 0.034, 0.05, 0.034, 0, 0.01, 0.15, '#3a3d46', 1.57], ['c', 0.03, 0.01, 0.03, 0, 0.01, 0.178, '#fff3b0', 1.57]],
  book: [['b', 0.15, 0.03, 0.2, 0, 0.03, 0.03, '#a8322d'], ['b', 0.14, 0.024, 0.19, 0.008, 0.031, 0.034, '#f7f0df']],
  radio: [['b', 0.055, 0.13, 0.03, 0, 0.06, 0, '#1d1f24'], ['c', 0.006, 0.12, 0.006, 0.018, 0.17, 0, '#111'], ['b', 0.035, 0.025, 0.004, 0, 0.09, 0.017, '#7fe0a0']],
  keys: [['t', 0.03, 0.03, 0.02, 0, -0.03, 0, '#c9c9c9'], ['b', 0.012, 0.06, 0.004, 0.012, -0.08, 0, '#d8b24a'], ['b', 0.012, 0.05, 0.004, -0.014, -0.075, 0.01, '#bfc4cc']],
  bubbletea: [['c', 0.04, 0.13, 0.036, 0, 0.06, 0, '#d9a066'], ['s', 0.036, 0.022, 0.034, 0, 0.012, 0, '#2b1a10'], ['c', 0.042, 0.008, 0.042, 0, 0.127, 0, '#f7f7f7'], ['c', 0.007, 0.12, 0.007, 0.008, 0.17, 0, '#e0457b', 0, 0.12]],
  umbrella: [['c', 0.008, 0.85, 0.008, 0, 0.42, 0, '#5a4030'], ['k', 0.5, 0.2, 0.5, 0, 0.9, 0, '#d8503f']],
  clipboard: [['b', 0.17, 0.012, 0.24, 0, 0.03, 0.03, '#8a5a30', -0.5], ['b', 0.15, 0.006, 0.2, 0, 0.042, 0.034, '#fbfaf5', -0.5], ['b', 0.05, 0.012, 0.02, 0, 0.1, 0.14, '#b9bec8', -0.5]],
  phone: [['b', 0.07, 0.14, 0.01, 0, 0.06, 0, '#1b1c22', -0.4], ['b', 0.062, 0.125, 0.003, 0, 0.0605, -0.007, '#8fd3ff', -0.4]],
  basket: [['c', 0.14, 0.13, 0.11, 0, -0.16, 0, '#c08a4a'], ['t', 0.12, 0.12, 0.1, 0, -0.1, 0, '#8a5a30'], ['s', 0.05, 0.03, 0.05, 0.04, -0.09, 0, '#5fae4e'], ['s', 0.05, 0.03, 0.05, -0.05, -0.09, 0.02, '#f0b7c8']],
  bell: [['k', 0.05, 0.08, 0.05, 0, 0.09, 0, '#e2b93b'], ['c', 0.01, 0.08, 0.01, 0, 0.02, 0, '#5a3020'], ['s', 0.014, 0.014, 0.014, 0, 0.045, 0, '#b8902a']],
  plushie: [['s', 0.07, 0.08, 0.06, 0, 0.05, 0.02, '#c98f52'], ['s', 0.06, 0.055, 0.055, 0, 0.15, 0.02, '#d6a066'], ['s', 0.02, 0.02, 0.015, 0.045, 0.2, 0.02, '#c98f52'], ['s', 0.02, 0.02, 0.015, -0.045, 0.2, 0.02, '#c98f52']],
  broom: [['c', 0.011, 1.25, 0.011, 0, 0.0, 0.02, '#b98a50'], ['b', 0.26, 0.14, 0.05, 0, -0.66, 0.02, '#e2b45a']],
  laptop: [['b', 0.28, 0.014, 0.2, 0.06, 0.03, 0.06, '#b9bec8'], ['b', 0.28, 0.19, 0.01, 0.06, 0.12, 0.16, '#b9bec8', 0.25], ['b', 0.26, 0.165, 0.004, 0.06, 0.12, 0.153, '#8fd3ff', 0.25]],
  flowers: [['k', 0.1, 0.24, 0.1, 0, 0.08, 0, '#5f9a48', 3.14], ...Array.from({ length: 11 }, (_, i): Prim => { const a = i * 2.4, q = Math.sqrt(i / 11) * 0.11; return ['s', 0.036, 0.03, 0.036, Math.cos(a) * q, 0.24 - q * 0.5, Math.sin(a) * q, ['#e0457b', '#f0b429', '#fbfaf5', '#c23a5e'][i % 4]] })],
  ladle: [['c', 0.008, 0.32, 0.008, 0, 0.12, 0, '#aab0ba'], ['s', 0.05, 0.035, 0.05, 0, 0.29, 0.02, '#c9ced6']],
  speaker: [['c', 0.05, 0.2, 0.05, 0, 0.03, 0.02, '#e0457b', 0, 1.57], ['c', 0.042, 0.206, 0.042, 0, 0.03, 0.02, '#24262d', 0, 1.57]],
  cane: [['c', 0.012, 0.78, 0.012, 0, -0.38, 0.02, '#5a3a22'], ['s', 0.022, 0.022, 0.045, 0, 0.02, 0.02, '#3b2414']],
  bread: [['s', 0.05, 0.045, 0.16, 0, 0.05, 0.05, '#c98a45'], ['s', 0.045, 0.04, 0.12, 0.04, 0.08, 0.04, '#dba055']],
  controller: [['b', 0.15, 0.03, 0.08, 0.03, 0.04, 0.03, '#2b2e38'], ['s', 0.014, 0.02, 0.014, -0.01, 0.06, 0.03, '#e2563c'], ['s', 0.014, 0.02, 0.014, 0.07, 0.06, 0.03, '#5aa0e0']],
  newspaper: [['b', 0.3, 0.38, 0.012, 0.08, 0.14, 0.05, '#ece6d6', -0.35], ['b', 0.26, 0.04, 0.004, 0.08, 0.28, -0.008, '#24262d', -0.35], ['b', 0.12, 0.12, 0.004, 0.14, 0.16, 0.036, '#8d8d86', -0.35]],
  ringlight: [['t', 0.12, 0.12, 0.08, 0, 0.24, 0, '#fffbe6'], ['c', 0.009, 0.2, 0.009, 0, 0.04, 0, '#24262d'], ['b', 0.06, 0.12, 0.008, 0, 0.24, 0, '#1b1c22']],
  scissors: [['b', 0.012, 0.13, 0.004, 0.008, 0.09, 0, '#c9ced6', 0, 0.12], ['b', 0.012, 0.13, 0.004, -0.008, 0.09, 0, '#c9ced6', 0, -0.12], ['t', 0.02, 0.02, 0.02, 0.02, 0.01, 0, '#d8503f'], ['t', 0.02, 0.02, 0.02, -0.02, 0.01, 0, '#d8503f']],
  helmet: [['s', 0.12, 0.1, 0.14, 0, -0.1, 0.02, '#f5c518'], ['b', 0.2, 0.012, 0.3, 0, -0.14, 0.03, '#f5c518']],
  calculator: [['b', 0.09, 0.02, 0.14, 0, 0.03, 0.03, '#3a3d46', -0.4], ['b', 0.07, 0.01, 0.03, 0, 0.055, 0.075, '#b8d8b0', -0.4]],
  songbook: [['b', 0.2, 0.02, 0.26, 0, 0.04, 0.05, '#2f5a8c', -0.6], ['b', 0.18, 0.02, 0.24, 0, 0.05, 0.045, '#f7f0df', -0.6]],
  mahjong: [['b', 0.04, 0.055, 0.03, 0, 0.05, 0.01, '#f7f3e4'], ['b', 0.04, 0.055, 0.012, 0, 0.05, 0.03, '#2f8a5a'], ['b', 0.02, 0.03, 0.003, 0, 0.05, -0.006, '#c4202b']],
  storybook: [['b', 0.2, 0.016, 0.16, 0, 0.04, 0.04, '#f0b429', -0.5], ['b', 0.18, 0.012, 0.14, 0, 0.05, 0.04, '#bfe3f0', -0.5]],
  birdcage: [['c', 0.11, 0.22, 0.11, 0, -0.2, 0, '#b98a50'], ['s', 0.11, 0.06, 0.11, 0, -0.09, 0, '#9a6a35'], ['c', 0.114, 0.17, 0.114, 0, -0.19, 0, '#efe0bd'], ['s', 0.03, 0.035, 0.04, 0, -0.2, 0.1, '#e0802f'], ['c', 0.004, 0.1, 0.004, 0, -0.01, 0, '#555']],
  headphones: [], dumbbell: [['c', 0.014, 0.16, 0.014, 0, -0.03, 0, '#8a8f99', 1.57], ['c', 0.05, 0.05, 0.05, 0, -0.03, 0.08, '#24262d', 1.57], ['c', 0.05, 0.05, 0.05, 0, -0.03, -0.08, '#24262d', 1.57]],
  trolley: [['b', 0.42, 0.04, 0.6, 0.15, -0.68, 0.45, '#7d828c'], ['b', 0.4, 0.3, 0.5, 0.15, -0.5, 0.45, '#b98a50'], ['b', 0.36, 0.2, 0.44, 0.16, -0.26, 0.45, '#a87840'], ['c', 0.012, 0.7, 0.012, 0, -0.34, 0.12, '#7d828c'], ['c', 0.05, 0.03, 0.05, 0.3, -0.74, 0.65, '#222', 0, 1.57], ['c', 0.05, 0.03, 0.05, 0, -0.74, 0.65, '#222', 0, 1.57]],
  toolbox: [['b', 0.14, 0.13, 0.32, 0, -0.14, 0, '#c4302b'], ['b', 0.02, 0.05, 0.16, 0, -0.05, 0, '#24262d']],
  watergun: [['b', 0.04, 0.06, 0.22, 0, 0.05, 0.08, '#3fa9f5'], ['b', 0.035, 0.09, 0.04, 0, 0, 0, '#f0b429'], ['c', 0.035, 0.1, 0.035, 0, 0.11, 0.06, '#f26b3a', 1.57]],
  groceries: [['b', 0.2, 0.24, 0.12, 0, -0.2, 0, '#f3f1ea'], ['s', 0.04, 0.07, 0.04, 0.05, -0.06, 0, '#4f9a45'], ['c', 0.02, 0.16, 0.02, -0.05, -0.05, 0, '#dba055'], ['b', 0.16, 0.05, 0.124, 0, -0.18, 0, '#d8503f']],
  fishingrod: [['c', 0.009, 1.9, 0.006, 0, 0.55, 0.5, '#6a4a2a', 0.75], ['c', 0.03, 0.03, 0.03, 0, 0, 0.03, '#24262d', 0, 1.57]],
  prata: [['c', 0.15, 0.012, 0.15, 0, 0.05, 0.05, '#e6bd74'], ['c', 0.17, 0.008, 0.17, 0, 0.035, 0.05, '#d8dce2']],
  tablet: [['b', 0.19, 0.012, 0.25, 0, 0.04, 0.05, '#24262d', -0.6], ['b', 0.17, 0.004, 0.22, 0, 0.05, 0.052, '#ffb3c7', -0.6]],
  mic: [['c', 0.014, 0.13, 0.014, 0, 0.05, 0, '#24262d'], ['s', 0.03, 0.034, 0.03, 0, 0.13, 0, '#b9bec8']],
  catcarrier: [['b', 0.24, 0.22, 0.36, 0, -0.2, 0, '#5a9ab5'], ['b', 0.17, 0.15, 0.01, 0, -0.2, 0.181, '#2b2e38'], ['s', 0.045, 0.045, 0.02, 0, -0.21, 0.186, '#e58a2a'], ['b', 0.03, 0.03, 0.14, 0, -0.06, 0, '#3a6a80']],
  yogamat: [['c', 0.055, 0.6, 0.055, 0, -0.04, 0.02, '#8a5fa0', 1.57]],
  football: [['s', 0.11, 0.11, 0.11, 0.02, 0.1, 0.05, '#fbfaf5'], ['s', 0.04, 0.04, 0.02, 0.02, 0.12, 0.15, '#24262d'], ['s', 0.03, 0.04, 0.04, 0.11, 0.13, 0.05, '#24262d']],
  binoculars: [['c', 0.028, 0.12, 0.028, 0.03, 0.05, 0.04, '#24262d', 1.57], ['c', 0.028, 0.12, 0.028, -0.03, 0.05, 0.04, '#24262d', 1.57]],
  babybottle: [['c', 0.03, 0.11, 0.03, 0, 0.05, 0, '#fdfaf0'], ['c', 0.032, 0.025, 0.032, 0, 0.115, 0, '#8fd3ff'], ['s', 0.014, 0.024, 0.014, 0, 0.14, 0, '#e6bd94']],
  sprayer: [['c', 0.05, 0.2, 0.05, 0, 0.02, 0, '#f0b429'], ['c', 0.008, 0.26, 0.008, 0, 0.12, 0.13, '#555', 1.3]],
  blueprint: [['c', 0.03, 0.5, 0.03, 0.05, 0.04, 0.03, '#3f6fb5', 0, 1.4], ['c', 0.022, 0.504, 0.022, 0.05, 0.04, 0.03, '#f4f7ff', 0, 1.4]],
  juice: [['c', 0.035, 0.12, 0.03, 0, 0.05, 0, '#ffe04a'], ['c', 0.006, 0.1, 0.006, 0.01, 0.14, 0, '#d8503f', 0, 0.15], ['c', 0.03, 0.006, 0.03, 0.03, 0.115, 0, '#fff27a', 1.57]],
  coffeecan: [['c', 0.028, 0.11, 0.028, 0, 0.05, 0, '#6a3a1c'], ['c', 0.0285, 0.04, 0.0285, 0, 0.05, 0, '#e6c26a']],
  folder: [['b', 0.2, 0.07, 0.27, 0.02, 0.05, 0.05, '#2f5a8c'], ['b', 0.19, 0.05, 0.26, 0.026, 0.05, 0.055, '#fbfaf5'], ['b', 0.2, 0.05, 0.27, 0.02, 0.11, 0.05, '#b5443a']],
  wateringcan: [['c', 0.08, 0.17, 0.08, 0, -0.15, 0.02, '#4f9a78'], ['c', 0.014, 0.24, 0.014, 0, -0.12, 0.16, '#4f9a78', 0.9], ['t', 0.06, 0.06, 0.03, 0, -0.04, 0.02, '#3a7a5c']],
  skateboard: [['b', 0.03, 0.72, 0.19, 0.02, -0.1, 0.02, '#e2563c'], ['c', 0.028, 0.16, 0.028, -0.02, 0.14, 0.02, '#f7f7f7', 1.57], ['c', 0.028, 0.16, 0.028, -0.02, -0.34, 0.02, '#f7f7f7', 1.57]],
  camera: [['b', 0.13, 0.085, 0.06, 0, 0.06, 0.02, '#24262d'], ['c', 0.036, 0.08, 0.036, 0, 0.06, 0.08, '#15161a', 1.57], ['c', 0.028, 0.004, 0.028, 0, 0.06, 0.122, '#7fb6e6', 1.57], ['b', 0.04, 0.02, 0.03, 0, 0.11, 0.02, '#3a3d46']],
  bottle: [['c', 0.034, 0.16, 0.034, 0, 0.06, 0, '#5ab0e6'], ['c', 0.02, 0.03, 0.02, 0, 0.15, 0, '#24262d']],
  erhu: [['c', 0.05, 0.12, 0.05, 0, 0, 0.04, '#7a3a1c', 1.57], ['c', 0.009, 0.72, 0.009, 0, 0.36, 0.02, '#4a2412'], ['c', 0.008, 0.1, 0.008, 0, 0.62, -0.02, '#2b150a', 1.57], ['c', 0.004, 0.6, 0.004, 0.06, 0.12, 0.05, '#e9dcb8', 0, 1.2]],
  wand: [['c', 0.012, 0.34, 0.012, 0, 0.12, 0, '#f3a6c8'], ['s', 0.045, 0.045, 0.02, 0, 0.32, 0, '#ffd84a'], ['s', 0.02, 0.06, 0.012, 0, 0.32, 0, '#fff2b0']],
  kite: [['b', 0.42, 0.42, 0.012, 0, 0.42, 0.02, '#e2563c', 0, 0.785], ['b', 0.2, 0.2, 0.016, 0, 0.42, 0.02, '#ffd84a', 0, 0.785], ['b', 0.03, 0.34, 0.01, 0, 0.0, 0.02, '#2f8a86']],
  flag: [['c', 0.009, 0.95, 0.009, 0, 0.35, 0.02, '#c9ced6'], ['b', 0.3, 0.2, 0.01, 0.15, 0.72, 0.02, '#f0b429']],
  magnifier: [['t', 0.05, 0.05, 0.05, 0, 0.14, 0, '#8a5a30'], ['c', 0.046, 0.006, 0.046, 0, 0.14, 0, '#d6eef7', 1.57], ['c', 0.011, 0.1, 0.011, 0, 0.04, 0, '#5a3a22']],
  icecream: [['k', 0.034, 0.11, 0.034, 0, 0.05, 0, '#dba055', 3.14], ['s', 0.042, 0.042, 0.042, 0, 0.13, 0, '#f7b8c8'], ['s', 0.034, 0.034, 0.034, 0, 0.185, 0, '#8a5a3a']],
  durian: [['s', 0.11, 0.13, 0.11, 0, 0.12, 0.05, '#8a9a35'], ...Array.from({ length: 22 }, (_, i): Prim => { const a = i * 2.4, y = 1 - (i / 21) * 2, r = Math.sqrt(1 - y * y); return ['s', 0.022, 0.022, 0.022, Math.cos(a) * r * 0.11, 0.12 + y * 0.13, 0.05 + Math.sin(a) * r * 0.11, '#6f7f28'] })],
  paintbrush: [['c', 0.007, 0.22, 0.007, 0, 0.1, 0, '#c98f52'], ['k', 0.013, 0.05, 0.013, 0, 0.23, 0, '#3f7fd0'], ['c', 0.1, 0.01, 0.08, 0.1, 0.0, 0.05, '#e6cfa6']],
  telescope: [['c', 0.028, 0.2, 0.028, 0, 0.05, 0.05, '#b98a35', 1.35], ['c', 0.036, 0.2, 0.036, 0, 0.09, 0.22, '#5a3a22', 1.35]],
  violin: [['s', 0.075, 0.1, 0.025, 0, 0.08, 0.02, '#a3501f'], ['s', 0.06, 0.07, 0.025, 0, 0.19, 0.02, '#a3501f'], ['b', 0.018, 0.2, 0.014, 0, 0.32, 0.03, '#24150c'], ['b', 0.012, 0.3, 0.004, 0, 0.2, 0.046, '#1b1310']],
  donationtin: [['c', 0.055, 0.14, 0.055, 0, -0.1, 0, '#d23030'], ['c', 0.0555, 0.05, 0.0555, 0, -0.1, 0, '#fbfaf5'], ['b', 0.04, 0.004, 0.008, 0, -0.028, 0, '#222']],
  bucket: [['c', 0.11, 0.2, 0.09, 0, -0.2, 0, '#3f7fd0'], ['c', 0.1, 0.01, 0.1, 0, -0.1, 0, '#a5cbe0'], ['t', 0.1, 0.1, 0.03, 0, -0.1, 0, '#c9ced6']],
  paddle: [['c', 0.014, 1.2, 0.014, 0, 0.1, 0.02, '#b98a50'], ['b', 0.13, 0.34, 0.02, 0, -0.6, 0.02, '#c98f52']],
}

// ---- the player's wardrobe ----
export interface Style {
  sex: 'm' | 'f'; tall: number; build: number; skin: number; face: Face; hair: string; hairColor: string
  top: string; topColor: string; pattern: Pattern; alt: string; bottom: string; bottomColor: string; shoes: Shoe; shoeColor: string
  hat: string; hatColor: string; bag: string; bagColor: string; watch: boolean
}
type Item = [id: string, label: string]
/** Whole garments bring their own bottom half. */
export const TOPS: [...Item, whole?: boolean][] = [['tee', 'T-shirt'], ['polo', 'Polo'], ['shirt', 'Shirt'], ['hoodie', 'Hoodie'], ['sweater', 'Knit jumper'], ['bomber', 'Bomber jacket'], ['blazer', 'Blazer'], ['jersey', 'Football jersey'], ['singlet', 'Singlet'], ['batik', 'Batik shirt'], ['kurta', 'Kurta'], ['bajumelayu', 'Baju Melayu'], ['kebaya', 'Kebaya'], ['kurung', 'Baju kurung', true], ['cheongsam', 'Cheongsam', true], ['sari', 'Sari', true], ['dress', 'Sundress', true], ['dungarees', 'Dungarees', true], ['dino', 'Dino onesie', true], ['santa', 'Santa suit', true]]
export const BOTTOMS: [...Item, legs: NonNullable<Outfit['legs']>, denim?: boolean][] = [['jeans', 'Jeans', 'trousers', true], ['chinos', 'Trousers', 'trousers'], ['wide', 'Wide-leg', 'wide'], ['shorts', 'Shorts', 'shorts'], ['skirt', 'Pleated skirt', 'skirt'], ['long', 'Long skirt', 'long']]
export const SHOES: [Shoe, string][] = [['sneaker', 'Sneakers'], ['slipper', 'Slippers'], ['boot', 'Boots'], ['formal', 'Smart shoes'], ['mary', 'Mary Janes']]
export const HATS: Item[] = [['none', 'No hat'], ['cap', 'Cap'], ['backcap', 'Cap, backwards'], ['bucket', 'Bucket hat'], ['beanie', 'Beanie'], ['headphones', 'Headphones'], ['bow', 'Bow'], ['flower', 'Flower'], ['santa', 'Santa hat'], ['crown', 'Crown']]
export const BAGS: Item[] = [['none', 'No bag'], ['backpack', 'Backpack'], ['tote', 'Tote bag'], ['sling', 'Sling bag'], ['kopi', 'Kopi'], ['bubbletea', 'Bubble tea'], ['icecream', 'Ice cream'], ['umbrella', 'Umbrella'], ['durian', 'Durian'], ['plushie', 'Plushie']]
export const HAIR: Item[] = [['short', 'Short'], ['side', 'Side sweep'], ['messy', 'Messy'], ['curtain', 'Curtains'], ['fade', 'Fade'], ['undercut', 'Undercut'], ['pompadour', 'Quiff'], ['spiky', 'Spiky'], ['mohawk', 'Mohawk'], ['buzz', 'Buzz cut'], ['bowl', 'Bowl cut'], ['pixie', 'Pixie'], ['bob', 'Bob'], ['lob', 'Long bob'], ['long', 'Long'], ['wavy', 'Wavy'], ['ponytail', 'Ponytail'], ['bun', 'Bun'], ['topknot', 'Top knot'], ['braids', 'Braids'], ['twintails', 'Pigtails'], ['perm', 'Curly'], ['afro', 'Afro'], ['bald', 'Bald'], ['hijab', 'Hijab'], ['turban', 'Turban'], ['songkok', 'Songkok']]
export const COVERS = new Set(['hijab', 'turban', 'songkok'])
export const PATTERNS: [Pattern, string][] = [['plain', 'Plain'], ['stripe', 'Stripes'], ['check', 'Checks'], ['dots', 'Dots'], ['floral', 'Flowers'], ['batik', 'Batik'], ['camo', 'Camo'], ['knit', 'Ribbed'], ['band', 'Chest band'], ['heart', 'Heart'], ['star', 'Star'], ['smile', 'Smiley']]
export const BEARDS: Item[] = [['none', 'Clean'], ['stubble', 'Stubble'], ['moustache', 'Moustache'], ['goatee', 'Goatee'], ['full', 'Beard'], ['long', 'Long beard']]
export const GLASSES: Item[] = [['none', 'None'], ['round', 'Round'], ['square', 'Square'], ['thin', 'Thin wire'], ['shades', 'Shades'], ['aviator', 'Aviators']]
export const DYES = ['#17120f', '#2b1c14', '#4a2c1a', '#7c4a26', '#b9813f', '#e0c283', '#a5a29c', '#a8322d', '#e2486f', '#7d5494', '#3f64a6', '#2f8f7c']
export const EYES = ['#2a1710', '#4a2a16', '#7a4a1e', '#4d6b3a', '#3f7088', '#6d7a86']
export const LIPS = ['', '#c8645a', '#b5303a', '#8f1f3a', '#d9688a', '#e08a5a', '#5a2430']
export const COLOURS = ['#fbfaf6', '#d9cfb8', '#9aa0a6', '#33383f', '#17181c', '#c8322b', '#e2603a', '#efa52b', '#f4d35e', '#6f9148', '#1f7a5a', '#2b7a80', '#6fb3d6', '#3f64a6', '#22305c', '#7d5494', '#e58aa8', '#bd3f6e', '#7a4a2c', '#4a2f22']

/** Clothes and hair that belong to one wardrobe only. Everything else is for everyone. */
const ONLY: Record<'m' | 'f', Set<string>> = {
  m: new Set(['kurta', 'bajumelayu', 'singlet', 'songkok', 'turban', 'mohawk', 'fade', 'undercut', 'buzz', 'bald', 'pompadour', 'stubble', 'moustache', 'goatee', 'full']),
  f: new Set(['kebaya', 'kurung', 'cheongsam', 'sari', 'dress', 'skirt', 'long', 'mary', 'bow', 'flower', 'hijab', 'twintails', 'braids', 'bob', 'lob', 'pixie', 'wavy', 'ponytail', 'bun', 'tote']),
}
export const suits = (sex: 'm' | 'f', id: string) => !ONLY[sex === 'm' ? 'f' : 'm'].has(id)
/** Swaps anything from the wrong wardrobe, such as in an old save, for the basics. */
export function tidy(s: Style): Style {
  const base = s.sex === 'm' ? BOY : GIRL, out = { ...s, face: { ...s.face } }
  for (const k of ['hair', 'top', 'bottom', 'shoes', 'hat', 'bag'] as const) if (!suits(s.sex, out[k])) (out as Record<typeof k, string>)[k] = base[k]
  if (s.sex === 'f') out.face.beard = 'none'; else out.face.lips = ''
  return out
}

const whole = (top: string) => TOPS.find((t) => t[0] === top)?.[2]
export const isWhole = (s: Style) => !!whole(s.top)
export function toLook(s: Style): Look {
  const o = O[s.top], legs = BOTTOMS.find((b) => b[0] === s.bottom)!, all = whole(s.top)
  return {
    sex: s.sex, outfit: s.top, hair: s.hair, prop: s.bag, skin: s.skin, hairColor: s.hairColor, topColor: s.topColor, build: s.build, tall: s.tall, face: s.face,
    wear: {
      top: s.topColor, pattern: s.pattern, alt: s.alt, badge: false, bib: o.bib && s.bottomColor, sash: o.sash && s.alt, bag: s.bagColor, watch: s.watch, shoes: s.shoes, shoe: s.shoeColor, hatColor: s.hatColor,
      hat: o.hat === 'dino' ? 'dino' : s.hat === 'none' || COVERS.has(s.hair) ? undefined : (s.hat as Hat), belt: o.belt && !all && legs[2] === 'skirt' ? undefined : o.belt,
      ...(all ? { bottom: o.bottom === 'same' || s.top === 'dino' || s.top === 'santa' ? s.topColor : s.bottomColor } : { legs: legs[2], denim: !!legs[3], bottom: s.bottomColor }),
    },
  }
}

export const BOY: Style = { sex: 'm', tall: 1.0, build: 0, skin: 2, face: { jaw: 1.05, eyes: 1, nose: 1, brow: 1.05, eyeColor: '#2a1710', beard: 'none', glasses: 'none' }, hair: 'curtain', hairColor: '#17120f', top: 'tee', topColor: '#c8322b', pattern: 'smile', alt: '#f4d35e', bottom: 'jeans', bottomColor: '#3f5a86', shoes: 'sneaker', shoeColor: '#fbfaf6', hat: 'none', hatColor: '#22305c', bag: 'none', bagColor: '#efa52b', watch: true }
export const GIRL: Style = { ...BOY, sex: 'f', tall: 0.95, face: { jaw: 0.94, eyes: 1.07, nose: 0.86, brow: 0.7, eyeColor: '#2a1710', beard: 'none', glasses: 'none' }, hair: 'lob', top: 'hoodie', topColor: '#efa52b', pattern: 'plain', alt: '#fbfaf6', bottomColor: '#33383f', bag: 'tote', bagColor: '#e8f0ea' }
/** Ready-made outfits. They change clothes only, never your face or body. */
export const SETS: [string, Partial<Style>][] = [
  ['Weekend', { top: 'tee', topColor: '#c8322b', pattern: 'smile', alt: '#f4d35e', bottom: 'jeans', bottomColor: '#3f5a86', shoes: 'sneaker', shoeColor: '#fbfaf6' }],
  ['Void deck', { top: 'singlet', topColor: '#fbfaf6', pattern: 'knit', bottom: 'shorts', bottomColor: '#22305c', shoes: 'slipper', shoeColor: '#2a66a0' }],
  ['Café', { top: 'sweater', topColor: '#1f7a5a', pattern: 'knit', bottom: 'chinos', bottomColor: '#d9cfb8', shoes: 'sneaker', shoeColor: '#7a4a2c', bag: 'sling', bagColor: '#fbfaf6' }],
  ['School', { top: 'shirt', topColor: '#fbfaf6', pattern: 'plain', bottom: 'chinos', bottomColor: '#35573f', shoes: 'sneaker', shoeColor: '#fbfaf6', bag: 'backpack', bagColor: '#22305c' }],
  ['Office', { top: 'blazer', topColor: '#22305c', pattern: 'plain', bottom: 'chinos', bottomColor: '#33383f', shoes: 'formal', shoeColor: '#4a2f22', bag: 'kopi' }],
  ['Work', { top: 'blazer', topColor: '#7d5494', pattern: 'plain', bottom: 'skirt', bottomColor: '#33383f', shoes: 'mary', shoeColor: '#17181c', bag: 'tote', bagColor: '#33383f' }],
  ['Sunday', { top: 'dress', topColor: '#6fb3d6', pattern: 'floral', alt: '#fbfaf6', shoes: 'mary', shoeColor: '#fbfaf6' }],
  ['National Day', { top: 'jersey', topColor: '#c8322b', pattern: 'band', alt: '#fbfaf6', bottom: 'shorts', bottomColor: '#fbfaf6', shoes: 'sneaker', shoeColor: '#c8322b' }],
  ['Baju kurung', { top: 'kurung', topColor: '#2b7a80', pattern: 'floral', alt: '#f4d35e', shoes: 'mary', shoeColor: '#d9cfb8' }],
  ['Baju Melayu', { top: 'bajumelayu', topColor: '#1f7a5a', pattern: 'plain', bottom: 'wide', bottomColor: '#1f7a5a', shoes: 'formal', shoeColor: '#17181c' }],
  ['Cheongsam', { top: 'cheongsam', topColor: '#c8322b', pattern: 'floral', alt: '#f4d35e', shoes: 'mary', shoeColor: '#c8322b' }],
  ['Kebaya', { top: 'kebaya', topColor: '#e58aa8', pattern: 'floral', alt: '#fbfaf6', bottom: 'long', bottomColor: '#7a4a2c', shoes: 'mary', shoeColor: '#c8322b' }],
  ['Kurta', { top: 'kurta', topColor: '#efa52b', pattern: 'plain', bottom: 'chinos', bottomColor: '#fbfaf6', shoes: 'formal', shoeColor: '#7a4a2c' }],
  ['Sari', { top: 'sari', topColor: '#bd3f6e', pattern: 'plain', alt: '#efa52b', bottomColor: '#efa52b', shoes: 'slipper', shoeColor: '#efa52b' }],
  ['Batik Friday', { top: 'batik', topColor: '#22305c', pattern: 'batik', alt: '#f4d35e', bottom: 'chinos', bottomColor: '#d9cfb8', shoes: 'formal', shoeColor: '#4a2f22' }],
  ['Rainy day', { top: 'bomber', topColor: '#6f9148', pattern: 'plain', bottom: 'jeans', bottomColor: '#33383f', shoes: 'boot', shoeColor: '#17181c', bag: 'umbrella' }],
  ['Dino', { top: 'dino', topColor: '#6f9148', pattern: 'plain', shoes: 'boot', shoeColor: '#1f7a5a', bag: 'plushie' }],
  ['Christmas', { top: 'santa', topColor: '#c8322b', pattern: 'plain', hat: 'santa', hatColor: '#c8322b', shoes: 'boot', shoeColor: '#17181c' }],
]
/** Every id in a ready-made outfit has to suit the wearer. */
export const setsFor = (sex: 'm' | 'f') => SETS.filter(([, p]) => [p.top, p.bottom, p.shoes, p.hat, p.bag].every((id) => !id || suits(sex, id)))
