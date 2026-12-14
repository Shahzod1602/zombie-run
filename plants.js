import * as T from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

// Each moving part shares a single vertex-coloured mesh across all lanes.
export function plantModels(shadow, glow) {
  const ball = new T.SphereGeometry(1, 20, 14);
  const cone = new T.ConeGeometry(1, 1, 12);
  const ring = new T.TorusGeometry(.47, .115, 12, 32);
  const paint = new T.MeshPhongMaterial({vertexColors:true, shininess:34, specular:0x383247, emissive:0xffffff, emissiveMap:null});
  paint.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb * 0.32;');
  };
  const ink=0x241330, white=0xfffbe3, leaf=0x66ce23, dark=0x24863a;
  const cache=new Map();
  function part(key, sculpt) {
    if (!cache.has(key)) {
      const pieces=[];
      function add(color,x,y,z,w,h=w,d=w,tilt=0,shape=ball,pitch=0) {
        const geo=shape.clone().scale(w,h,d).rotateX(pitch).rotateZ(tilt).translate(x,y,z);
        const colors=new T.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3);
        const c=new T.Color(color);
        for(let i=0;i<colors.count;i++) colors.setXYZ(i,c.r,c.g,c.b);
        geo.setAttribute('color',colors);
        pieces.push(geo);
      }
      sculpt(add);
      cache.set(key,mergeGeometries(pieces));
    }
    return new T.Mesh(cache.get(key),paint);
  }
  function eyes(add,x,y,z,r,angry=true) {
    for(const s of [-1,1]){
      const a=x+s*r*1.26;
      add(white,a,y,z,r,r*1.16,r*.6);
      add(ink,a-s*r*.25,y,z+r*.5,r*.48,r*.72,r*.22);
      add(white,a-s*r*.25-r*.13,y+r*.32,z+r*.71,r*.16);
      if(angry) add(ink,a,y+r*.91,z+r*.5,r*1.32,r*.25,r*.21,s*.42);
    }
  }
  function base(){
    const root=new T.Group();
    root.add(shadow(1.55),part('leaves',add=>{
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        add(i%2?leaf:dark,.69*Math.cos(a),.21,.54*Math.sin(a),.58,.19,.39,.26*Math.cos(a));
      }
      add(dark,0,.98,0,.21,1,.21);
      for(const s of [-1,1]) add(leaf,s*.42,.79,0,.53,.18,.27,s*.59);
    }));
    return root;
  }
  function shooter(ice){
    const root=base(), main=ice?0x40defc:0xa8ec29, rim=ice?0xbaffff:0xd6ff51;
    const head=part(ice?'snow':'pea',add=>{
      add(main,0,0,0,.96,.91,.86);
      for(const s of [-1,1]){
        if(ice) for(let i=0;i<3;i++) add(i%2?rim:0x62baff,s*.88,.52-i*.45,-.25,.29,.95,.25,-s*(.83+i*.56),cone);
        else add(dark,s*.32,.81,-.12,.24,.49,.17,-s*.74);
        add(rim,s*.67,-.16,.56,.16,.09,.08);
      }
      eyes(add,0,.33,.76,.22);
      add(main,0,-.22,.96,.44,.39,.53);
      add(rim,0,-.22,1.38,1,.91,1,0,ring);
      add(ink,0,-.22,1.39,.39,.35,.06);
      add(ice?0x1895d4:0x498928,0,-.32,1.444,.25,.14,.02);
    });
    root.add(head);
    const plant = new T.Group();
    (ice ? icePeaModel : peaModel).then(mesh => {
      if (!mesh) return;
      const model = mesh.clone();
      // The two mouths are offset from the stem by different amounts.
      model.rotation.y = ice ? -1.16 : -1.19;
      model.position.x = ice ? -.36 : -.33;
      plant.add(model);
      root.clear().add(shadow(1.4), plant);
    });
    root.userData.animate=(o,t)=>{
      const recoil=Math.max(0,o.puff||0);
      if (plant.children.length) {
        const kick = Math.sin(recoil * Math.PI * 4);
        plant.scale.set(1 + kick * .04, 1 + .016*Math.sin(t*4) - kick*.04, 1 - kick*.08);
        plant.rotation.x = -.065 * kick;
        return;
      }
      head.position.set(.08*Math.sin(t*2),1.96+.06*Math.sin(t*4),-recoil);
      head.scale.set(1+recoil,1+recoil*.4,1-recoil);
      head.rotation.x=.19+recoil;
    };
    return root;
  }
  function chomper(){
    const root=base();
    for(const s of [-1,1]){
      const jaw=part('jaw'+s,add=>{
        add(0x982adb,0,s*.24,0,1.04,.57,.94);
        add(0x9eef39,0,0,.04,1.09,.16,1);
        add(0x410f49,0,-s*.06,.05,.96,.13,.91);
        for(let i=-4;i<=4;i++){
          const a=i*.32;
          add(white,.91*Math.sin(a),-s*.23,.89*Math.cos(a),.128,.43,.14,s>0?Math.PI:0,cone);
        }
        if(s>0){
          eyes(add,0,.49,.74,.19);
          for(const d of [-1,1]) for(let i=0;i<3;i++) add(0xf494ff,d*(.59+i*.16),.43-i*.09,.54-i*.16,.094);
        }else add(0xff488d,0,.21,.42,.48,.11,.48);
      });
      jaw.position.y=1.92;
      root.add(jaw);
      const previous=root.userData.animate;
      root.userData.animate=(o,t)=>{
        previous?.(o,t);
        const bite=Math.max(0,1-Math.abs(o.z)/4);
        jaw.rotation.x=.23-s*(.65+.12*Math.sin(t*5)-.56*bite);
        jaw.position.z=.38*bite;
      };
    }
    return root;
  }
  // Load once per model. Keep procedural meshes playable if loading fails.
  const loader = new GLTFLoader();
  async function loadPlant(file, scale) {
    try {
      const {scene} = await loader.loadAsync(new URL('./assets/' + file, import.meta.url).href);
      const mesh = scene.children[0];
      mesh.scale.setScalar(scale);
      mesh.material.emissiveMap = mesh.material.map;
      mesh.material.emissive.setScalar(.45);
      return mesh;
    } catch (error) {
      console.warn('Using fallback for ' + file, error);
    }
  }
  // The exports have black outlines baked into their textures. Shade the
  // shells and leaves continuously, retaining the painted eyes and mouths.
  function peaSurface(mesh, ice) {
    if (!mesh) return;
    const mat = new T.MeshPhongMaterial({
      map: mesh.material.map, side:T.DoubleSide, shininess: 26, specular: 0x505055
    });
    mat.onBeforeCompile = shader => {
      shader.uniforms.icy = {value: ice};
      shader.vertexShader = 'varying vec3 plantPos;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nplantPos = position;');
      shader.fragmentShader = 'varying vec3 plantPos; uniform bool icy;\n' + shader.fragmentShader.replace(
        '#include <map_fragment>', `#include <map_fragment>
        vec3 p = plantPos;
        float h = p.y;
        float front = dot(p.xz, icy ? vec2(.917,.399) : vec2(.928,.372));
        vec3 leaf = mix(vec3(.022,.20,.018), vec3(.18,.68,.025), smoothstep(.0,.22,h));
        vec3 shell = icy ? vec3(.045,.60,.98) : vec3(.49,.84,.022);
        shell *= .72 + .36*smoothstep(.48,.96,h);
        if (icy) shell = mix(shell, vec3(.35,.84,1.), smoothstep(.14,.28,-p.x));
        vec3 base = mix(leaf, shell, smoothstep(.44,.51,h + max(0.,-p.x)*.22));
        float eyes = smoothstep(.06,.10,front)*(1.-smoothstep(.22,.255,front))
                   * smoothstep(.735,.78,h)*(1.-smoothstep(.895,.915,h));
        if (icy) eyes *= smoothstep(.012,.045,diffuseColor.b);
        float across = dot(p.xz, icy ? vec2(.399,-.917) : vec2(.372,-.928));
        vec2 center = icy ? vec2(.115,.758) : vec2(.088,.785);
        float radius = length(vec2(across,h)-center);
        float mouth = (1.-smoothstep(.104,.115,radius))*smoothstep(.26,.31,front);
        vec3 inside = icy ? vec3(.003,.045,.11) : vec3(.009,.036,.002);
        diffuseColor.rgb = mix(mix(base, diffuseColor.rgb, eyes), inside, mouth);`).replace(
        '#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * .44;');
    };
    mesh.material = mat;
    return mesh;
  }
  const peaModel = loadPlant('pea.glb', 3).then(mesh => peaSurface(mesh, false));
  const icePeaModel = loadPlant('ice-pea.glb', 3).then(mesh => peaSurface(mesh, true));
  const spikeweed = loadPlant('spikeweed.glb', 2.8);
  const squashModel = loadPlant('squash.glb', 2.75);
  const largeModel = loadPlant('large-potato.glb', 4.2);
  const walnut = loadPlant('walnut.glb', 1.54).then(mesh => {
    if (!mesh) return;
    // Sample the irregular outline once to keep the rotating shell on the road.
    const points = mesh.geometry.center().attributes.position;
    const heights = new Float32Array(128);
    const step = 2 * Math.PI / heights.length;
    for (let i = 0; i < heights.length; i++) {
      const c = Math.cos(i * step), s = Math.sin(i * step);
      let radius = 0;
      for (let j = 0; j < points.count; j++) {
        radius = Math.max(radius, points.getZ(j) * s - points.getY(j) * c);
      }
      heights[i] = radius * mesh.scale.x;
    }
    function height(angle) {
      const index = T.MathUtils.euclideanModulo(angle / step, heights.length);
      const i = Math.floor(index);
      return T.MathUtils.lerp(heights[i], heights[(i + 1) % heights.length], index - i);
    }
    return {mesh, height};
  });

  function low(kind,sculpt){
    const root=new T.Group(), body=new T.Group();
    body.add(part(kind,sculpt));
    if (kind === 'thorn') spikeweed.then(mesh => {
      if (mesh) body.clear().add(mesh.clone());
    });
    root.add(shadow(1.55),body);
    root.userData.animate=(o,t)=>{
      const pulse=kind==='cherry' && o.z<26 ? .12*Math.sin(t*23) : .025*Math.sin(t*4);
      body.scale.set(1-pulse*.38,1+pulse,1);
      if (kind === 'cherry') body.rotation.z=.033*Math.sin(t*3);
    };
    return root;
  }
  function cherry(){
    const root=low('cherry',add=>{
      for(const s of [-1,1]){
        add(dark,s*.28,1.11,0,.053,.65,.055,s*.49);
        add(s<0?0xff2342:0xda092b,s*.56,.59,0,.59,.58,.59);
        add(0xffb5a3,s*.56-.27,.91,.4,.093,.13,.04,-.48);
        eyes(add,s*.56,.66,.545,.125);
        add(ink,s*.56,.36,.537,.16,.039,.033,-s*.19);
      }
      add(leaf,.27,1.64,0,.41,.15,.19,-.24);
    });
    const flash=glow('#ff4a21',4, .88,[0,.75,.65]);
    root.add(flash);
    const sway=root.userData.animate;
    root.userData.animate=(o,t)=>{sway(o,t);flash.visible=o.z<26 && Math.sin(t*23)>0;};
    return root;
  }
  function largePotato() {
    const root = new T.Group();
    const shell = ball.clone();
    const pos = shell.attributes.position;
    for (let i=0; i<pos.count; i++) {
      const y = pos.getY(i);
      const width = 1.34 - .26*y + .16*y*y;
      pos.setXYZ(i, pos.getX(i)*width, Math.max(0, 1.86 + 2.34*y), pos.getZ(i)*width*.88);
    }
    shell.computeVertexNormals();
    const body = part('largePotato', add => {
      add(0xe6a12a,0,0,0,1,1,1,0,shell);
      for (const side of [-1,1]) {
        const x = side*.42;
        add(0x673513,x,2.98,.917,.355,.36,.174);
        add(white,x,2.98,.94,.324,.33,.18);
        add(ink,x-side*.042,2.98,1.12,.036);
        add(0x48230e,x-side*.084,3.31,1.015,.268,.043,.055,side*.53);
        add(0x61310e,side*.056,2.55,1.086,.08,.023,.033,-side*.49);
      }
    });
    const obstacle = new T.Group();
    obstacle.add(body);
    largeModel.then(mesh => {
      if (!mesh) return;
      const potato = mesh.clone();
      potato.rotation.y = -.24;
      obstacle.clear().add(potato);
    });
    root.add(shadow(1.8),obstacle);
    root.userData.animate = (_, t) => {
      const breath = .012 * Math.sin(t * 2.6);
      obstacle.scale.set(1 - breath * .5, 1 + breath, 1);
    };
    return root;
  }
  function smallPotato() {
    const root = new T.Group();
    const body = new T.Group();
    const fallback = part('potato', add => {
      add(0xd89524,0,0,0,.96,1.17,.93);
      add(0xecab32,0,-.08,.09,.99,1.07,.89);
      for (const side of [-1,1]) {
        const x = side*.34;
        add(0x573019,x,.26,.876,.261,.27,.12);
        add(white,x,.26,.901,.235,.241,.13);
        add(ink,x-.026*side,.26,1.03,.033);
        for(let i=0;i<4;i++) {
          const y = -.68 + i*.32;
          const edge = .74 - y*y*.38;
          add(0xc18120,side*edge,y,.66,.051,.028,.033,side*.6);
        }
      }
      for (let i=-2;i<=2;i++) add(0x54290e,i*.041,-.041+i*i*.004,.98,.033,.014,.016);
    });
    const size = .66;
    fallback.scale.setScalar(size);
    body.add(fallback);
    let height = angle => size * Math.hypot(1.16*Math.cos(angle),.96*Math.sin(angle));
    walnut.then(model => {
      if (!model) return;
      body.clear().add(model.mesh.clone());
      height = model.height;
      body.position.y = height(body.rotation.x);
    });
    root.add(shadow(size*1.3),body);
    root.userData.animate = o => {
      const angle = o.roll || 0;
      body.rotation.x = angle;
      body.position.y = height(angle);
    };
    return root;
  }
  function squash() {
    const root = new T.Group();
    const body = new T.Group();
    const fallback = part('squash', add => {
      add(0xb6d940,0,1.23,0,.87,1.16,.8);
      for (let i=0;i<8;i++) {
        const a = i*Math.PI/4;
        add(i%2 ? 0xb5d642 : 0xc8e654,.64*Math.sin(a),.84,.53*Math.cos(a),.49,.84,.48,-.27*Math.sin(a));
      }
      add(0x467916,.11,2.43,0,.12,.32,.13,-.87);
      add(0x538b20,.32,2.6,0,.2,.1,.13,-.08);
      eyes(add,0,1.56,.78,.19,false);
      for (const d of [-1,1]) {
        add(0xafcf32,d*.26,1.72,.9,.34,.105,.12,d*.49);
        add(0x526718,d*.21,1.22,.98,.25,.036,.035,-d*.32);
        add(0xd0e963,d*.68,1.05,.8,.074);
      }
    });
    body.add(fallback);
    squashModel.then(mesh => {
      if (mesh) body.clear().add(mesh.clone());
    });
    const shade = shadow(1.43);
    root.add(shade,body);
    root.userData.animate = o => {
      const squeeze = .21*(o.crouch || 0);
      body.scale.set(1+squeeze*.5,1-squeeze,1);
      body.position.y = o.lift || 0;
      const radius = 1.43 - .16 * body.position.y;
      shade.scale.set(radius, radius * .7, 1);
    };
    return root;
  }
  function shot(ice){
    const root=new T.Group(), color=ice?'#55efff':'#afff17';
    root.add(part(ice?'iceShot':'peaShot',add=>{
      add(color,0,0,0,.34);
      add(white,-.12,.14,.26,.074);
    }),glow(color,1.65,.62,[0,0,0]));
    return root;
  }
  return {
    pea:()=>shooter(false), snow:()=>shooter(true), chomper, cherry,
    peaShot:()=>shot(false), iceShot:()=>shot(true),
    nut:largePotato, smallPotato, squash,
    thorn:()=>low('thorn',add=>{
      add(0x773b21,0,.21,0,1.3,.22,.7);
      for(let i=-3;i<=3;i++){
        add(0xffc253,i*.35,.63,0,.225,i%2?.76:1.04,.23,-i*.12,cone);
        add(0xffe8a3,i*.35,.45,.39,.155,.57,.16,-i*.15,cone);
      }
      for(const s of [-1,1]) add(0xff4324,s*.25,.29,.66,.2,.07,.05,s*.34);
    }),
  };
}
