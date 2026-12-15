(() => {
  // Encode as frames arrive, keeping only the last frame until its duration is known.
  function encode({ GIFEncoder, quantize, applyPalette }) {
    const gif = GIFEncoder()
    let palette
    let previous
    let transparent = false
    let time = 0
    let duration = 0
    function write(delay) {
      const options = { delay, transparent, transparentIndex: 0 }
      if (!duration) options.palette = transparent ? [[0, 0, 0], ...palette] : palette
      gif.writeFrame(previous.index, previous.width, previous.height, options)
      duration += delay
    }

    self.onmessage = ({ data }) => {
      const { rgba, width, height, at } = data
      if (!rgba) {
        write(Math.max(60, at - time))
        gif.finish()
        const file = new Blob([gif.bytesView()], { type: 'image/gif' })
        self.postMessage({ file, duration })
        return
      }
      if (!palette) {
        // One consistent palette avoids flickering colors. GIF has one-bit transparency.
        for (let i = 3; i < rgba.length; i += 4) {
          if (rgba[i] < 128) {
            transparent = true
            break
          }
        }
        palette = quantize(rgba, transparent ? 255 : 256)
      }
      const index = applyPalette(rgba, palette)
      if (transparent) {
        for (let i = 0; i < index.length; i++) {
          index[i] = rgba[4 * i + 3] < 128 ? 0 : index[i] + 1
        }
      }
      if (previous) {
        if (index.every((color, i) => color === previous.index[i])) return
        write(Math.max(20, at - time))
      }
      time = at
      previous = { index, width, height }
    }
  }

  window.createRecorder = function (canvas, reset, hint) {
    const byId = id => document.getElementById(id)
    const button = byId('record')
    const info = byId('record-info')
    const preview = byId('gif-preview')
    const image = preview.querySelector('img')
    const link = byId('download-gif')
    const snapshot = document.createElement('canvas')
    const ctx = snapshot.getContext('2d', { willReadFrequently: true })
    const limit = 6000
    let state = 'idle'
    let worker
    let deadline
    let start
    let last

    function setState(next, label, text = '') {
      state = next
      button.dataset.state = next
      byId('record-label').textContent = label
      info.hidden = !text
      info.textContent = text
    }

    function cancel() {
      clearTimeout(deadline)
      worker?.terminate()
      worker = null
      setState('idle', '录制 GIF')
    }

    function failed() {
      cancel()
      hint('GIF 生成失败，请换一张图片重试')
    }

    function capture(at) {
      const { width, height } = snapshot
      ctx.clearRect(0, 0, width, height)
      ctx.drawImage(canvas, 0, 0, width, height)
      const rgba = ctx.getImageData(0, 0, width, height).data
      worker.postMessage({ rgba, width, height, at }, [rgba.buffer])
      last = at
    }

    function arm() {
      reset()
      const scale = Math.min(1, 480 / Math.max(canvas.width, canvas.height))
      snapshot.width = Math.max(1, Math.round(canvas.width * scale))
      snapshot.height = Math.max(1, Math.round(canvas.height * scale))
      // Inline both functions so the encoder also works when opened via file://.
      const source = '(' + encode.toString() + ')((' + window.loadGifenc.toString() + ')({}))'
      const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
      try {
        worker = new Worker(url)
        worker.onerror = failed
        worker.onmessage = ({ data: { file, duration } }) => {
          cancel()
          link.href = URL.createObjectURL(file)
          image.src = link.href
          byId('gif-details').textContent = [
            snapshot.width + ' × ' + snapshot.height,
            (duration / 1000).toFixed(1) + ' 秒',
            Math.ceil(file.size / 1024) + ' KB',
          ].join(' · ')
          preview.showModal()
        }
        capture(0)
        setState('armed', '取消录制', '拖动图片开始录制，回弹后自动结束')
      } catch {
        failed()
      } finally {
        URL.revokeObjectURL(url)
      }
    }

    function finish() {
      if (state !== 'recording') return
      clearTimeout(deadline)
      setState('encoding', '取消生成', '正在生成 GIF…')
      worker.postMessage({ at: Math.min(limit, Math.round(performance.now() - start)) })
    }

    function frame(now, settled) {
      if (state === 'armed' && !settled) {
        start = now - 50
        deadline = setTimeout(finish, limit - 50)
        setState('recording', '结束录制', '可以连续拖动，最长录制 6 秒')
      }
      if (state !== 'recording') return
      const at = Math.round((now - start) / 10) * 10
      if (at >= limit) return finish()
      if (at - last >= 50 || settled) capture(at)
      if (settled) finish()
    }

    button.onclick = () => {
      if (state === 'idle') arm()
      else if (state === 'recording') finish()
      else cancel()
    }
    preview.addEventListener('close', () => {
      URL.revokeObjectURL(link.href)
      image.removeAttribute('src')
      link.removeAttribute('href')
    })
    byId('again').onclick = () => {
      preview.close()
      arm()
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) finish()
    })
    byId('history').addEventListener('click', cancel)
    return { frame, cancel }
  }
})()
