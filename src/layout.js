// Layered directed layout. Helpers operate on fresh objects so an imported
// drawing never mutates the configuration (including its original link order).
function network(devices, links) {
  const nodes = [], index = new Map(), edges = []
  function add(device, missing = false) {
    const node = {
      device, missing, key: nodes.length, rank: 0, order: 0, mark: 0,
      inputs: [], outputs: [], adjacent: new Set(),
    }
    nodes.push(node)
    if (!index.has(device.id)) index.set(device.id, node)
    return node
  }
  const byId = id => index.get(id) ?? add({ id, name: '设备缺失', type: '' }, true)
  devices.forEach(d => add(d))
  for (const { from, to } of links) {
    if (!from || !to) continue
    const a = byId(from), b = byId(to)
    if (a.adjacent.has(b)) continue
    a.adjacent.add(b)
    const edge = { a, b, back: false, key: edges.length }
    edges.push(edge)
    a.outputs.push(edge)
    b.inputs.push(edge)
  }

  // Iterative DFS avoids stack overflows for long feeder chains. Keep back
  // edges visible but remove them from the rank constraints.
  const finish = []
  for (const node of nodes) {
    if (node.mark) continue
    const stack = [{ node, next: 0 }]
    node.mark = 1
    while (stack.length) {
      const top = stack[stack.length - 1]
      const edge = top.node.outputs[top.next++]
      if (!edge) {
        finish.push(top.node)
        top.node.mark = 2
        stack.pop()
      } else if (!edge.b.mark) {
        edge.b.mark = 1
        stack.push({ node: edge.b, next: 0 })
      } else if (edge.b.mark === 1) edge.back = true
    }
  }
  for (const a of finish.reverse()) {
    for (const { b, back } of a.outputs) {
      if (!back) b.rank = Math.max(a.rank + 1, b.rank)
    }
  }

  const layers = [], isolated = []
  for (const n of nodes) {
    if (!n.outputs.length && !n.inputs.length) isolated.push(n)
    else (layers[n.rank] ??= []).push(n)
  }
  // Stable barycentric sweeps keep the branches of a collector adjacent,
  // even when the uploaded device table is sorted by ID rather than wiring.
  const reorder = layer => layer.forEach((n, i) => { n.order = (i + .5) / layer.length })
  layers.forEach(reorder)
  for (let pass = 0; pass < 4; pass++) {
    const forward = pass % 2 === 0
    for (const layer of forward ? layers : layers.slice().reverse()) {
      for (const n of layer) {
        let sum = 0, count = 0
        for (const e of forward ? n.inputs : n.outputs) {
          if (e.back) continue
          sum += (forward ? e.a : e.b).order
          count++
        }
        n.center = count ? sum / count : n.order
      }
      layer.sort((a,b) => a.center - b.center)
      reorder(layer)
    }
  }
  return { nodes, layers, edges, isolated }
}

// In a narrow or densely populated viewport, trade a little glyph size for
// legible labels. Width and height include the full bounds of the node.
const profiles = [
  { w: 132, h: 110, gap: 54, pad: 28, icon: 63, label: 14, weight: 1 },
  { w: 116, h: 91, gap: 40, pad: 17, icon: 49, label: 14, weight: .84 },
  { w: 166, h: 66, gap: 52, pad: 15, icon: 51, label: 14, weight: .86, strip: true },
  { w: 138, h: 54, gap: 28, pad: 11, icon: 38, label: 13, weight: .66, strip: true },
  { w: 88, h: 73, gap: 25, pad: 9, icon: 35, label: 12, weight: .59 },
]

