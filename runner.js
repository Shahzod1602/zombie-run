import * as T from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';

// The Tripo export is a single posed mesh. Work in units of character height,
// facing local +Z, with the origin under the hips.
export async function loadRunner(id = 'bek') {
  const football = id === 'football';
  const {scene} = await new GLTFLoader().loadAsync(new URL(football ? './assets/football.glb' : './assets/zombie.glb', import.meta.url).href);
  const {geometry, material} = scene.children[0];
  if (football) geometry.translate(0,0,.13);
  else geometry.rotateY(.78).translate(0, 0, .15);
  const bones = [];
  function joint(parent, x, y, z) {
    const b = new T.Bone();
    b.position.set(x,y,z);
    parent?.add(b);
    bones.push(b);
    return b;
  }
  const spine = joint(null,0,0,0);
  const limbs = [-1,1].map(side => {
    const hip = joint(spine,side*.12,.40,0);
    const knee = joint(hip,side*.03,-.18,football ? .065 : 0);
    const arm = joint(spine,side*.14,.64,.14);
    return {hip,knee,arm};
  });
  const neck = joint(spine,0,.7,.22);
  const pos = geometry.attributes.position;
  const indices = new T.Uint16BufferAttribute(new Uint16Array(pos.count*4),4);
  const weights = new T.Float32BufferAttribute(new Float32Array(pos.count*4),4);
  const smooth = T.MathUtils.smoothstep;
  for (let i=0; i<pos.count; i++) {
    const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
    if (football) {
      // Keep the shoulder pads rigid. The gloves sit forward of the hips.
      const side = x < 0 ? 1 : 4;
      const arm = smooth(y,.34,.395)*(1-smooth(y,.50,.59)) *
        Math.max(smooth(Math.abs(x),.16,.21),smooth(z,.21,.27));
      const leg = (1-arm)*(1-smooth(y,.30,.44))*smooth(Math.abs(x),.005,.08);
      const shin = leg*(1-smooth(y,.18,.28));
      indices.setXYZW(i,0,side,side+1,side+2);
      weights.setXYZW(i,1-leg-arm,leg-shin,shin,arm);
      continue;
    }
    // The left shoe extends across the centreline in the exported pose.
    const side = x < .037*(1-smooth(y,.12,.22)) ? 1 : 4;
    // Hands hang in front of the knees. Blend the sleeves into the shoulders.
    const arm = smooth(z,.05,.10) * smooth(y,.135,.16) *
      (1-smooth(y,.48,.65)) * (1-smooth(y,.31,.42)*(1-smooth(Math.abs(x),.08,.15)));
    const leg = (1-arm)*(1-smooth(y,.32,.46))*(1-smooth(y,.30,.37)*(1-smooth(Math.abs(x),0,.08)));
    const shin = leg*(1-smooth(y,.17,.28));
    const head = smooth(y,.65,.81)*smooth(z,.10,.23);
    indices.setXYZW(i,0,side,side+1,head>0 ? bones.indexOf(neck) : x < -.075 ? 3 : 6);
    weights.setXYZW(i,1-leg-arm-head,leg-shin,shin,arm+head);
  }
  geometry.setAttribute('skinIndex',indices);
  geometry.setAttribute('skinWeight',weights);
  const mesh = new T.SkinnedMesh(geometry,material);
  mesh.add(spine);
  mesh.bind(new T.Skeleton(bones));
  mesh.frustumCulled = false;
  material.emissiveMap = material.map;
  material.emissive.setScalar(.65);
  const tint = football ? jerseyTint(material, 1) : jacketTint(material);
  const root = new T.Group();
  root.add(mesh);
  root.rotation.y = Math.PI;
  root.scale.set(football ? 3.36 : 3.8, 3.8, 3.8);
  function pose(state, shirt) {
    const glide = slideBlend(state);
    tint.set(shirt);
    const {run,slide,y,mode,deadT} = state;
    const dying = mode === 'dying' || mode === 'over';
    const sliding = !dying && slide>0, air = y>.05;
    const stride = Math.sin(run);
    for (const [i,{hip,knee,arm}] of limbs.entries()) {
      const phase = i ? 1 : -1;
      hip.rotation.x = sliding || dying ? 0 : air ? (i ? -.88 : .25) : -.56*stride*phase;
      knee.rotation.x = sliding || dying ? 0 : air ? .68 : .62*Math.max(0,phase*Math.cos(run));
      if (football) {
        arm.rotation.x = sliding || dying ? 0 : .12*stride*phase;
        continue;
      }
      arm.rotation.x = sliding ? -.85 : dying ? 0 : -.28+.28*phase*stride;
    }
    if (football) {
      const lean = sliding ? -1.53*glide : dying ? -Math.min(1.4,deadT*5) : 0;
      mesh.rotation.x = lean;
      mesh.rotation.y = lean ? 0 : .09*stride;
      mesh.scale.z = 1-.1*glide;
      mesh.position.y = sliding ? .13*glide : dying ? .13 : air ? 0 : .04*Math.abs(stride);
      mesh.position.z = sliding ? .48*glide : dying ? .48 : 0;
      return;
    }
    neck.rotation.y = .07*stride;
    mesh.rotation.x = sliding ? 1.18*glide : dying ? Math.min(1.28,deadT*5) : 0;
    mesh.position.y = sliding ? .20*glide : dying ? .24*Math.sin(mesh.rotation.x) : air ? 0 : .025*Math.abs(stride);
    mesh.position.z = -.52*glide;
  }
  return {root,pose};
}

