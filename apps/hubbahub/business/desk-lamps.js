/* Local decor for the Operations sidebar. Each SVG owns its gradients. */
(()=>{
'use strict';
function classicLamps(){
  const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  // Share the metalwork, but keep every paint server local to its thumbnail.
  function model(id,name,color,draw){
    return {id,name,color,art:(p,on)=>{
      let defs='';
      function paint(key,stops,type='x'){
        const radial=type==='spot',tag=radial?'radialGradient':'linearGradient';
        defs+='<'+tag+' id="'+p+key+'" '+(radial?'cx=".43" cy=".64" r=".71"':type==='y'?'x2="0" y2="1"':'')+'>'+
          stops.map((c,i)=>'<stop offset="'+i/(stops.length-1)+'" stop-color="'+c+'"/>').join('')+'</'+tag+'>';
        return 'url(#'+p+key+')';
      }
      const brass=paint('br',on?['#784633','#d4954f','#ffeaa0','#ca8443','#78412e','#ffce73','#764133']:
        ['#523436','#986545','#f5c488','#926244','#472e32','#b67742','#553633']);
      const top=paint('rim',on?['#fff1a7','#dc8943','#97482a']:['#ddad7d','#ae7245','#764533'],'y');
      const oval=(x,y,w,h,c=brass)=>`<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${c}"/>`;
      const foot=()=>oval(60,133,31,6,'#422532')+
        `<path d="M29 132v-4h62v4c0 7-62 7-62 0" fill="${brass}"/>`+oval(60,128,31,5.9,top)+
        oval(60,128,26,4.4,'#8a472b')+
        `<path d="M35 127Q38 119 60 119T85 127c0 5.5-50 5.5-50 0" fill="${brass}"/>`+
        oval(60,122,14,2.7,'#864227')+oval(60,121,13,2.7);
      const chain=(x,y,len)=>`<path d="M${x} ${y}v${len}" stroke="#824428" stroke-width="2"/>
        <path d="M${x-.3} ${y}v${len}" stroke="#ffc968" stroke-width="1.45" stroke-dasharray="2 1"/>`+
        oval(x,y+len+1,3,4)+oval(x-.7,y+len-.6,1,1,'#fff4aa');
      const body=draw({on,paint,brass,top,oval,foot,chain});
      return '<defs>'+defs+'</defs>'+body;
    }};
  }
  return [
    model('pleat','Honey Linen','#ffbe61',({on,paint,brass,top,oval,foot,chain})=>{
      const silk=paint('sk',on?['#fffdeb','#ffeba0','#ffc562','#b96335']:['#e2c8a3','#ccb297','#ae8668','#865545'],'spot');
      // Perspective narrows the folds as they wrap around the shade.
      const seam=(i,bottom)=>{
        const a=(i/30-.5)*Math.PI,dx=(bottom?51:30)*Math.sin(a),dy=(bottom?9:5)*Math.cos(a);
        return (60+dx).toFixed(2)+','+((bottom?67:17)+dy).toFixed(2);
      };
      return foot()+`<path d="M47 121Q56 113 56 99V77H64V99Q64 113 73 121Q60 124 47 121" fill="${brass}"/>`+
        oval(60,99,8,3)+oval(60,89,11,11)+oval(60,79,8,3)+oval(57,85,2,3,'#ffebaf')+
        chain(82,72,22)+oval(60,67,51,10,top)+oval(60,67,49,8,on?'#fff6bc':'#774534')+
        oval(60,17,30,5.6,on?'#fff2ab':'#7c5348')+oval(60,12,3.7,6)+
        `<path fill="${silk}" d="M30 17a30 5 0 0 0 60 0L111 67a51 9 0 0 1-102 0Z"/>
          ${repeat(30,i=>`<path d="M${seam(i,0)} L${seam(i+1,0)} ${seam(i+1,1)} ${seam(i,1)}Z" fill="${i%2?'#fffcea':'#914932'}" opacity="${i%2?.24:.15}"/>`)}
          <path d="M30 17a30 5 0 0 0 60 0M9 67a51 9 0 0 0 102 0" stroke="${on?'#ffe399':'#dda975'}" stroke-width="2.8" fill="none"/>
          <path d="M30 19a30 5 0 0 0 60 0M10.3 63a49.7 9 0 0 0 99.4 0" stroke="#a25732" opacity=".58" fill="none"/>`;
    }),
    model('banker','Green Ledger','#91ffd3',({on,paint,brass,top,oval,foot,chain})=>{
      const glass=paint('g',on?['#0e554e','#11b581','#8cffe2','#18c99d','#04765f','#073f43']:
        ['#0a252b','#176258','#3e957b','#09524d','#083333','#071d25'],'y');
      return foot()+
        `<path d="M60 94C16 93 7 74 7 39M60 94C104 93 113 74 113 39" fill="none" stroke="#7c442d" stroke-width="7"/>
         <path d="M60 93C16 92 7 73 7 39M60 93C104 92 113 73 113 39" fill="none" stroke="${brass}" stroke-width="4.6"/>
         <path d="M47 121Q58 111 55 95h10q-3 16 8 26q-13 3-26 0" fill="${brass}"/>`+
        oval(60,95,10,5)+oval(60,89,8,5)+oval(60,108,7,1.8)+
        oval(60,55,49,11,on?'#ffe9a8':'#486d68')+oval(60,55,39,9,on?'#ffffe9':'#a19788')+
        chain(86,55,39)+
        `<path d="M11 54Q9 12 27 12q33-5 66 0 18 0 16 42-48 13-98 0" fill="${glass}" stroke="#07443a" stroke-width="1.8"/>
          <path d="M15 50Q15 18 28 16Q59 11 92 16Q41 14 28 20Q19 23 15 50" fill="#c5ffff" opacity=".58"/>
          <path d="M107 53Q105 26 95 15Q101 26 98 53L63 58Z" fill="#042633" opacity=".35"/>
          <path d="M13 54q47 11 94 0" fill="none" stroke="${on?'#7dfcd3':'#439078'}" stroke-width="2"/>
          <path d="M30 27Q55 22 86 27" stroke="white" stroke-width="3" opacity=".48" fill="none" stroke-linecap="round"/>`+
        [8,112].map(x=>oval(x,40,6,8)+oval(x,40,3.5,5,top)+oval(x-1,38,1.6,1.9,'#ffeeb1')).join('');
    }),
    model('mosaic','Jewel Cap','#ff9b67',({on,paint,brass,top,oval,foot})=>{
      const bronze=paint('tree',['#36212b','#827053','#cc9963','#694437','#4b2830','#bb7644','#321c24']);
      const glass=on?['#4ef7cc','#ffe287','#fe7756','#b280ff','#ffe287','#6fe6ee']:['#24685a','#ad7837','#a33d47','#654d7c','#a77548','#347783'];
      const dome=paint('dome',on?['#fffac0','#ffe073','#ff9a50','#bd5043']:['#ae8954','#91673f','#744240','#55343e'],'spot');
      const lower=(i,h)=>{const a=Math.PI*(i/10-.5);return (60+51*Math.sin(a)).toFixed(2)+','+(h+10*Math.cos(a)).toFixed(2);};
      return foot()+
        `<path fill="${bronze}" d="M35 126Q62 108 51 82L34 63H86L69 82Q58 108 85 126Q60 132 35 126Z"/>
          <path d="M42 125Q60 111 57 88M78 125Q60 111 63 88M60 127V92" fill="none" stroke="#432736" stroke-width="2"/>`+
        oval(60,81,13,5,bronze)+oval(60,68,51,11,bronze)+oval(60,69,47,8,on?'#fff4b2':'#68393e')+
        `<g stroke="#4c3034" stroke-width="1.6" stroke-linejoin="round">
          <path d="M9 67Q10 23 60 18Q110 23 111 67A51 10 0 0 1 9 67" fill="${dome}"/>
          ${repeat(9,i=>{const x=60+51*Math.sin(Math.PI*((i+1)/10-.5));
            return `<path d="M60 19Q${x} 24 ${lower(i+1,67)}" fill="none"/>`;})}
          ${repeat(10,i=>`<path d="M${lower(i,67)} L${lower(i,56)} Q${lower(i+.5,40)} ${lower(i+1,56)} L${lower(i+1,67)} Q${lower(i+.5,75)} ${lower(i,67)}" fill="${glass[i%6]}"/>`)}
          <path d="M16 42Q60 58 104 42M29 29Q60 41 91 29" fill="none"/>
          ${repeat(5,i=>`<path d="M-6 0 0-9 6 0 0 9Z" transform="translate(${24+i*18} ${50-Math.abs(2-i)*2.2})" fill="${glass[(i+2)%6]}"/>`)}
         </g>`+oval(60,21,14,4.9,bronze)+oval(60,15,6,6.4)+oval(58,13,1.7,2,'#ffdfac')+
         `<path d="M18 46Q26 28 46 25" fill="none" stroke="white" opacity=".47" stroke-width="3.6" stroke-linecap="round"/>`;
    }),
    model('ceramic','Sea Glass','#ffd294',({on,paint,brass,top,oval})=>{
      const jade=paint('jade',on?['#164554','#3a969d','#9eecdc','#64c2bc','#298d95','#115768','#153f57']:
        ['#132f41','#27647c','#73a4ab','#4f8d91','#236274','#0d414f','#15334b']);
      const linen=paint('linen',on?['#ffffe0','#fff6b4','#ffb766','#d77755']:['#e3cfbd','#c2a494','#b18579','#86535d'],'spot');
      return oval(60,134,22,5,'#493546')+oval(60,132,23,5)+
        `<path d="M39 132C4 92 53 93 48 69H72C67 93 116 92 81 132Q60 139 39 132" fill="${jade}"/>
          <path d="M39 129Q22 109 42 97M49 133Q36 113 53 94M60 134Q51 118 62 96M71 133Q70 115 70 99M81 130Q88 114 79 100"
            stroke="#13384e" stroke-width="3.6" opacity=".29" fill="none" stroke-linecap="round"/>
          <path d="M33 112Q33 103 44 96M43 113Q44 104 49 101" stroke="#ecfffa" stroke-width="3" opacity=".69" fill="none" stroke-linecap="round"/>
          <path d="M45 84Q60 89 75 84" stroke="#d49c58" stroke-width="3" fill="none"/>`+
        oval(60,72,16,4)+oval(60,65,43,9,top)+oval(60,65,41,7,on?'#fff8c5':'#9c6857')+
        oval(60,20,39,8,on?'#ffdd85':'#8a5f51')+
        `<path d="M21 20A39 8 0 0 0 99 20L103 65A43 8 0 0 1 17 65Z" fill="${linen}"/>
          <path d="M21 20A39 8 0 0 0 99 20M17 65A43 8 0 0 0 103 65" stroke="${brass}" stroke-width="3.6" fill="none"/>
          ${repeat(7,i=>`<path transform="translate(${24+12*i} ${48-(i-3)**2*.55}) scale(${i%2?.57:1})" fill="${on?'#ffffd4':'#995d4d'}" d="M0-8Q1-1 5 0Q1 1 0 8Q-1 1-5 0Q-1-1 0-8"/>`)}`;
    }),
    model('lighthouse','Gulf Light','#ffe892',({on,paint,brass,top,oval})=>{
      const tower=paint('wall',['#967f70','#f3d9b3','#fff3d6','#cbafa4','#7f655f']);
      const red=paint('red',['#803743','#e65d42','#ff8567','#c33835','#8e2537','#532136']);
      const blue=paint('navy',['#0d2840','#1a4c68','#226081','#16344d','#1a293d']);
      const lens=paint('lens',on?['#fffef0','#fff98c','#ffbd51','#df763e']:['#c5ced7','#718ca1','#57748a','#293e55'],'spot');
      return oval(60,132,39,7,'#102636')+
        `<path d="M21 131V125H99V131C99 138 21 138 21 131Z" fill="${blue}"/>`+
        oval(60,125,39,7,top)+
        `<path d="M32 124L44 60H76L88 124Q60 131 32 124" fill="${tower}"/>
          <path d="M40 81Q60 85 80 81L83 98Q60 103 37 98Z" fill="${red}"/>
          <path d="M52 127V114A8 8 0 0 1 68 114V127Z" fill="${blue}"/>`+
        oval(64,119,1.6,1.6,'#ffd478')+
        [73,92].map(y=>oval(60,y,5.6,6.2,brass)+oval(60,y,3.7,4.2,on?'#ffdf75':'#193553')).join('')+
        oval(60,61,24,5,blue)+oval(60,58,31,6,red)+oval(60,56,31,5,top)+
        `<path d="M41 30H79V55Q60 60 41 55Z" fill="${lens}"/>
          <path d="M42 31V55M78 31V55M51 32V57M69 32V57" stroke="#16354b" stroke-width="3"/>
          <path d="M30 55V44Q60 51 90 44V55M38 46V57M82 46V57M48 48V59M72 48V59M60 48V60M30 54Q60 62 90 54" stroke="#263f51" stroke-width="1.7" fill="none"/>`+
        oval(60,30,29,5.3,blue)+`<path d="M31 29L60 11L89 29Q60 35 31 29" fill="${red}"/>
          <path d="M60 12L47 28M60 12L73 28" stroke="#76253b" opacity=".69" fill="none"/>`+
        oval(60,10,3.8,5);
    })
  ];
}

function retroLamps(){
  // Palette helpers are local to the catalogue. Every render owns its paint servers.
  const ramp=(id,colors,axis='')=>{
    const radial=axis[0]==='c', tag=radial?'radialGradient':'linearGradient';
    return `<${tag} id="${id}" ${axis}>${colors.map((c,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join('')}</${tag}>`;
  };
  const down='x1="0" x2="0" y1="0" y2="1"';
  const chrome=['#29253e','#756487','#f5eefb','#b4b3ce','#69657c','#3a3650','#a4a7ba'];
  const brass=['#723633','#f7bc67','#fff3a5','#d18240','#81403a','#efa54e'];
  function lava(p,on,ice){
    const glass=ice?'M51 23Q35 37 37 57L43 91Q60 97 77 91L83 57Q85 37 69 23Z':'M47 24L34 90Q60 99 86 90L73 24Z';
    const liquid=ice?['#ebfaff','#39ebff','#4078ff','#4325ba','#201649']:['#fffeda','#ffe773','#ff9635','#e5412e','#792342'];
    const wax=ice?['#ffbeff','#f07aff','#b63dfc','#7311cb']:['#ffb443','#ff531f','#ee163c','#ae0937'];
    const light=on?(ice?'#75fbff':'#fff4a0'):'#806f80';
    const motion=on?' class="lamp-blob"':'';
    return `<defs>
      ${ramp(p+'metal',ice?chrome:brass)}
      ${ramp(p+'ink',['#120f23','#504161','#221c3a','#0e0c20','#40324d'])}
      ${ramp(p+'liquid',on?liquid:ice?['#656991','#303764','#171935']:['#945151','#542b43','#231b32'],'cx=".48" cy=".92" r=".94"')}
      ${ramp(p+'wax',on?wax:ice?['#784f97','#513475','#372751']:['#a64747','#762534','#491534'],'cx=".31" cy=".22" r=".85"')}
      <clipPath id="${p}glass"><path d="${glass}"/></clipPath>
    </defs>
    ${ice?`<path fill="url(#${p}ink)" d="M45 73Q20 79 20 124L24 130Q29 107 50 100M75 73Q100 79 100 124L96 130Q91 107 70 100"/>
      <path d="M24 117Q26 90 43 83M96 117Q94 90 77 83" fill="none" stroke="${light}" stroke-width="2.6" stroke-linecap="round"/>`:''}
    <ellipse cx="60" cy="133" rx="29" ry="6" fill="#18172c"/>
    <path d="M32 130Q60 126 88 130L88 134Q60 141 32 134Z" fill="url(#${p}ink)"/>
    <path d="${glass}" fill="url(#${p}liquid)" stroke="#2d203c" stroke-width="2"/>
    <g clip-path="url(#${p}glass)">
      <g fill="url(#${p}wax)">
        <path d="M30 88C37 81 43 86 51 83S65 76 70 79 81 86 91 80V98H30Z"/>
        ${on?`<g${motion}><path d="M44 72C41 65 54 62 49 53S55 35 62 41 64 55 60 60 65 76 55 78Q47 80 44 72Z"/>
          <path d="M53 49Q52 44 57 43" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="2.5" stroke-linecap="round"/></g>
        <g${motion}><ellipse cx="70" cy="64" rx="6.5" ry="10"/><circle cx="69" cy="45" r="3.6"/><circle cx="42" cy="60" r="2.2"/></g>
        <g${motion}><path d="M45 21H74C74 31 68 38 64 33S55 30 52 35 43 30 45 21Z"/><circle cx="58" cy="37" r="1.9"/></g>`:
        '<path d="M32 85Q39 72 49 77C58 80 59 67 71 71S77 82 87 77V101H31Z"/>'}
      </g>
      <path d="${glass}" fill="none" stroke="#ffdfff" stroke-opacity=".22" stroke-width="7"/>
      <path d="${ice?'M51 31Q41 45 44 61':'M51 30L45 60'}" stroke="#fff" stroke-width="3.8" stroke-opacity=".68" stroke-linecap="round" fill="none"/>
      <path d="${ice?'M74 39Q81 51 73 85':'M71 42L79 84'}" stroke="#fff" stroke-width="1.8" stroke-opacity=".38" stroke-linecap="round" fill="none"/>
    </g>
    <path d="${ice?'M49 25Q52 12 60 6Q68 12 71 25Q60 29 49 25':'M46 25L49 12H71L74 25Q60 29 46 25'}" fill="url(#${p}metal)" stroke="#38223b"/>
    ${ice?'':`<ellipse cx="60" cy="12" rx="11" ry="2.6" fill="#ffdb91"/>`}
    <path d="M49 23Q60 26 71 23" fill="none" stroke="${light}" stroke-width="1.5"/>
    <path d="M${ice?42:33} 89Q60 96 ${ice?78:87} 89Q74 112 89 130C86 137 34 137 31 130Q46 112 ${ice?42:33} 89Z" fill="url(#${p}${ice?'ink':'metal'})" stroke="#30223c" stroke-width="1.4"/>
    <path d="M${ice?44:36} 94Q60 99 ${ice?76:84} 94M35 128Q60 134 85 128" stroke="${light}" stroke-width="2.5" stroke-linecap="round" fill="none"/>
    <circle cx="60" cy="113" r="5" fill="#2c1e36" stroke="url(#${p}metal)" stroke-width="2"/>
    <circle cx="60" cy="113" r="2.5" fill="${light}"/>`;
  }
  return [
    {id:'lava-sunset',name:'Sunset Swirl',color:'#ff6b2f',art:(p,on)=>lava(p,on,false)},
    {id:'lava-orbit',name:'Orbit 77',color:'#569aff',art:(p,on)=>lava(p,on,true)},
    {id:'salt-crystal',name:'Rose Salt',color:'#ff9953',art:(p,on)=>{
      const rock='M29 111L24 91L29 74L27 61L34 52L36 37L47 27L51 18L62 12L76 20L81 36L89 43L87 58L93 69L91 83L97 99L91 112L69 119L45 118Z';
      return `<defs>
        ${ramp(p+'salt',on?['#fffad7','#ffe799','#ffb25f','#fc7856','#e65851','#ac3a4d']:['#d5a993','#ba847b','#a86a6b','#614456'],'cx=".47" cy=".64" r=".72"')}
        ${ramp(p+'wood',['#29172b','#9f513b','#c67948','#8b4935','#54273a','#2b1727','#693330'])}
      </defs>
      <ellipse cx="60" cy="131" rx="40" ry="8" fill="#2c1825"/>
      <path d="M20 111H100V129C100 142 20 142 20 129Z" fill="url(#${p}wood)" stroke="#481f24" stroke-width="1.6"/>
      <path d="M20 121C36 130 75 124 90 130M22 128C40 136 73 129 94 134M32 126Q43 129 68 128" opacity=".42" fill="none" stroke="#4c2629" stroke-width="1.4"/>
      <ellipse cx="60" cy="111" rx="40" ry="10" fill="${on?'#ffae6f':'#b27050'}" stroke="#753836" stroke-width="1.5"/>
      <path d="${rock}" fill="url(#${p}salt)" stroke="${on?'#ffbd7a':'#654154'}" stroke-width="1.8" stroke-linejoin="round"/>
      <path fill="#ffe5cf" opacity=".43" d="M37 38L47 27L52 19L62 13L54 33L49 50L34 57ZM28 61L39 53L35 73L28 66ZM53 46L62 35L73 45L58 54ZM29 92L43 75L45 100Z"/>
      <path fill="#952552" opacity=".28" d="M62 13L76 21L80 37L73 55L67 27ZM88 43L86 59L92 70L81 86L75 68ZM92 84L96 98L90 111L68 118L79 99ZM28 75L34 93L28 102L25 92Z"/>
      <path fill="#fff0be" opacity=".35" d="M47 27L54 33L63 13ZM80 36L88 44L77 58L72 52ZM34 57L48 49L35 74ZM42 72L56 61L63 82L55 94ZM86 83L92 93L80 103Z"/>
      <g fill="#fff8df" opacity="${on ? .85 : .52}">
        <path d="M39 40L49 29L44 40L39 44ZM31 62L35 58L32 66ZM52 19L60 15L55 22ZM75 61L80 56L77 64Z"/>
        <circle cx="55" cy="56" r="1.4"/><circle cx="44" cy="92" r="1.7"/><circle cx="75" cy="85" r="1.8"/><circle cx="36" cy="82" r="1.2"/>
      </g>`;
    }},
    peachPop,
    {id:'little-moon',name:'Night Orbit',color:'#a3c8ff',art:(p,on)=>`<defs>
      ${ramp(p+'moon',on?['#fffde3','#f1f6ff','#c6ebff','#8ab9ff','#8172da']:['#b3aec4','#7d7b99','#474563','#30283f'],'cx=".36" cy=".32" r=".69"')}
      ${ramp(p+'trim',brass)}
      ${ramp(p+'stand',['#292342','#504271','#7a669d','#4b426c','#231e44','#5a5686'])}
      ${ramp(p+'pit',on?['#5377ca','#9cb6ee','#d1edff']:['#352c4a','#787193'],down)}
    </defs>
    <ellipse cx="60" cy="132" rx="32" ry="7" fill="#221b36"/>
    <path d="M27 127H93V132Q60 142 27 132Z" fill="url(#${p}trim)"/>
    <path d="M53 103H67C67 118 92 111 94 127C87 134 33 134 26 127C28 111 53 118 53 103Z" fill="url(#${p}stand)" stroke="#302545"/>
    <ellipse cx="60" cy="109" rx="12" ry="4" fill="url(#${p}trim)"/>
    <path d="M79 14A48 48 0 1 1 29 22" fill="none" stroke="#6d3b3b" stroke-width="8"/>
    <path d="M79 14A48 48 0 1 1 29 22" fill="none" stroke="url(#${p}trim)" stroke-width="6"/>
    <path d="M16 82L104 31" stroke="url(#${p}trim)" stroke-width="6"/>
    <circle cx="60" cy="57" r="39" fill="url(#${p}moon)" stroke="${on?'#fffbd7':'#817794'}" stroke-width="1.5"/>
    <g fill="url(#${p}pit)" opacity=".53" stroke="${on?'#f2ffff':'#8e839f'}" stroke-width="1.1">
      <ellipse cx="41" cy="38" rx="8" ry="5.6" transform="rotate(-35 41 38)"/>
      <circle cx="50" cy="49" r="3"/><circle cx="34" cy="52" r="4"/>
      <ellipse cx="73" cy="76" rx="11" ry="8" transform="rotate(-35 73 76)"/>
      <circle cx="83" cy="60" r="4"/><circle cx="59" cy="67" r="3.6"/>
      <ellipse cx="39" cy="81" rx="6" ry="3.8" transform="rotate(38 39 81)"/>
    </g>
    <path fill="${on?'#fffeda':'#ce9f53'}" stroke="#ecad56" stroke-width="1.4" stroke-linejoin="round" d="M80 3L84 12L94 13L86 20L88 30L79 25L70 29L72 19L65 12L76 12Z"/>
    <circle cx="28" cy="22" r="5.5" fill="url(#${p}trim)" stroke="#8b4e3a"/>
    <path d="M21 65L24 75L34 79L24 82L21 92L18 82L9 79L18 75ZM87 85L89 91L95 93L89 95L87 102L85 95L79 93L85 91Z" fill="${on?'#fffbd5':'#bd814d'}" stroke="#f5b061"/>
    <circle cx="60" cy="122" r="4.3" fill="${on?'#cff0ff':'#252035'}" stroke="#efbf71" stroke-width="1.5"/>`}
  ];
}

function modernLamps(){
  const paint=draw=>(p,on)=>{
    let defs='';
    const url=id=>`url(#${p}${id})`;
    function ramp(id,colors,dir=''){
      const tag=dir.startsWith('cx')?'radialGradient':'linearGradient';
      const stops=colors.split(' ');
      defs+=`<${tag} id="${p}${id}" ${dir}>${stops.map((c,i)=>`<stop offset="${Math.round(i*100/(stops.length-1))}%" stop-color="#${c}"/>`).join('')}</${tag}>`;
      return url(id);
    }
    const down='x2="0" y2="1"';
    const steel=ramp('alloy','162031 485471 707a91 303a50 151b30 424f68 161a27');
    const brass=ramp('brass','63301a c87935 ffe396 e9a851 a35125 72381b');
    const shade=ramp('shade','92a0b6 434d62 242a40 121323',down);
    const wood=ramp('wood','56241e b5572f ee9a51 cc723c 8b3b21 462020');
    const glow=shape=>on?`<g filter="${url('fuzz')}" opacity=".83">${shape}</g>`:'';
    function base(x,light,chrome=steel){
      return `<path d="M${60-x} 123v7a${x} 9 0 0 0 ${2*x} 0v-7" fill="${chrome}" stroke="#0a1022" stroke-width="1.5"/>
        <ellipse cx="60" cy="123" rx="${x}" ry="9.6" fill="${shade}" stroke="#0e1625" stroke-width="1.4"/>
        <path d="M${64-x} 121q${x*.5} -6 ${x} -5" fill="none" stroke="#fafbff" stroke-opacity=".55" stroke-width="1.4"/>
        <ellipse cx="60" cy="123" rx="${x-4}" ry="6.6" opacity=".35" fill="${on?light:'#121b2a'}"/>
        <path d="M55 135h10" stroke="${on?light:'#171721'}" stroke-width="2.7" stroke-linecap="round"/>`;
    }
    const scene=draw({on,ramp,down,steel,brass,wood,shade,glow,base});
    if(on)defs+=`<filter id="${p}fuzz" filterUnits="userSpaceOnUse" x="-42" y="-50" width="208" height="260" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="4"/></filter>`;
    return `<defs>${defs}</defs><g stroke-linejoin="round" stroke-linecap="round">${scene}</g>`;
  };
  return [
    {id:'aurora-loop',name:'Aurora Loop',color:'#9a76ff',art:paint(({on,ramp,down,steel,shade,glow,base})=>{
      const ribbon=ramp('spectrum',on?'32ffed 09d5ff 7167ff d34fff ff368e ff8854 fffd83':'626d7e a3abb6 637188 3b4759', 'x1=".02" y1=".11" x2=".98" y2=".89"');
      const polish=ramp('prism',on?'f4ffff 82ebff e69bff fff2ab':'9cacca 505a6d bcc3d1',down);
      const ring=(stroke,width,dx=0,dy=0)=>`<ellipse cx="${60+dx}" cy="${61+dy}" rx="38" ry="48" fill="none" stroke="${stroke}" stroke-width="${width}" transform="rotate(18 60 61)"/>`;
      return `${base(37,'#a794ff')}
        <rect x="42" y="100" width="32" height="24" rx="6" fill="${steel}" stroke="#121827" stroke-width="1.5"/>
        <ellipse cx="58" cy="122" rx="16" ry="4" fill="${steel}"/>
        ${ring('#0c1527',15,2,1)+ring(shade,12,2,1)+ring('#a4b6c8',11,-1,-.8)+ring('#232437',10,-1,0)}
        ${glow(ring(ribbon,14))}${ring(ribbon,7.5)+ring(polish,2.5,-.7,-.7)}
        <path d="M43 115Q55 119 73 115" stroke="${on?'#ff98bf':'#9ca6bc'}" fill="none" opacity=".8"/>`;
    })},
    draftsman,
    {id:'neon-palms',name:'Neon Palms',color:'#37ffce',art:paint(({on,ramp,down,steel,glow,base})=>{
      const dusk=ramp('dusk',on?'ffe492 ff8456 f63778 b222a5':'93879c 4f435b',down);
      const vinyl=ramp('vinyl','160d35 51386f 77568b 33203d 120c23 39244b 140c25');
      const tube=(d,c,dark)=>`<path d="${d}" fill="none" stroke="#211930" stroke-width="7"/>
        ${glow(`<path d="${d}" fill="none" stroke="${c}" stroke-width="7"/>`)}
        <path d="${d}" fill="none" stroke="${on?c:dark}" stroke-width="4.3"/>
        <path d="${d}" fill="none" stroke="${on?'#fffdf0':'#ffffff'}" opacity="${on ? .8:.27}" stroke-width="1.6"/>`;
      return `${base(39,'#ff80eb',vinyl)}
        <path d="M39 91v31m41-31v31" stroke="${steel}" stroke-width="6"/>
        <path d="M18 87h84a42 42 0 1 0-84 0" fill="#251539" stroke="#281537" stroke-width="2.6"/>
        <path d="M22 83h76a38 38 0 1 0-76 0" fill="${dusk}"/>
        <path d="M21 76h78M24 67h72M29 58h62" fill="none" stroke="#2c163a" stroke-width="3"/>
        ${tube('M28 85 Q46 62 42 36','#ffbb59','#9e7b55')}
        ${tube('M43 35Q18 32 12 55Q26 41 43 35Q23 18 9 33Q25 29 43 35Q44 12 27 10Q37 17 43 35Q55 9 77 17Q57 20 43 35Q71 24 78 46Q62 35 43 35Q62 41 58 58Q54 46 43 35','#1fffbd','#4e8987')}
        ${tube('M13 87q12 7 23 0t24 0 24 0 23 0','#ff52be','#854668')}
        ${tube('M18 99q10 6 21 0t21 0 21 0 21 0','#51dfff','#4c8191')}
        ${tube('M34 111q9-5 18 0t18 0 17 0','#ae71ff','#7e66a2')}`;
    })},
    {id:'moonrise',name:'Moonrise',color:'#ffe0a6',art:paint(({on,ramp,down,wood,glow})=>{
      const moon=ramp('moon',on?'ffffec fffbd8 ffe7a2 f9cb75 ce853f':'eff6ff c2d0db 93a2b6 627289 344254','cx=".38" cy=".32" r=".7"');
      const pit=ramp('pit',on?'a95728 f6b865 fff6bc':'304465 667995 c6d1de',down);
      const shell='<circle cx="60" cy="58" r="47" fill="#ffdc90"/>';
      const craters=[[30,33,8],[20,52,3],[38,45,4],[51,21,5],[69,30,3],[85,41,10],[95,55,4],[75,49,3],[46,63,6],[41,75,3],[59,68,3],[75,81,8],[65,91,3],[25,67,4]];
      const leg=(x,deg)=>`<g transform="translate(${x} 102) rotate(${deg})">
        <rect x="-5" width="10" height="38" rx="2" fill="${wood}" stroke="#42211a" stroke-width="1.7"/>
        <path d="M-1 6V34M2 31V13" stroke="#74341c" opacity=".6"/>
        <path d="M-5 34h10v4h-10z" fill="#4e2821"/></g>`;
      return `<path d="M43 105v21l6 2 4-21M77 105v21l-6 2-4-21" fill="#58251e" stroke="#381a1a"/>
        ${glow(shell)}<circle cx="60" cy="58" r="47" fill="${moon}" stroke="${on?'#ffe4a0':'#586275'}" stroke-width="1.7"/>
        <g opacity="${on ? .39:.53}">${craters.map(([x,y,r])=>`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${(r*.86).toFixed(2)}" transform="rotate(${x-60} ${x} ${y})" fill="${pit}"/>`).join('')}</g>
        <path d="M22 39A43 43 0 0 1 56 15M18 55l.6-5" stroke="#ffffff" stroke-width="2.7" opacity=".53" fill="none"/>
        <path d="M34 104 81 134h7L43 103ZM86 104 39 134h-7L77 103Z" fill="${wood}" stroke="#592917" stroke-width="2"/>
        ${leg(41,20)+leg(79,-20)}
        <path d="M28 91Q60 116 92 91L90 102Q60 126 30 102Z" fill="${wood}" stroke="#532617" stroke-width="1.5"/>
        <path d="M29 91Q60 116 91 91" stroke="${on?'#ffc46b':'#d98855'}" stroke-width="2.5" fill="none"/>`;
    })},
    {id:'tea-house',name:'Tea House',color:'#ffaf57',art:paint(({on,ramp,down,wood,brass,glow})=>{
      const paper=ramp('paper',on?'ffffd4 ffe6a1 ffb94e e7772b a64220':'e2d2b4 c3a988 a38b72 746257 4b4145','cx=".47" cy=".45" r=".67"');
      const lacquer=ramp('rim','2a1117 873327 b95334 76261d 441a1a 1c1016');
      const contour='M38 22C16 31 13 51 14 69S19 105 36 115H84C101 105 105 87 106 69S104 31 82 22Z';
      const ribs=[23,29,35,41,47,53,59,65,71,77,83,89,95,101,107,113].map((y,i)=>{
        const x=[38,28,23,19,17,15,14,14,14,15,16,17,19,22,27,33][i];
        return `<path d="M${x} ${y}Q60 ${y+9} ${120-x} ${y}" fill="none"/>`;
      }).join('');
      return `<path d="M47 24A13 13 0 0 1 73 24" stroke="#38221e" stroke-width="5" fill="none"/>
        <path d="M47 24A13 13 0 0 1 73 24" stroke="${brass}" stroke-width="2.4" fill="none"/>
        <path d="M35 114 26 136H35L51 115M85 114 94 136H85L69 115" fill="${wood}" stroke="#391519" stroke-width="2"/>
        <path d="M56 114v24h8v-24" fill="${lacquer}" stroke="#391519" stroke-width="1.5"/>
        ${glow(`<path d="${contour}" fill="#ffb339"/>`)}
        <path d="${contour}" fill="${paper}" stroke="#71311c" stroke-width="1.7"/>
        <g stroke="#fff7d0" stroke-width="1.8" opacity=".45" transform="translate(0 1.3)">${ribs}</g>
        <g stroke="#8f461c" stroke-width="1.15" opacity=".57">${ribs}</g>
        <path d="M49 24Q27 63 48 115M71 24Q93 63 72 115" fill="none" stroke="#b55420" stroke-width="1.2" opacity=".55"/>
        <path d="M40 23C9 45 16 95 37 115M80 23C111 45 104 95 83 115" fill="none" stroke="#5f221a" stroke-width="3.4"/>
        <path d="M33 17Q60 11 87 17V25Q60 32 33 25ZM31 111Q60 119 89 111V120Q60 127 31 120Z" fill="${lacquer}" stroke="#30151a" stroke-width="1.6"/>
        <ellipse cx="60" cy="17" rx="26" ry="3.4" fill="#32161b" stroke="#b8703e" stroke-width="1.5"/>
        <path d="M34 24Q60 30 86 24M32 113Q60 121 88 113" stroke="${brass}" stroke-width="1.6" fill="none"/>`;
    })}
  ];
}


function refreshedLamps(){
  // Reflection bands are built into the materials so they stay crisp at thumbnail size.
  const model=(id,name,color,draw)=>({id,name,color,art(p,on){
    let defs='';
    const grad=(key,colors,coords='')=>{
      const kind=coords.startsWith('cx=')?'radialGradient':'linearGradient';
      const stops=colors.split(' ').map((s,i,a)=>{
        const [hex,at,alpha]=s.split('/');
        return `<stop offset="${at||i/(a.length-1)}" stop-color="#${hex}" stop-opacity="${alpha||1}"/>`;
      }).join('');
      defs+=`<${kind} id="${p+key}" ${coords}>${stops}</${kind}>`;
      return 'url(#'+p+key+')';
    };
    const y='x2="0" y2="1"',diag='x1=".2" y1="0" x2=".8" y2="1"';
    const spot=(x,y,r)=>`cx="${x}" cy="${y}" r="${r}"`;
    const brass=grad('gold','733725 ca7e41 fff4bf e7aa58 b86830 7c3924 c8793b ffd887 8c4c2e');
    const bevel=grad('bevel','ffeaa9 fff8da e9a655 97431e 632e1b f7b95e',y);
    const ball=grad('ball','fffef1 ffdc83 e79943 863a1f 6c3424 ffd483',spot(.33,.23,.8));
    const flare=grad('flare','fffde3 fff0bc//.62 ffbe78//.2 ff8861//0',spot(.5,.5,.5));
    const oval=(x,y,rx,ry,fill,opacity=1)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" opacity="${opacity}"/>`;
    const line=(d,stroke,width=1,opacity=1)=>`<path d="${d}" stroke="${stroke}" stroke-width="${width}" opacity="${opacity}" fill="none"/>`;
    const shape=(d,fill,opacity=1)=>`<path d="${d}" fill="${fill}" opacity="${opacity}"/>`;
    const scene=draw({on,grad,y,diag,spot,brass,bevel,ball,flare,oval,line,shape});
    return `<defs>${defs}</defs><g stroke-linecap="round" stroke-linejoin="round">${scene}</g>`;
  }});
  return [
    model('peach-cap','Peach Pop','#ff96ac',({on,grad,y,spot,brass,bevel,ball,flare,oval,line,shape})=>{
      const opal=grad('opal',on?'fffde1 fff1ba ffd79d ffa689 f4737c d64267 c12d5c f98296':
        'ffdace ffaea6 e28190 b95778 803653 532741 9e5464',spot(.4,.8,.78));
      const gloss=grad('gloss','fff8ec//.86 ffeede//.36 ffd2bb//0',y);
      const window=grad('window','ffffff//.96 ffffee//.81 fff3d9//0',y);
      const glass=grad('glass',on?'ee7589 b93961 ff9288 ffc399 fff3c2 ffe0aa ff9b80 df4763 b33359 ff9091':
        'c57289 683049 b4486c db7985 ffbaac e08089 9c425f 6a294b 48243f cc7789');
      const uplight=grad('uplight',on?'fffef0 fff4c7//.86 ffc494//.38 ff867c//0':'51203f 74354e//.82 c7717a//0',y);
      const rim=grad('rim',on?'f56977 ffba87 fffcd5 ffd093 ff8d80 e64764 fe9881':
        '9a4961 ed9d97 ffcfb2 d37075 b44769 622140 cd6a82');
      const pool=grad('pool',on?'fffffc fffff3 fff6b7 ffca72 fa7b50 c6354d':'a75d65 8e4559 55233f 311734 a24a5a',spot(.47,.6,.56));
      const drop=grad('drop',on?'fffed7 ffd69d f67d63 b72655 ff9e81':'ffdcc9 ec9291 b04a68 692445 ff9394',spot(.32,.22,.8));
      const dome='M7 63C7 34 28 10 60 10S113 34 113 63Q113 77 60 78Q7 77 7 63Z';
      const stem='M40 68C43 86 39 94 31 110C25 122 25 130 42 132Q60 135 78 132C95 130 95 122 89 110C81 94 77 86 80 68Q60 75 40 68Z';
      return (on?oval(60,73,60,51,flare,.6):'')+
        oval(60,132,31,6.5,'#482035')+
        shape('M28 124V130C28 140.4 92 140.4 92 130V124Z',brass)+
        line('M29 131C34 139 86 139 91 131','#552131',1.2,.75)+
        line('M30 130Q33 134 51 135','#fff0b3',.9)+
        shape(dome,opal)+
        shape('M8.5 58C13 19 45 5 77 14C104 22 111 46 110 58C91 38 47 32 8.5 58',gloss)+
        shape('M14 52C18 31 32 18 52 16C32 22 23 34 20 51Z',window)+
        shape('M25 43Q31 26 47 22Q36 28 31 44Z',window,.72)+
        line('M14 43Q25 15 54 12.4','#fff8db',1.3,.8)+
        line('M61 12Q71 12 78 15','#fff8db',1.1,.5)+
        shape('M99 30Q109 42 110 58L105 55Q106 45 99 30','#ffb8b3',.54)+
        shape('M87 29C88.5 37 89 39 95 40.5C89 42 88.5 44 87 51C85.5 44 85 42 79 40.5C85 39 85.5 37 87 29Z',on?'#fff8d3':'#ffe1d0',.91)+
        oval(96,34,1.35,1.35,'#fff4df',.86)+
        oval(60,65,52.8,14.4,rim)+oval(60,65,51.2,12.4,pool)+
        line('M10 66C16 80 104 80 110 66',on?'#fff1ad':'#f59586',1.1,.87)+
        (on?oval(60,74,55,21,flare,.85):'')+
        shape(stem,glass)+shape(stem,uplight)+
        line('M40 77Q42 91 33 107M80 77Q78 91 87 107',on?'#ffdc97':'#f69899',1.1,.85)+
        shape('M46 77C48 102 32 111 35 123L38 125C38 108 51 103 49 77Z',window,.82)+
        line('M73 92C74 108 87 118 84 125','#ffa59e',1.35,.52)+
        line('M30 115C36 122 84 122 90 115M29 120C35 128 85 128 91 120','#9c3153',1.55,.74)+
        line('M30 114C36 121 84 121 90 114M29 119C35 127 85 127 91 119',rim,1.3)+
        line('M32 128Q37 131 55 131.7','#fff3c6',1.2,.73)+
        oval(97,72,3.3,1.8,bevel)+line('M97 73V95','#77352c',1.35)+
        Array.from({length:8},(_,i)=>oval(97,74+i*2.65,1.29,1.32,ball)).join('')+
        shape('M97 92C95 95 90.6 99 91.7 103A5.5 5.5 0 0 0 102.3 103C103.4 99 99 95 97 92Z',drop)+
        line('M94.4 99Q93 101 94 103','#fffbe7',1.3,.92)+oval(97,94.3,2.6,1.5,bevel);
    }),
    model('drafting-arm','Draftsman','#ffe49a',({on,grad,y,diag,spot,brass,bevel,ball,flare,oval,line,shape})=>{
      const enamel=grad('enamel','07333e 068b89 61e2cc 2fbbb1 138b90 095e70 063342 042634 249192');
      const edge=grad('edge','98fcef 24beb1 0d8488 094454 03202f 156f74',y);
      const round=grad('round','74e7d9 35b7ac 058487 065564 072c40 031d2a 178289',spot(.35,.15,.89));
      const bolt=grad('bolt','ffffff fec881 b67130 602818 d59244 ffe092',diag);
      const reflector=grad('reflector',on?'ffffef fffbcd ffd561 ffa33f a64319':'c9ccbf 909b96 636567 394048 131a25',spot(.47,.66,.65));
      const bulb=grad('bulb',on?'ffffff fffffb fffde9 fffdbc ffd16b':'ffffff cdd6dd b6bec0 959c9f 63717c',spot(.32,.35,.77));
      const steel='#0b2130';
      function pivot(x,y,r){
        return `<g transform="translate(${x} ${y}) scale(${r/9})">`+
          oval(1.5,1.1,9.5,9.5,steel)+oval(0,0,9.3,9.3,bolt)+oval(0,0,8.2,8.2,round)+
          line('M-7 -1A7 7 0 0 1 -1 -7','#aaf6e2',.86)+
          oval(.5,.8,5.2,5.2,steel)+oval(0,0,4.8,4.8,brass)+oval(0,0,3.65,3.65,ball)+
          line('M-1.8 1.55L1.8 -1.55','#623216',1.1)+'</g>';
      }
      function linkage(x,y,u,v){
        const length=Math.hypot(u-x,v-y),angle=Math.atan2(v-y,u-x)*180/Math.PI;
        const coils=Math.floor((length-26)/2.1);
        return `<g transform="translate(${x} ${y}) rotate(${angle})">`+
          [-5.6,5.6].map(k=>line(`M0 ${k}H${length}`,steel,6)+
            `<rect x="0" y="${k-2.3}" width="${length}" height="4.6" fill="${edge}"/>`).join('')+
          [10,length-10].map(dx=>line(`M${dx} -5V5`,steel,3.6)+line(`M${dx} -5V5`,brass,2.4)).join('')+
          line(`M10 0H${length-10}`,'#572e1c',2.8)+line(`M10 -.3H${length-10}`,'#ffd378',1.3)+
          `<rect x="13" y="-2.6" width="${length-26}" height="5.2" rx="1" fill="${bevel}"/>`+
          Array.from({length:coils},(_,i)=>line(`M${14+i*(length-26)/coils} -2.4l-1.1 4.8`,'#632c12',.86,.94)).join('')+'</g>';
      }
      return oval(60,131,37,7.6,steel)+
        shape('M22 123V129C22 140.8 98 140.8 98 129V123Z',enamel)+
        line('M23 129C23 139 97 139 97 129',brass,1.6)+
        oval(60,123,38,8.8,edge)+
        shape('M23 123C24 119 30 111 59 111S95 118 97 123C97 133 23 133 23 123Z',round)+
        line('M26 122Q30 115 51 113.3','#98ffdd',1.4,.7)+
        line('M28 125Q44 132 81 127.5','#6fe4c5',.7,.6)+
        (on?oval(43,117,18,5.5,flare,.42):'')+
        oval(45,120,6,2.6,steel)+shape('M40.5 120V117H49.5V120Q45 122.9 40.5 120Z',brass)+oval(45,117,4.5,1.65,bevel)+
        oval(74,120,14,3.6,steel)+shape('M62 119V115H86V119C86 123 62 123 62 119Z',brass)+oval(74,115,12,3.2,round)+
        shape('M65 115V108H83V115Q74 119 65 115',enamel)+
        line('M76 115Q113 85 109 61Q106 34 55 16','#081a24',2.25)+
        linkage(74,109,103,64)+linkage(103,64,57,20)+pivot(74,109,9.4)+pivot(103,64,9.7)+
        `<g transform="translate(47 17) rotate(22)">`+
          (on?oval(0,52,38,29,flare,.68):'')+
          `<rect x="-7.4" y="-9" width="15" height="22" rx="5" fill="${brass}" stroke="#422d27" stroke-width="1.1"/>`+
          line('M-6 -5Q0 -7 6 -5','#ffefb1',.9)+line('M-6 -2Q0 -4 6 -2','#77341b',1.5)+
          shape('M-12 18V10C-12 3 12 3 12 10V18Z',enamel)+
          line('M-11 11Q0 7 11 11M-11 14Q0 10 11 14',steel,1.6)+
          line('M-12 17Q0 12 12 17',brass,2.8)+
          shape('M-27 46C-25 33 -19 22 -12 17Q0 12 12 17C19 22 25 33 27 46Z',enamel)+
          shape('M-24 39Q-17 19 -8 18Q-15 25 -17 36Z','#aeffeb',.66)+
          line('M-12 18Q-23 28 -26 43','#93edcf',1.1)+
          line('M11 18Q22 28 25 43','#49bcb3',.9,.67)+
          oval(0,46,27.7,11.4,edge)+oval(0,46.7,26.6,10.3,bevel)+oval(0,46.7,25.3,9.1,reflector)+
          line('M-22 45.5Q-17 40 2 39.3',on?'#fff6b3':'#babda9',1.5,.76)+
          oval(0,45,10,5,on?'#ffdf73':'#65635a')+oval(0,48,9.1,8.4,bulb)+
          (on?oval(0,50,30,18,flare,.92)+oval(0,48,7.2,6.7,'#fffffb'):line('M-5 47Q-4 44 -1 44','white',1.6,.74))+
          '</g>'+pivot(57,20,7.15);
    })
  ];
}

function cabinLamps(){
  const lamp=(id,name,color,draw)=>({id,name,color,art:(p,on)=>{
    let defs='';
    const paint=(key,colors,radial='')=>{
      const tag=radial?'radialGradient':'linearGradient',stops=colors.split(' ');
      defs+=`<${tag} id="${p}${key}" ${radial}>${stops.map((c,i)=>`<stop offset="${i/(stops.length-1)}" stop-color="#${c}"/>`).join('')}</${tag}>`;
      return 'url(#'+p+key+')';
    };
    const oval=(x,y,rx,ry,fill)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
    const line=(d,c,w=1)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
    const shape=(d,c,s='#382222',w=1.2)=>`<path d="${d}" fill="${c}" stroke="${s}" stroke-width="${w}"/>`;
    const brass=paint('br',on?'562617 c28232 fff1aa e5a447 8f4a1c 602f1c d78931 5f2d19':'45251a 996332 ebbe7b 9e6730 583529 bd884a 402324');
    const wood=paint('oak','3d2019 914120 d98141 9e4827 6a2916 372021');
    const glass=paint('glass',on?'fff1a9 ffa334 cc5e1f 67332a':'a7c9d2 5d737f 394957 212937','cx=".48" cy=".63" r=".61"');
    const gleam=on?'#fffacb':'#b3ccdb';
    const foot=(w,base=brass)=>shape(`M${60-w} 127v5a${w} 7 0 0 0 ${w*2} 0v-5`,base)+
      oval(60,127,w,7,base)+oval(60,126,w-2,5.8,'#45241b')+oval(60,125,w-4,5,base);
    const flame=(x,y,k=1)=>`<g transform="translate(${x} ${y}) scale(${k})">`+line('M0 1L-1-5','#301922',2)+
      (on?oval(0,-12,11,16,glass)+shape('M0-1Q-9-3-5-13L1-27C0-16 14-4 0-1','#ffda58','#ffb93c')+
        shape('M0-1Q-6-4 0-16Q7-2 0-1','#fffdf4','none'):'')+'</g>';
    const body=draw({on,paint,oval,line,shape,brass,wood,glass,gleam,foot,flame});
    return `<defs>${defs}</defs><g stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
  }});
  return [
    lamp('brass-hurricane','Old Harbor','#ffb246',({oval,line,shape,brass,glass,gleam,foot,flame})=>{
      const chimney='M44 12Q60 16 76 12C74 44 73 45 82 60Q89 74 74 85Q60 91 46 85Q31 74 38 60C47 45 46 44 44 12Z';
      return foot(26)+shape('M43 125Q55 118 51 110H69Q65 118 77 125Q60 130 43 125',brass)+oval(60,118,11,3,brass)+
        shape('M46 87C-1 97 31 115 60 115S121 97 74 87Z',brass)+oval(60,100,35,7,'#713821')+
        oval(60,99,35,6,brass)+oval(60,96,29,5,'#784222')+oval(60,95,28,5,brass)+
        shape(chimney,glass,'#bb9475')+oval(60,12,16,4,'#dab289')+oval(60,12,14,2.5,'#503431')+
        flame(60,79,1.45)+oval(60,82,12,5,'#602d19')+oval(60,80,9,3,brass)+
        line('M48 19Q51 48 43 59Q37 69 43 74',gleam,3)+line('M71 26Q70 49 78 60',gleam,1.3)+
        shape('M41 81Q60 87 79 81V92Q60 99 41 92Z',brass)+
        Array.from({length:8},(_,i)=>oval(45+i*4.3,89-.031*(15-i*4.3)**2/4,1.2,2.4,'#60361e')).join('')+
        line('M76 89L91 85','#ba7b38',3)+oval(92,85,3,6,brass)+line('M34 98L44 96','#ffed9d',2);
    }),
    lamp('pine-lodge','Pine Lodge','#ffb463',({on,paint,oval,line,shape,brass,wood,foot})=>{
      const linen=paint('linen',on?'ffffcf ffde8a e8a34f a75124':'dcc8a3 b7a17d 94745c 644b3d','cx=".46" cy=".58" r=".67"');
      const horn='M59 119Q58 105 36 99Q17 91 17 74Q22 89 31 89Q24 82 29 67Q28 89 43 94Q36 86 40 73Q40 91 55 98Q50 90 53 78L61 98L64 115Z';
      const half=shape(horn,'#c79057','#653416')+line('M59 111Q57 101 39 96Q31 94 27 89M46 95Q39 87 40 78','#ffdfaa',2.4);
      const trees=[24,14,19,33,22,11,28,20,12,31,19].map((h,i)=>
        `<path transform="translate(${16+i*8.7} ${60+6*Math.sin(i*.314)}) scale(${h/28})" d="M0-28L-4-17H-2L-6-11H-3L-9-3H-1V1H1V-3H9L3-11H6L2-17H4Z"/>`).join('');
      return foot(33,wood)+oval(60,122,24,5,brass)+shape('M42 122L56 108V55H64V108L78 122Q60 128 42 122',wood)+
        half+`<g transform="translate(120) scale(-1 1)">${half}</g>`+oval(60,115,8,6,brass)+oval(60,12,5,6,wood)+
        shape('M28 15Q60 9 92 15L112 61Q60 78 8 61Z',linen,'#82431e')+
        `<g fill="#473323" opacity=".86">${trees}</g>`+
        line('M28 16Q60 21 92 16M9 60Q60 74 111 60','#713617',4)+
        '<path d="M28 16Q60 21 92 16M9 60Q60 74 111 60" fill="none" stroke="#ffca74" stroke-dasharray="2 4"/>';
    }),
    lamp('forge-edison','Foundry','#ff923f',({on,paint,oval,line,shape,brass,wood,gleam,foot})=>{
      const pipe=paint('iron','121421 383747 80838a 41404b 141722 353748');
      const bulb=paint('bulb',on?'fff7b7 ffb13a a34317 351922':'778596 404957 202534 121824','cx=".45" cy=".55" r=".65"');
      const filament='M76 62L71 90L76 86L78 98L81 68L84 98L86 86L91 90L86 62';
      return foot(45,wood)+oval(37,123,18,5,pipe)+shape('M30 121V30Q30 13 48 13H73Q88 13 88 31V38H74V31Q74 26 69 26H49Q44 26 44 31V121Z',pipe)+
        line('M35 105V31Q35 18 48 18H73Q80 18 81 23','#929497',2)+
        [31,96,111].map(y=>shape(`M27 ${y}h20v10H27Z`,pipe)+oval(37,y,10,2,brass)).join('')+
        shape('M70 48C71 61 55 63 55 84A26 26 0 0 0 107 84C107 63 91 61 92 48Z',bulb,'#dba05b',1.7)+
        line('M73 50L76 62M89 50L86 62','#30212b',2)+
        (on?line(filament,'#ff7a13',4):'')+line(filament,on?'#ffffd5':'#be8553',1.6)+
        line('M69 64Q56 75 61 91',gleam,3)+line('M100 78Q104 91 94 99',gleam,1.3)+
        shape('M67 33H95V50Q81 55 67 50Z',brass)+[33,37,47].map(y=>line(`M68 ${y}q13 4 26 0`,'#562b19',2)).join('')+oval(82,42,3,3,'#3a2222');
    }),
    lamp('red-rail','Rail Yard','#ff843d',({on,paint,oval,line,shape,brass,glass,gleam,foot,flame})=>{
      const red=paint('red',on?'551625 b41318 ff7560 e72017 8b1018 430f1d d22b24 74101b':'391627 77181a da5549 99161f 4b1724 8f2223');
      const handle='M26 69Q11 26 44 14Q60 3 76 14Q109 26 94 69';
      const frame='M36 119C14 99 17 57 42 52M84 119C106 99 103 57 78 52';
      return line(handle,'#1d1822',4)+line(handle,'#b5845a',1.5)+line(frame,'#391b22',11)+line(frame,'#c12523',8)+line(frame,'#ff9473',1.4)+
        foot(35,red)+shape('M25 127L33 111H87L95 127Q60 138 25 127',red)+oval(60,112,28,6,red)+
        shape('M41 52Q17 116 60 111Q103 116 79 52Z',glass,'#eeaf81',2)+flame(60,105,1.5)+
        line('M44 61Q37 82 40 93',gleam,3)+oval(60,107,15,3,brass)+
        line('M32 59L86 109M88 59L34 109M28 85Q60 93 92 85','#472025',3)+
        line('M32 58L86 108M88 58L34 108M28 84Q60 92 92 84','#d89766',1)+
        shape('M46 28H74V42L93 54Q60 66 27 54L46 42Z',red)+oval(60,29,18,4,red)+oval(60,39,17,3,'#54232a')+
        [50,55,60,65,70].map(x=>oval(x,35,1.4,2.4,'#431f22')).join('')+oval(60,122,8,5,brass);
    }),
    lamp('amber-cloche','Ember Bell','#ffb45b',({on,paint,oval,line,shape,brass,wood,gleam,foot,flame})=>{
      const wax=paint('wax',on?'fffbd6 ffeeaa f1b256 b36135':'f1dfc0 ccb596 906f5c','cx=".42" cy=".04" r=".99"');
      return foot(42,wood)+oval(60,122,37,7,brass)+oval(60,121,34,6,'#53251c')+
        shape('M24 120V60A36 36 0 0 1 96 60V120Q60 134 24 120Z',on?'#774028':'#31434d','#cfbda6',2)+
        oval(60,119,33,6,wood)+shape('M38 78Q60 84 82 78V117Q60 124 38 117Z',wax,'#a16037')+
        oval(60,78,22,5,wax)+oval(60,78,13,2.5,on?'#faba56':'#8a6c54')+flame(60,78,1.5)+
        line('M42 82V96M47 84V90M71 83V102M76 82V87',on?'#fff1a9':'#dfc8a8',3)+
        line('M31 100V62Q31 40 49 34',gleam,3.5)+line('M89 67V111M85 48Q88 53 89 58',gleam,1.6)+
        oval(60,24,10,3,brass)+oval(60,15,8,9,brass)+oval(57,11,2,2,gleam)+line('M26 118Q60 130 94 118',gleam,1.5);
    })
  ];
}

function galleryLamps(){
  const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  const ellipse=(x,y,rx,ry,c)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`;
  const path=(d,c='none',line='none',w=1)=>`<path d="${d}" fill="${c}" stroke="${line}" stroke-width="${w}" stroke-linejoin="round"/>`;
  function model(id,name,color,draw){
    return {id,name,color,art:(p,on)=>{
      let defs='';
      function paint(key,colors,axis){
        const tag=axis==='spot'?'radialGradient':'linearGradient';
        defs+=`<${tag} id="${p+key}" ${axis==='spot'?'cx=".45" cy=".63" r=".68"':axis==='down'?'x2="0" y2="1"':''}>`+
          colors.map((c,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join('')+`</${tag}>`;
        return 'url(#'+p+key+')';
      }
      const gold=paint('metal',on?['#562921','#ce8845','#fff3b4','#c67a36','#824122','#ffcf78','#6a3123']:
        ['#41292a','#895139','#edd7aa','#ac7750','#5c3432','#c08f65','#4f2e29']);
      const dark=paint('dark',['#111721','#344148','#141c2a','#0a1019','#2a343a']);
      const foot=(x,r)=>ellipse(x,133,r,5.5,'#13151c')+
        path(`M${x-r} 132v-6h${2*r}v6c0 7-${2*r} 7-${2*r} 0`,gold)+
        ellipse(x,126,r,5.7,dark)+ellipse(x,125,r-5,4,gold)+ellipse(x,124,r-7,3.4,dark);
      const body=draw({p,on,paint,gold,dark,foot});
      return '<defs>'+defs+'</defs>'+body;
    }};
  }
  return [
    model('deco-fan','The Gatsby','#79ffe5',({on,paint,gold,dark,foot})=>{
      const tint=paint('crystal',on?['#faffef','#adfff3','#53e0d0','#119688']:['#94b8b0','#71a499','#427879','#264649'],'down');
      const rib=paint('rib',on?['#247c82','#eafff0','#b5f8e1','#2bafa1']:['#21484a','#90b8b1','#507978','#1c4647']);
      return foot(60,36)+path('M37 125V114H44V94H76V114H83V125Z',dark,'#d09c59',1.5)+
        repeat(9,i=>{
          const j=Math.abs(4-i),h=95-j*7;
          return `<g transform="translate(60 105) rotate(${(i-4)*12})">`+
            path(`M0 0L-10 -${h-4}L0 -${h+3}L10 -${h-4}Z`,tint,'#80502b',2)+
            path(`M0 -11L-6 -${h-6}L0 -${h-1}L6 -${h-6}Z`,rib)+
            path(`M-9 -${h-4}L0 -${h+2}L9 -${h-4}`,'none','#ffdb89',1.4)+'</g>';
        })+path('M33 97L60 74L87 97V102L60 86L33 102Z',gold)+
        path('M40 106L60 85L80 106V112H40Z',dark,'#ffcf72',2)+
        path('M53 103L60 92L67 103L60 114Z',tint,'#cb9147',2)+
        path('M36 116H84V120H36Z',gold);
    }),
    model('blue-willow','Blue Willow','#ffeab4',({on,paint,gold,dark})=>{
      const china=paint('china',['#667892','#dde6ef','#f8faf4','#e3ecf3','#7d91b3','#324766']);
      const linen=paint('linen',on?['#fffffa','#fffdd4','#ffe393','#d5904c']:['#e4ddd0','#cdc0ac','#ada49a','#786b68'],'spot');
      const blue='#194989';
      return ellipse(60,133,22,5,dark)+ellipse(60,131,23,5,gold)+
        path('M41 131C37 118 15 82 45 76V67H75V76C105 82 83 118 79 131Q60 136 41 131Z',china,'#36516d')+
        path('M45 75Q60 80 75 75M35 84Q60 91 85 84M39 124Q60 131 81 124M41 129Q60 135 79 129','none',blue,2.5)+
        repeat(3,i=>`<g transform="translate(${39+21*i} ${i===1?105:102}) scale(${i===1?1:.57} 1)">`+
          repeat(6,j=>`<g transform="rotate(${j*60})">`+ellipse(0,-6,3.8,5.7,blue)+ellipse(-.6,-6,1,3,'#81a6ce')+'</g>')+
          ellipse(0,0,3.4,3.4,'#f6fbff')+ellipse(0,0,2,2,blue)+
          path('M-14 2Q-15 -13 -4 -14Q-10 -10 -14 2M-11 7Q-3 17 10 12Q-8 23 -11 7M7 -13Q15 -14 14 2Q10 -8 7 -13',blue)+'</g>')+
        path('M36 98Q37 85 48 82','none','#ffffffaa',3)+ellipse(60,70,18,4,gold)+
        ellipse(60,60,51,10,on?'#fff4bb':'#786354')+ellipse(60,16,33,5.5,gold)+ellipse(60,10,3.3,5,dark)+
        path('M27 16Q60 26 93 16L111 60Q60 76 9 60Z',linen,'#bc986b',1.5)+
        path('M27 19Q60 29 93 19M11 57Q60 72 109 57','none','#234477',2);
    }),
    model('cabaret','Cabaret','#ff8363',({on,paint,gold,foot})=>{
      const shade=paint('velvet',on?['#ffc167','#f55a44','#a61342','#520e34']:['#ac4557','#7f1839','#591731','#300d28'],'spot');
      const hem='M10 53q8 17 19 5q9 18 20 3q11 18 22 0q11 15 20 -3q11 12 19 -5';
      return foot(60,29)+path('M44 123Q60 115 55 97L50 72H70L65 97Q60 115 76 123Q60 127 44 123',gold)+
        ellipse(60,97,10,11,shade)+ellipse(57,94,2.4,3.6,'#ffc299')+ellipse(60,107,11,3,gold)+ellipse(60,87,11,3,gold)+
        ellipse(60,55,49,12,on?'#ffab62':'#65223b')+
        repeat(33,i=>{
          const x=12+3*i,y=60+9*Math.sin(i*Math.PI/32)+4*Math.cos((i-3)*Math.PI/3.3);
          return path(`M${x} 52V${y+9}`,'none',i%2?'#ecb56c':'#b0633b',1.6)+ellipse(x,y+10,1.48,2.6,i%2?'#ffcf74':'#ad2840');
        })+
        path(hem+'Q91 27 76 17Q60 12 44 17Q29 27 10 53Z',shade)+
        path('M46 17Q34 28 29 58M54 17Q49 34 49 61M66 17Q71 34 71 61M74 17Q86 28 91 58','none','#edbb79',1.5)+
        path(hem,'none',gold,3.4)+ellipse(60,17,17,4,gold)+ellipse(60,11,5,6,gold)+
        ellipse(59,10,1.6,2.6,'#fff8cc');
    }),
    model('wicker','Woven Sun','#ffb449',({p,on,paint})=>{
      const wood=paint('teak',['#593328','#d38148','#82502c','#563329']);
      const bulb=paint('bulb',on?['#fffef0','#ffdb75','#f69934','#97451b']:['#dbc4a2','#b18e66','#80634c','#512f21'],'spot');
      const shade='M39 19Q-10 81 29 98Q60 111 91 98Q130 81 81 19Z';
      return path('M41 90L24 136H31L53 93M79 90L96 136H89L67 93M56 92V138H64V92',wood,'#522b21',1.4)+
        `<defs><pattern id="${p}basket" patternUnits="userSpaceOnUse" width="10" height="14">
          <path d="M-5 7L5 -7M0 14L10 0M5 21L15 7M-5 7L5 21M0 0L10 14M5 -7L15 7" stroke="#76391d" stroke-width="2.4" fill="none"/>
          <path d="M0 13L10 -1M0 1L10 15" stroke="#f2c17c" stroke-width="1" fill="none"/></pattern></defs>`+
        ellipse(60,19,21,6,wood)+path(shade,bulb,'#724123',2)+path(shade,'url(#'+p+'basket)')+
        path('M39 19Q60 27 81 19M19 90Q60 108 101 90M26 96Q60 111 94 96','none',wood,3.7)+
        path('M45 21Q11 75 37 101M75 21Q109 75 83 101M54 22Q43 75 53 103M66 22Q77 75 67 103','none','#a9622d',2.3)+
        path('M40 18Q60 24 80 18M21 89Q60 106 99 89','none','#ffe3ac',1.2);
    }),
    model('saffron','Saffron Arc','#ffcf61',({on,paint,gold,dark,foot})=>{
      const shell=paint('ochre',on?['#ac4e08','#ffcb3b','#fff186','#ee9d0a','#c16b08','#6d320d']:['#703806','#d79424','#f9c958','#bf751b','#8a490d','#452711']);
      const arc='M45 124C-16 74 29 -4 68 18Q82 25 82 42';
      return foot(45,33)+path(arc,'none','#492e22',7)+path(arc,'none',gold,5.3)+
        path('M24 94Q7 46 43 21','none','#ffdf87',1.5)+ellipse(45,123,8,4,gold)+
        `<g transform="translate(82 40) rotate(15)">`+ellipse(0,-1,7,9,dark)+
        path('M-32 38Q-30 1 0 0Q30 1 32 38Z',shell,'#864005',1.2)+
        path('M-26 26Q-20 9 -6 7','none','#fff9ca99',3.5)+
        ellipse(0,38,32,6,dark)+ellipse(0,39,28,4.6,on?'#fff4c0':'#7d756f')+
        ellipse(0,41,11,7,on?'#ffffea':'#b8b2a2')+'</g>';
    })
  ];
}

function dreamLamps(){
  const each=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
  const oval=(x,y,w,h,c)=>`<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${c}"/>`;
  const line=(d,c,w=1)=>`<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none"/>`;
  const star=(x,y,s)=>`<path transform="translate(${x} ${y}) scale(${s})" d="M0-8Q1-1 5 0Q1 1 0 8Q-1 1-5 0Q-1-1 0-8" fill="#fffedb"/>`;
  const lamp=(id,name,color,draw)=>({id,name,color,art:(p,on)=>{
    let defs='';
    const grad=(key,colors,axis='')=>{
      const tag=axis==='r'?'radialGradient':'linearGradient', stops=colors.split(' ');
      defs+=`<${tag} id="${p}${key}" ${axis==='r'?'cx=".4" cy=".38" r=".66"':axis==='v'?'x2="0" y2="1"':''}>${stops.map((v,i)=>`<stop offset="${i/(stops.length-1)}" stop-color="#${v}"/>`).join('')}</${tag}>`;
      return 'url(#'+p+key+')';
    };
    const metal=grad('case','152232 426080 96b1c4 4c5977 20283b 10162d 53607c 142133');
    const glow=on?color:'#223041';
    const base=(r=42)=>`<path fill="${metal}" stroke="#141225" stroke-width="1.6" d="M${60-r} 119v9a${r} 10 0 0 0 ${r*2} 0v-9"/>`+
      oval(60,119,r,10,'#30374d')+oval(60,118,r-3,8,glow)+line('M49 133q11 1.8 22 0',glow,2.6);
    const body=draw({on,grad,metal,base,glow});
    return `<defs>${defs}</defs><g stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
  }});
  return [
    lamp('tide-pool','Tide Pool','#27eeff',({on,grad,metal,base})=>{
      const sea=grad('sea',on?'d4ffff 35e4ef 0691ce 17529c 202858':'95afbb 60859f 375972 263753','v');
      const fish=(x,y,s,c)=>`<g transform="translate(${x} ${y}) scale(${s} ${Math.abs(s)})">
        <path fill="#ffe688" d="M-7-5Q-2-15 5-8L8 1L-4 10Z"/>
        <path fill="${c}" stroke="#c35735" stroke-width=".9" d="M-11 0Q2-15 15 0Q3 14-11 1L-20 7Q-17-1-20-8Z"/>
        ${line('M1-6Q-2 0 1 6','#fff8df',3)+oval(8,-1,2,2,'#12152a')+oval(8.45,-1.6,.65,.65,'#fff')}</g>`;
      return base(46)+`<path fill="${sea}" stroke="#216482" stroke-width="1.6" d="M18 24a42 8 0 0 1 84 0v92a42 9 0 0 1-84 0Z"/>
        ${oval(60,32,41,6,on?'#b1fffa':'#7ba2ba')}
        ${each(8,i=>`<path transform="translate(${i<4?35:83} 116) rotate(${(i%4)*14-21}) scale(${.52+(i*3%7)*.078})" d="M0 3C-17-18 6-24-8-54C15-25-4-25 4 1Z" fill="${['#0b8a95','#41daa1','#107d86','#88efae'][i%4]}"/>`)}
        ${each(13,i=>oval(24+6*i,116+(i*5)%6,5,3.6,['#82a4cb','#577297','#f1b486'][i%3]))}
        ${fish(51,58,1.1,'#ff8829')+fish(72,86,-.86,'#ff5365')}
        <g fill="none" stroke="white" opacity=".8">${[[71,52,2],[78,44,3],[46,80,2.8],[43,73,1.4],[87,64,1.5]].map(([x,y,r])=>oval(x,y,r,r,'none')).join('')}</g>
        ${line('M25 35V88M25 95v6','#ffffff75',4)+line('M97 33v78','#bcffff90',2)}
        <path fill="${metal}" d="M15 18h90v9a45 8 0 0 1-90 0Z"/>${oval(60,18,45,8,'#293b51')+oval(60,17,39,5,'#4e6179')+line('M22 28q32 8 76 1',on?'#bcffff':'#57748d',2)}`;
    }),
    lamp('saucer','Roswell','#90ff84',({on,grad,metal,base,glow})=>{
      const glass=grad('hatch',on?'f8ffec abffdb 34bbad 1a5367':'d1dcea 6690a1 293556','r');
      const hull=grad('hull','ffe4a2 fe7146 af2534 60253b','v');
      const beam=grad('beam',on?'f6ff98 adff8c 5dd6a3':'7b8f98 384859','v');
      return base(48)+`<path fill="#203c4d" d="M13 118Q30 84 60 103Q91 81 107 118Q62 132 13 118"/>
        ${each(6,i=>`<path transform="translate(${[22,30,40,77,87,97][i]} 117) scale(${[.5,.85,.58,.63,1,.47][i]})" fill="#0f2532" d="M0-39L-8-20H-4L-10-9H-6L-12 0H12L6-9H10L4-20H8Z"/>`)}
        <path d="M50 55 26 117Q60 129 94 117L70 55Z" fill="${beam}" opacity="${on?.7:.18}"/>
        ${on?line('M54 61 39 111M67 64 79 112','#f3ff9e',1.3)+star(55,88,.68)+star(68,74,.45)+star(65,105,.48):''}
        ${oval(60,117,30,5,on?'#ddff98':'#39465c')+oval(60,53,38,10,metal)+oval(60,59,18,5,glow)}
        <path d="M9 45Q60 7 111 45V50Q64 68 9 50Z" fill="${hull}" stroke="#4d2032" stroke-width="1.5"/>
        ${oval(60,45,52,10,metal)+oval(60,44,49,8,'#252f4b')}
        ${each(7,i=>oval(17+i*14.3,50-((i-3)**2)*.6,3.7,2.2,on?'#f9ff9d':'#af6974'))}
        <path d="M35 35C38 1 82 1 85 35Q64 44 35 35" fill="${glass}" stroke="#294360" stroke-width="2"/>
        ${line('M44 24Q49 15 61 15','#fff',3.5)+line('M35 35Q60 43 85 35','#ffaf5f',3)}`;
    }),
    lamp('ion-glass','Ion Storm','#df58ff',({on,grad,metal,base})=>{
      const sky=grad('sky',on?'482077 140949 200b50 9a3dca':'48506b 24223d 131526 7185a2','r');
      const orb=grad('orb',on?'ffffff ffe4ff ff72cf ac2cfd':'7688a2 445069 18162c','r');
      const arc=each(13,i=>`<g transform="translate(60 59) rotate(${i*360/13})">
        ${line('M0 0Q'+((i%4)*4-7)+'-16 2-23L-2-28Q'+((i%3)*6-5)+'-36 0-47',i%2?'#69dcff':'#ff78ec',i%2?1.4:2.3)}
        ${line('M-2-28Q-11-28-12-44','#d698ff',.8)+oval(0,-46,2.3,2.6,'#fff2fa')}</g>`);
      return base(36)+`<path fill="${metal}" d="M44 91 33 119Q60 128 87 119L76 91Z"/>
        ${oval(60,59,51,51,'#90a9d2')+oval(60,59,49.6,49.6,sky)}
        <path fill="${metal}" d="M55 60 52 107H68L65 60Z"/>
        ${on?arc:''}${oval(60,59,12,12,orb)}
        ${line('M22 42Q30 23 51 18','#ffffff85',5)+line('M93 85Q104 72 104 55','#e9eaff76',2.2)+oval(19,51,2,3,'#ffffff96')}`;
    }),
    lamp('fairy-cap','Foxglove','#ffb254',({on,grad,base})=>{
      const silk=grad('silk',on?'ff9956 fffee3 ffd58d b8543a':'a37a61 e5c596 b79079 72534b');
      const cap=grad('cap',on?'ffce78 ff7032 ed3439 911339':'f1ac85 be4936 722535 411e31','r');
      const moss=grad('moss','a2d448 58853e 19383b','v');
      return base(43)+oval(60,117,41,11,moss)+`<path d="M47 61Q58 80 42 110C32 129 85 127 78 110Q66 82 75 60Z" fill="${silk}" stroke="#ad6635"/>
        ${oval(60,63,51,13,on?'#ffdc81':'#a77768')}
        ${each(19,i=>line('M60 60L'+(11+5.4*i)+' '+(74-((9-i)**2)*.125),'#cc7637',1.1))}
        <path d="M9 64C5 48 33 13 55 11S113 44 111 64Q59 49 9 64" fill="${cap}" stroke="#9a3735" stroke-width="1.4"/>
        ${[[23,49,5],[40,32,6],[65,23,7],[86,38,5],[54,46,8],[98,51,3],[74,47,3]].map(([x,y,r])=>oval(x,y,r,r*.76,on?'#fffad7':'#ddc2aa')).join('')}
        ${each(9,i=>oval(25+i*9,119+(i%4),7,i%3+4,moss))}
        ${on?star(33,89,.72)+star(89,98,.9)+star(24,104,.43)+star(94,83,.38):''}`;
    }),
    lamp('prism-grove','Prism Isle','#9cf0ff',({on,grad,base})=>{
      const gem=(x,y,r,s,key,lit,dark)=>{
        const fill=grad(key,on?lit:dark,'v');
        return `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">
          <path fill="${fill}" stroke="${on?'#b4faff':'#657790'}" d="M0-106 17-82V-8L4 1-18-9V-80Z"/>
          <path fill="#ffffff70" d="M0-106-6-72-18-80ZM-6-72-1-4-18-9-18-80Z"/>
          <path fill="#31087654" d="M0-106 17-82 8-72ZM8-72 17-82V-8L7-3Z"/>
          ${line('M-18-80-6-72 8-72 17-82M-6-72 0-106 8-72 7-3M-6-72-1-4','#ffffff95',1.3)}</g>`;
      };
      return base(46)+gem(48,117,-24,.8,'cyan','f1fff7 4ae4ed 2078c8','bfd2da 407e97 344357')+
        gem(72,115,21,.82,'pink','fff6cf ff9cc7 a052ef','c8b5bc 95548d 43315d')+
        gem(58,120,2,1.05,'purple','f8f2ff c493ff 6539f1','c3b4dd 7970a5 412e65')+
        gem(46,125,-28,.5,'rose','fff4ca ff8fcd 9053dc','d5b8a6 965886 413055')+
        gem(65,125,28,.6,'mint','f9ffff 7fffee 3198ca','c8d5d8 6ba4a6 364567')+
        (on?star(36,33,.82)+star(93,59,.8)+star(52,81,.66)+star(79,21,.47):'');
    })
  ];
}

const [peachPop,draftsman]=refreshedLamps();
const options=[...classicLamps(),...retroLamps(),...modernLamps(),...galleryLamps(),...cabinLamps(),...dreamLamps()];
const storageKey='hubbahub:desk-lamp:1';
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const read=()=>{
  let s;
  try{s=JSON.parse(localStorage.getItem(storageKey));}catch{}
  return {lamp:options.some(o=>o.id===s?.lamp)?s.lamp:options[0].id,
    visible:s?.visible!==false,on:s?.on!==false,power:clamp(Number(s?.power)||.72,.15,1),
    place:clamp(Number(s?.place)||0,0,1)};
};
const style=`
  :host{display:block;position:relative;isolation:isolate;--size:var(--desk-size,clamp(93px,17dvh,177px));font:14px/1.3 var(--hub-font,system-ui)}
  *{box-sizing:border-box}
  button{font:inherit;color:inherit;cursor:pointer;background:none;border:none;padding:0}
  button:focus-visible{outline:2px solid var(--bc-primary,#3baa95);outline-offset:2px}
  [hidden]{display:none!important}
  .stage{display:flex;align-items:flex-end;position:relative;min-height:69px;pointer-events:none}
  .stage::before,.stage::after{content:"";flex:var(--place,0) 0 0px}
  .stage::after{flex-grow:calc(1 - var(--place,0))}
  .stage button{pointer-events:auto}
  .source{position:relative;width:calc(var(--size)*.81);height:var(--size);min-width:0;border-radius:20px;
    touch-action:none;user-select:none;-webkit-touch-callout:none;cursor:grab}
  .source:active{cursor:grabbing}
  .source[data-drag=power]{cursor:ns-resize}
  .source>svg{height:100%;width:100%;position:relative;overflow:visible;pointer-events:none;
    filter:brightness(var(--light,1)) drop-shadow(2px 4px 4px #050b232e)}
  .source[aria-pressed=true]{--light:calc(.57 + var(--power)*.57)}
  .source::before,.source::after{content:"";position:absolute;pointer-events:none;opacity:0}
  .source::before{
    inset:-123% -200% -6% -62%;background:radial-gradient(ellipse 55% 62% at 31% 75%,
    color-mix(in srgb,var(--glow) 85%,transparent),color-mix(in srgb,var(--glow) 30%,transparent) 33%,transparent 82%);
    mask-image:linear-gradient(to left,transparent,black 30% 73%,transparent),linear-gradient(to top,transparent,black 18%);
    mask-composite:intersect;
  }
  .source::after{z-index:-1;left:-44%;right:-52%;height:24%;bottom:-5%;background:radial-gradient(ellipse,var(--glow),transparent 67%)}
  .source[aria-pressed=true]::before{opacity:var(--power)}
  .source[aria-pressed=true]::after{opacity:calc(var(--power)*.45)}
  /* Keep the picker before both flexible spacers so only the lamp moves. */
  .pick{order:-1;z-index:1;display:grid;place-items:center;position:relative;width:30px;height:30px;flex:none;border-radius:10px;
    color:var(--font-color,#fff);background:color-mix(in srgb,currentColor 6%,transparent);
    border:1px solid color-mix(in srgb,currentColor 13%,transparent);margin:0 0 4px 0;opacity:.78}
  .pick:hover,.pick[aria-expanded=true]{color:#583814;background:#ffe4a5;opacity:1}
  .shop{
    position:fixed;inset:auto;margin:0;padding:10px;color:#223d50;background:linear-gradient(140deg,#fffefa,#e0f0f3);
    border:1px solid #ffffffbd;border-radius:18px;width:min(486px,calc(100vw - 24px));max-height:calc(100dvh - 24px);
    box-shadow:0 16px 65px #04182266,0 4px 10px #112b3329;overflow:auto;overscroll-behavior:contain;
    font:14px/1.3 var(--hub-font,system-ui);color-scheme:light;scrollbar-width:thin
  }
  .shop::backdrop{background:transparent}
  .choices{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px}
  .choice{position:relative;min-width:0;display:flex;flex-direction:column;gap:3px;align-items:center;padding:6px 2px 5px;
    background:radial-gradient(ellipse at 50% 42%,color-mix(in srgb,var(--tone) 35%,white),#fff 69%);
    border-radius:12px;box-shadow:0 2px 4px #1222450d,inset 0 0 0 1px #2436431a;font-weight:650;font-size:11px}
  .choice svg{display:block;width:100%;height:73px;max-width:68px;filter:drop-shadow(1px 3px 2px #20334b22)}
  .choice:hover{box-shadow:0 3px 8px #0f2d4322,inset 0 0 0 1px #579e9e}
  .choice[aria-pressed=true]{box-shadow:inset 0 0 0 2px #0d907e;background-color:#d2ffea}
  .choice[aria-pressed=true]::after{content:"✓";position:absolute;right:4px;top:4px;border-radius:50%;width:17px;height:17px;background:#0d907e;color:white;font:700 12px/17px system-ui}
  .choice[aria-pressed=true]:hover::after{content:"−"}
  @media(max-width:460px){.choices{grid-template-columns:repeat(3,minmax(0,1fr))}.choice svg{height:60px}}
  @media(prefers-reduced-motion:no-preference){
    .source:not([data-drag])::before,.source:not([data-drag])::after{transition:opacity .25s ease}
    .source .lamp-blob{animation:drift 4.2s ease-in-out infinite alternate}
    .source .lamp-blob:nth-child(even){animation-delay:-3.6s;animation-duration:6.2s}
    @keyframes drift{from{transform:translateY(-5px)}to{transform:translateY(5px)}}
  }
`;
function art(lamp,id,on){
  return `<svg viewBox="0 0 120 148" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><ellipse cx="60" cy="139" rx="36" ry="4" fill="#071427" opacity=".2"/>${lamp.art(id,on)}</svg>`;
}
class DeskLamp extends HTMLElement{
  constructor(){
    super();
    const root=this.attachShadow({mode:'open'});
    root.innerHTML=`<style>${style}</style>
      <div class="stage">
        <button class="source" type="button" aria-description="Click for power. Drag sideways to move, up to brighten or down to dim. Arrow keys also work."></button>
        <button class="pick" type="button" aria-haspopup="dialog" aria-expanded="false" aria-label="Choose a desk lamp" title="Choose a desk lamp">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13 8 4h8l3 9H5Zm7 0v7m-4 0h8m0-7v3"/></svg>
        </button>
        <hub-weather-picker></hub-weather-picker>
      </div>
      <section popover="auto" role="dialog" aria-label="Desk lamps" class="shop">
        <div class="choices"></div>
      </section>`;
    const get=selector=>root.querySelector(selector);
    const pick=get('.pick'),source=get('.source'),shop=get('.shop'),grid=get('.choices'),stage=get('.stage');
    let state,painted,drag,ignoreClick=false;
    const positionLamp=()=>stage.style.setProperty('--place',state.place);
    const brightness=()=>source.style.setProperty('--power',state.power);
    const update=()=>{
      const lamp=options.find(a=>a.id===state.lamp);
      source.hidden=!state.visible;
      source.style.setProperty('--glow',lamp.color);
      positionLamp();brightness();
      source.setAttribute('aria-pressed',String(state.on));
      source.title=lamp.name+' · Click to turn '+(state.on?'off':'on')+' · Drag sideways to move or vertically to dim';
      source.setAttribute('aria-label',lamp.name+' desk lamp');
      if(painted!==lamp.id+state.on){
        source.innerHTML=art(lamp,'desk',state.on);
        painted=lamp.id+state.on;
      }
      for(const b of grid.children){
        const selected=state.visible&&b.dataset.lamp===lamp.id;
        b.setAttribute('aria-pressed',String(selected));
        b.title=selected?'Select again to put away':b.textContent.trim();
      }
    };
    const save=()=>{update();try{localStorage.setItem(storageKey,JSON.stringify(state));}catch{}
      for(const other of document.querySelectorAll('ops-desk-lamp'))if(other!==this)other.reload?.();
    };
    this.reload=()=>{drag=null;delete source.dataset.drag;state=read();update();};
    this.onStorage=e=>{if(e.key===storageKey)this.reload();};
    this.position=()=>{
      if(!shop.matches(':popover-open'))return;
      const box=pick.getBoundingClientRect(),gap=6,pad=10;
      shop.style.removeProperty('max-height');
      const width=shop.offsetWidth;
      let x=box.right+gap,y;
      if(x+width<=innerWidth-pad||box.left-gap-width>=pad){
        if(x+width>innerWidth-pad)x=box.left-gap-width;
        y=box.bottom-shop.offsetHeight;
      }else{
        const above=box.top-pad-gap,below=innerHeight-pad-box.bottom-gap;
        shop.style.maxHeight=Math.max(above,below)+'px';
        x=box.left;
        y=above>=below?box.top-gap-shop.offsetHeight:box.bottom+gap;
      }
      shop.style.left=clamp(x,pad,innerWidth-pad-width)+'px';
      shop.style.top=clamp(y,pad,innerHeight-pad-shop.offsetHeight)+'px';
    };
    const close=()=>{shop.hidePopover();pick.focus({preventScroll:true});};
    shop.ontoggle=()=>pick.setAttribute('aria-expanded',String(shop.matches(':popover-open')));
    shop.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();close();}};
    pick.popoverTargetElement=shop;
    shop.addEventListener('beforetoggle',e=>{
      if(e.newState!=='open')return;
      if(!grid.children.length){
        grid.innerHTML=options.map((a,i)=>`<button class="choice" data-lamp="${a.id}" type="button" style="--tone:${a.color}">${art(a,'sample'+i+'-',true)}${a.name}</button>`).join('');
        update();
      }
    });
    // Measure in the top layer, after opening and before the first paint.
    pick.onclick=e=>{
      e.preventDefault();
      if(shop.matches(':popover-open'))return close();
      shop.showPopover({source:pick});this.position();
    };
    // Lock the axis once a deliberate gesture clears the click tolerance.
    source.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0||drag)return;
      ignoreClick=false;
      const box=source.getBoundingClientRect();
      const space=Math.max(0,stage.getBoundingClientRect().width-box.width-pick.getBoundingClientRect().width);
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,space,span:Math.max(64,box.height*.78),initial:{...state}};
      source.setPointerCapture(e.pointerId);
      e.stopPropagation();
    };
    source.onpointermove=e=>{
      if(drag?.id!==e.pointerId)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.axis){
        if(Math.max(Math.abs(dx),Math.abs(dy))<5)return;
        drag.axis=source.dataset.drag=Math.abs(dx)>=Math.abs(dy)?'place':'power';
        ignoreClick=true;
      }
      if(drag.axis==='place'){
        if(drag.space)state.place=clamp(drag.initial.place+dx/drag.space,0,1);
        positionLamp();
      }else{
        state.power=clamp(drag.initial.power-dy/drag.span,.15,1);
        if(!state.on){state.on=true;update();}
        else brightness();
      }
    };
    const finish=e=>{
      if(drag?.id!==e.pointerId)return;
      const current=drag;
      drag=null;delete source.dataset.drag;
      if(!current.axis)return;
      if(e.type==='pointerup')save();
      else{state=current.initial;update();}
    };
    source.onpointerup=source.onpointercancel=source.onlostpointercapture=finish;
    source.onclick=e=>{
      if(ignoreClick&&e.detail){ignoreClick=false;return;}
      state.on=!state.on;save();
    };
    source.onkeydown=e=>{
      if(drag||e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.key==='ArrowLeft'||e.key==='ArrowRight')state.place=clamp(state.place+(e.key==='ArrowLeft'?-.05:.05),0,1);
      else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
        state.power=clamp(state.power+(e.key==='ArrowDown'?-.05:.05),.15,1);state.on=true;
      }else return;
      e.preventDefault();e.stopPropagation();save();
    };
    grid.onclick=e=>{
      const button=e.target.closest('[data-lamp]');
      if(!button)return;
      state.visible=!state.visible||state.lamp!==button.dataset.lamp;
      state.lamp=button.dataset.lamp;
      if(state.visible)state.on=true;
      save();close();
    };
  }
  connectedCallback(){
    this.reload();
    window.addEventListener('storage',this.onStorage);
    window.addEventListener('resize',this.position);
  }
  disconnectedCallback(){
    window.removeEventListener('storage',this.onStorage);
    window.removeEventListener('resize',this.position);
  }
}
if(!customElements.get('ops-desk-lamp'))customElements.define('ops-desk-lamp',DeskLamp);
})();
