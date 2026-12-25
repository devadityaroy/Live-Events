import fragment from './earth.frag?raw'
const vert = 'attribute vec2 coord; void main(){gl_Position=vec4(coord,0.,1.);}'
export const radians = Math.PI / 180
export function earthRenderer(canvas) {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: false,
    antialias: false,
  })
  if (!gl) return software(canvas)
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vert],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, -1, 3, 3, -1]),
    gl.STATIC_DRAW,
  )
  const a = gl.getAttribLocation(program, 'coord')
  gl.enableVertexAttribArray(a)
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
  const uniforms = new Map()
  const uniform = (name) => { if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(program, name)); return uniforms.get(name) }
  const layerTexture = gl.createTexture()
  gl.activeTexture(gl.TEXTURE3)
  gl.bindTexture(gl.TEXTURE_2D, layerTexture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    null,
  )
  gl.uniform1i(uniform('surface'), 3)
  let view,
    disposed = false
  function paint(next) {
    const texture = next.overlay || next.atlas
    if (texture && (view?.overlay || view?.atlas) !== texture) {
      gl.activeTexture(gl.TEXTURE3)
      gl.bindTexture(gl.TEXTURE_2D, layerTexture)
      const { width, height, data } = texture.image
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        width,
        height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        data,
      )
    }
    gl.uniform1i(
      uniform('thematic'),
      next.overlay?.key === 'aurora'
        ? 2
        : next.overlay
          ? 1
          : next.atlas
            ? 3
            : 0,
    )
    view = next
    const { width, height, x, y, r, lon, lat, mode, clouds } = next
    const scale = Math.min(2, window.devicePixelRatio || 1)
    if (
      canvas.width !== Math.round(width * scale) ||
      canvas.height !== Math.round(height * scale)
    ) {
      canvas.width = Math.round(width * scale)
      canvas.height = Math.round(height * scale)
      gl.viewport(0, 0, canvas.width, canvas.height)
    }
    gl.uniform2f(uniform('resolution'), canvas.width, canvas.height)
    gl.uniform2f(uniform('center'), x * scale, (height - y) * scale)
    gl.uniform2f(uniform('rotation'), lon * radians, lat * radians)
    gl.uniform2f(uniform('subsolar'), ...next.sun)
    gl.uniform1f(uniform('radius'), r * scale)
    gl.uniform1f(uniform('cover'), clouds && mode !== 2 ? 1 : 0)
    gl.uniform1i(uniform('mode'), mode)
    gl.uniform1i(uniform('flatView'), next.flat ? 1 : 0)
    const tint = next.tint
      ?.match(/[a-f0-9]{2}/gi)
      ?.map((c) => parseInt(c, 16) / 255) || [0, 0, 0]
    gl.uniform3f(uniform('tint'), ...tint)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const textures = ['day', 'night', 'clouds'].map((name, i) => {
    const texture = gl.createTexture()
    const bind = () => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, texture)
    }
    bind()
    gl.uniform1i(uniform(['ground', 'lights', 'clouds'][i]), i)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([0, 0, i ? 0 : 45, 255]),
    )
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    const image = new Image()
    image.onload = () => {
      if (disposed) return
      bind()
      let source = image
      const max = gl.getParameter(gl.MAX_TEXTURE_SIZE)
      if (image.width > max) {
        source = document.createElement('canvas')
        source.width = max
        source.height = max / 2
        source.getContext('2d').drawImage(image, 0, 0, max, max / 2)
      }
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        source,
      )
      if (image.width && (image.width & (image.width - 1)) === 0) {
        gl.generateMipmap(gl.TEXTURE_2D)
        gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_MIN_FILTER,
          gl.LINEAR_MIPMAP_LINEAR,
        )
      }
      if (view) paint(view)
    }
    image.src = '/' + name + '.jpg'
    return texture
  })
  return {
    paint,
    dispose() {
      disposed = true
      textures.forEach((t) => gl.deleteTexture(t))
      gl.deleteTexture(layerTexture)
      gl.deleteProgram(program)
      gl.deleteBuffer(buffer)
    },
  }
}