// The athlete is already mid-stride. Use the original hip, knee and shoe
// positions as the bind pose, then offset each joint into its running cycle.
export async function loadAthlete() {
  const {scene} = await new GLTFLoader().loadAsync(new URL('./assets/athlete.glb', import.meta.url).href);
  const {geometry, material} = scene.children[0];
  geometry.rotateY(1.3);
  const pelvis = new T.Bone();
  const bones = [pelvis];
  function joint(parent, x, y, z) {
    const bone = new T.Bone();
    bone.position.set(x,y,z);
    parent.add(bone);
    bones.push(bone);
    return bone;
  }
  const front = joint(pelvis,.05,.27,-.16);
  const knee = joint(front,-.02,0,.11);
  const shoe = joint(knee,-.07,-.125,.02);
  const back = joint(pelvis,-.04,.265,-.226);
  const calf = joint(back,0,-.105,-.03);
  const heel = joint(calf,.02,-.075,-.064);
  front.rotation.order = back.rotation.order = 'ZXY';
  const arm = joint(pelvis,.11,.49,-.23);
  const pos = geometry.attributes.position;
  const ids = new T.Uint16BufferAttribute(new Uint16Array(pos.count*4),4);
  const weights = new T.Float32BufferAttribute(new Float32Array(pos.count*4),4);
  const smooth = T.MathUtils.smoothstep;
  for (let i=0; i<pos.count; i++) {
    const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
    if (x>.11 && y>.25) {
      const w=smooth(x,.11,.16)*(1-smooth(y,.46,.5));
      ids.setXYZW(i,0,7,0,0);
      weights.setXYZW(i,1-w,w,0,0);
      continue;
    }
    const raised = z>-.155;
    const leg = (1-smooth(y,.21,.325)) * (raised ? smooth(z,-.155,-.085) : 1-smooth(z,-.23,-.155));
    const shin = leg*(1-smooth(y,raised ? .22 : .135,raised ? .282 : .18));
    const foot = shin*(raised ? Math.max(smooth(z,-.012,.018),1-smooth(y,.145,.19)) : 1-smooth(y,.08,.117));
    const index = raised ? 1 : 4;
    ids.setXYZW(i,0,index,index+1,index+2);
    weights.setXYZW(i,1-leg,leg-shin,shin-foot,foot);
  }
  geometry.setAttribute('skinIndex',ids);
  geometry.setAttribute('skinWeight',weights);
  const mesh = new T.SkinnedMesh(geometry,material);
  mesh.add(pelvis);
  mesh.bind(new T.Skeleton(bones));
  front.rotation.z = .36;
  back.rotation.z = -.27;
  mesh.frustumCulled=false;
  material.emissiveMap=material.map;
  material.emissive.setScalar(.65);
  const jersey = jerseyTint(material, .49);
  const root = new T.Group();
  root.rotation.y = Math.PI;
  root.scale.setScalar(5);
  root.add(mesh);
  function pose(state, shirt) {
    const glide = slideBlend(state);
    jersey.set(shirt);
    const down = state.mode==='dying' || state.mode==='over';
    const slide = !down && state.slide>0;
    const jump = state.y>.05;
    const t=state.run, swing=slide || down ? 0 : jump ? 1 : Math.sin(t);
    const bend = slide || down || jump ? 0 : Math.cos(t);
    front.rotation.x = 1.24-.63*swing;
    knee.rotation.x = -1.05+.68*Math.max(0,bend);
    shoe.rotation.x = -.81;
    back.rotation.x = -.23+.57*swing;
    calf.rotation.x = -.35+.66*Math.max(0,-bend);
    heel.rotation.x = .74;
    arm.rotation.x = -.48+.39*swing;
    const lean = slide ? -1.44*glide : down ? -Math.min(1.42,state.deadT*5) : 0;
    mesh.rotation.x = lean;
    mesh.scale.z = down ? .36 : 1-.64*glide;
    mesh.position.y = slide ? .036+.095*glide : down ? .131 : .036+.005*Math.abs(swing);
    mesh.position.z = down ? .36 : .17+.19*glide;
  }
  return {root,pose};
}

function jerseyTint(material, top) {
  const jersey = new T.Color();
  material.onBeforeCompile = shader => {
    shader.uniforms.top = {value:top};
    shader.uniforms.jersey = {value:jersey};
    shader.vertexShader = 'varying float height;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nheight=position.y;');
    shader.fragmentShader = 'varying float height; uniform float top; uniform vec3 jersey;\n'+shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', `vec3 c = diffuseColor.rgb;
      float red = smoothstep(.025,.18,c.r-max(c.g,c.b))*(1.-smoothstep(top,top+.05,height));
      diffuseColor.rgb = mix(c,jersey*(.18+c.r),red);
      totalEmissiveRadiance = diffuseColor.rgb*.65;`);
  };
  return jersey;
}

function jacketTint(material) {
  // Tint only the brown jacket, leaving the face, trousers and shoes intact.
  const tint = new T.Color();
  material.onBeforeCompile = shader => {
    shader.uniforms.jacket = {value:tint};
    shader.vertexShader = 'varying float restY;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrestY=position.y;');
    shader.fragmentShader = 'uniform vec3 jacket; varying float restY;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 c = diffuseColor.rgb;
      float mask = smoothstep(.32,.43,restY)*(1.-smoothstep(.72,.8,restY))*smoothstep(.0005,.006,c.r-c.b)*smoothstep(.0001,.003,c.r-c.g);
      vec3 cloth = mix(c,jacket*min(1.,.16+2.5*c.r),mask);
      diffuseColor.rgb=cloth;
      totalEmissiveRadiance=cloth*.65;`);
  };
  return tint;
}

// Ease into and out of the slide without changing collision timing.
function slideBlend(state) {
  return T.MathUtils.smoothstep(Math.min(state.slide, state.slideDuration-state.slide), 0, .085);
}
