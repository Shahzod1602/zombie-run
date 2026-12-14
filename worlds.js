// Road colors, skyline, lane borders and roadside landmarks for each course.
export const worlds = [
  {id:'night-garden', name:'Night Garden', garden:'night', sky:['#091424','#122541','#28445f','#31566a'], wall:'#163d36', verge:'#38745a', ground:'#193e37', edge:'#66796a'},
  {id:'day-garden', name:'Day Garden', garden:'day', sky:['#4594d6','#69bbec','#a8daee','#cbe8df'], wall:'#4b733a', verge:'#689a45', ground:'#72a54b', edge:'#718a46'},
  {id:'snow-city', name:'Snow City', sky:['#173e6d','#4a8fbb','#a0d5ec','#b4dcf0'], horizon:['#7dacca','#6389ad'], wall:'#859dcb', verge:'#e0faff', ground:'#afceef', edge:'#4885c5', road:['#b7e3f8','#89c6ec'], props:['tower','pine','snowLodge','pine']},
  {id:'desert-dash', name:'Desert Dash', sky:['#802750','#ed7851','#ffe393','#e49260'], horizon:['#be7059','#9d513e'], wall:'#9c493b', verge:'#ee9359', ground:'#d88449', edge:'#884125', road:['#edbb76','#d99e58'], props:['mesa','palm','adobeHouse','palm']},
  {id:'ghost-yard', name:'Ghost Yard', sky:['#090d24','#154259','#50bca8','#468d91'], horizon:['#28636c','#203d50'], wall:'#394451', verge:'#587173', ground:'#23584e', edge:'#36443f', road:['#64877d','#4f726c'], props:['crypt','grave','grave','deadTree']},
  {id:'lava-ridge', name:'Lava Ridge', sky:['#160e27','#6c1633','#ff612b','#bd3825'], horizon:['#8a3a45','#552940'], wall:'#49213a', verge:'#85223b', ground:'#db451f', edge:'#ff982d', road:['#604253','#492e42'], props:['volcano','crystal','basaltArch','crystal']}
];

// The first release saved map choices as numbers in this order.
export const legacyWorldIds = ['night-garden','snow-city','desert-dash','ghost-yard','lava-ridge'];

