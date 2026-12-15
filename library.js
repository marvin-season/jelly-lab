(() => {
  const dialog = document.getElementById('library')
  const grid = document.getElementById('items')
  const clear = document.getElementById('clear')
  const status = document.getElementById('library-status')
  let dbPromise
  let queue = Promise.resolve()
  let revision = 0

  function database() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open('jelly-lab', 1)
        req.onupgradeneeded = () => req.result.createObjectStore('images', { autoIncrement: true })
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
    }
    return dbPromise
  }

  async function update(fn, mode = 'readwrite') {
    const db = await database()
    return new Promise((resolve, reject) => {
      const tx = db.transaction('images', mode)
      const result = fn(tx.objectStore('images'))
      tx.oncomplete = () => resolve(result?.result)
      tx.onabort = () => reject(tx.error)
    })
  }

  function cleanup() {
    revision++
    for (const image of grid.querySelectorAll('img')) URL.revokeObjectURL(image.src)
    grid.replaceChildren()
  }

  window.createLibrary = (openImage, hint) => {
    async function render() {
      cleanup()
      const version = revision
      clear.disabled = true
      status.textContent = '读取中…'
      try {
        await queue
        const items = []
        await update(store => {
          store.openCursor(null, 'prev').onsuccess = event => {
            const cursor = event.target.result
            if (!cursor) return
            items.push({ key: cursor.key, ...cursor.value })
            cursor.continue()
          }
        }, 'readonly')
        if (version !== revision) return
        status.textContent = items.length ? '仅此浏览器保存最近 12 张图片' : '还没有记录。上传图片或提取主体后，会显示在这里。'
        clear.disabled = !items.length
        for (const item of items) {
          const card = document.createElement('div')
          const open = document.createElement('button')
          const img = new Image()
          img.alt = ''
          img.src = URL.createObjectURL(item.thumb)
          const label = document.createElement('span')
          label.textContent = item.name
          open.append(img, label)
          open.onclick = () => {
            dialog.close()
            openImage(item.file, item.name, item.subject)
          }
          const remove = document.createElement('button')
          remove.className = 'remove'
          remove.textContent = '×'
          remove.setAttribute('aria-label', '删除 ' + item.name)
          remove.onclick = () => change(store => store.delete(item.key))
          card.append(open, remove)
          grid.append(card)
        }
      } catch {
        status.textContent = '此浏览器无法读取本地历史记录'
      }
    }

    async function change(fn) {
      try {
        await update(fn)
        if (dialog.open) render()
      } catch {
        status.textContent = '无法删除，请检查浏览器的存储权限'
      }
    }

    document.getElementById('history').onclick = () => {
      dialog.showModal()
      render()
    }
    clear.onclick = () => {
      if (confirm('清空此浏览器中的所有图片记录？此操作无法撤销。')) change(store => store.clear())
    }
    dialog.addEventListener('close', cleanup)

    return (source, file, name, subject) => {
      const thumb = document.createElement('canvas')
      thumb.width = thumb.height = 180
      const w = source.naturalWidth || source.width
      const h = source.naturalHeight || source.height
      const scale = 180 / Math.max(w, h)
      thumb.getContext('2d').drawImage(source, (180 - w * scale) / 2, (180 - h * scale) / 2, w * scale, h * scale)
      queue = queue.then(async () => {
        const small = await new Promise(resolve => thumb.toBlob(resolve))
        if (!small) throw new Error('thumbnail')
        await update(store => {
          store.add({ file, name, subject, thumb: small })
          store.getAllKeys().onsuccess = event => {
            for (const key of event.target.result.slice(0, -12)) store.delete(key)
          }
        })
      }).catch(() => hint('历史记录保存失败，请检查本地存储空间'))
    }
  }
})()
