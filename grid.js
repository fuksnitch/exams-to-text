// Find the ruled area on the foreground sheet. A page edge or a shadow
// has no lighter paper on both sides and is not a table rule.
function rules(canvas) {
  const scale = Math.min(1, 1150 / canvas.width, 1800 / canvas.height)
  const probe = document.createElement('canvas')
  const w = (probe.width = Math.round(canvas.width * scale))
  const h = (probe.height = Math.round(canvas.height * scale))
  const ctx = probe.getContext('2d')
  ctx.drawImage(canvas, 0, 0, w, h)
  const pixels = ctx.getImageData(0, 0, w, h).data
  const ink = new Uint8Array(w * h)
  const xs = [],
    ys = []
  const radius = Math.max(3, Math.round(w / 220))
  for (let y = radius; y < h - radius; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const g = pixels[4 * i + 1]
      const diff = Math.min(pixels[4 * (i - w * radius) + 1], pixels[4 * (i + w * radius) + 1]) - g
      if (diff > 32) {
        ink[i] = diff
        if (!(x % 3)) {
          xs.push(x)
          ys.push(y)
        }
      }
    }
  if (xs.length > (w * h) / 9) return []
  // Vote for near-horizontal lines, then refine each slope using the ink on that line.
  const votes = new Int32Array(h + w * 2)
  const peaks = []
  for (let step = -145; step <= 145; step++) {
    const m = step / 500
    votes.fill(0)
    for (let i = 0; i < xs.length; i++) votes[w + Math.round(ys[i] - m * xs[i])]++
    for (let i = 1; i < votes.length - 1; i++) {
      if (votes[i] > votes[i - 1] && votes[i] >= votes[i + 1] && votes[i] > w * 0.075)
        peaks.push({ m, b: i - w, score: votes[i] })
    }
  }
  const segments = []
  for (let { m, b } of peaks.sort((a, b) => b.score - a.score).slice(0, 140)) {
    let best = [],
      run = []
    for (let x = 0; x < w; x++) {
      let center = Math.round(m * x + b),
        weight = 0,
        sum = 0
      if (center < 3 || center > h - 4) continue
      for (let y = center - 3; y <= center + 3; y++) {
        weight += ink[y * w + x]
        sum += y * ink[y * w + x]
      }
      if (!weight) continue
      if (run.length && x - run.at(-1).x > w * 0.013) run = []
      run.push({ x, y: sum / weight })
      if (run.length > best.length) best = run
    }
    const n = best.length
    if (n < w * 0.38) continue
    const l = best[0].x,
      r = best.at(-1).x
    if (n < (r - l) * 0.86) continue
    let sx = 0,
      sy = 0,
      sxx = 0,
      sxy = 0
    for (const { x, y } of best) {
      sx += x
      sy += y
      sxx += x * x
      sxy += x * y
    }
    m = (n * sxy - sx * sy) / (n * sxx - sx * sx)
    b = (sy - m * sx) / n
    const error = best.reduce((sum, p) => sum + Math.abs(p.y - m * p.x - b), 0) / n
    if (error < 1.2)
      segments.push({ l: l / scale, r: r / scale, m, b: b / scale, y: ((m * w) / 2 + b) / scale })
  }
  const full = []
  for (const line of segments.sort((a, b) => b.r - b.l - (a.r - a.l))) {
    if (!full.some((s) => Math.abs(s.y - line.y) < (w * 0.01) / scale)) full.push(line)
  }
  return full.sort((a, b) => a.y - b.y)
}