export function landmarks({mesh,group,flat,toon,BOX,CYL,CONE,SPH}) {
  const box = (color,position,size,rotation) => mesh(BOX,flat(color),position,size,rotation);
  const cylinder = (color,position,size) => mesh(CYL,toon(color),position,size);
  function windowFrame(parent,x,y,z,w,h,frame,pane) {
    parent.add(box(frame,[x,y,z],[w,h,.15]),box(pane,[x,y,z+.09],[w-.16,h-.16,.08]));
  }

  return {
    tower() {
      const building = group(
        box('#40577f',[0,5.4,0],[5.2,10.8,5]),
        box('#6980a2',[0,.76,0],[5.5,1.5,5.35]),
        box('#b9dce9',[0,10.76,0],[5.62,.46,5.38]),
        box('#6785ac',[-.62,11.43,-.37],[3.4,1.2,3.5]),
        box('#d8f1f5',[-.62,12.02,-.37],[3.55,.20,3.62]),
      );
      for (let floor=0;floor<5;floor++) {
        const y=1.64+floor*1.86;
        for (let col=0;col<3;col++) {
          const x=(col-1)*1.54;
          const pane = (floor+col)%3 ? '#94cbe0' : '#ffe4aa';
          windowFrame(building,x,y,2.51,.94,.90,'#1d3859',pane);
        }
        building.add(box('#839fba',[0,y-.65,0],[5.29,.13,5.10]));
        building.add(box('#8dc2da',[2.64,y,0],[.09,.62,3.64]));
      }
      return building;
    },

    snowLodge() {
      const house = group(
        box('#6d5971',[0,1.6,0],[6.2,3.2,5]),
        box('#d0e6ef',[0,.31,0],[6.45,.55,5.4]),
        box('#8996aa',[0,2.86,0],[6.34,.38,5.22]),
        box('#614f68',[1.62,4.25,-.76],[.6,2.0,.63]),
        box('#e1f3fa',[1.62,5.25,-.76],[.74,.17,.8]),
        box('#5c566b',[0,1.25,2.55],[1.28,2.1,.13]),
        box('#ecfaff',[0,.2,2.91],[1.92,.32,.71]),
      );
      for (const side of [-1,1]) {
        const slope = -side * .43;
        house.add(
          box('#474760',[1.65*side,4,0],[3.97,.34,5.87],[0,0,slope]),
          box('#d5edf6',[1.65*side,4.18,0],[3.94,.25,5.84],[0,0,slope]),
          box('#6688a0',[side*3.33,3.46,0],[.20,.23,5.87]),
        );
        windowFrame(house,side*1.99,1.91,2.54,1.25,1.12,'#54455e','#ffd091');
      }
      house.add(box('#bfdce9',[0,4.53,0],[.27,.21,5.87]));
      return house;
    },

    pine() {
      const tree = group(cylinder('#4c4a5f',[0,1,0],[.26,2,.26]));
      for (let i=0;i<3;i++) {
        const r=2.35-i*.48, y=2.75+i*1.56;
        tree.add(
          mesh(CONE,toon('#2d6677'),[0,y,0],[r,3.7,r]),
          mesh(CONE,toon('#d4edf2'),[0,y+.6,0],[r*.79,2.9,r*.79]),
        );
      }
      return tree;
    },

    adobeHouse() {
      const house = group(
        box('#d79462',[0,1.93,0],[6.9,3.86,5.6]),
        box('#b86649',[0,.36,0],[7.2,.72,5.83]),
        box('#efb47c',[0,3.86,0],[7.22,.23,5.92]),
        box('#e6a273',[0,4.92,-1.06],[3.07,2.0,3.32]),
        box('#f5c48d',[0,5.97,-1.06],[3.24,.25,3.47]),
      );
      for (const side of [-1,1]) {
        house.add(box('#ab694d',[side*3.29,2.01,2.84],[.56,4.06,.5]));
        for (const x of [side*1.19,side*2.75]) house.add(box('#df986c',[x,4.18,2.48],[.47,.65,.48]));
        windowFrame(house,side*2.09,2.08,2.83,1.0,1.16,'#bd7655','#44685f');
        house.add(box('#c98256',[side*2.09,1.45,2.96],[1.26,.18,.5]));
      }
      house.add(
        box('#8e4b3a',[0,1.42,2.83],[1.54,2.49,.15]),
        box('#3f6860',[0,1.31,2.93],[1.11,2.25,.067]),
        box('#e0a771',[0,2.63,3],[1.73,.17,.4]),
        box('#ae7353',[0,.26,3.14],[2.28,.41,.8]),
      );
      return house;
    },

    mesa() {
      return group(
        cylinder('#a95342',[0,1.44,0],[4.2,2.88,3.43]),
        cylinder('#cf7950',[.14,3.43,0],[3.73,1.19,3.22]),
        cylinder('#bc6748',[-.25,5.05,0],[3.3,2.23,2.83]),
        cylinder('#e08f5e',[-.39,6.48,.22],[2.96,.64,2.63]),
        cylinder('#cb754f',[-.51,7.62,.12],[2.45,1.7,2.31]),
      );
    },

    palm() {
      const palm=group(
        mesh(CYL,toon('#a2572f'),[.11,2.73,0],[.34,5.7,.34],[0,0,-.045]),
        cylinder('#bd7949',[0,.39,0],[.52,.79,.51]),
      );
      for(let i=0;i<7;i++) {
        const a=i*Math.PI*2/7;
        palm.add(mesh(SPH,toon(i%2?'#4b9637':'#8eb741'),[.24+1.27*Math.cos(a),5.65,1.27*Math.sin(a)],[2,.29,.65],[0,-a,-.34]));
      }
      return palm;
    },

    crypt() {
      const tomb=group(
        box('#263c50',[0,1.96,0],[5.1,3.9,5.05]),
        box('#485b6a',[0,.27,0],[5.67,.53,5.63]),
        mesh(CONE,toon('#334759'),[0,5.0,0],[3.94,2.7,3.94],[0,Math.PI/4,0]),
        box('#6f8f91',[0,6.4,0],[.4,1.6,.44]),
        box('#6f8f91',[0,6.73,0],[1.23,.32,.40]),
        box('#92dcbf',[0,3.15,2.57],[.54,.52,.081],[0,0,Math.PI/4]),
        box('#505e6e',[0,1.30,2.59],[1.63,2.26,.21]),
        box('#152634',[0,1.25,2.73],[1.25,2.08,.11]),
        box('#587889',[0,.26,2.95],[2.4,.4,.92]),
      );
      for (const x of [-2.2,2.2]) {
        tomb.add(box('#637780',[x,1.9,2.59],[.47,3.5,.27]));
        windowFrame(tomb,x*.61,2.36,2.55,.41,1.03,'#101f31','#87b6a4');
      }
      return tomb;
    },

    grave() {
      return group(
        box('#536976',[0,.35,0],[2.08,.62,1.55]),
        box('#719098',[0,1.27,0],[1.35,1.77,.47],[0,0,-.08]),
        box('#719098',[.08,2.12,0],[.96,.55,.48],[0,0,-.08]),
        box('#526778',[.06,1.43,.247],[.53,.075,.045]),
        box('#526778',[.06,1.21,.247],[.71,.075,.045]),
      );
    },

    deadTree() {
      const bark = toon('#394955');
      const branch = (x,y,z,length,width,angle) => mesh(CYL,bark,[x,y,z],[width,length,width],[0,0,angle]);
      return group(
        branch(0,2.42,0,4.98,.41,.11),branch(-.81,3.84,0,2.51,.17,.79),
        branch(.81,3.0,-.05,2.29,.19,-.69),branch(.93,4,-.05,1.38,.10,-.15),
        branch(-.79,4.68,0,1.22,.10,.27),branch(.22,5,0,1.52,.13,-.72)
      );
    },

    volcano() {
      return group(
        mesh(CONE,toon('#663244'),[0,3.96,0],[6.3,10.3,5.2]),
        mesh(CONE,toon('#853647'),[-2.78,1.71,.37],[3.48,4.3,3.97],[0,0,.17]),
        cylinder('#482c42',[0,8.05,0],[1.43,1.23,1.29]),
        mesh(CYL,flat('#ff9c44'),[0,8.7,0],[1.21,.18,1.08]),
        box('#ff6b30',[.82,6.68,.39],[.40,3.75,.29],[0,0,.38]),
        box('#fb5a28',[1.91,4.47,1.29],[.56,3.06,.44],[0,0,.71]),
      );
    },

    crystal() {
      const outcrop = group(cylinder('#452c3d',[0,.45,0],[2.15,.89,1.9]));
      for (const i of [-1,0,1]) {
        const color = i ? '#bc483f' : '#ff9b46';
        outcrop.add(mesh(CONE,toon(color),[i,1.9,0],[.78,i?3.55:5.4,.72],[0,0,-i*.38]));
      }
      return outcrop;
    },

    basaltArch() {
      const ruin = group();
      for (const side of [-1,1]) {
        ruin.add(box('#543042',[side*2.58,.34,0],[2,.68,2]));
        for(let i=0;i<4;i++) {
          const y=1.2+i*1.18;
          ruin.add(box(i%2 ? '#694051' : '#513247',[side*(2.49-i*.19),y,.07],[1.59,1.13,1.48],[0,0,side*.115]));
        }
      }
      ruin.add(box('#754051',[0,5.36,0],[2.89,1.12,1.52],[0,0,-.08]));
      ruin.add(box('#ff8c42',[-.38,5.47,.787],[.21,.52,.11],[0,0,.26]));
      return ruin;
    },
  };
}
