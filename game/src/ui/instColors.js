// The sixteen colours shared by the instrument pictures (sounder, side view, sonar), weakest (0, the background) to
// strongest (15, red-brown). A value 0..255 is one of them (value >> 4); there is no blending between steps, as on a
// real instrument's screen. (PLAN_R16B 段1; the sonar's table, moved here so that the sounder uses the same one.)

export const INST_COLORS = ['#04102a', '#0a2a6e', '#1450b4', '#1e82dc', '#28b4dc', '#28c8a0', '#3cc850', '#96dc3c', '#e6e632', '#f0b428', '#f08228', '#eb5028', '#dc2828', '#b41e1e', '#8c1a14', '#701410'];

/** Which of the sixteen colours a value (0..255) has. */
export const instLevel = (value) => Math.max(0, Math.min(15, value >> 4));

/** Every value 0..255 as one 32-bit pixel of its colour (little-endian: alpha, blue, green, red). */
export const INST_LUT32 = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  const hex = INST_COLORS[instLevel(i)];
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  INST_LUT32[i] = (255 << 24) | (b << 16) | (g << 8) | r;
}
