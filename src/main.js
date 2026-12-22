import './style.css';
import './retro.css';
import {icons,startIcon} from './retro-icons.js';
import {projectBrowser,connectProjectBrowser} from './project-browser.js';
import { portfolio } from './content.js';
import { TiltControls } from './tilt-controls.js';
import { ForestScene } from './scene.js';
import { SceneAudio } from './scene-audio.js';

const $=selector=>document.querySelector(selector);
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeLink=value=>/^(https?:\/\/|\/(?!\/))/.test(value||'')?value:'';
const desktop=$('#desktop');
const names={projects:'Projects',about:'About me',contact:'Contact',trash:'Recycle Bin'};
const titles={...names,editor:'Portfolio editor'};
const icon=name=>`<svg viewBox="0 0 32 32" aria-hidden="true">${icons[name]}</svg>`;
desktop.innerHTML=`
  <div class="desktop-icons" role="group" aria-label="Desktop icons">${Object.keys(names).map(name=>`<button class="desktop-icon" data-app="${name}" aria-label="Open ${names[name]}">${icon(name)}<span>${names[name]}</span></button>`).join('')}</div>
  <div id="windows"></div>
  <div id="start-menu" hidden><div class="start-caption">Desktop <small>Welcome, ${escape(portfolio.name)}.</small></div>${Object.keys(names).map(name=>`<button data-app="${name}">${icon(name)}${names[name]}</button>`).join('')}<hr><button id="motion-toggle" aria-pressed="true">≈ <span class="motion-label">Motion on</span></button><button id="sound-toggle" aria-pressed="true">Sound on</button><button id="tilt-toggle" aria-pressed="false">Enable tilt</button><p id="tilt-status" role="status"></p><button id="owner-login">${icon('editor')}Owner login…</button><button id="shutdown">⏻ Leave computer</button></div>
  <footer class="taskbar"><button id="start" aria-expanded="false" aria-controls="start-menu">${startIcon} Start</button><div id="tasks" aria-label="Open windows"></div><button id="taskbar-sound" class="sound-control" aria-label="Mute sound" aria-pressed="true" title="Sound on"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path class="sound-waves" d="M15 8q5 4 0 8m3-11q8 7 0 14" fill="none" stroke="currentColor" stroke-width="1.5"/><path class="sound-slash" d="m3 3 18 18" fill="none" stroke="#a00000" stroke-width="2"/></svg></button><button id="leave" aria-label="Leave computer and return to forest" title="Leave computer (Escape)">⏻</button><time id="clock"></time></footer>
  <div class="crt-surface" aria-hidden="true"></div><div id="touch-cursor" aria-hidden="true"><svg viewBox="0 0 18 24"><path fill="black" d="M1 0h2v2h2v2h2v2h2v2h2v2h2v2h2v2h2v2h-7v2h2v4h-4v-4H7v-2H5v2H3v2H1z"/><path fill="white" d="M2 2h1v2h2v2h2v2h2v2h2v2h2v2H8v3h2v4H9v-4H7v-3H5v2H3v2H2z"/></svg></div>
`;

