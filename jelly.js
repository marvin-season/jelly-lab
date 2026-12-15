(() => {
  'use strict'

  const clamp = (n, max) => Math.max(0, Math.min(n, max))

  // 每个顶点存放固定的屏幕位置和可变的采样位置，单位均为图像像素。
  function createMesh(width, height) {
    const step = Math.max(width / 240, height / 240, Math.min(width, height) / 112)
    const cols = Math.max(2, Math.ceil(width / step))
    const rows = Math.max(2, Math.ceil(height / step))
    const points = new Float32Array((cols + 1) * (rows + 1) * 4)
    const indices = new Uint16Array(cols * rows * 6)
    let k = 0
    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x <= cols; x++) {
        const i = y * (cols + 1) + x
        points[4 * i] = points[4 * i + 2] = x * width / cols
        points[4 * i + 1] = points[4 * i + 3] = y * height / rows
        if (x === cols || y === rows) continue
        const below = i + cols + 1
        indices[k++] = i
        indices[k++] = below
        indices[k++] = i + 1
        indices[k++] = below
        indices[k++] = below + 1
        indices[k++] = i + 1
      }
    }
    return { width, height, cols, rows, points, indices }
  }

  // 沿拖动路径分步反向寻找原图坐标。每一步的中心都跟随抓取点，
  // 避免长距离拉伸时单次大位移造成翻折。边缘平滑过渡到零位移。
  function warp(mesh, pull, radius) {
    const { points, width, height } = mesh
    const length = Math.hypot(pull.dx, pull.dy)
    if (!length) return
    const short = Math.min(width, height)
    const limit = Math.min(radius * 1.15, short * 0.68)
    const extra = Math.max(0, length - limit * 0.55)
    const scale = (length - extra + extra / (1 + extra / (limit * 0.45))) / length
    const dx = pull.dx * scale
    const dy = pull.dy * scale
    const endX = pull.x + dx
    const endY = pull.y + dy
    const left = Math.min(pull.x, endX) - radius
    const right = Math.max(pull.x, endX) + radius
    const top = Math.min(pull.y, endY) - radius
    const bottom = Math.max(pull.y, endY) + radius
    const invRadius2 = 1 / (radius * radius)
    const invBorder = 1 / Math.min(short * 0.19, radius * 0.5)
    const steps = 12
    const sx = dx / steps
    const sy = dy / steps

    for (let i = 2; i < points.length; i += 4) {
      let x = points[i]
      let y = points[i + 1]
      if (x < left || x > right || y < top || y > bottom) continue
      for (let j = 0; j < steps; j++) {
        const u = x - endX + sx * j
        const v = y - endY + sy * j
        const falloff = 1 - (u * u + v * v) * invRadius2
        if (falloff <= 0) continue
        const ex = Math.min(1, Math.min(x, width - x) * invBorder)
        const ey = Math.min(1, Math.min(y, height - y) * invBorder)
        const edge = ex * ex * (3 - 2 * ex) * ey * ey * (3 - 2 * ey)
        const weight = falloff * falloff * falloff * edge
        x -= sx * weight
        y -= sy * weight
      }
      points[i] = x
      points[i + 1] = y
    }
  }

  // 在独立画布渲染，初始化失败或上下文丢失时展示画布仍可使用 2D。
  function createGPU() {
    const surface = document.createElement('canvas')
    const gl = surface.getContext('webgl', { antialias: false, depth: false })
    if (!gl) return null
    const program = gl.createProgram()
    function attach(type, code) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, code)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    attach(gl.VERTEX_SHADER, `
      attribute vec4 point;
      uniform vec2 size;
      varying highp vec2 uv;
      void main() {
        vec2 p = point.xy / size;
        gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
        uv = point.zw / size;
      }
    `)
    attach(gl.FRAGMENT_SHADER, `
      precision highp float;
      varying highp vec2 uv;
      uniform sampler2D photo;
      void main() {
        gl_FragColor = texture2D(photo, uv);
      }
    `)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    const point = gl.getAttribLocation(program, 'point')
    gl.enableVertexAttribArray(point)
    gl.vertexAttribPointer(point, 4, gl.FLOAT, false, 0, 0)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)

    return {
      upload(mesh, source) {
        surface.width = mesh.width
        surface.height = mesh.height
        gl.viewport(0, 0, mesh.width, mesh.height)
        gl.uniform2f(gl.getUniformLocation(program, 'size'), mesh.width, mesh.height)
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
        return !gl.isContextLost() && gl.getError() === gl.NO_ERROR
      },
      draw(mesh) {
        if (gl.isContextLost()) return null
        gl.bufferData(gl.ARRAY_BUFFER, mesh.points, gl.STREAM_DRAW)
        gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0)
        return surface
      }
    }
  }

  // CPU 路径只在换图时读取一次原始像素。双线性插值在预乘透明度下进行。
  function createCPU(mesh, source, output) {
    const { width, height, cols, rows, points } = mesh
    const pixels = source.getImageData(0, 0, width, height).data
    const frame = output.createImageData(width, height)
    const dest = frame.data
    const stride = 4 * (cols + 1)

    return function draw() {
      dest.set(pixels)
      for (let y = 1; y < height - 1; y++) {
        const gy = (y + 0.5) * rows / height
        const row = Math.floor(gy)
        const t = gy - row
        for (let col = 0; col < cols; col++) {
          const i = row * stride + col * 4
          const j = i + stride
          const ax = points[i + 2] - points[i]
          const ay = points[i + 3] - points[i + 1]
          const bx = points[i + 6] - points[i + 4]
          const by = points[i + 7] - points[i + 5]
          const leftX = ax * (1 - t) + (points[j + 2] - points[j]) * t
          const leftY = ay * (1 - t) + (points[j + 3] - points[j + 1]) * t
          const rightX = bx * (1 - t) + (points[j + 6] - points[j + 4]) * t
          const rightY = by * (1 - t) + (points[j + 7] - points[j + 5]) * t
          if (!leftX && !leftY && !rightX && !rightY) continue
          const start = Math.max(1, Math.ceil(col * width / cols - 0.5))
          const stop = Math.min(width - 1, Math.ceil((col + 1) * width / cols - 0.5))
          for (let x = start; x < stop; x++) {
            const s = (x + 0.5) * cols / width - col
            const u = clamp(x + leftX + (rightX - leftX) * s, width - 1)
            const v = clamp(y + leftY + (rightY - leftY) * s, height - 1)
            const x0 = Math.min(Math.floor(u), width - 2)
            const y0 = Math.min(Math.floor(v), height - 2)
            const fx = u - x0
            const fy = v - y0
            const a = 4 * (x0 + y0 * width)
            const b = a + width * 4
            const wa = pixels[a + 3] * (1 - fx) * (1 - fy)
            const wb = pixels[a + 7] * fx * (1 - fy)
            const wc = pixels[b + 3] * (1 - fx) * fy
            const wd = pixels[b + 7] * fx * fy
            const alpha = wa + wb + wc + wd
            const out = 4 * (x + width * y)
            dest[out + 3] = alpha
            if (!alpha) continue
            for (let c = 0; c < 3; c++) {
              dest[out + c] = (pixels[a + c] * wa + pixels[a + 4 + c] * wb +
                pixels[b + c] * wc + pixels[b + 4 + c] * wd) / alpha
            }
          }
        }
      }
      output.putImageData(frame, 0, 0)
    }
  }

  // 直接求解阻尼弹簧，低帧率或从后台恢复时也不会因时间步过大而发散。
  function advance(pull, now, elasticity) {
    const dt = Math.max(0, now - pull.time) / 1000
    pull.time = now
    const damping = 3.5 + 14 * (1 - elasticity / 100) ** 2
    const stiffness = 20 ** 2
    const omega = Math.sqrt(stiffness - damping * damping)
    const decay = Math.exp(-damping * dt)
    const cos = decay * Math.cos(omega * dt)
    const sin = decay * Math.sin(omega * dt) / omega
    const { dx, dy, vx, vy } = pull
    pull.dx = dx * cos + (vx + damping * dx) * sin
    pull.dy = dy * cos + (vy + damping * dy) * sin
    pull.vx = vx * cos - (stiffness * dx + damping * vx) * sin
    pull.vy = vy * cos - (stiffness * dy + damping * vy) * sin
    return Math.hypot(pull.dx, pull.dy, pull.vx / 20, pull.vy / 20) > 0.08
  }

  window.createJelly = function createJelly(canvas, onFrame) {
    const output = canvas.getContext('2d')
    let gpu = createGPU()
    let drawCPU
    let mesh
    let original
    let range = 50
    let elasticity = 65
    let held = null
    let rebounds = []
    let frame = null

    function copy(image) {
      output.globalCompositeOperation = 'copy'
      output.drawImage(image, 0, 0)
    }

    function schedule() {
      if (frame === null) frame = requestAnimationFrame(render)
    }

    function render(now) {
      frame = null
      rebounds = rebounds.filter(pull => advance(pull, now, elasticity))
      if (!held && !rebounds.length) {
        copy(original.canvas)
        onFrame?.(now, true)
        return
      }

      const { width, height, points } = mesh
      const radius = Math.min(width, height) * (0.16 + range * 0.0064)
      for (let i = 0; i < points.length; i += 4) {
        points[i + 2] = points[i]
        points[i + 3] = points[i + 1]
      }
      // 逆序叠加最近的拖动，上一轮回弹期间也能立即抓取。
      if (held) warp(mesh, held, radius)
      for (const pull of rebounds) warp(mesh, pull, radius)
      const surface = gpu?.draw(mesh)
      if (surface) {
        copy(surface)
      } else {
        gpu = null
        drawCPU ??= createCPU(mesh, original, output)
        drawCPU()
      }
      if (rebounds.length || held?.dx || held?.dy) onFrame?.(now, false)
      if (rebounds.length) schedule()
    }

    function releaseCapture() {
      if (!held) return
      const id = held.id
      held = null
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    }

    function stop() {
      releaseCapture()
      rebounds = []
      if (frame !== null) cancelAnimationFrame(frame)
      frame = null
    }

    function reset() {
      stop()
      if (original) copy(original.canvas)
    }

    function setSource(source) {
      const w = source.naturalWidth || source.width
      const h = source.naturalHeight || source.height
      if (!(w > 0 && h > 0)) throw new Error('图片尺寸无效')
      const maxSide = gpu ? 2048 : 1024
      const maxPixels = gpu ? 2400000 : 480000
      const scale = Math.min(1, maxSide / Math.max(w, h), Math.sqrt(maxPixels / (w * h)))
      const snapshot = document.createElement('canvas')
      snapshot.width = Math.max(1, Math.round(w * scale))
      snapshot.height = Math.max(1, Math.round(h * scale))
      const ctx = snapshot.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(source, 0, 0, snapshot.width, snapshot.height)
      const next = createMesh(snapshot.width, snapshot.height)
      if (gpu && !gpu.upload(next, snapshot)) gpu = null
      const fallback = gpu ? null : createCPU(next, ctx, output)

      stop()
      original = ctx
      mesh = next
      drawCPU = fallback
      canvas.width = mesh.width
      canvas.height = mesh.height
      copy(snapshot)
    }

    function setOptions(options) {
      if (Number.isFinite(options.range)) range = clamp(options.range, 100)
      if (Number.isFinite(options.elasticity)) elasticity = clamp(options.elasticity, 100)
      if (held || rebounds.length) schedule()
    }

    function position(event) {
      const rect = canvas.getBoundingClientRect()
      if (!rect.width || !rect.height) return null
      return {
        x: clamp((event.clientX - rect.left) * mesh.width / rect.width, mesh.width),
        y: clamp((event.clientY - rect.top) * mesh.height / rect.height, mesh.height)
      }
    }

    function start(event) {
      if (!mesh || held || event.button !== 0) return
      const p = position(event)
      if (!p) return
      event.preventDefault()
      held = { ...p, id: event.pointerId, time: performance.now(), dx: 0, dy: 0, vx: 0, vy: 0 }
      canvas.setPointerCapture(event.pointerId)
      window.jellySound?.(0)
    }

    function move(event) {
      if (!held || event.pointerId !== held.id) return
      const p = position(event)
      if (!p) return
      const now = performance.now()
      const dt = Math.max(1, now - held.time)
      const dx = p.x - held.x
      const dy = p.y - held.y
      // 平滑估算松手速度，静止一段时间后不再附加惯性。
      const mix = 1 - Math.exp(-dt / 36)
      held.vx += ((dx - held.dx) * 1000 / dt - held.vx) * mix
      held.vy += ((dy - held.dy) * 1000 / dt - held.vy) * mix
      held.dx = dx
      held.dy = dy
      held.time = now
      schedule()
    }

    function release(event) {
      if (!held || (event.pointerId != null && event.pointerId !== held.id)) return
      if (event.type === 'pointerup') move(event)
      const pull = held
      releaseCapture()
      const speed = Math.hypot(pull.vx, pull.vy)
      const maxSpeed = Math.min(mesh.width, mesh.height) * 2.5
      const inertia = event.type === 'pointerup' ? Math.min(0.5, maxSpeed / (speed || 1)) : 0
      pull.vx *= inertia
      pull.vy *= inertia
      pull.time = performance.now()
      if (pull.dx || pull.dy || pull.vx || pull.vy) {
        if (event.type === 'pointerup') {
          const distance = Math.hypot(pull.dx, pull.dy) / Math.min(mesh.width, mesh.height)
          if (distance > 0.005) window.jellySound?.(Math.min(1, distance * 3))
        }
        rebounds.unshift(pull)
        if (rebounds.length > 3) rebounds.pop()
      }
      schedule()
    }

    canvas.addEventListener('pointerdown', start)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    canvas.addEventListener('lostpointercapture', release)
    window.addEventListener('blur', release)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) reset()
    })

    return { setSource, setOptions, reset }
  }
})()
