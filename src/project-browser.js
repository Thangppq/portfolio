import { icons } from './retro-icons.js';
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeLink=value=>/^(https?:\/\/|\/(?!\/))/.test(value||'')?value:'';
const folder=`<svg viewBox="0 0 32 32" aria-hidden="true">${icons.projects}</svg>`;

export function projectBrowser(portfolio) {
  return `<div class="explorer-toolbar"><button data-folder-back disabled aria-label="Back to Projects">← Back</button><span class="toolbar-divider"></span><button data-folder-view="icons" aria-pressed="true">Icons</button><button data-folder-view="details" aria-pressed="false">Details</button></div>
    <div class="explorer-address"><span>Address</span><div>${folder}<span data-folder-address>C:\\Portfolio\\Projects</span></div></div>
    <div class="explorer-list" data-view="icons" aria-label="Project folders">
      <div class="explorer-columns" aria-hidden="true"><span>Name</span><span>Type</span><span>Year</span></div>
      ${portfolio.projects.map((p,i)=>`<button class="project-file" data-project="${i}" aria-label="Open project: ${escape(p.title)}">${folder}<span>${escape(p.title)}</span><span class="file-type">File folder</span><span class="file-year">${escape(p.year||'')}</span></button>`).join('')}
      ${portfolio.projects.length?'':'<p class="folder-empty">This folder is empty.</p>'}
    </div><div class="project-document" hidden></div>`;
}

export function connectProjectBrowser(node,portfolio) {
  const list=node.querySelector('.explorer-list'),document=node.querySelector('.project-document');
  const back=node.querySelector('[data-folder-back]'),address=node.querySelector('[data-folder-address]');
  const views=[...node.querySelectorAll('[data-folder-view]')];
  const status=node.querySelector('.window-status');
  let selected=0;
  function folderStatus(){status.firstChild.textContent=`${portfolio.projects.length} object${portfolio.projects.length===1?'':'s'}`;}
  folderStatus();
  views.forEach(button=>button.addEventListener('click',()=>{
    list.dataset.view=button.dataset.folderView;
    views.forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
  }));
  list.querySelectorAll('[data-project]').forEach(button=>button.addEventListener('click',()=>{
    selected=Number(button.dataset.project);const p=portfolio.projects[selected];
    document.innerHTML=`<article class="project-readme">
      ${safeLink(p.image)?`<img class="project-preview" src="${escape(safeLink(p.image))}" alt="${escape(p.imageAlt||p.title)}" width="640" height="360">`:''}
      <div class="readme-text"><div class="readme-filename">README.txt</div><h2 tabindex="-1">${escape(p.title)}</h2><p>${escape(p.description)}</p><dl class="project-properties"><dt>Built with</dt><dd>${p.tags.map(escape).join(' · ')}</dd>${p.year?`<dt>Year</dt><dd>${escape(p.year)}</dd>`:''}</dl><details class="build-notes"><summary>Read the build notes</summary><p>${escape(p.notes)}</p></details><div class="project-actions">${[['Open project',p.url],['Source code',p.source]].filter(([,url])=>safeLink(url)).map(([label,url])=>`<a class="app-button" href="${escape(safeLink(url))}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`).join('')}</div></div>
    </article>`;
    node.dataset.view='document';list.hidden=true;document.hidden=false;back.disabled=false;
    views.forEach(item=>{item.disabled=true;});address.textContent=`C:\\Portfolio\\Projects\\${p.title}`;
    status.firstChild.textContent='README.txt';document.querySelector('h2').focus({preventScroll:true});
    node.querySelector('.window-content').scrollTop=0;
  }));
  back.addEventListener('click',()=>{
    node.dataset.view='folder';document.hidden=true;list.hidden=false;back.disabled=true;
    views.forEach(item=>{item.disabled=false;});address.textContent='C:\\Portfolio\\Projects';folderStatus();
    list.querySelector(`[data-project="${selected}"]`)?.focus({preventScroll:true});
  });
}
