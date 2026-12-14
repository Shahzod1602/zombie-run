import * as THREE from 'three';

function gardenRandom() {
  let seed = 35677;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function gardenRoad(paint, width, height, daylight) {
  if (daylight) {
    grassPath(paint,width,height);
    return;
  }
  const random = gardenRandom();
  const lane = width / 3, row = height / 20;
  const stones = ['#326746','#376f4a','#3e7550','#38684d','#346b50'];
  paint.fillStyle = '#274937';
  paint.fillRect(0, 0, width, height);
  for (let z = 0; z < 20; z++) {
    for (let x = 0; x < 3; x++) {
      const left = x * lane + 2, top = z * row + 2;
      const gradient = paint.createLinearGradient(left, top, left + lane * .6, top + row);
      gradient.addColorStop(0, stones[Math.floor(random() * stones.length)]);
      gradient.addColorStop(1, '#315d46');
      paint.fillStyle = gradient;
      paint.beginPath();
      paint.roundRect(left, top, lane - 4, row - 4, 6);
      paint.fill();
      paint.strokeStyle = 'rgba(176,231,181,.18)';
      paint.beginPath();
      paint.moveTo(left + 9, top + 3);
      paint.lineTo(left + lane - 12, top + 3);
      paint.stroke();
      for (let i = 0; i < 95; i++) {
        paint.fillStyle = i % 3 ? 'rgba(10,38,27,.19)' : 'rgba(158,210,146,.28)';
        const size = 1 + random() * 3;
        paint.fillRect(left + 4 + random() * (lane - 12), top + 5 + random() * (row - 15), size, size * .6);
      }
    }
  }
  for (const x of [0, width - 11]) {
    paint.fillStyle = 'rgba(22,57,38,.46)';
    paint.fillRect(x, 0, 11, height);
    for (let i = 0; i < 170; i++) {
      paint.fillStyle = i % 2 ? '#62874d' : '#416d44';
      paint.fillRect(x + random() * 10, random() * height, 1.5 + random() * 3, 2 + random() * 5);
    }
  }
}

function grassPath(paint, width, height) {
  const random = gardenRandom();
  const lane = width/3;
  const mowing = paint.createLinearGradient(0,0,width,0);
  for (const [stop,color] of [[0,'#4d7b38'],[.17,'#73a94c'],[.325,'#679843'],[.34,'#5f9142'],[.50,'#6fa54a'],[.66,'#619344'],[.672,'#6a9d45'],[.83,'#74a94b'],[1,'#4d7b38']]) {
    mowing.addColorStop(stop,color);
  }
  paint.fillStyle = mowing;
  paint.fillRect(0,0,width,height);

  for (let i=0; i<105; i++) {
    const x=random()*width, y=random()*height, radius=14+random()*45;
    for (const offset of [-height,0,height]) {
      const center = y+offset;
      if (center+radius < 0 || center-radius > height) continue;
      const patch = paint.createRadialGradient(x,center,0,x,center,radius);
      patch.addColorStop(0,i%3 ? 'rgba(151,191,76,.26)' : 'rgba(42,92,37,.23)');
      patch.addColorStop(1,'rgba(108,168,72,0)');
      paint.fillStyle = patch;
      paint.fillRect(x-radius,center-radius,radius*2,radius*2);
    }
  }

  // Thousands of short blades give the close-up lawn texture without 3D geometry.
  const bladeColors = ['rgba(54,108,40,.54)','rgba(150,195,78,.55)','rgba(92,148,52,.64)'];
  for (const color of bladeColors) {
    paint.beginPath();
    paint.strokeStyle = color;
    paint.lineWidth = 1.45;
    for (let i=0; i<1950; i++) {
      const x=random()*width, y=random()*height;
      const length=2+random()*6, lean=(random()-.43)*7;
      paint.moveTo(x,y);
      paint.quadraticCurveTo(x+lean*.32,y-length*.65,x+lean,y-length);
      if (y<length) {
        paint.moveTo(x,y+height);
        paint.quadraticCurveTo(x+lean*.32,y+height-length*.65,x+lean,y+height-length);
      }
    }
    paint.stroke();
  }

  // Sparse clover by the lower-traffic edges leaves the lanes easy to read.
  for (let i=0; i<78; i++) {
    const x=i%2 ? random()*lane*.22 : width-random()*lane*.22;
    const y=6+random()*(height-12), radius=2+random()*2.5;
    paint.fillStyle = i%3 ? '#518a43' : '#88ad55';
    paint.beginPath();
    for (let leaf=0; leaf<3; leaf++) {
      const angle=leaf*2*Math.PI/3;
      const cx=x+Math.cos(angle)*radius, cy=y+Math.sin(angle)*radius;
      paint.moveTo(cx+radius,cy);
      paint.arc(cx,cy,radius,0,2*Math.PI);
    }
    paint.fill();
  }
}

export function makeGardenBackdrop(canvasTex) {
  const root = new THREE.Group();
  const random = gardenRandom();
  const surface = color => new THREE.MeshBasicMaterial({color, fog:false});
  const haze = canvasTex(256, 128, (g, w, h) => {
    g.scale(1, h / w);
    const gradient = g.createRadialGradient(w/2,w/2,0,w/2,w/2,w/2);
    gradient.addColorStop(0, 'rgba(255,255,255,.9)');
    gradient.addColorStop(.45, 'rgba(255,255,255,.38)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, w, w);
  });
  function sprite(map, color, opacity, x, y, z, width, height) {
    const material = new THREE.SpriteMaterial({map,color,opacity,transparent:true,depthWrite:false,fog:false});
    const cloud = new THREE.Sprite(material);
    cloud.position.set(x,y,z);
    cloud.scale.set(width,height,1);
    root.add(cloud);
    return cloud;
  }
  const moon = canvasTex(512,512, (g,w) => {
    const center = w/2;
    const halo = g.createRadialGradient(center, center, 45, center, center, 236);
    halo.addColorStop(0,'rgba(156,217,246,.44)');
    halo.addColorStop(.29,'rgba(133,185,236,.25)');
    halo.addColorStop(1,'rgba(106,147,230,0)');
    g.fillStyle = halo;
    g.fillRect(0,0,w,w);
    g.save();
    g.beginPath();
    g.arc(center,center,97,0,Math.PI*2);
    g.clip();
    const light = g.createLinearGradient(200,180,338,355);
    light.addColorStop(0,'#fff8da');
    light.addColorStop(.5,'#d7eff0');
    light.addColorStop(1,'#91cadc');
    g.fillStyle = light;
    g.fillRect(150,150,215,215);
    for (let i = 0; i < 55; i++) {
      const x = 180 + random()*146, y = 180 + random()*145, r = 3 + random()**2*28;
      const crater = g.createRadialGradient(x,y,r*.08,x,y,r);
      crater.addColorStop(0,'rgba(60,101,145,.22)');
      crater.addColorStop(1,'rgba(60,101,145,0)');
      g.fillStyle = crater;
      g.fillRect(x-r,y-r,r*2,r*2);
    }
    g.restore();
  });
  const moonSprite = sprite(moon,'#ffffff',1,4,31,-150,83,83);
  const sun = canvasTex(256,256,(g,w) => {
    const center = w/2;
    const halo = g.createRadialGradient(center,center,25,center,center,center);
    halo.addColorStop(0,'rgba(255,249,206,.85)');
    halo.addColorStop(.42,'rgba(255,241,176,.34)');
    halo.addColorStop(1,'rgba(255,246,214,0)');
    g.fillStyle = halo;
    g.fillRect(0,0,w,w);
    g.fillStyle = '#fff7d6';
    g.beginPath();
    g.arc(center,center,37,0,Math.PI*2);
    g.fill();
  });
  const sunSprite = sprite(sun,'#ffffff',1,23,34,-170,94,94);
  const puff = canvasTex(384,128,(g,w,h) => {
    for (const [x,y,rx,ry] of [[.27,.60,.24,.25],[.40,.47,.24,.38],[.57,.43,.25,.42],[.72,.56,.24,.27]]) {
      g.save();
      g.translate(x*w,y*h);
      g.scale(rx*w,ry*h);
      const gradient = g.createRadialGradient(0,0,.08,0,0,1);
      gradient.addColorStop(0,'rgba(255,255,255,.93)');
      gradient.addColorStop(.54,'rgba(250,252,242,.75)');
      gradient.addColorStop(1,'rgba(234,244,244,0)');
      g.fillStyle = gradient;
      g.fillRect(-1,-1,2,2);
      g.restore();
    }
  });

  const clouds = [];
  for (let i = 0; i < 9; i++) {
    const x = -177 + i*45 + random()*20;
    const y = 28 + random()*49;
    const cloud = sprite(haze, i%2 ? '#547795' : '#3f5a83', .19, x,y,-235,66+random()*76,5+random()*7);
    clouds.push({cloud,x,phase:random()*9});
  }

  // Two overlapping forest silhouettes shape the horizon behind the conservatory.
  const hills = [];
  for (const [depth, height, color] of [[-205,18,'#203751'],[-146,10,'#152c3c']]) {
    const ridge = new THREE.Shape();
    ridge.moveTo(-350,-12);
    for (let x = -350; x <= 350; x += 2) {
      const hill = height*(.65 + .34*Math.sin(x*.021 + 1.3)) + 2.1*Math.sin(x*.055);
      ridge.lineTo(x,hill);
      if (random() < .23) {
        const crown = 1.5+random()*4;
        ridge.quadraticCurveTo(x+.35,hill+crown,x+1,hill+crown);
        ridge.quadraticCurveTo(x+1.65,hill+crown,x+2,hill);
      }
    }
    ridge.lineTo(350,-12);
    ridge.closePath();
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(ridge),surface(color));
    mesh.position.z = depth;
    root.add(mesh);
    hills.push(mesh.material);
  }

  const conservatory = makeConservatory();
  const cottage = makeCottage();
  root.add(conservatory.root,cottage.root);
  const foundationShade = new THREE.MeshBasicMaterial({
    map:haze,color:'#233624',opacity:.36,transparent:true,depthWrite:false,
  });
  const footprint = new THREE.PlaneGeometry(2,2);
  for (const [building,width,depth] of [[conservatory.root,12,8],[cottage.root,8,6]]) {
    const shade = new THREE.Mesh(footprint,foundationShade);
    shade.rotation.x = -Math.PI/2;
    shade.position.set(building.position.x+.9,.036,building.position.z-1);
    shade.scale.set(width,depth,1);
    root.add(shade);
  }

  const mist = [];
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? -1 : 1;
    const x = side * (8 + random()*15);
    const z = -33 - i*13.5;
    const cloud = sprite(haze,i%3 ? '#81c7bd' : '#9c9fda',.18,x,.65+random()*2,z,17+random()*23,3+random()*3);
    mist.push({cloud,x,phase:random()*9});
  }
  const count = 56;
  const dust = Array.from({length:count}, () => ({
    x:(random() < .5 ? -1 : 1) * (5.85 + random()*8.5),
    y:.55+random()*3.3, z:random()*121, phase:random()*Math.PI*2,
  }));
  const position = new THREE.Float32BufferAttribute(new Float32Array(count*3),3);
  const intensity = new THREE.Float32BufferAttribute(new Float32Array(count),1);
  position.setUsage(THREE.DynamicDrawUsage);
  intensity.setUsage(THREE.DynamicDrawUsage);
  const fireflies = new THREE.BufferGeometry();
  fireflies.setAttribute('position',position);
  fireflies.setAttribute('intensity',intensity);
  const glow = new THREE.ShaderMaterial({
    transparent:true,
    depthWrite:false,
    blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute float intensity;
      varying float light;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(205. / max(8., -eye.z), 2., 18.);
        light = intensity * (1. - smoothstep(22., 111., -eye.z));
      }
    `,
    fragmentShader:`
      varying float light;
      void main() {
        vec2 point = gl_PointCoord - .5;
        float radius = length(point);
        float halo = max(0., exp(-radius*10.) - .01);
        float core = 1. - smoothstep(.055,.17,radius);
        gl_FragColor = vec4(mix(vec3(.40,.80,.23),vec3(1.,.99,.58),core),light*(halo*.72+core*.64));
      }
    `,
  });
  const points = new THREE.Points(fireflies,glow);
  points.frustumCulled = false;
  root.add(points);

  let daylight = false;
  return {
    root,
    setDaylight(isDay) {
      daylight = isDay;
      moonSprite.visible = !daylight;
      sunSprite.visible = daylight;
      points.visible = !daylight;
      clouds.forEach(({cloud},i) => {
        cloud.material.map = daylight ? puff : haze;
        cloud.material.color.set(daylight ? '#fff9ee' : (i%2 ? '#547795' : '#3f5a83'));
        cloud.material.opacity = daylight ? .76 : .19;
        cloud.scale.y = daylight ? 21 : 6;
      });
      hills[0].color.set(daylight ? '#92ba93' : '#203751');
      hills[1].color.set(daylight ? '#779e73' : '#152c3c');
      for (const {cloud} of mist) cloud.visible = !daylight;
      conservatory.setDaylight(daylight);
      cottage.setDaylight(daylight);
    },
    update(time, distance, wideMenu) {
      moonSprite.position.x = wideMenu ? 39 : 4;
      sunSprite.position.x = wideMenu ? 39 : 11;
      for (const {cloud,x,phase} of clouds) cloud.position.x = x + Math.sin(time*.048 + phase)*10;
      if (daylight) return;
      for (const {cloud,x,phase} of mist) cloud.position.x = x + Math.sin(time*.26 + phase)*3.5;
      for (let i = 0; i < count; i++) {
        const {x,y,z,phase} = dust[i];
        const ahead = (z - distance % 121 + 121) % 121 - 8;
        position.setXYZ(i,x+Math.sin(time*.78+phase)*.7,y+Math.cos(time*1.2+phase)*.36,-ahead);
        intensity.setX(i,.22+.69*(.5+.5*Math.sin(time*2.1+phase))**2);
      }
      position.needsUpdate = intensity.needsUpdate = true;
    },
  };
}

function boxBatches(parent) {
  const box = new THREE.BoxGeometry();
  const instances = new Map();
  function addBox(material,x,y,z,w,h,d,angle=0) {
    const part = new THREE.Object3D();
    part.position.set(x,y,z);
    part.scale.set(w,h,d);
    part.rotation.z = angle;
    part.updateMatrix();
    if (!instances.has(material)) instances.set(material,[]);
    instances.get(material).push(part.matrix);
  }
  function finish() {
    for (const [material, matrices] of instances) {
      const batch = new THREE.InstancedMesh(box,material,matrices.length);
      matrices.forEach((matrix,i) => batch.setMatrixAt(i,matrix));
      parent.add(batch);
    }
  }
  return {addBox,finish};
}

function makeConservatory() {
  const house = new THREE.Group();
  house.position.set(-20,0,-82);
  house.rotation.y = .32;
  const bars = new THREE.MeshBasicMaterial({color:'#385c64'});
  const stone = new THREE.MeshBasicMaterial({color:'#16313c'});
  const pane = new THREE.MeshBasicMaterial({color:'#316b71',transparent:true,opacity:.44,side:THREE.DoubleSide});
  const light = new THREE.MeshBasicMaterial({color:'#b6bd76'});
  const {addBox,finish} = boxBatches(house);
  addBox(stone,0,.85,0,15,1.7,11);
  addBox(pane,0,4,0,14,6,10);
  addBox(stone,0,6.9,0,15.1,.38,10.8);
  const roof = new THREE.Shape();
  roof.moveTo(-7.4,7);
  roof.lineTo(0,11);
  roof.lineTo(7.4,7);
  roof.closePath();
  const roofPanel = new THREE.Mesh(new THREE.ExtrudeGeometry(roof,{depth:10,bevelEnabled:false}),pane);
  roofPanel.position.z = -5;
  house.add(roofPanel);
  for (const side of [-1,1]) {
    for (let i = -3; i <= 3; i++) addBox(bars,i*2.28,4.1,side*5.04,.11,5.75,.15);
    for (let i = -2; i <= 2; i++) addBox(bars,side*7.02,4.1,i*2.45,.14,5.75,.12);
    addBox(bars,0,4.65,side*5.04,14.3,.13,.15);
    addBox(bars,side*7.02,4.65,0,.15,.13,10.1);
  }
  for (const z of [-5, -2.5, 0, 2.5, 5]) {
    for (const side of [-1,1]) {
      addBox(bars,side*3.7,9,z,8.45,.15,.14,-side*Math.atan2(4,7.4));
    }
  }
  addBox(bars,0,11,0,.18,.15,10.4);
  addBox(light,-3.4,3.8,4.98,1.16,1.46,.05);
  addBox(light,4.3,4.06,4.98,1.5,.88,.05);
  addBox(bars,0,2.5,5.08,2.1,3.7,.23);
  addBox(pane,0,2.7,5.21,1.72,2.57,.07);
  addBox(stone,0,.32,5.75,3.1,.64,1.4);
  const planters = new THREE.MeshBasicMaterial({color:'#597953'});
  for (const x of [-5.5,-3.4,3.4,5.5]) {
    addBox(stone,x,.77,5.85,1.6,1.54,1.2);
    addBox(planters,x,1.46,5.85,1.67,.48,1.3);
  }
  finish();
  return {
    root:house,
    setDaylight(daylight) {
      bars.color.set(daylight ? '#dfddaa' : '#385c64');
      stone.color.set(daylight ? '#8d9177' : '#16313c');
      pane.color.set(daylight ? '#77b9b5' : '#316b71');
      light.color.set(daylight ? '#7fafa3' : '#ffd886');
    },
  };
}

function makeCottage() {
  const root = new THREE.Group();
  root.position.set(16,0,-46);
  root.rotation.y = -.41;
  const plaster = new THREE.MeshStandardMaterial({roughness:1});
  const tiles = new THREE.MeshStandardMaterial({roughness:.83});
  const trim = new THREE.MeshStandardMaterial({roughness:1});
  const stone = new THREE.MeshStandardMaterial({color:'#78796a',roughness:1});
  const wood = new THREE.MeshStandardMaterial({roughness:1});
  const glass = new THREE.MeshBasicMaterial();
  const {addBox,finish} = boxBatches(root);
  addBox(stone,0,.37,0,9.15,.74,7.25);
  addBox(plaster,0,2.51,0,8.9,3.6,7);
  const gable = new THREE.Shape();
  gable.moveTo(-4.45,4.29);
  gable.lineTo(0,6.66);
  gable.lineTo(4.45,4.29);
  gable.closePath();
  const roofEnd = new THREE.Mesh(new THREE.ExtrudeGeometry(gable,{depth:7,bevelEnabled:false}),plaster);
  roofEnd.position.z = -3.5;
  root.add(roofEnd);
  for (const side of [-1,1]) {
    const slope = -side*Math.atan2(2.5,4.65);
    addBox(tiles,side*2.36,5.52,0,5.46,.24,7.78,slope);
    for (let i=1;i<6;i++) {
      const x = i*.78;
      addBox(trim,side*x,6.92-x*.54,0,.058,.12,7.82,slope);
    }
    addBox(wood,side*4.32,2.46,3.52,.21,3.48,.16);
    addBox(wood,side*2.57,2.84,3.55,1.58,1.75,.22);
    addBox(glass,side*2.57,2.84,3.68,1.19,1.34,.055);
    addBox(trim,side*2.57,2.84,3.73,.085,1.39,.06);
    addBox(trim,side*2.57,2.84,3.73,1.23,.085,.06);
    addBox(tiles,side*2.57,1.85,3.75,1.7,.33,.48);
  }
  addBox(trim,0,6.82,0,.23,.19,7.88);
  addBox(tiles,2.5,6.26,-.85,.84,2.25,.83);
  addBox(trim,2.5,7.35,-.85,1.06,.22,1.05);
  addBox(wood,0,1.96,3.56,1.7,2.58,.25);
  addBox(trim,0,3.23,3.74,2.15,.2,.36);
  addBox(stone,0,.44,3.94,2.64,.39,.96);
  addBox(stone,0,.19,4.38,3.18,.29,1.06);
  addBox(trim,0,5.33,3.55,1.03,1,.16);
  addBox(glass,0,5.33,3.67,.75,.72,.09);
  for (const side of [-1,1]) {
    addBox(wood,side*3.8,.68,5.15,3.05,.12,.12);
    addBox(wood,side*3.8,1.14,5.15,3.05,.12,.12);
    for (let i=0;i<6;i++) addBox(trim,side*(2.37+i*.58),.73,5.15,.13,1.46,.17);
  }
  finish();
  return {
    root,
    setDaylight(daylight) {
      plaster.color.set(daylight ? '#eee0b8' : '#53717a');
      tiles.color.set(daylight ? '#bd694f' : '#31475c');
      trim.color.set(daylight ? '#f2d8aa' : '#6e8490');
      wood.color.set(daylight ? '#557c74' : '#284758');
      glass.color.set(daylight ? '#88bfd0' : '#ffd18a');
    },
  };
}