function contents(name) {
  if(name==='editor') return '';
  if(name==='projects') return projectBrowser(portfolio);
  if(name==='about') return `<div class="app-document-toolbar"><span>About me.txt</span>${safeLink(portfolio.resume)?`<a class="app-button" href="${escape(safeLink(portfolio.resume))}" target="_blank" rel="noopener noreferrer">Open résumé (PDF) ↗</a>`:''}</div><div class="document notepad"><h2>${escape(portfolio.name)}</h2>${portfolio.about.map(p=>`<p>${escape(p)}</p>`).join('')}<div class="tags">${portfolio.interests.map(t=>`<span>${escape(t)}</span>`).join('')}</div></div>`;
  if(name==='contact') {
    const links=[
      ['Email', /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(portfolio.email)?`mailto:${portfolio.email}`:'', 'Write a message', 'contact'],
      ['GitHub', safeLink(portfolio.github), 'Explore my repositories', 'projects'],
      ['LinkedIn', safeLink(portfolio.linkedin), 'View my professional profile', 'contact'],
      ['Résumé', safeLink(portfolio.resume), 'Open PDF document', 'about'],
    ].filter(([,url])=>url);
    return `<div class="folder-path">Address book <span>${links.length} entries</span></div><div class="contact-app"><header class="contact-profile">${icon('contact')}<div><h2>${escape(portfolio.name)}</h2><p>Contact &amp; documents</p></div></header><div class="contact-cards">${links.map(([label,url,description,art])=>`<a class="contact-card" href="${escape(url)}" ${url.startsWith('mailto:')?'':'target="_blank" rel="noopener noreferrer"'}>${icon(art)}<span><strong>${label}</strong><small>${description}</small></span><span class="card-launch" aria-hidden="true">↗</span></a>`).join('')}</div>${links.length?'':'<p>Contact details are coming soon.</p>'}</div>`;
  }
  return `<div class="folder-path">Recycle Bin <span>0 items</span></div><div class="empty-bin">${icon('trash')}<h2>The bin is empty.</h2><p>0 items</p></div>`;
}

const forestSound=$('#taskbar-sound').cloneNode(true);forestSound.id='forest-sound';forestSound.className='forest-sound';$('#clearing').append(forestSound);
const sound = new SceneAudio($('#sound-toggle'), $('#taskbar-sound'), forestSound);

let phase='forest', z=10, activeWindow=null;
// Capture before close/minimize handlers remove or hide their controls.
// Click includes keyboard activation, and avoids tones on hover or window dragging.
desktop.addEventListener('click', event => {
  const control=event.target.closest('button,a,summary');
  if(!event.isTrusted || desktop.inert || !control || control.disabled || control.closest('#sound-toggle,#taskbar-sound,#leave,#shutdown'))return;
  const kind=control.matches('[data-app],[data-project]')?'open':control.matches('[data-action="close"],[data-action="minimize"]')?'close':control.matches('a')?'navigate':'click';
  void sound.playUI(kind);
},true);
const windows=new Map();
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
// Follow the system by default, but honor an explicit visitor choice.
let motionPreference='system';
try { const stored=localStorage.getItem('forest-motion');if(['on','off'].includes(stored))motionPreference=stored; } catch {}
const requestedMotion=new URLSearchParams(location.search).get('motion');
if(['on','off'].includes(requestedMotion)){
  motionPreference=requestedMotion;
  try {localStorage.setItem('forest-motion',motionPreference);} catch {}
  const cleanUrl=new URL(location.href);cleanUrl.searchParams.delete('motion');
  history.replaceState(history.state,'',cleanUrl);
}
const scene=new ForestScene({name:portfolio.name,canvas:$('#forest'),target:$('#computer-target'),screen:desktop,onEnter:enter,onZoomEnd:inside=>{
  if(inside && phase==='entering') { phase='desktop'; document.body.dataset.phase=phase; desktop.classList.add('is-on'); desktop.inert=false; tilt.recenter(); $('.desktop-icon').focus({preventScroll:true}); }
  else if(!inside && phase==='leaving') { desktop.classList.remove('is-on'); phase='forest'; document.body.dataset.phase=phase; $('#computer-target').focus({preventScroll:true}); }
}});

const tilt=new TiltControls(scene,$('#tilt-toggle'),$('#tilt-status'));
function updateMotion() {
  // Windows "Animation effects: off" is common and often unintentional, so the
  // scene animates by default; Start > Motion off is the visitor's explicit opt-out.
  const enabled=motionPreference!=='off';
  scene.setMotion(enabled); if(!enabled&&tilt.enabled)tilt.stop(); document.documentElement.dataset.motion=enabled?'on':'off';
  $('#motion-toggle').setAttribute('aria-pressed',String(enabled));
  document.documentElement.dataset.motionSource=motionPreference;
  $('.motion-label').textContent=`Motion ${enabled?'on':'off'}`;
}
updateMotion(); reduced.addEventListener('change',updateMotion);
$('#motion-toggle').addEventListener('click',()=>{motionPreference=scene.motion?'off':'on';try{localStorage.setItem('forest-motion',motionPreference);}catch{} updateMotion();});

