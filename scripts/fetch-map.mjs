// One-off: downloads three towns from OpenStreetMap and saves public/towns.json.
// Map data © OpenStreetMap contributors, ODbL. Metres: x = east, z = south.
import { writeFile } from 'node:fs/promises'

const HALF = 330
const TOWNS = {
  boonlay: { name: 'Boon Lay', lat: 1.3395, lon: 103.7061 },
  lakeside: { name: 'Lakeside', lat: 1.3443, lon: 103.7209 },
  chinesegarden: { name: 'Chinese Garden', lat: 1.3408, lon: 103.7316 },
}
const JURONG_LAKE = 6525758
const get = async (path) => {
  const r = await fetch(`https://api.openstreetmap.org/api/0.6/${path}`, { headers: { 'User-Agent': 'osm-town-export/1.0' } })
  if (!r.ok) throw new Error(`${path}: ${r.status}`)
  return (await r.json()).elements
}

// Join way fragments end-to-end into closed rings (unclosed leftovers are dropped).
function rings(lines) {
  const left = lines.map((l) => [...l]), out = []
  while (left.length) {
    let cur = left.pop()
    for (let grew = true; grew && cur[0] !== cur.at(-1); ) {
      grew = false
      for (let i = 0; i < left.length; i++) {
        const l = left[i]
        if (l[0] === cur.at(-1)) cur = cur.concat(l.slice(1))
        else if (l.at(-1) === cur.at(-1)) cur = cur.concat([...l].reverse().slice(1))
        else continue
        left.splice(i, 1); grew = true; break
      }
    }
    if (cur[0] === cur.at(-1) && cur.length > 3) out.push(cur.slice(0, -1))
  }
  return out
}

// Sutherland-Hodgman against the town square.
function clip(poly) {
  for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
    const inside = (p) => p[ax] * s <= HALF, out = []
    poly.forEach((b, i) => {
      const a = poly.at(i - 1)
      if (inside(a) !== inside(b)) {
        const t = (HALF * s - a[ax]) / (b[ax] - a[ax])
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      }
      if (inside(b)) out.push(b)
    })
    poly = out
  }
  return poly
}

const round = (ps) => ps.map(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10])
const ROAD_W = { primary: 14, primary_link: 7, tertiary: 10, tertiary_link: 7, residential: 7, service: 4.5 }
const PATH = new Set(['footway', 'cycleway', 'path', 'pedestrian', 'steps'])

async function town(id, t, lake) {
  const d = 0.0033
  const els = [...await get(`map.json?bbox=${t.lon - d},${t.lat - d},${t.lon + d},${t.lat + d}`), ...lake]
  const node = new Map(), way = new Map()
  for (const e of els) if (e.type === 'node') node.set(e.id, [(e.lon - t.lon) * 111320 * Math.cos(t.lat * Math.PI / 180), -(e.lat - t.lat) * 110574])
  for (const e of els) if (e.type === 'way') way.set(e.id, e)
  const pts = (ids) => ids.map((n) => node.get(n)).filter(Boolean)
  const out = { name: t.name, half: HALF, buildings: [], roads: [], paths: [], rail: [], water: [], parks: [], busStops: [] }
  const seen = new Set()

  for (const e of els) {
    if (seen.has(e.type + e.id)) continue
    seen.add(e.type + e.id)
    const g = e.tags ?? {}
    if (e.type === 'node') {
      const p = node.get(e.id)
      if (g.highway === 'bus_stop' && Math.max(...p.map(Math.abs)) < HALF) out.busStops.push({ at: round([p])[0], name: g.name })
      continue
    }
    const isArea = g.building || g.natural === 'water' || /^(park|garden|playground)$/.test(g.leisure ?? '')
    if (isArea) {
      let outer, inner = []
      if (e.type === 'way') outer = e.nodes[0] === e.nodes.at(-1) ? [e.nodes.slice(0, -1)] : []
      else {
        const role = (r) => rings(e.members.filter((m) => m.type === 'way' && (m.role || 'outer') === r && way.has(m.ref)).map((m) => way.get(m.ref).nodes))
        outer = role('outer'); inner = role('inner')
      }
      for (const o of outer) {
        const poly = pts(o)
        if (poly.length < 3) continue
        if (g.building) {
          if (/demolished|construction/.test(g.building) || poly.some((p) => Math.max(...p.map(Math.abs)) > HALF)) continue
          out.buildings.push({
            poly: round(poly), kind: g.building, name: g.name, no: g['addr:housenumber'],
            h: parseFloat(g.height) || (g['building:levels'] ? g['building:levels'] * 3 : 0) || undefined,
          })
        } else {
          const c = clip(poly)
          if (c.length > 2) (g.natural === 'water' ? out.water : out.parks).push({ poly: round(c), name: g.name, holes: g.natural === 'water' ? inner.map((h) => round(clip(pts(h)))).filter((h) => h.length > 2) : [] })
        }
      }
    } else if (e.type === 'way') {
      const line = round(pts(e.nodes))
      if (line.length < 2 || !line.some((p) => Math.max(...p.map(Math.abs)) < HALF)) continue
      if (g.tunnel === 'yes' || (+g.layer || 0) < 0) continue
      if (g.railway === 'subway') out.rail.push(line)
      else if (ROAD_W[g.highway]) out.roads.push({ line, w: Math.max(ROAD_W[g.highway], (+g.lanes || 0) * 3.3), kind: g.highway, name: g.name, oneway: g.oneway === 'yes' })
      else if (PATH.has(g.highway) && !(+g.level > 0) && !(+g.layer > 0 && g.highway === 'steps')) out.paths.push({ line, covered: g.covered === 'yes' || undefined, cross: g.footway === 'crossing' || undefined, up: +g.layer > 0 || undefined })
    }
  }
  console.log(id, Object.fromEntries(Object.entries(out).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length])), 'covered', out.paths.filter((p) => p.covered).length, 'raised', out.paths.filter((p) => p.up).length)
  return [id, out]
}

const lake = await get(`relation/${JURONG_LAKE}/full.json`)
const towns = Object.fromEntries(await Promise.all(Object.entries(TOWNS).map(([id, t]) => town(id, t, lake))))
await writeFile(new URL('../public/towns.json', import.meta.url), JSON.stringify(towns))
