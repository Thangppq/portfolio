// The owner's editor. It opens in a window inside the PC, or fills the display on a
// phone. Changes stay in a draft until Publish, then visitors see them right away.
import './editor.css';
import { cleanContent } from './content-schema.js';
import { deriveKey } from './login-key.js';

const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MAX_FILE=1_400_000;
// How each kind of field turns into text to edit, and back again.
const kinds={
  text:{show:value=>value,read:value=>value},
  paragraphs:{show:value=>value.join('\n\n'),read:value=>value.split(/\n\s*\n/)},
  list:{show:value=>value.join(', '),read:value=>value.split(/[,\n]/).map(item=>item.trim())},
};
const parts={
  about:{title:'About me',icon:'about',fields:[
    {name:'name',label:'Your name',hint:'Also shown on the computer in the forest.'},
    {name:'about',label:'About me',kind:'paragraphs',rows:9,hint:'Leave an empty line to start a new paragraph.'},
    {name:'interests',label:'Interests',kind:'list',hint:'Separate them with commas.'},
  ]},
  contact:{title:'Contact and résumé',icon:'contact',intro:'Anything you leave empty is hidden from visitors.',fields:[
    {name:'email',label:'Email',type:'email'},
    {name:'github',label:'GitHub',type:'url',placeholder:'https://github.com/…'},
    {name:'linkedin',label:'LinkedIn',type:'url',placeholder:'https://www.linkedin.com/in/…'},
    {name:'resume',label:'Résumé',upload:'pdf',hint:'A PDF up to 1.4 MB.'},
  ]},
  project:{icon:'projects',fields:[
    {name:'title',label:'Project name'},
    {name:'year',label:'Year',short:true},
    {name:'description',label:'Short description',rows:3},
    {name:'image',label:'Picture',upload:'picture',hint:'Wide pictures look best. Large ones are made smaller for you.'},
    {name:'imageAlt',label:'Describe the picture',hint:'Read aloud to people who cannot see it.'},
    {name:'tags',label:'Built with',kind:'list',hint:'Separate them with commas.'},
    {name:'url',label:'Live link',type:'url',placeholder:'https://…'},
    {name:'source',label:'Source code link',type:'url',placeholder:'https://github.com/…'},
    {name:'notes',label:'Build notes',rows:7},
  ]},
};

async function call(method,path,body) {
  let response;
  try { response=await fetch(`/api/${path}`,{method,body:!body||body instanceof Blob?body:JSON.stringify(body)}); }
  catch { throw new Error('No connection. Check your internet, then try again.'); }
  const data=await response.json().catch(()=>null);
  if(!data)throw new Error('This copy of the site has no server, so it cannot be edited. Use the live website, or run "npm run dev:site".');
  return {...data,status:response.status};
}

async function shrinkPicture(file) {
  let bitmap;
  try { bitmap=await createImageBitmap(file); }
  catch { throw new Error('This file could not be read as a picture. Try a JPEG or PNG.'); }
  const scale=Math.min(1,1280/bitmap.width,1600/bitmap.height),canvas=document.createElement('canvas');
  canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
  const context=canvas.getContext('2d');context.imageSmoothingQuality='high';context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  const save=(type,quality)=>new Promise(resolve=>canvas.toBlob(resolve,type,quality));
  const webp=await save('image/webp',.86);
  if(webp?.type==='image/webp'&&webp.size<=MAX_FILE)return webp;
  // Safari cannot write WebP, and JPEG has no transparency.
  context.globalCompositeOperation='destination-over';context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
  return save('image/jpeg',.8);
}

