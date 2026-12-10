// Recolor each cutout before sheets, road meshes and moving parts are composed.
export function fillSilhouette(image, ink) {
  const sheet = document.createElement('canvas');
  sheet.width = image.width;
  sheet.height = image.height;
  const ctx = sheet.getContext('2d');
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  return sheet;
}

export function coinSilhouette(image, value) {
  const sheet = fillSilhouette(image, '#000');
  const ctx = sheet.getContext('2d');
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold ' + Math.round(sheet.height * 0.52) + 'px sans-serif';
  ctx.textAlign = 'center';
  const metrics = ctx.measureText(value);
  const baseline = (sheet.height + metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
  ctx.fillText(value, sheet.width / 2, baseline, sheet.width * 0.82);
  return sheet;
}

const layers = {
  sky: '#eee', cloud: '#fafafa', far: '#ccc', vista: '#bbb', mid: '#aaa',
  side: '#888', surface: '#999', rim: '#666', disc: '#777', module: '#555',
  wheel: '#333', belt: '#444', umbrella: '#333'
};

const charleston='#1E3309',citron='#849A28',cerise='#E23260',deepBlush='#F2678E',lightPink='#FCA9AA';
const forestInks={
  sky:lightPink,cloud:deepBlush,far:deepBlush,vista:citron,mid:citron,side:charleston,
  surface:citron,rim:charleston,disc:charleston,arch:citron,edge:charleston,
  appleTree:citron,umbrellaPine:charleston,fern:citron,lily:cerise,leaf:lightPink,
  birdhouse:cerise,fallenLog:charleston,ringStump:deepBlush,hollowTrunk:charleston,mossStone:citron
};

export function worldInk(id) {
  const name = id.split('.')[1];
  if(id.startsWith('forest.')){
    if(name.startsWith('pose'))return cerise;
    if(name.startsWith('pile-')||name.startsWith('grove-'))return charleston;
    if(name.startsWith('person-'))return charleston;
    return forestInks[name]??citron;
  }
  if (/^pose/.test(name)) return '#111';
  if (/^person-/.test(name)) return '#444';
  return layers[name] ?? '#383838';
}

const room = {
  wallpaper: '#ddd', 'bedroom-paper': '#ccc', sidewall: '#bbb', tiles: '#eee',
  exterior: '#999', wood: '#aaa', boards: '#888', skirting: '#666',
  shingles: '#555', edge: '#777', end: '#888', glazing: '#eee',
  'quilt-drape': '#888', 'upper-cabinet': '#777', shelf: '#666',
  'shoe-cabinet': '#777', 'fitted-counter': '#888', 'entry-mat': '#666',
  'door-recess': '#222', 'green-door': '#777', 'unit-door': '#777'
};

export function homeInk(name) {
  return room[name] ?? '#444';
}
