// Draw the sample locally so the playground also works from a file URL.
window.createDemo = function createDemo() {
  const canvas = document.createElement('canvas')
  canvas.width = 1440
  canvas.height = 1080
  const ctx = canvas.getContext('2d')
  ctx.scale(2, 2)

  function stops(gradient, colors) {
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color))
    return gradient
  }
  const vertical = (y, end, ...colors) => stops(ctx.createLinearGradient(0, y, 0, end), colors)
  const radial = (x, y, size, ...colors) =>
    stops(ctx.createRadialGradient(x, y, 0, x, y, size), colors)

  function shape(d, paint, width = 0) {
    const path = new Path2D(d)
    if (width) {
      ctx.strokeStyle = paint
      ctx.lineWidth = width
      ctx.lineCap = 'round'
      ctx.stroke(path)
    } else {
      ctx.fillStyle = paint
      ctx.fill(path)
    }
  }
  function oval(x, y, w, h, paint, rotation = 0) {
    ctx.fillStyle = paint
    ctx.beginPath()
    ctx.ellipse(x, y, w, h, rotation, 0, Math.PI * 2)
    ctx.fill()
  }
  function glow(x, y, w, h, color) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(w, h)
    oval(0, 0, 1, 1, radial(0, 0, 1, color, color + '00'))
    ctx.restore()
  }
  function sparkle(x, y, scale, angle) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.scale(scale, scale)
    shape('M0 -30 Q3 -4 22 0 Q3 4 0 30 Q-3 4 -22 0 Q-3 -4 0 -30', '#fffef4')
    ctx.restore()
  }

  ctx.fillStyle = vertical(0, 540, '#ffae94', '#ffd2ab', '#ffe3c6')
  ctx.fillRect(0, 0, 720, 540)
  glow(192, 206, 520, 380, '#ffebbd')
  glow(406, 417, 311, 62, '#ed907b')
  glow(365, 414, 235, 48, '#aa526a')
  glow(345, 427, 180, 28, '#fc7987')

  // A fluted gumdrop with a translucent rim.
  const body = 'M154 348 C167 278 185 220 213 172 C233 137 292 125 357 125 C435 125 491 139 511 181 C534 227 553 296 566 351 C580 411 518 431 473 422 C454 447 390 450 354 440 C313 452 256 445 238 424 C185 432 143 404 154 348 Z'
  shape(body, vertical(125, 447, '#efbbff', '#b57bff', '#9752f8', '#7130d7', '#df88ff'))
  ctx.save()
  ctx.clip(new Path2D(body))
  glow(266, 200, 225, 208, '#ffe4ff')
  glow(400, 320, 220, 175, '#8f40f6')
  glow(336, 400, 205, 80, '#ff8ce5')
  shape('M238 424 C203 376 232 285 259 212 Q178 325 192 417Z', '#5822bc44')
  shape('M473 422 Q525 405 481 230 Q569 389 515 436Z', '#4e16b646')
  shape('M164 367 C175 404 217 406 239 397 Q294 426 352 410 Q410 423 471 397 Q533 412 568 357 L575 448 L149 457Z', '#5c18ae4d')
  shape('M152 352 Q159 423 239 410 C266 439 326 435 354 427 C386 436 454 431 472 408 Q554 421 568 353 L585 467 H144Z', '#ffb0f5aa')
  shape(body, '#ffe6ff73', 8)
  glow(522, 300, 60, 142, '#f8b3ff')
  oval(355, 174, 140, 44, vertical(130, 219, '#fff0ffc9', '#ffceff1a'))
  shape('M191 258 Q205 194 243 178 Q258 176 247 194 Q216 224 207 263 Q193 283 191 258', '#fff9ffdf')
  oval(188, 293, 7, 12, '#ffffffca', 0.3)
  oval(285, 157, 29, 8, '#fffaffdd', -0.22)
  oval(499, 212, 6, 21, '#fff0ffa6', -0.47)
  oval(523, 278, 4, 11, '#fff2ffcf', -0.3)
  oval(286, 430, 17, 3, '#ffd6ffbf', 0.14)
  oval(514, 411, 12, 3, '#ffd6ffb8', -0.15)
  ctx.restore()

  // Soft blush, glassy eyes and a little open smile.
  for (const side of [-1, 1]) {
    const x = 356 + side * 72
    const cheek = 356 + side * 105
    glow(cheek, 332, 52, 32, '#ff82c4')
    oval(cheek, 331, 23, 11, '#ff99c6cc')
    oval(cheek - 8, 328, 6, 2.6, '#ffe3eecc')
    oval(x, 296, 20, 28, '#fdd3ff82')
    oval(x, 293, 20, 27, vertical(269, 320, '#2d1343', '#1e102f', '#491a67'))
    oval(x - 6, 283, 7, 8, 'white')
    oval(x + 8, 304, 3.5, 3.5, '#eac6ff')
  }
  shape('M332 320 Q355 323 380 320 C377 363 336 363 332 320Z', '#351142')
  shape('M341 341 Q354 329 370 341 Q355 359 341 341Z', '#ff82ac')

  // Cherry.
  glow(370, 171, 68, 15, '#8237ac')
  shape('M369 108 Q370 60 414 40', '#552c46', 7)
  shape('M382 72 Q343 73 333 39 Q374 32 382 72', vertical(39, 74, '#c2e976', '#60aa48'))
  oval(365, 129, 45, 43, radial(350, 109, 69, '#ff9781', '#ff3953', '#c01149', '#ff8c85'), -0.2)
  oval(345, 108, 12, 6, '#ffede4', -0.55)
  oval(334, 121, 3, 4, '#ffe9e2')
  sparkle(133, 179, 0.93, 0.14)
  sparkle(159, 148, 0.39, 0.14)
  sparkle(576, 211, 0.72, -0.14)
  sparkle(603, 335, 0.45, 0)
  sparkle(114, 369, 0.45, 0.1)
  return canvas
}
