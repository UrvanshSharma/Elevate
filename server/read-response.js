/**
 * Read a fetch response body into a Buffer without exceeding the given byte limit.
 * @param {Response} response
 * @param {number} limit
 * @returns {Promise<Buffer>}
 */
async function readBounded(response, limit) {
  if (!response?.ok) throw new Error('Source returned HTTP ' + (response?.status ?? 'unknown'));
  if (!response.body) return Buffer.alloc(0);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) throw new Error('Source response exceeds the size limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

module.exports = { readBounded };
