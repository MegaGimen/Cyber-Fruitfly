// The bundled mesh is several MB. Avoid constructing an intermediate JS
// array with one string element per compressed byte. The portable fallback
// decodes complete base64 quanta, including the final padded block.
export function decodeBlocks(s) {
  const padding = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0
  if (s.length % 4 !== 0) throw Error('内嵌资源长度有误')
  const bytes = new Uint8Array((s.length / 4) * 3 - padding)
  let offset = 0
  for (let i = 0; i < s.length; i += 32768) {
    const block = atob(s.slice(i, i + 32768))
    for (let j = 0; j < block.length; j++) bytes[offset++] = block.charCodeAt(j)
  }
  if (offset !== bytes.length) throw Error('内嵌资源不完整')
  return bytes
}
export const bytes = (s) =>
  typeof s === 'string'
    ? typeof Uint8Array.fromBase64 === 'function'
      ? Uint8Array.fromBase64(s)
      : decodeBlocks(s)
    : s
export const unpack = async (s) =>
  new Response(new Blob([bytes(s)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