function measure({ layers, isolated, edges }, width, height) {
  const ranks = layers.length
  const rows = layers.reduce((n, layer) => Math.max(n, layer.length), 0)
  const bypass = edges.some(({ a, b }) => b.rank !== a.rank + 1)
  let best = null
  for (const p of profiles) {
    for (const vertical of [false, true]) {
      const sizeU = vertical ? p.h : p.w
      const sizeV = vertical ? p.w : p.h
      const margin = bypass ? p.gap * .5 : 0
      const length = ranks ? ranks * (sizeU + p.gap) - p.gap + 2 * margin : 0
      const breadth = rows ? rows * (sizeV + p.pad) - p.pad + margin : 0
      let mainW = vertical ? breadth : length
      let mainH = vertical ? length : breadth
      const cols = Math.max(1, ranks
        ? Math.floor((mainW + p.pad) / (p.w + p.pad))
        : Math.round(Math.sqrt(isolated.length * width * (p.h + p.pad) / height / (p.w + p.pad))))
      const gridRows = Math.ceil(isolated.length / cols)
      const gridH = gridRows * (p.h + p.pad) - (!ranks && gridRows ? p.pad : 0)
      const gridW = Math.max(0, Math.min(cols, isolated.length) * (p.w + p.pad) - p.pad)
      const scale = Math.min(1.4, width / Math.max(1, mainW, gridW), height / Math.max(1, mainH + gridH))
      const legibility = Math.min(1, scale * p.label / 12)
      const score = scale * p.weight * (vertical ? .95 : 1) * legibility
      if (best && score <= best.score) continue
      // Spread branches over available space instead of forcing the whole
      // installation into a small strip along the center line.
      if (ranks) {
        mainW = Math.min(width / scale, mainW * (vertical ? 1.45 : 1.13))
        mainH = Math.min(height / scale - gridH, mainH * (vertical ? 1.13 : 1.45))
      }
      best = { p, scale, score, mainW, mainH, margin, sizeU, sizeV, vertical,
        cols, gridH, contentW: Math.max(mainW, gridW), contentH: mainH + gridH }
    }
  }
  return best
}

function roundedPath(points) {
  const toward = ([x, y], [tx, ty]) => {
    const t = Math.min(.48, 9 / (Math.hypot(tx - x, ty - y) || 1))
    return [x + (tx - x) * t, y + (ty - y) * t]
  }
  let path = 'M' + points[0]
  for (let i = 1; i < points.length - 1; i++) {
    const c = points[i]
    path += 'L' + toward(c, points[i - 1]) + 'Q' + c + ' ' + toward(c, points[i + 1])
  }
  return path + 'L' + points[points.length - 1]
}

export function layoutGraph(devices, links, width, height) {
  const net = network(devices, links)
  const { nodes, edges, layers, isolated } = net
  const bounds = measure(net, Math.max(width, 1), Math.max(height, 1))
  const { p, sizeU, sizeV, margin, mainW, mainH, contentW, vertical, cols } = bounds
  const length = vertical ? mainH : mainW
  const breadth = vertical ? mainW : mainH
  const xy = (u, v) => [(contentW - mainW) / 2 + (vertical ? v : u), vertical ? u : v]
  for (const layer of layers) {
    for (const n of layer) {
      n.u = layers.length === 1 ? length / 2
        : margin + sizeU / 2 + n.rank * (length - 2 * margin - sizeU) / (layers.length - 1)
      n.v = margin + n.order * (breadth - margin + p.pad) - p.pad / 2
      const [x, y] = xy(n.u, n.v)
      n.x = x
      n.y = y
    }
  }
  isolated.forEach((n, i) => {
    const count = Math.min(cols, isolated.length - Math.floor(i / cols) * cols)
    n.x = contentW / 2 + (i % cols - (count - 1) / 2) * (p.w + p.pad)
    n.y = mainH + (layers.length ? p.pad : 0) + p.h / 2 + Math.floor(i / cols) * (p.h + p.pad)
  })
  for (const edge of edges) {
    const { a, b } = edge
    const from = a.u + sizeU / 2
    const to = b.u - sizeU / 2 - 3
    const middle = (from + to) / 2
    const bend = b.rank !== a.rank + 1
      ? [[from + p.gap * .3, a.v], [from + p.gap * .3, 4], [to - p.gap * .3, 4], [to - p.gap * .3, b.v]]
      : Math.abs(a.v - b.v) > .5 ? [[middle, a.v], [middle, b.v]] : []
    edge.path = roundedPath([[from, a.v], ...bend, [to, b.v]].map(([u,v]) => xy(u,v)))
  }
  return { ...bounds, nodes, edges }
}