export function mountEditor(root,{portfolio,icon,published}) {
  let draft,saved='',version=0,part='about',busy=false,question=null,undo=null,gone=false;
  const $=selector=>root.querySelector(selector);
  const dirty=()=>Boolean(draft)&&JSON.stringify(draft)!==saved;
  const place=name=>part.startsWith('projects.')?`${part}.${name}`:name;
  const get=path=>path.split('.').reduce((value,name)=>value[name],draft);
  const set=(path,value)=>{const names=path.split('.'),last=names.pop();names.reduce((item,name)=>item[name],draft)[last]=value;};
  const warn=event=>{if(dirty())event.preventDefault();};
  addEventListener('beforeunload',warn);

  function start(content) {
    // Built-in content becomes the first draft until something has been published.
    draft=cleanContent(content);saved=JSON.stringify(draft);undo=null;
  }

  // ---- Log on -------------------------------------------------------------
  function signIn(message='') {
    return new Promise(resolve=>{
      root.innerHTML=`<form class="editor-login" novalidate>
        <div class="editor-login-head">${icon('editor')}<div><h2>Log on</h2><p>For the owner of this portfolio.</p></div></div>
        <label for="editor-email">Email</label><input id="editor-email" type="email" autocomplete="username" autocapitalize="none" spellcheck="false">
        <label for="editor-password">Password</label><input id="editor-password" type="password" autocomplete="current-password">
        <p class="editor-error" role="alert">${escape(message)}</p>
        <button class="app-button">Log on</button></form>`;
      const [email,password]=root.querySelectorAll('input'),button=$('button'),error=$('.editor-error');
      email.focus({preventScroll:true});
      $('form').addEventListener('submit',async event=>{
        event.preventDefault();
        if(button.disabled)return;
        const empty=[email,password].find(input=>!input.value.trim());
        if(empty){error.textContent=empty===email?'Enter your email.':'Enter your password.';empty.focus();return;}
        button.disabled=true;button.textContent='Checking…';error.textContent='';
        try {
          const result=await call('POST','login',{key:await deriveKey(email.value,password.value)});
          if(gone)return;
          if(result.signedIn){resolve();return;}
          error.textContent=result.setup?'The login is not set up yet. Run "npm run admin:setup" on your computer first.':result.error;
        } catch(problem) { if(gone)return;error.textContent=problem.message; }
        button.disabled=false;button.textContent='Log on';password.select();password.focus();
      });
    });
  }

  // ---- Drawing ------------------------------------------------------------
  function render() {
    root.innerHTML=`<div class="editor" data-view="list">
      <nav class="editor-list" aria-label="Parts of your portfolio"></nav>
      <form class="editor-form" novalidate></form>
      <footer class="editor-bar"><p role="status"></p><button type="button" class="app-button" data-do="undo" hidden>Undo</button><button type="button" class="app-button" data-do="discard">Discard changes</button><button type="button" class="app-button is-default" data-do="publish">Publish</button></footer></div>`;
    $('.editor').addEventListener('click',onClick);
    $('.editor-form').addEventListener('input',onInput);
    $('.editor-form').addEventListener('change',onFile);
    // Enter in a one-line field should not publish by surprise.
    $('.editor-form').addEventListener('submit',event=>event.preventDefault());
    drawList();drawForm();status();
  }
  function drawList() {
    const item=(id,label,art)=>`<button type="button" data-part="${id}" ${id===part?'aria-current="true"':''}>${icon(art)}<span>${escape(label)}</span></button>`;
    $('.editor-list').innerHTML=`${item('about',parts.about.title,'about')}${item('contact',parts.contact.title,'contact')}
      <h2>Projects</h2>${draft.projects.map((project,i)=>item(`projects.${i}`,project.title||'Untitled project','projects')).join('')}
      <button type="button" class="editor-add" data-do="add">+ New project</button>
      <button type="button" class="editor-logout" data-do="logout">Log off</button>`;
  }
  function drawField({name,label,hint,kind='text',type='text',rows,placeholder='',short,upload}) {
    const path=place(name),id=`editor-${path.replaceAll('.','-')}`,value=get(path);
    const about=`aria-describedby="${id}-hint ${id}-error"`;
    const notes=`<p class="editor-hint" id="${id}-hint">${hint||''}</p><p class="editor-error" id="${id}-error"></p>`;
    if(upload){
      const preview=value?(upload==='picture'?`<img src="${escape(value)}" alt="">`:`<a href="${escape(value)}" target="_blank" rel="noopener">Open the current PDF ↗</a>`):`<span class="editor-none">${upload==='picture'?'No picture':'No résumé'}</span>`;
      return `<div class="editor-field" data-field="${path}" role="group" aria-labelledby="${id}-label"><span class="editor-label" id="${id}-label">${label}</span><div class="editor-upload">${preview}<div><button type="button" class="app-button" id="${id}" data-do="choose" ${about}>${value?'Replace…':'Choose a file…'}</button>${value?'<button type="button" class="app-button" data-do="remove">Remove</button>':''}</div><input type="file" hidden data-upload="${upload}" accept="${upload==='picture'?'image/*':'application/pdf'}"></div>${notes}</div>`;
    }
    const text=escape(kinds[kind].show(value)),shared=`id="${id}" name="${path}" data-kind="${kind}" ${about}`;
    return `<div class="editor-field${short?' is-short':''}" data-field="${path}"><label class="editor-label" for="${id}">${label}</label>${rows?`<textarea ${shared} rows="${rows}">${text}</textarea>`:`<input ${shared} type="${type}" value="${text}" placeholder="${placeholder}" ${type==='text'?'':'autocapitalize="none" spellcheck="false"'}>`}${notes}</div>`;
  }
  function drawForm() {
    const index=part.startsWith('projects.')?Number(part.slice(9)):-1,view=index<0?parts[part]:parts.project;
    const fields=view.fields.filter(({name})=>name!=='imageAlt'||get(place('image')));
    $('.editor-form').innerHTML=`<header><button type="button" class="app-button editor-back" data-do="back">← All parts</button><h2 tabindex="-1">${escape(index<0?view.title:get(place('title'))||'Untitled project')}</h2>${index<0?'':`<div class="editor-tools"><button type="button" class="app-button" data-do="up" ${index?'':'disabled'}>Move up</button><button type="button" class="app-button" data-do="down" ${index<draft.projects.length-1?'':'disabled'}>Move down</button><button type="button" class="app-button" data-do="delete">Delete</button></div>`}</header>
      ${view.intro?`<p class="editor-intro">${view.intro}</p>`:''}${fields.map(drawField).join('')}`;
    $('.editor-form').scrollTop=0;
  }
  function status(message) {
    const changed=dirty();
    $('.editor-bar p').textContent=message||(changed?'Changes not published yet':'Everything is published');
    $('[data-do=undo]').hidden=!undo;
    $('[data-do=discard]').disabled=busy||!changed;$('[data-do=publish]').disabled=busy||!changed;
  }
  function show(next,focus=true) {
    part=next;drawList();drawForm();
    const editor=$('.editor'),narrow=getComputedStyle($('.editor-back')).display!=='none';
    editor.dataset.view='form';
    if(focus)(narrow?$('.editor-form h2'):$(`[data-part="${part}"]`)).focus({preventScroll:true});
  }
  function showError(path,message) {
    const target=path.startsWith('projects.')?path.split('.').slice(0,2).join('.'):parts.contact.fields.some(({name})=>name===path)?'contact':'about';
    if(path==='projects'){status(message);return;}
    show(target,false);
    const field=$(`[data-field="${path}"]`),control=field?.querySelector('input:not([type=file]),textarea,[data-do=choose]');
    status('Not published. One thing needs fixing.');
    if(!control)return;
    field.querySelector('.editor-error').textContent=message;control.setAttribute('aria-invalid','true');control.focus();
  }

  // ---- A small message box ------------------------------------------------
  function ask(message,answers) {
    return new Promise(resolve=>{
      const box=document.createElement('div'),before=document.activeElement,behind=root.firstElementChild;box.className='editor-question';
      box.innerHTML=`<div role="alertdialog" aria-modal="true" aria-labelledby="editor-question"><p id="editor-question">${escape(message)}</p><div>${answers.map(([value,label],i)=>`<button type="button" class="app-button${i?'':' is-default'}" data-answer="${value}">${label}</button>`).join('')}</div></div>`;
      const finish=answer=>{question=null;box.remove();behind.inert=false;before?.focus?.({preventScroll:true});resolve(answer);};
      question=()=>finish('cancel');
      box.addEventListener('click',event=>{const button=event.target.closest('[data-answer]');if(button)finish(button.dataset.answer);});
      behind.inert=true;root.append(box);box.querySelector('button').focus();
    });
  }

  // ---- Actions ------------------------------------------------------------
  function onInput({target}) {
    if(!target.name)return;
    set(target.name,kinds[target.dataset.kind].read(target.value));
    target.removeAttribute('aria-invalid');target.closest('.editor-field').querySelector('.editor-error').textContent='';
    if(target.name.endsWith('.title')){
      const title=target.value.trim()||'Untitled project';
      $(`[data-part="${part}"] span`).textContent=title;$('.editor-form h2').textContent=title;
    }
    undo=null;status();
  }
  async function onFile({target}) {
    if(!target.dataset.upload||!target.files[0])return;
    const field=target.closest('.editor-field'),path=field.dataset.field,error=field.querySelector('.editor-error'),file=target.files[0],picture=target.dataset.upload==='picture';
    const item=path.startsWith('projects.')?draft.projects[Number(path.split('.')[1])]:draft;
    error.textContent='';busy=true;$('.editor-form').inert=true;$('.editor-list').inert=true;status(`Uploading ${file.name}…`);
    try {
      if(!picture&&file.type!=='application/pdf')throw new Error('The résumé must be a PDF.');
      const upload=picture?await shrinkPicture(file):file;
      if(upload.size>MAX_FILE)throw new Error(`That file is ${(upload.size/1e6).toFixed(1)} MB. The limit is 1.4 MB.`);
      const result=await call('POST','files',upload);
      if(gone)return;
      if(result.status===401){busy=false;await signIn('Your login ended. Log on, then choose the file again. Your changes are still here.');render();show(part);return;}
      if(!result.path)throw new Error(result.error);
      item[path.split('.').at(-1)]=result.path;
      busy=false;$('.editor-form').inert=false;$('.editor-list').inert=false;drawForm();status('Uploaded. Publish to show it to visitors.');
      $(`[data-field="${path}"] [data-do=choose]`).focus();
    } catch(problem) {
      if(gone)return;
      busy=false;$('.editor-form').inert=false;$('.editor-list').inert=false;target.value='';status();error.textContent=problem.message;
      field.querySelector('[data-do=choose]').focus();
    }
  }
  async function publish() {
    if(busy)return false;
    let content;
    try { content=cleanContent(draft); }
    catch(problem) { showError(problem.path,problem.message);return false; }
    busy=true;undo=null;$('.editor-form').inert=true;$('.editor-list').inert=true;status('Publishing…');
    let result,problem;
    try { result=await call('PUT','content',{version,content}); } catch(error) { problem=error.message; }
    if(gone)return false;
    busy=false;$('.editor-form').inert=false;$('.editor-list').inert=false;
    if(result?.status===200) {
      const view=$('.editor').dataset.view;
      version=result.version;start(result.content);published(structuredClone(result.content));
      drawList();drawForm();$('.editor').dataset.view=view;status('Published. Visitors see it now.');return true;
    }
    if(result?.status===401) {
      await signIn('Your login ended. Log on to publish. Your changes are still here.');render();return publish();
    }
    if(result?.status===409) {
      const latest=await call('GET','content').catch(()=>null);
      if(!latest){status('No connection. Your changes are still here.');return false;}
      const answer=await ask('The portfolio was changed in another tab or on another device since you opened it here.',[['theirs','Load the newer version'],['mine','Publish mine instead'],['cancel','Cancel']]);
      if(answer==='cancel'){status('Not published. Your changes are still here.');return false;}
      version=latest.version;
      if(answer==='mine')return publish();
      start(latest.content);published(structuredClone(latest.content));part='about';render();return false;
    }
    if(result?.path)showError(result.path,result.error);
    else status(`Not published. ${problem||result.error}`);
    return false;
  }
  const actions={
    publish,
    back(){const editor=$('.editor');editor.dataset.view='list';$(`[data-part="${part}"]`).focus({preventScroll:true});},
    add(){draft.projects.push({title:'',year:String(new Date().getFullYear()),description:'',tags:[],notes:'',image:'',imageAlt:'',url:'',source:''});undo=null;show(`projects.${draft.projects.length-1}`,false);status();$('[name$=".title"]').focus();},
    up(){move(-1);},
    down(){move(1);},
    delete(){
      const index=Number(part.slice(9)),[project]=draft.projects.splice(index,1);
      undo=()=>{draft.projects.splice(index,0,project);undo=null;show(`projects.${index}`);status();};
      show(draft.projects.length?`projects.${Math.min(index,draft.projects.length-1)}`:'about');
      status(`Deleted “${project.title||'Untitled project'}”`);$('[data-do=undo]').focus();
    },
    undo(){undo();},
    async discard(){if(await ask('Discard every change since you last published?',[['cancel','Keep editing'],['discard','Discard changes']])==='discard'){start(JSON.parse(saved));part='about';render();$('[data-part]').focus({preventScroll:true});}},
    async logout(){
      if(dirty()&&await ask('You have changes that are not published. Logging off discards them.',[['cancel','Keep editing'],['leave','Discard and log off']])!=='leave')return;
      const result=await call('POST','logout').catch(()=>null);
      if(gone)return;
      if(!result){status('No connection, so you are still logged on.');return;}
      draft=null;open();
    },
    choose(button){button.closest('.editor-field').querySelector('input[type=file]').click();},
    remove(button){const {field}=button.closest('.editor-field').dataset;set(field,'');undo=null;drawForm();status();$(`[data-field="${field}"] [data-do=choose]`).focus();},
  };
  function move(step) {
    const index=Number(part.slice(9)),{projects}=draft;
    [projects[index],projects[index+step]]=[projects[index+step],projects[index]];
    undo=null;show(`projects.${index+step}`,false);status();
    const button=$(`[data-do=${step<0?'up':'down'}]`);(button.disabled?$(`[data-do=${step<0?'down':'up'}]`):button).focus({preventScroll:true});
  }
  function onClick(event) {
    const button=event.target.closest('button');if(!button)return;
    if(button.dataset.part)show(button.dataset.part);
    else actions[button.dataset.do]?.(button);
  }

  async function open() {
    root.innerHTML='<p class="editor-loading" role="status">Connecting…</p>';
    try {
      const session=await call('GET','session');
      if(gone)return;
      if(!session.signedIn)await signIn();
      const current=await call('GET','content');
      if(gone)return;
      version=current.version;start(current.content||portfolio);part='about';render();$('[data-part]').focus({preventScroll:true});
    } catch(problem) {
      if(gone)return;
      root.innerHTML=`<div class="editor-loading"><p role="alert">${escape(problem.message)}</p><button type="button" class="app-button">Try again</button></div>`;
      $('button').addEventListener('click',open);
    }
  }
  open();

  return {
    // Returns true when it needs the owner's answer first, and closes by itself later.
    guard(close) {
      if(question){question();return true;}
      if(busy)return true;
      if(!dirty())return false;
      const answers=[['discard','Discard changes'],['cancel','Keep editing']];
      // While the login form is showing there is no session to publish with.
      if($('.editor'))answers.unshift(['publish','Publish and close']);
      ask('You have changes that are not published yet.',answers).then(async answer=>{
        if(answer==='discard'||(answer==='publish'&&await publish()))close();
      });
      return true;
    },
    destroy(){gone=true;removeEventListener('beforeunload',warn);},
  };
}
