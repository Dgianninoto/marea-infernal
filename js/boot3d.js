// Keep this loader independent of ES modules: dependency failures happen before
// arena3d.js can run its own catch handler and must never leave a silent spinner.
(function(){
  window.Marea3D={ready:false,error:null};
  const loading=document.getElementById('loading-3d'),status=document.getElementById('loading-status');
  const title=loading.querySelector('strong'),spinner=loading.querySelector('.loading-dot');
  const retry=document.getElementById('loading-retry'),local=document.getElementById('loading-local');
  let finished=false;
  function fail(error){
    if(finished)return;finished=true;clearTimeout(watchdog);
    window.Marea3D=window.Marea3D||{};window.Marea3D.error=error.message;
    spinner.hidden=true;title.textContent='No se pudo abrir el juego';
    const file=location.protocol==='file:';
    status.textContent=file?'Abrí Jugar.cmd desde la carpeta del juego. Abrir el HTML con doble clic impide cargar los modelos.':
      'Falló la carga de un archivo del juego. Probá recargar; si persiste, abrí Jugar.cmd. Detalle: '+error.message;
    retry.hidden=file;local.hidden=false;loading.hidden=false;
    console.error('MAREA_BOOT',error);
  }
  retry.addEventListener('click',()=>location.reload());
  const watchdog=setTimeout(()=>{
    if(finished)return;
    title.textContent='La carga está tardando más de lo habitual';
    status.textContent='Podés reintentar. Si abriste el HTML directamente, usá Jugar.cmd.';
    retry.hidden=false;local.hidden=false;
  },30000);
  if(location.protocol==='file:'){fail(new Error('Se necesita el servidor local.'));return;}
  import('./arena3d.js?v=d42eb73da4b6').then(module=>module.ready).then(()=>{
    finished=true;clearTimeout(watchdog);loading.hidden=true;
  }).catch(fail);
})();
