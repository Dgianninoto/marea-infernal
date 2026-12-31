/* Presentación y navegación del interfaz; no modifica la simulación. */
(() => {
  if(window.TOUCH_MODE)document.getElementById('controls-help').open=false;
  // Move existing counters: keep one source of truth for HUD updates.
  const status=document.getElementById('dock-status'),stageStatus=document.getElementById('dock-stage-status');
  document.getElementById('dock-wave-value').append(document.getElementById('wave-txt'));
  status.insertBefore(document.querySelector('.tide-panel .ash'),stageStatus);
  const inventoryAnchor=document.createElement('div');inventoryAnchor.id='inventory-anchor';
  document.querySelector('.hud-bottom').append(inventoryAnchor);inventoryAnchor.append(document.getElementById('inv-btn'));
  const hudRow=document.createElement('div');hudRow.id='player-hud';
  const hudBottom=document.querySelector('.hud-bottom');hudBottom.append(document.getElementById('loot-feed'));
  hudRow.append(document.getElementById('hud-left'),document.getElementById('dock'),inventoryAnchor);hudBottom.prepend(hudRow);
  stageStatus.append(document.getElementById('tide-timer'),document.getElementById('wave-progress'));
  document.getElementById('combat-stats').append(document.querySelector('.hud-summary'),document.getElementById('controls-help'));
  const graphicsButton=document.getElementById('btn-graphics'),graphicsSettings=document.getElementById('menu-graphics-settings');
  graphicsButton.addEventListener('click',()=>{
    const open=graphicsSettings.hidden;
    graphicsSettings.hidden=!open;graphicsButton.setAttribute('aria-expanded',String(open));
  });
  const toolsToggle=document.getElementById('tools-toggle'),viewTools=document.getElementById('view-tools'),debugTools=document.getElementById('debug-panel');
  function setToolsOpen(open){
    window.debugToolsPaused=open;document.body.classList.toggle('debug-open',open);window.clearKeyboardInput();
    viewTools.hidden=!open;debugTools.hidden=!open;debugTools.open=open;
    toolsToggle.setAttribute('aria-expanded',String(open));
    toolsToggle.setAttribute('aria-label',open?'Cerrar herramientas temporales':'Abrir herramientas temporales');
    toolsToggle.textContent=open?'×':'⚙';
  }
  toolsToggle.addEventListener('click',()=>setToolsOpen(toolsToggle.getAttribute('aria-expanded')!=='true'));
  // Only the explicit close button changes the tools' open state.
  debugTools.querySelector('summary').addEventListener('click',event=>{if(window.debugToolsPaused)event.preventDefault();});
  window.addEventListener('keydown',event=>{
    if(!window.debugToolsPaused)return;
    if(event.key==='Escape'||!event.target.closest?.('#view-tools,#debug-panel,#tools-toggle')){event.preventDefault();event.stopImmediatePropagation();}
  },true);
  for(const type of ['pointerdown','click'])document.addEventListener(type,event=>{
    if(window.debugToolsPaused&&!event.target.closest('#tools-toggle,#view-tools,#debug-panel')){event.preventDefault();event.stopImmediatePropagation();}
  },true);
  const labels={bow:'Arquero',staff:'Mago',axe:'Bárbaro',necro:'Nigromante'};
  document.querySelectorAll('.weapon-card').forEach(card=>{
    const button=card.querySelector('[data-weapon]'),id=button.dataset.weapon,weapon=getWeapon(id);
    card.dataset.hero=id;
    const strip=document.createElement('div');strip.className='hero-abilities';strip.setAttribute('aria-label','Habilidades de '+labels[id]);
    weapon.skills.forEach((skill,i)=>{
      const entry=document.createElement('span');entry.className='hero-ability';entry.title=skill.name;
      const art=document.createElement('span');art.className='ability-art';art.dataset.icon=id+'-'+i;art.setAttribute('aria-hidden','true');
      const name=document.createElement('span');name.textContent=skill.name;entry.append(art,name);strip.append(entry);
    });
    card.querySelector('ul').replaceWith(strip);
    button.textContent='Entrar con '+labels[id];
  });
  for(const [id,title] of [['menu-screen',null],['pause-screen','pause-title'],['inv-screen','inventory-title'],['over-screen','over-title']]){
    const dialog=document.getElementById(id);dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
    if(title)dialog.setAttribute('aria-labelledby',title);else dialog.setAttribute('aria-label','Mareas Infernales · Menú principal');
  }
  // Touch already binds this control in tactil.js; desktop uses the same pause flow.
  if(!TOUCH_MODE)document.getElementById('pause-btn').addEventListener('click',()=>paused?resumeGame():pauseGame());
  // Keep keyboard navigation inside the currently visible modal, including its scrollable columns.
  document.addEventListener('keydown',event=>{
    if(event.key!=='Tab')return;
    const visible=[...document.querySelectorAll('.overlay')].filter(node=>!node.hidden&&!node.classList.contains('hidden')&&node.getClientRects().length);
    const modal=visible.find(node=>node.id==='fullscreen-help')||visible.at(-1);
    if(!modal)return;
    const controls=[...modal.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]')].filter(node=>node.getClientRects().length&&!node.closest('[hidden],.hidden'));
    if(!controls.length)return;
    const first=controls[0],last=controls.at(-1),active=document.activeElement;
    if(event.shiftKey&&(active===first||!controls.includes(active))){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&(active===last||!controls.includes(active))){event.preventDefault();first.focus();}
  });
})();
