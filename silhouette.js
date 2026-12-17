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

const navy='#30355c',blue='#3758aa',teal='#45968f',leaf='#6fbf92',mint='#9ceba7';
const sand='#ede2c4',clay='#8e8070',soil='#503f45',pink='#f7d3f8';
const forestInks={
  sky:blue,cloud:blue,far:teal,vista:leaf,mid:leaf,side:teal,
  surface:sand,rim:clay,disc:soil,arch:teal,edge:teal,umbrella:pink,
  appleTree:leaf,umbrellaPine:teal,fern:mint,lily:mint,leaf:mint,
  birdhouse:sand,fallenLog:teal,ringStump:leaf,hollowTrunk:teal,mossStone:mint
};

export function worldInk(id) {
  const name = id.split('.')[1];
  if(id.startsWith('forest.')){
    if(name.startsWith('pose'))return pink;
    if(name.startsWith('person-'))return navy;
    if(name.startsWith('verge-'))return leaf;
    return forestInks[name]??mint;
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
