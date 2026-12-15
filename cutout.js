(() => {
  // The worker only receives a 320px preview. All requests load static assets.
  function infer() {
    self.onmessage = async ({ data: { base, rgb } }) => {
      try {
        importScripts(base + 'ort.wasm.min.js')
        ort.env.wasm.numThreads = 1
        ort.env.wasm.wasmPaths = base
        let received = 0
        let lastPercent = -1
        const compressed = typeof DecompressionStream === 'function'
        const total = 4574861 + (compressed ? 2864351 : 11210254)
        async function download(name) {
          const response = await fetch(base + name, { cache: 'force-cache' })
          if (!response.ok) throw new Error(name + ' HTTP ' + response.status)
          const reader = response.body.getReader()
          const parts = []
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            parts.push(value)
            received += value.length
            const percent = Math.min(100, Math.floor(100 * received / total))
            if (percent !== lastPercent) self.postMessage({ percent })
            lastPercent = percent
          }
          return new Blob(parts)
        }
        const [model, runtime] = await Promise.all([
          download('u2netp.onnx'),
          download(compressed ? 'ort-wasm.gz' : 'ort-wasm-simd-threaded.wasm')
        ])
        const stream = compressed ? runtime.stream().pipeThrough(new DecompressionStream('gzip')) : runtime.stream()
        ort.env.wasm.wasmBinary = new Uint8Array(await new Response(stream).arrayBuffer())
        const session = await ort.InferenceSession.create(new Uint8Array(await model.arrayBuffer()), {
          executionProviders: ['wasm']
        })
        self.postMessage({ percent: 100 })
        const input = new ort.Tensor('float32', rgb, [1, 3, 320, 320])
        const output = session.outputNames[0]
        const result = await session.run({ [session.inputNames[0]]: input }, [output])
        self.postMessage(result[output].data)
      } catch (error) {
        self.postMessage({ error: error.message })
      }
    }
  }

  function predict(rgb, onProgress, signal) {
    const root = location.protocol === 'file:' ? 'https://marvin-season.github.io/jelly-lab/' : location.href
    const base = new URL('assets/', root).href
    const url = URL.createObjectURL(new Blob(['(', infer.toString(), ')()'], { type: 'text/javascript' }))
    let worker
    let timer
    return new Promise((resolve, reject) => {
      worker = new Worker(url)
      timer = setTimeout(() => reject(new Error('timeout')), 300000)
      signal.onabort = () => reject(signal.reason)
      worker.onerror = reject
      worker.onmessage = ({ data }) => {
        if (data.percent != null) onProgress(data.percent)
        else if (data.error) reject(new Error(data.error))
        else resolve(data)
      }
      worker.postMessage({ base, rgb }, [rgb.buffer])
    }).finally(() => {
      clearTimeout(timer)
      signal.onabort = null
      worker?.terminate()
      URL.revokeObjectURL(url)
    })
  }

  window.extractSubject = async function (source, onProgress, signal) {
    const preview = document.createElement('canvas')
    preview.width = preview.height = 320
    const ctx = preview.getContext('2d', { willReadFrequently: true })
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, 320, 320)
    ctx.drawImage(source, 0, 0, 320, 320)
    const mask = ctx.getImageData(0, 0, 320, 320)
    const pixels = mask.data
    const size = 320 * 320
    let peak = 1
    for (let i = 0; i < pixels.length; i += 4) {
      peak = Math.max(peak, pixels[i], pixels[i + 1], pixels[i + 2])
    }
    const rgb = new Float32Array(size * 3)
    for (let i = 0; i < size; i++) {
      rgb[i] = (pixels[i * 4] / peak - 0.485) / 0.229
      rgb[i + size] = (pixels[i * 4 + 1] / peak - 0.456) / 0.224
      rgb[i + 2 * size] = (pixels[i * 4 + 2] / peak - 0.406) / 0.225
    }
    const alpha = await predict(rgb, onProgress, signal)
    let low = 1
    let high = 0
    for (const value of alpha) {
      low = Math.min(low, value)
      high = Math.max(high, value)
    }
    if (!(high - low > 0.1)) return null
    // Keep soft edges but suppress the faint background haze.
    for (let i = 0; i < size; i++) {
      const x = Math.max(0, Math.min(1, ((alpha[i] - low) / (high - low) - 0.06) / 0.88))
      pixels[4 * i + 3] = 255 * x * x * (3 - 2 * x)
    }
    ctx.clearRect(0, 0, 320, 320)
    ctx.putImageData(mask, 0, 0)
    const result = document.createElement('canvas')
    const w = source.naturalWidth || source.width
    const h = source.naturalHeight || source.height
    const scale = Math.min(1, 4096 / Math.max(w, h), Math.sqrt(12000000 / (w * h)))
    result.width = Math.max(1, Math.round(w * scale))
    result.height = Math.max(1, Math.round(h * scale))
    const out = result.getContext('2d')
    out.drawImage(source, 0, 0, result.width, result.height)
    out.globalCompositeOperation = 'destination-in'
    out.imageSmoothingQuality = 'high'
    out.drawImage(preview, 0, 0, result.width, result.height)
    return result
  }
})()
