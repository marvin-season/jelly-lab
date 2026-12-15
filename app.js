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
  const engine = window.createJelly(canvas)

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

  function restoreDemo() {
    requestId++
    if (typeof window.createDemo !== 'function') {
      demo.hidden = true
      showHint()
      return
    }
    try {
      display(window.createDemo(), true)
    } catch {
      showHint('示例加载失败，请上传图片')
    }
  }

  async function loadImage(files) {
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
      if (id === requestId) display(image, false)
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
    if (!files?.length) return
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
    loadImage(event.dataTransfer.files)
  })

  syncOptions()
  restoreDemo()
})()
