import * as THREE from 'three';

function gardenRandom() {
  let seed = 35677;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function gardenRoad(paint, width, height) {
  const random = gardenRandom();
  const lane = width / 3, row = height / 20;
  const stones = ['#326746', '#376f4a', '#3e7550', '#38684d', '#346b50'];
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

  const clouds = [];
  for (let i = 0; i < 9; i++) {
    const x = -177 + i*45 + random()*20;
    const y = 28 + random()*49;
    const cloud = sprite(haze, i%2 ? '#547795' : '#3f5a83', .19, x,y,-235,66+random()*76,5+random()*7);
    clouds.push({cloud,x,phase:random()*9});
  }

  // Two overlapping forest silhouettes shape the horizon behind the conservatory.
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
  }

  root.add(makeConservatory());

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

  return {
    root,
    update(time, distance, wideMenu) {
      moonSprite.position.x = wideMenu ? 39 : 4;
      for (const {cloud,x,phase} of clouds) cloud.position.x = x + Math.sin(time*.048 + phase)*10;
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

function makeConservatory() {
  const house = new THREE.Group();
  house.position.set(-20,0,-82);
  house.rotation.y = .32;
  const bars = new THREE.MeshBasicMaterial({color:'#385c64'});
  const stone = new THREE.MeshBasicMaterial({color:'#16313c'});
  const pane = new THREE.MeshBasicMaterial({color:'#316b71',transparent:true,opacity:.44,side:THREE.DoubleSide});
  const light = new THREE.MeshBasicMaterial({color:'#b6bd76'});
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
  addBox(light,-3.4,3.8,5.1,1.16,1.46,.05);
  addBox(light,4.3,4.06,5.1,1.5,.88,.05);
  for (const [material, matrices] of instances) {
    const batch = new THREE.InstancedMesh(box,material,matrices.length);
    matrices.forEach((matrix,i) => batch.setMatrixAt(i,matrix));
    house.add(batch);
  }
  return house;
}