async function enter() {
  if(phase!=='forest') return;
  sound.setInside(true);
  void sound.powerOn();
  phase='entering'; document.body.dataset.phase=phase; desktop.hidden=false; desktop.inert=true;
  $('#computer-target').inert=true;
  try { if(!await scene.enter(!scene.motion))return; }
  catch { leave(); $('#scene-status').textContent='The computer view could not load. Tap the computer to retry.'; return; }
  if(phase==='entering'||phase==='desktop')desktop.classList.add('is-on');
}
function leave() {
  if(phase==='forest'||phase==='leaving')return;
  sound.setInside(false);
  phase='leaving';document.body.dataset.phase=phase;
  if(!scene.motion)desktop.classList.remove('is-on');
  desktop.inert=true; $('#computer-target').inert=false;
  toggleStart(false);scene.leave(!scene.motion);
}
$('#computer-target').addEventListener('click',enter);
$('#leave').addEventListener('click',leave);$('#shutdown').addEventListener('click',leave);

function toggleStart(open=$('#start-menu').hidden) {
  $('#start-menu').hidden=!open;$('#start').setAttribute('aria-expanded',String(open));
}
$('#start').addEventListener('click',()=>toggleStart($('#start-menu').hidden));
desktop.addEventListener('pointerdown',event=>{if(!event.target.closest('#start-menu,#start'))toggleStart(false);});

// Rectangles are in the desktop's own pixels, whatever perspective it is shown in.
const windowRect=node=>[node.offsetLeft,node.offsetTop,node.offsetWidth,node.offsetHeight];
function controlRect(control) {
  const bounds=control.getBoundingClientRect(),[x,y]=scene.screen.local(bounds.left,bounds.top),[right,bottom]=scene.screen.local(bounds.right,bounds.bottom);
  return [x,y,right-x,bottom-y];
}
function sweep(from,to,duration=220) {
  if(!scene.motion)return;
  const outline=document.createElement('div');outline.className='window-outline';outline.setAttribute('aria-hidden','true');$('#windows').append(outline);
  const frame=([left,top,width,height],opacity)=>({left:`${left}px`,top:`${top}px`,width:`${width}px`,height:`${height}px`,opacity});
  outline.animate([frame(from,.9),{opacity:.9,offset:.6},frame(to,0)],{duration,easing:'cubic-bezier(.16,1,.3,1)'}).finished.catch(()=>{}).then(()=>outline.remove());
}
function reveal(node,from) {
  if(!scene.motion)return;
  sweep(from,windowRect(node));
  node.animate({opacity:[0,1]},{duration:130,delay:50,easing:'ease-out',fill:'backwards'});
}

