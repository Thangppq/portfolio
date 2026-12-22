// What the portfolio may contain. The editor checks this before publishing and the
// server checks it again, so nothing broken or unsafe can reach visitors.
export class ContentError extends Error {
  constructor(path,message){super(message);this.path=path;}
}
const SITE_FILE=/^\/(?!\/)[\w./-]+$/;

function line(path,label,value,max,required=false) {
  const result=typeof value==='string'?value.trim():'';
  if(required&&!result)throw new ContentError(path,`${label} is needed.`);
  if(result.length>max)throw new ContentError(path,`${label} is too long: ${result.length} characters, the limit is ${max}.`);
  return result;
}
function list(path,label,value,count,max) {
  const items=(Array.isArray(value)?value:[]).map(item=>line(path,`One item in ${label}`,item,max)).filter(Boolean);
  if(items.length>count)throw new ContentError(path,`${label} has ${items.length} items, the limit is ${count}.`);
  return items;
}
function link(path,label,value) {
  let result=line(path,label,value,500);
  if(!result)return '';
  if(!/^[a-z][a-z\d+.-]*:/i.test(result))result=`https://${result}`;
  if(!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(result)||!URL.canParse(result))throw new ContentError(path,`${label} must be a web address, such as https://example.com.`);
  return result;
}
function file(path,label,value) {
  const result=line(path,label,value,300);
  if(result&&!SITE_FILE.test(result))throw new ContentError(path,`${label} must be a file uploaded here.`);
  return result;
}

// Returns a trimmed copy with only known fields, or throws a ContentError.
export function cleanContent(input) {
  const source=input&&typeof input==='object'?input:{};
  const email=line('email','Email',source.email,200);
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new ContentError('email','That email address does not look right.');
  const projects=Array.isArray(source.projects)?source.projects:[];
  if(projects.length>40)throw new ContentError('projects','The limit is 40 projects.');
  return {
    name:line('name','Your name',source.name,80,true),
    about:list('about','About me',source.about,20,3000),
    interests:list('interests','Interests',source.interests,20,60),
    email,
    github:link('github','GitHub',source.github),
    linkedin:link('linkedin','LinkedIn',source.linkedin),
    resume:file('resume','Résumé',source.resume),
    projects:projects.map((value,i)=>{
      const item=value&&typeof value==='object'?value:{},at=name=>`projects.${i}.${name}`;
      return {
        title:line(at('title'),'A project name',item.title,80,true),
        year:line(at('year'),'Year',item.year,20),
        description:line(at('description'),'The short description',item.description,600),
        tags:list(at('tags'),'Built with',item.tags,16,40),
        notes:line(at('notes'),'Build notes',item.notes,5000),
        image:file(at('image'),'Picture',item.image),
        imageAlt:line(at('imageAlt'),'The picture description',item.imageAlt,300),
        url:link(at('url'),'Live link',item.url),
        source:link(at('source'),'Source code link',item.source),
      };
    }),
  };
}
