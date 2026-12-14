// Road colors, skyline, lane borders and roadside landmarks for each course.
export const worlds = [
  {name:'Night Garden', garden:true, sky:['#091424','#122541','#28445f','#31566a'], wall:'#163d36', verge:'#38745a', ground:'#193e37', edge:'#66796a'},
  {name:'Snow City', sky:['#08224d','#3379af','#94d9ec','#92b8de'], wall:'#859dcb', verge:'#e0faff', ground:'#afceef', edge:'#4885c5', road:['#b7e3f8','#89c6ec'], props:['tower','pine']},
  {name:'Desert Dash', sky:['#802750','#ed7851','#ffe393','#e49260'], wall:'#9c493b', verge:'#ee9359', ground:'#d88449', edge:'#884125', road:['#edbb76','#d99e58'], props:['mesa','palm']},
  {name:'Ghost Yard', sky:['#090d24','#154259','#50bca8','#468d91'], wall:'#394451', verge:'#587173', ground:'#23584e', edge:'#36443f', road:['#64877d','#4f726c'], props:['crypt','grave']},
  {name:'Lava Ridge', sky:['#160e27','#6c1633','#ff612b','#bd3825'], wall:'#49213a', verge:'#85223b', ground:'#ff4614', edge:'#ff982d', road:['#604253','#492e42'], props:['volcano','crystal']}
];

export function landmarks({mesh,group,flat,toon,BOX,CYL,CONE,SPH}) {
  const box=(color,pos,size)=>mesh(BOX,flat(color),pos,size);
  return {
    tower() {
      const building=group(box('#334675',[0,6,0],[5,12,5]),box('#dbf8ff',[0,12,0],[5.2,.42,5.2]));
      for(let i=0;i<5;i++) building.add(box(i%2?'#92edff':'#ffe895',[0,2+i*2,0],[5.05,.46,5.05]));
      return building;
    },
    pine() {
      const tree=group(mesh(CYL,toon('#392f4e'),[0,1,0],[.32,2,.32]));
      for(let i=0;i<3;i++) {
        const r=2.4-i*.49;
        tree.add(mesh(CONE,toon('#276681'),[0,3+i*1.65,0],[r,4,r]),
          mesh(CONE,flat('#daf7ff'),[0,3.55+i*1.65,0],[r*.8,3.2,r*.8]));
      }
      return tree;
    },
    mesa:()=>group(...['#994331','#c65b38','#f89d50'].map((c,i)=>mesh(CYL,toon(c),[0,1.6+i*3,0],[3.2-i*.6,3.3,3.2-i*.6]))),
    palm() {
      const palm=group(mesh(CYL,toon('#a2572f'),[0,3,0],[.36,6,.36]));
      for(let i=0;i<7;i++) {
        const a=i*Math.PI*2/7;
        palm.add(mesh(SPH,toon(i%2?'#4b9637':'#8fc032'),[1.35*Math.cos(a),6,1.35*Math.sin(a)],[2,.38,.68],[0,-a,-.28]));
      }
      return palm;
    },
    crypt:()=>group(box('#243145',[0,2,0],[4,4,4]),mesh(CONE,toon('#34445a'),[0,5,0],[3.4,3,3.4]),box('#82ffe6',[0,2.7,0],[4.05,.34,4.05]),box('#b1d7c6',[0,7,0],[.42,2,.42]),box('#b1d7c6',[0,7.4,0],[1.4,.4,.4])),
    grave:()=>group(box('#6b8495',[0,2,0],[1,4,1]),box('#6b8495',[0,3,0],[2.8,.8,1]),box('#394258',[0,.45,0],[3,.9,2])),
    volcano:()=>group(mesh(CONE,toon('#711d3a'),[0,4,0],[5,13,5]),mesh(CONE,flat('#ff8422'),[0,9,0],[1.55,3.8,1.55])),
    crystal:()=>group(...[-1,0,1].map(i=>mesh(CONE,flat(i?'#fa4928':'#ffae24'),[i,2,0],[.9,i?5:7,.9],[0,0,-i*.38])))
  };
}