function focusWindow(name) {
  const state=windows.get(name); if(!state)return;
  activeWindow=name;state.node.hidden=false;
  if(state.minimized)reveal(state.node,controlRect(state.task));
  state.minimized=false;state.node.style.zIndex=++z;
  windows.forEach((item,key)=>{item.node.classList.toggle('is-active',name===key);item.task.setAttribute('aria-pressed',String(name===key));});
}
function closeWindow(name,sure=false) {
  const state=windows.get(name);if(!state)return;
  if(!sure&&state.guard?.(()=>closeWindow(name,true)))return;
  if(!state.minimized)sweep(windowRect(state.node),controlRect($(`.desktop-icon[data-app="${name}"]`)||$('#start')),160);
  state.node.remove();state.task.remove();windows.delete(name);activeWindow=null;state.closed?.();
  const remaining=[...windows.keys()].filter(key=>!windows.get(key).minimized).at(-1);
  if(remaining)focusWindow(remaining);else ($(`.desktop-icon[data-app="${name}"]`)||$('#start')).focus({preventScroll:true});
}
function minimize(name) {
  const state=windows.get(name);sweep(windowRect(state.node),controlRect(state.task),160);state.node.hidden=true;state.minimized=true;state.task.setAttribute('aria-pressed','false');
  if(activeWindow===name)activeWindow=null;state.task.focus();
}
function openWindow(name, trigger) {
  const source=controlRect(trigger.closest('#start-menu')?$('#start'):trigger);
  toggleStart(false);
  if(windows.has(name)) {focusWindow(name);windows.get(name).node.querySelector('.window-title').focus({preventScroll:true});return;}
  const node=document.createElement('section');node.className='os-window';node.dataset.app=name;
  node.setAttribute('role','dialog');node.setAttribute('aria-label',titles[name]);
  const offset=windows.size%3*18;
  node.style.left=`${28+offset}px`;node.style.top=`${32+offset}px`;
  node.innerHTML=`<header class="window-title" tabindex="0" aria-label="${titles[name]} window. Drag to move."><span>${icon(name)}${titles[name]}</span><div class="window-actions"><button data-action="minimize" aria-label="Minimize ${titles[name]}">_</button><button data-action="maximize" aria-label="Maximize ${titles[name]}">□</button><button data-action="close" aria-label="Close ${titles[name]}">×</button></div></header><div class="window-content">${contents(name)}</div><footer class="window-status">${name==='trash'?'0 objects': titles[name]}<span>Ready</span></footer>`;
  $('#windows').append(node);
  reveal(node,source);
  if(name==='projects')connectProjectBrowser(node,portfolio);
  const task=document.createElement('button');task.className='task';task.textContent=titles[name];task.setAttribute('aria-label',`Restore ${titles[name]}`);$('#tasks').append(task);
  const state={node,task,minimized:false};windows.set(name,state);focusWindow(name);
  node.addEventListener('pointerdown',()=>focusWindow(name));
  task.addEventListener('click',()=>state.minimized||activeWindow!==name?focusWindow(name):minimize(name));
  node.querySelector('[data-action="close"]').addEventListener('click',()=>closeWindow(name));
  node.querySelector('[data-action="minimize"]').addEventListener('click',()=>minimize(name));
  node.querySelector('[data-action="maximize"]').addEventListener('click',event=>{
    const from=windowRect(node),full=node.classList.toggle('is-maximized');sweep(from,windowRect(node),180);event.currentTarget.setAttribute('aria-label',`${full?'Restore':'Maximize'} ${titles[name]}`);
  });
  const title=node.querySelector('.window-title');let drag;
  title.addEventListener('pointerdown',event=>{
    if(event.target.closest('button')||node.classList.contains('is-maximized'))return;
    const [x,y]=scene.screen.local(event.clientX,event.clientY);drag={x,y,left:node.offsetLeft,top:node.offsetTop};title.setPointerCapture(event.pointerId);event.preventDefault();
  });
  title.addEventListener('pointermove',event=>{
    if(!drag)return;const [x,y]=scene.screen.local(event.clientX,event.clientY);
    node.style.left=`${Math.max(0,Math.min(scene.screen.width-node.offsetWidth,drag.left+x-drag.x))}px`;
    node.style.top=`${Math.max(0,Math.min(scene.screen.height-36-node.offsetHeight,drag.top+y-drag.y))}px`;
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture']) title.addEventListener(event,()=>{drag=null;});
  title.focus({preventScroll:true});
}
desktop.querySelectorAll('[data-app]').forEach(button=>button.addEventListener('click',()=>openWindow(button.dataset.app, button)));

// Content published from the editor replaces the built-in copy in content.js.
function applyContent(content) {
  Object.assign(portfolio,content);
  $('.idle-name').textContent=portfolio.name;
  $('.start-caption small').textContent=`Welcome, ${portfolio.name}.`;
  document.title=`${portfolio.name} | Software Engineering Portfolio`;
  for(const [name,{node}] of windows) {
    if(!['projects','about','contact'].includes(name))continue;
    node.querySelector('.window-content').innerHTML=contents(name);delete node.dataset.view;
    if(name==='projects')connectProjectBrowser(node,portfolio);
  }
}
fetch('/api/content').then(response=>response.json()).then(({content})=>{if(content)applyContent(content);}).catch(()=>{});

// Visitors never download the editor; it loads when the owner asks for it.
async function openEditor() {
  toggleStart(false);
  if(windows.has('editor')){focusWindow('editor');return;}
  let mountEditor;
  try { ({mountEditor}=await import('./editor.js')); }
  catch { $('#scene-status').textContent='The editor could not load. Check your connection and try again.'; return; }
  if(windows.has('editor')||$('#editor-sheet'))return;
  const readable=desktop.dataset.compact!=='true'&&desktop.getBoundingClientRect().width>=scene.screen.width*.8;
  if(readable) {
    openWindow('editor',$('#start'));
    const state=windows.get('editor'),{node}=state;
    node.classList.add('is-maximized');node.querySelector('[data-action="maximize"]').setAttribute('aria-label',`Restore ${titles.editor}`);
    scene.hold(true);
    const editor=mountEditor(node.querySelector('.window-content'),{portfolio,icon,published:applyContent});
    state.guard=editor.guard;state.closed=()=>{editor.destroy();scene.hold(false);};
    return;
  }
  // On a small screen the glass is too small to type on, so the same editor fills the display.
  const sheet=document.createElement('dialog');sheet.id='editor-sheet';sheet.className='is-active';sheet.setAttribute('aria-label',titles.editor);
  sheet.innerHTML=`<header class="window-title"><span>${icon('editor')}${titles.editor}</span><div class="window-actions"><button aria-label="Close ${titles.editor}">×</button></div></header><div class="window-content"></div>`;
  document.body.append(sheet);sheet.showModal();
  const editor=mountEditor(sheet.querySelector('.window-content'),{portfolio,icon,published:applyContent});
  const close=()=>{editor.destroy();sheet.close();sheet.remove();$('#start').focus({preventScroll:true});};
  const request=()=>{if(!editor.guard(close))close();};
  sheet.querySelector('.window-actions button').addEventListener('click',request);
  sheet.addEventListener('cancel',event=>{event.preventDefault();request();});
}
$('#owner-login').addEventListener('click',openEditor);
document.addEventListener('keydown',event=>{
  if(phase==='forest'||$('dialog[open]'))return;
  if(event.key==='Escape') {event.preventDefault(); if(!$('#start-menu').hidden)toggleStart(false);else if(activeWindow)closeWindow(activeWindow);else leave();}
  if(event.key==='Tab' && !desktop.inert) {
    const focusable=[...desktop.querySelectorAll(':is(button,input,textarea):not(:disabled),a[href],summary,[tabindex="0"]')].filter(el=>el.getClientRects().length&& !el.closest('[hidden],[inert]'));
    const first=focusable[0],last=focusable.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  }
});
let cursorTimer;
desktop.addEventListener('pointerdown',event=>{
  if(event.pointerType!=='touch')return;
  const [x,y]=scene.screen.local(event.clientX,event.clientY);
  const cursor=$('#touch-cursor');cursor.style.left=`${x}px`;cursor.style.top=`${y}px`;cursor.classList.add('visible');clearTimeout(cursorTimer);cursorTimer=setTimeout(()=>cursor.classList.remove('visible'),800);
});
function updateClock(){ $('#clock').textContent=new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}); }
updateClock();setInterval(updateClock,30000);
document.body.dataset.phase='forest';desktop.inert=true;
document.title=`${portfolio.name} | Software Engineering Portfolio`;