// Orthographic inverse projection for browsers with graphics acceleration disabled.
function software(canvas) {
  const ctx = canvas.getContext('2d'),
    maps = []
  let view
  ;['day', 'night', 'clouds'].forEach((name, i) => {
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = 4096
      c.height = 2048
      const t = c.getContext('2d')
      t.drawImage(img, 0, 0, c.width, c.height)
      maps[i] = t.getImageData(0, 0, c.width, c.height).data
      if (view) paint(view)
    }
    img.src = '/' + name + '.jpg'
  })
  function paint(next) {
    view = next
    if (!maps[0]) return
    const { width, height, r, x, y, lat, lon, clouds, mode } = next
    canvas.width = width
    canvas.height = height
    const output = ctx.createImageData(width, height),
      s = Math.sin(lat * radians),
      c = Math.cos(lat * radians)
    for (
      let j = next.flat ? 0 : Math.max(0, Math.floor(y - r));
      j < (next.flat ? height : Math.min(y + r, height));
      j++
    )
      for (
        let i = Math.max(0, Math.floor(x - r));
        i < Math.min(x + r, width);
        i++
      ) {
        const u = (i - x) / r,
          v = (y - j) / r,
          z = next.flat ? 1 : Math.sqrt(1 - u * u - v * v)
        if (!(z >= 0)) continue
        const col =
          Math.floor(
            4096 *
              (1.5 +
                ((next.flat ? u * Math.PI : Math.atan2(u, z * c - v * s)) +
                  lon * radians) /
                  6.283185),
          ) % 4096
        const row = Math.floor(
          2048 *
            (0.5 -
              (next.flat
                ? v * Math.PI + lat * radians
                : Math.asin(v * c + z * s)) /
                Math.PI),
        )
        const p = 4 * (row * 4096 + col),
          q = 4 * (j * width + i)
        if (row < 0 || row >= 2048) continue
        const day =
          mode === 5
            ? Math.max(
                0,
                Math.min(
                  1,
                  0.5 +
                    6 *
                      (Math.sin((0.5 - row / 2048) * Math.PI) *
                        Math.sin(next.sun[1]) +
                        Math.cos((0.5 - row / 2048) * Math.PI) *
                          Math.cos(next.sun[1]) *
                          Math.cos((col / 2048 - 1) * Math.PI - next.sun[0])),
                ),
              )
            : mode === 1
              ? 0
              : mode === 2
                ? 1
                : Math.min(1, Math.max(0, 0.55 - u + v * 0.7 + z * 0.63))
        if (mode === 4 && !next.overlay) {
          const border = next.atlas?.image.data[p] || 0
          const land = next.atlas?.image.data[p + 3] || 0
          for (let n = 0; n < 3; n++)
            output.data[q + n] =
              [2, 9, 20][n] +
              land * [0.07, 0.08, 0.11][n] +
              maps[0][p + n] * 0.17 +
              border * [0.45, 0.39, 0.25][n] +
              (maps[1]?.[p] || 0) * [2.6, 1.85, 0.8][n] +
              [5, 130, 255][n] * (1 - z) ** 3
          output.data[q + 3] = 255
          continue
        }
        if (mode === 3 && !next.overlay) {
          const ocean = maps[0][p + 2] - maps[0][p] > 24
          for (let n = 0; n < 3; n++)
            output.data[q + n] =
              (ocean ? [3, 13, 29] : [12, 49, 52])[n] +
              (maps[1]?.[p] || 0) * [0.45, 1, 0.8][n]
          output.data[q + 3] = 255
          continue
        }
        const cloud = clouds && mode !== 2 ? (maps[2]?.[p] || 0) / 255 : 0
        for (let n = 0; n < 3; n++)
          output.data[q + n] =
            (maps[0][p + n] * (1 - cloud) + cloud * 255) * (0.15 + day) +
            (maps[1]?.[p + n] || 0) * (1 - day) +
            [5, 100, 255][n] * ((1 - z) ** 3 + 0.04)
        if (next.overlay) {
          const { width: w, height: h, data } = texture.image
          const idx =
            (Math.floor((row * h) / 2048) * w + Math.floor((col * w) / 4096)) *
            4
          const a = (data[idx + 3] / 255) * 0.86
          for (let n = 0; n < 3; n++)
            output.data[q + n] =
              output.data[q + n] * 0.5 * (1 - a) + a * data[idx + n]
        }
        output.data[q + 3] = 255
      }
    ctx.putImageData(output, 0, 0)
  }
  return {
    paint,
    dispose() {
      view = null
    },
  }
}
