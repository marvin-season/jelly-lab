(() => {
  const button = document.getElementById('sound')
  const key = 'jelly-lab:sound'
  let audio
  let enabled = true
  try { enabled = localStorage.getItem(key) !== 'off' } catch {}
  function paint() {
    button.setAttribute('aria-pressed', String(enabled))
    button.title = enabled ? '关闭音效' : '开启音效'
  }
  paint()
  button.onclick = () => {
    enabled = !enabled
    paint()
    try { localStorage.setItem(key, enabled ? 'on' : 'off') } catch {}
    if (enabled) window.jellySound(0.45)
  }

  // A short rising pop on grab, a pitch spring on release.
  window.jellySound = strength => {
    if (!enabled || !window.AudioContext) return
    try {
      audio ??= new AudioContext()
      if (audio.state === 'suspended') audio.resume().catch(() => {})
      const wave = audio.createOscillator()
      const gain = audio.createGain()
      const t = audio.currentTime
      const end = t + (strength ? 0.23 + strength * 0.13 : 0.09)
      const pitch = 310 + strength * 175
      wave.frequency.setValueAtTime(strength ? pitch : 240, t)
      if (strength) {
        wave.frequency.exponentialRampToValueAtTime(pitch * 0.43, t + 0.055)
        wave.frequency.exponentialRampToValueAtTime(pitch * 0.88, t + 0.12)
        wave.frequency.exponentialRampToValueAtTime(pitch * 0.58, end)
      } else {
        wave.frequency.exponentialRampToValueAtTime(490, end)
      }
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(0.07 + strength * 0.06, t + 0.009)
      gain.gain.exponentialRampToValueAtTime(0.0001, end)
      wave.connect(gain).connect(audio.destination)
      wave.start(t)
      wave.stop(end)
    } catch {
      enabled = false
      paint()
      button.title = '此浏览器无法播放音效'
    }
  }
})()
