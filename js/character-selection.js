/* Selección de héroes sobre la portada; solo presentación, sin simulación. */
(() => {
  const screen=document.getElementById('camp-selection'),buttons=[...screen.querySelectorAll('[data-hero]')];
  const enter=document.getElementById('hero-enter'),skills=document.getElementById('camp-skills');
  const info={
    bow:{name:'Arquero',role:'Precisión a distancia',description:'Flechas certeras, golpes críticos y un disparo capaz de atravesar la horda.',accent:'hunter'},
    staff:{name:'Mago',role:'Poder arcano',description:'Orbes guiados, una salva de magia y meteoritos. Su parpadeo atraviesa los obstáculos.',accent:'arcane'},
    axe:{name:'Bárbaro',role:'La primera línea',description:'Acero, resistencia y furia. Barre a los enemigos y rompe el suelo con su golpe sísmico.',accent:'ember'},
    necro:{name:'Nigromante',role:'Señor de las almas',description:'Empuña la guadaña, levanta una hueste espectral y envenena a quienes se acercan.',accent:'soul'}
  };
  const options=document.getElementById('camp-options'),optionsToggle=document.getElementById('camp-options-toggle');
  const detail=document.getElementById('camp-skill-detail');
  const qualitySelect=document.getElementById('menu-visual-quality');
  function syncCoverQuality(){
    let requested=qualitySelect.value;
    if(requested==='auto')requested=document.body.dataset.visualQuality||(matchMedia('(pointer: coarse)').matches?'light':'balanced');
    document.body.dataset.coverQuality=requested==='light'?'light':['high','ultra'].includes(requested)?'high':'balanced';
    queueMicrotask(warmCurrentArt);
  }
  qualitySelect.addEventListener('change',syncCoverQuality);
  new MutationObserver(syncCoverQuality).observe(document.body,{attributes:true,attributeFilter:['data-visual-quality']});
  syncCoverQuality();
  // Reuse the same controls and saved values in the cover and during a match.
  const audio=document.getElementById('audio-controls'),audioHome=audio?.parentElement,audioSlot=document.getElementById('camp-audio-slot');
  function placeAudioControls(){
    if(!audio)return;
    const target=document.body.classList.contains('in-menu')?audioSlot:audioHome;
    if(audio.parentElement!==target){window.setVolumePanel?.(false);target.append(audio);}
  }
  placeAudioControls();new MutationObserver(placeAudioControls).observe(document.body,{attributes:true,attributeFilter:['class']});
  const descriptions={
    bow:['Dispara una flecha hacia tu objetivo.','Dispara varias flechas en abanico.','Lanza una flecha devastadora que atraviesa a los enemigos.'],
    staff:['Un orbe guiado busca al enemigo.','Lanza una salva de orbes en abanico.','Marca una zona y deja caer un meteorito; el daño aumenta hacia el centro.'],
    axe:['Barre hacia delante con el hacha.','Arroja hachas que atraviesan a los enemigos y causan sangrado.','Golpea el suelo en tres anillos; el daño aumenta hacia el centro.'],
    necro:['Barre hacia delante con la guadaña.','Invoca arqueros espectrales para combatir a tu lado.','Aura pasiva que envenena a los enemigos cercanos.']
  };
  function setOptionsOpen(open,{focus=false}={}){
    options.hidden=!open;optionsToggle.setAttribute('aria-expanded',String(open));
    optionsToggle.setAttribute('aria-label',open?'Cerrar opciones del juego':'Abrir opciones del juego');
    if(!open){window.setVolumePanel?.(false);document.getElementById('menu-graphics-settings').hidden=true;document.getElementById('btn-graphics').setAttribute('aria-expanded','false');}
    if(focus)(open?options.querySelector('button'):optionsToggle).focus({preventScroll:true});
  }
  optionsToggle.addEventListener('click',()=>setOptionsOpen(options.hidden));
  options.querySelector('.camp-options-close').addEventListener('click',()=>setOptionsOpen(false,{focus:true}));
  for(const id of ['btn-how','btn-scores','hero-enter'])document.getElementById(id).addEventListener('click',()=>setOptionsOpen(false));
  screen.addEventListener('pointerdown',event=>{if(!options.hidden&&!event.target.closest('#camp-options,#camp-options-toggle'))setOptionsOpen(false);});
  // Keep each atlas cell fixed. Animate opacity only, never atlas position or filters.
  const artCache=new Map(),motions=new WeakMap();let selected=null;
  function artURL(button){return getComputedStyle(button.querySelector('.camp-hero-art')).backgroundImage.match(/url\(["']?(.*?)["']?\)/)?.[1];}
  function prepareArt(button){
    const url=artURL(button);if(!url)return Promise.resolve();
    if(!artCache.has(url)){
      const image=new Image();image.decoding='async';image.src=url;
      const ready=image.decode?image.decode():new Promise(resolve=>{image.onload=resolve;image.onerror=resolve;});
      artCache.set(url,{image,ready:ready.catch(()=>{})});
    }
    return artCache.get(url).ready;
  }
  function warmCurrentArt(){
    const current=new Set(buttons.map(artURL));
    for(const url of artCache.keys())if(!current.has(url))artCache.delete(url);
    buttons.forEach(prepareArt);
  }
  function animateHero(button,standing){
    let motion=motions.get(button);
    if(!motion){motion={ticket:0,animations:[]};motions.set(button,motion);}
    const ticket=++motion.ticket;
    prepareArt(button).then(()=>{
      if(motion.ticket!==ticket)return;
      const poses=[...button.querySelectorAll('.camp-pose')],weights=poses.map(pose=>Number(getComputedStyle(pose).opacity));
      motion.animations.forEach(animation=>animation.cancel());motion.animations=[];
      const target=standing?3:0,dominant=weights.indexOf(Math.max(...weights)),distance=Math.abs(target-dominant),steps=Math.max(1,distance),direction=standing?1:-1;
      const finish=()=>{
        button.classList.toggle('is-standing',standing);button.classList.remove('is-changing');
        poses.forEach(pose=>pose.style.removeProperty('opacity'));
        motion.animations.forEach(animation=>animation.cancel());motion.animations=[];
      };
      if(weights[target]>.999||matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
      button.classList.add('is-changing');
      motion.animations=poses.map((pose,index)=>{
        pose.style.opacity=weights[index];
        const frames=[{opacity:weights[index],offset:0}];
        for(let step=1;step<=steps;step++)frames.push({opacity:index===(distance?dominant+direction*step:target)?1:0,offset:step/steps});
        return pose.animate(frames,{duration:steps*145,easing:'linear',fill:'forwards'});
      });
      Promise.all(motion.animations.map(animation=>animation.finished.catch(()=>{}))).then(()=>{if(motion.ticket===ticket)finish();});
    });
  }
  function select(id,{focus=false}={}){
    if(!info[id])return;
    if(selected===id){if(focus)buttons.find(button=>button.dataset.hero===id)?.focus({preventScroll:true});return;}
    selected=id;
    for(const button of buttons){
      const active=button.dataset.hero===id,was=button.classList.contains('is-selected');
      button.classList.toggle('is-selected',active);button.setAttribute('aria-pressed',String(active));button.tabIndex=active?0:-1;
      if(active||was)animateHero(button,active);
      if(active&&focus)button.focus({preventScroll:true});
    }
    const hero=info[id];screen.dataset.selected=id;screen.dataset.accent=hero.accent;
    document.getElementById('camp-role').textContent=hero.role;document.getElementById('camp-hero-name').textContent=hero.name;
    document.getElementById('camp-hero-description').textContent=hero.description;
    document.getElementById('camp-hero-controls').hidden=false;detail.hidden=true;detail.textContent='';
    skills.replaceChildren(...getWeapon(id).skills.map((skill,index)=>{
      const item=document.createElement('li'),row=document.createElement('button'),art=document.createElement('span'),copy=document.createElement('span'),name=document.createElement('strong'),kind=document.createElement('small');
      row.className='camp-skill';row.type='button';row.setAttribute('aria-expanded','false');row.setAttribute('aria-controls','camp-skill-detail');art.className='ability-art';art.dataset.icon=id+'-'+index;art.setAttribute('aria-hidden','true');
      name.textContent=skill.name;kind.textContent=skill.passive?'Pasiva':index===0?'Ataque básico':index===1?'Habilidad intermedia':'Habilidad definitiva';
      copy.append(name,kind);row.append(art,copy);item.append(row);
      row.addEventListener('click',()=>{
        const open=row.getAttribute('aria-expanded')!=='true';
        skills.querySelectorAll('button').forEach(button=>button.setAttribute('aria-expanded','false'));
        row.setAttribute('aria-expanded',String(open));detail.hidden=!open;
        detail.textContent=skill.name+': '+descriptions[id][index]+(skill.passive?'':` Recarga base: ${Number(skill.cooldown.toFixed(2)).toLocaleString('es-AR')} s.`);
      });
      return item;
    }));
    enter.dataset.weapon=id;enter.textContent='Entrar con '+hero.name;enter.disabled=!window.Marea3D?.ready;
  }
  buttons.forEach((button,index)=>{
    button.addEventListener('click',()=>select(button.dataset.hero));
    button.addEventListener('keydown',event=>{
      const step=event.key==='ArrowRight'||event.key==='ArrowDown'?1:event.key==='ArrowLeft'||event.key==='ArrowUp'?-1:0;
      if(!step&&!['Home','End'].includes(event.key))return;
      event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+step+buttons.length)%buttons.length;
      select(buttons[next].dataset.hero,{focus:true});
    });
  });
  screen.addEventListener('keydown',event=>{
    // Let Space activate menu buttons, without the game's dash shortcut consuming it.
    if(event.key===' '||event.code==='Space')event.stopPropagation();
    if(event.key==='Escape'){
      event.preventDefault();event.stopPropagation();
      const graphics=document.getElementById('menu-graphics-settings');
      if(graphics&&!graphics.hidden){graphics.hidden=true;document.getElementById('btn-graphics').setAttribute('aria-expanded','false');document.getElementById('btn-graphics').focus({preventScroll:true});}
      else if(!options.hidden)setOptionsOpen(false,{focus:true});
      else if(!detail.hidden){detail.hidden=true;skills.querySelectorAll('button').forEach(button=>button.setAttribute('aria-expanded','false'));}
      else buttons.find(button=>button.dataset.hero===(selected||'bow'))?.focus({preventScroll:true});
    }
  });
  window.CampSelection={select,closeOptions:()=>setOptionsOpen(false,{focus:true}),get selected(){return selected;}};
})();
