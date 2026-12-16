(async()=>{
  const S=OpsStore,root=document.getElementById('home-base');
  let key='';
  function load(){
    const current=S.mode+':'+(S.user?.id||'');
    if(key===current)return;
    key=current;
    root.querySelector('#crew-time')?._stopTime?.();
    if(S.mode==='signed-out'){
      root.innerHTML=`<section class="time-board ts-login"><form>
        <small>Pensacola Home Remodeling</small><h2>Crew Portal</h2>
        <label>Username<input required name="username" autocapitalize="none" autocomplete="username" spellcheck="false"></label>
        <label>Password<input type="password" name="password" required autocomplete="current-password"></label>
        <p role="alert" class="ts-error"></p><button class="ts-big ts-primary">Sign in</button>
      </form></section>`;
      const form=root.querySelector('form');
      form.onsubmit=async e=>{
        e.preventDefault();const b=form.querySelector('button');b.disabled=true;
        try{
          const name=form.elements.username.value.trim().toLowerCase();
          if(!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(name))throw Error('Use your crew username.');
          await S.signIn(name+'@portal.pcolahome.invalid',form.elements.password.value,true);
          load();
        }catch(err){form.querySelector('[role=alert]').textContent=err.message;b.disabled=false;}
      };
      return;
    }
    root.replaceChildren(HomeBase.mount({projectId:new URLSearchParams(location.search).get('project')||''}));
  }
  try{
    if(location.protocol==='file:'&&new URLSearchParams(location.search).has('demo'))await S.demo();
    else await S.restore();
  }catch(error){if(S.mode==='signed-out')key='';}
  load();S.on(load);
})();