function frame(lines) {
  const candidates = []
  for (const [i, a] of lines.entries()) {
    const width = a.r - a.l
    const aligned = lines.slice(i + 1).filter((b) => {
      const shift = (b.y - a.y) * 0.24 + width * 0.028
      return (
        b.y - a.y > width * 0.012 &&
        Math.abs(a.l - b.l) < shift &&
        Math.abs(a.r - b.r) < shift &&
        Math.abs(b.m - a.m) < 0.02 + (0.17 * (b.y - a.y)) / width
      )
    })
    if (aligned.length < 2 || aligned[0].y - a.y > width * 0.13) continue
    const end = aligned.at(-1)
    const header = aligned[0]
    if (end.y - header.y < width * 0.012 || end.y - a.y > width * 1.85) continue
    const at = (line, x) => line.m * x + line.b
    const left = at(end, end.l) - at(a, a.l),
      right = at(end, end.r) - at(a, a.r)
    if (Math.min(left, right) < 0.55 * Math.max(left, right)) continue
    candidates.push({
      top: a,
      end,
      header,
      width,
      height: (left + right) / 2,
      score: width + Math.min(end.y - a.y, width) * 0.15,
    })
  }
  return candidates.sort((a, b) => b.score - a.score)[0]
}

// Homography from the unit square to the four detected corners. Negative
// vertical coordinates map the collection date above the table on the same sheet.
function projection({ top, end }) {
  const x0 = top.l,
    x1 = top.r,
    x2 = end.r,
    x3 = end.l
  const y0 = top.m * x0 + top.b,
    y1 = top.m * x1 + top.b,
    y2 = end.m * x2 + end.b,
    y3 = end.m * x3 + end.b
  const dx = x0 - x1 + x2 - x3,
    dy = y0 - y1 + y2 - y3
  const det = (x1 - x2) * (y3 - y2) - (x3 - x2) * (y1 - y2)
  const g = (dx * (y3 - y2) - dy * (x3 - x2)) / det
  const h = ((x1 - x2) * dy - (y1 - y2) * dx) / det
  return (u, v) => {
    const t = 1 + g * u + h * v
    return [
      ((x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v + x0) / t,
      ((y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v + y0) / t,
    ]
  }
}

export function tableImage(canvas) {
  const box = frame(rules(canvas))
  if (!box) return
  const { width, height, top, header, end } = box
  const project = projection(box)
  const w = 2400,
    h = Math.round((w * height) / width)
  const margin = Math.round(Math.min(w * 0.36, (top.y * w) / width))
  const rows = h + margin
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
  const gray = new Uint8Array(w * rows)
  const sum = new Uint32Array((w + 1) * (rows + 1))
  const stride = canvas.width
  for (let y = 0; y < rows; y++) {
    let total = 0
    for (let x = 0; x < w; x++) {
      const [u, v] = project(x / w, (y - margin) / h)
      const a = Math.floor(u),
        b = Math.floor(v)
      const dx = u - a,
        dy = v - b
      const i = 4 * (b * stride + a) + 1,
        j = i + 4 * stride
      const value =
        a < 0 || b < 0 || a >= stride - 1 || b >= canvas.height - 1
          ? 255
          : (1 - dy) * ((1 - dx) * data[i] + dx * data[i + 4]) +
            dy * ((1 - dx) * data[j] + dx * data[j + 4])
      gray[y * w + x] = value
      total += gray[y * w + x]
      sum[(y + 1) * (w + 1) + x + 1] = total + sum[y * (w + 1) + x + 1]
    }
  }
  // Remove slow changes in illumination without thresholding away decimal dots.
  const corrected = new Uint8ClampedArray(w * rows)
  for (let y = 0; y < rows; y++) {
    const up = Math.max(0, y - 20),
      down = Math.min(rows, y + 21)
    for (let x = 0; x < w; x++) {
      const l = Math.max(0, x - 20),
        r = Math.min(w, x + 21)
      const mean =
        (sum[down * (w + 1) + r] -
          sum[down * (w + 1) + l] -
          sum[up * (w + 1) + r] +
          sum[up * (w + 1) + l]) /
        ((r - l) * (down - up))
      corrected[y * w + x] = 255 - 3.3 * (mean - gray[y * w + x] - 4)
    }
  }
  let cut = 0
  for (let y = 0; y < h; y++) {
    const [x0, y0] = project(0.5, y / h)
    if (y0 >= header.m * x0 + header.b) {
      cut = y
      break
    }
  }
  if (!cut || cut >= h - 10) return
  return {
    pixels: corrected,
    w,
    h,
    margin,
    cut: margin + cut,
    rows,
    relativeY: (y) => project(0.5, (y - margin) / h)[1] / canvas.height,
  }
}
