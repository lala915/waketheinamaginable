// Every independently controllable part of the face. 0 everywhere = the drawing exactly as made.
export const REST = {
  wake: 0, jaw: 0, lipU: 0, lipL: 0, smileL: 0, smileR: 0, browInL: 0, browInR: 0, browOutL: 0, browOutR: 0, cheekL: 0, cheekR: 0,
  lidUL: 0, lidLL: 0, lidUR: 0, lidLR: 0, slantL: 0, slantR: 0, pupLX: 0, pupLY: 0, pupRX: 0, pupRY: 0, pupW: 1, pupH: 1,
  tilt: 0, shiftX: 0, shiftY: 0, raise: 0, breath: 0, agit: 0, teeth: 0, chatter: 0, twitch: [0, 0, 0, 0],
  lunge: 0, gulp: 1, swayX: 0, swayY: 0, warp: 0, vignette: 0, black: 0
};
export async function loadAssets(base = 'assets/') {
  const img = async n => { const r = await fetch(base + n); if (!r.ok) throw new Error(n);
    return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); };
  const [art, maskA, maskB, field, contours] = await Promise.all([img('art.jpg'), img('mask-a.png'), img('mask-b.png'), img('field.png'), fetch(base + 'contours.json').then(r => r.json())]);
  return { art, maskA, maskB, field, contours };
}
