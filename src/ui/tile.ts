/** The Peranakan floor tile used on the studio floor and along the edges of the menus. Drawn here, so there is no image to load. */
export function tile(size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d')!, k = size / 256
  g.scale(k, k); g.fillStyle = '#f8fbf7'; g.fillRect(0, 0, 256, 256); g.translate(128, 128)
  const petal = (r0: number, r1: number, w: number, fill: string) => { g.beginPath(); g.moveTo(0, -r0); g.bezierCurveTo(w, -r0 - (r1 - r0) * 0.35, w * 0.8, -r1 + (r1 - r0) * 0.2, 0, -r1); g.bezierCurveTo(-w * 0.8, -r1 + (r1 - r0) * 0.2, -w, -r0 - (r1 - r0) * 0.35, 0, -r0); g.fillStyle = fill; g.fill() }
  for (let i = 0; i < 4; i++) { // corners
    g.save(); g.rotate((i * Math.PI) / 2); g.translate(-128, -128)
    for (const [r, f] of [[66, '#12806a'], [56, '#f8fbf7'], [48, '#f0513c'], [28, '#ffd9d4'], [13, '#1d2440']] as [number, string][]) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, 0, Math.PI / 2); g.closePath(); g.fillStyle = f; g.fill() }
    g.restore()
  }
  for (let i = 0; i < 4; i++) { g.save(); g.rotate((i * Math.PI) / 2); g.beginPath(); g.moveTo(0, -128); g.lineTo(22, -106); g.lineTo(0, -84); g.lineTo(-22, -106); g.closePath(); g.fillStyle = '#ffc52e'; g.fill(); g.beginPath(); g.arc(0, -106, 8, 0, 7); g.fillStyle = '#1d2440'; g.fill(); g.restore() }
  for (let i = 0; i < 8; i++) { g.save(); g.rotate((i * Math.PI) / 4); petal(14, i % 2 ? 84 : 76, i % 2 ? 22 : 27, i % 2 ? '#8fd0be' : '#f59ab0'); petal(20, i % 2 ? 64 : 58, 11, i % 2 ? '#12806a' : '#f0513c'); g.restore() }
  g.beginPath(); g.arc(0, 0, 20, 0, 7); g.fillStyle = '#1d2440'; g.fill(); g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fillStyle = '#ffc52e'; g.fill()
  return c
}
