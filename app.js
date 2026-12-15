(() => {
  const byId = id => document.getElementById(id)
  const canvas = byId('jelly')
  const stage = byId('stage')
  const message = byId('message')
  const prompt = message.textContent
  const empty = byId('empty')
  const picker = byId('file')
  const demo = byId('demo')
  const range = byId('range')
  const elasticity = byId('elasticity')
  const recorder = window.createRecorder(canvas, () => engine.reset(), showHint)
  const engine = window.createJelly(canvas, recorder.frame)

  const cut = byId('cut')
  const progress = byId('progress')
  const remember = window.createLibrary((file, name, subject) => loadImage([file], name, subject), showHint)
  let current
  let operation
  let aspect = 0
  let requestId = 0
  let noticeTimer

  function showHint(notice) {
    clearTimeout(noticeTimer)
    message.textContent = notice || (aspect ? prompt : '支持拖入或粘贴本地图片')
    if (notice) noticeTimer = setTimeout(() => showHint(), 3000)
  }

  function syncOptions() {
    for (const slider of [range, elasticity]) {
      byId(slider.id + '-value').value = slider.value
      slider.style.setProperty('--fill', slider.value + '%')
    }
    engine.setOptions({ range: range.valueAsNumber, elasticity: elasticity.valueAsNumber })
  }

  range.addEventListener('input', syncOptions)
  elasticity.addEventListener('input', syncOptions)
  byId('reset').addEventListener('click', () => {
    range.value = range.defaultValue
    elasticity.value = elasticity.defaultValue
    syncOptions()
    recorder.cancel()
    engine.reset()
    showHint('已重置')
  })

  // 只改变显示尺寸，画布的像素尺寸由引擎管理。
  function fitCanvas() {
    if (!aspect) return
    const { width, height } = stage.getBoundingClientRect()
    const displayWidth = Math.min(width, height * aspect)
    canvas.style.width = displayWidth + 'px'
    canvas.style.height = displayWidth / aspect + 'px'
  }

  new ResizeObserver(fitCanvas).observe(stage)

  function display(source, isDemo) {
    const width = source.naturalWidth || source.width
    const height = source.naturalHeight || source.height
    if (!width || !height) throw new Error('图片尺寸无效')
    recorder.cancel()
    engine.setSource(source)
    aspect = width / height
    stage.style.setProperty('--aspect', aspect)
    canvas.classList.toggle('sample', isDemo)
    canvas.hidden = false
    empty.hidden = true
    fitCanvas()
    byId('upload-text').textContent = isDemo ? '上传图片' : '替换图片'
    showHint()
  }

  function updateTools() {
    const label = cut.querySelector('span')
    progress.hidden = !operation
    cut.disabled = !current || current.extracted
    byId('save').disabled = !current || !!operation
    byId('record').disabled = !current || !!operation
    if (operation) label.textContent = '取消提取'
    else if (current?.extracted) label.textContent = '已提取'
    else if (current?.showCut) label.textContent = '查看原图'
    else if (current?.result) label.textContent = '查看主体'
    else label.textContent = '提取主体'
  }

  function cancel() {
    operation?.abort()
    operation = null
    updateTools()
  }

  function select(source, name, sample, extracted = false) {
    display(source, sample)
    current = { source, name, sample, extracted, showCut: false }
    canvas.classList.toggle('subject', extracted)
    updateTools()
  }

  function toggleCut() {
    current.showCut = !current.showCut
    display(current.showCut ? current.result : current.source, current.sample)
    canvas.classList.toggle('subject', current.showCut)
    updateTools()
  }

  const png = source => new Promise((resolve, reject) => {
    source.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG 编码失败')), 'image/png')
  })

  function pngName() {
    const base = current.name.replace(/\.[^.]+$/, '')
    return base + (current.showCut ? '-主体.png' : '.png')
  }

  cut.onclick = async () => {
    recorder.cancel()
    if (operation) return cancel()
    if (current.result) return toggleCut()
    operation = new AbortController()
    const { signal } = operation
    progress.textContent = '正在准备抠图资源…'
    updateTools()
    try {
      const result = await window.extractSubject(current.source, percent => {
        progress.textContent = percent < 100 ? '正在加载模型 ' + percent + '%' : '正在本地提取主体…'
      }, signal)
      if (!result) return showHint('没有识别到清晰的主体，试试背景更简单的图片')
      const file = await png(result)
      if (signal.aborted) return
      current.result = result
      current.png = file
      toggleCut()
      remember(result, file, pngName(), true)
      showHint('已去除背景，可以拖动角色或下载 PNG')
    } catch (error) {
      if (!signal.aborted) {
        console.error(error)
        showHint('提取失败，请检查网络并使用新版浏览器重试')
      }
    } finally {
      if (!signal.aborted) {
        operation = null
        updateTools()
      }
    }
  }

  byId('save').onclick = async () => {
    const link = document.createElement('a')
    link.download = pngName()
    try {
      // 下载静态原图或抠图，避免使用交互画布缩小后的尺寸。
      let file = current.showCut && current.png
      if (!file) {
        const source = current.source
        const exportCanvas = document.createElement('canvas')
        exportCanvas.width = source.naturalWidth || source.width
        exportCanvas.height = source.naturalHeight || source.height
        exportCanvas.getContext('2d').drawImage(source, 0, 0)
        file = await png(exportCanvas)
      }
      link.href = URL.createObjectURL(file)
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    } catch {
      showHint('无法导出 PNG，请尝试尺寸较小的图片')
    }
  }

  function restoreDemo() {
    requestId++
    cancel()
    if (typeof window.createDemo !== 'function') {
      demo.hidden = true
      showHint()
      return
    }
    try {
      select(window.createDemo(), 'Jelly Lab', true)
    } catch {
      showHint('示例加载失败，请上传图片')
    }
  }

  async function loadImage(files, savedName, extracted = false) {
    cancel()
    const id = ++requestId
    const file = Array.from(files).find(item => item.type.startsWith('image/') || !item.type)
    if (!file) {
      showHint('请选择图片文件')
      return
    }

    const url = URL.createObjectURL(file)
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      if (id !== requestId) return
      cancel()
      const name = savedName || file.name || '图片'
      select(image, name, false, extracted)
      if (!savedName) remember(image, file, name, false)
    } catch {
      if (id === requestId) showHint('无法读取这张图片，请换一张试试')
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  demo.addEventListener('click', restoreDemo)
  byId('upload').addEventListener('click', () => picker.click())
  empty.addEventListener('click', () => picker.click())
  picker.addEventListener('change', () => {
    if (picker.files.length) loadImage(picker.files)
    picker.value = ''
  })

  window.addEventListener('paste', event => {
    const files = event.clipboardData?.files
    if (!files?.length || document.querySelector('dialog[open]')) return
    event.preventDefault()
    loadImage(files)
  })

  window.addEventListener('dragover', event => {
    event.preventDefault()
    if (event.dataTransfer.types.includes('Files')) {
      event.dataTransfer.dropEffect = 'copy'
      stage.classList.add('dragging')
    }
  })
  window.addEventListener('dragleave', event => {
    if (!event.relatedTarget) stage.classList.remove('dragging')
  })
  window.addEventListener('drop', event => {
    event.preventDefault()
    stage.classList.remove('dragging')
    if (!document.querySelector('dialog[open]')) loadImage(event.dataTransfer.files)
  })

  syncOptions()
  restoreDemo()
})()
